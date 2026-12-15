import asyncio
import html
import io
import logging
from contextlib import suppress

import discord

from permissions import manager, private_log
from settings import CATEGORIES
from utils.gif_engine import banner

log = logging.getLogger(__name__)
HEADER = b"""<!doctype html><html lang="en"><meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'">
<meta name="referrer" content="no-referrer"><title>Eclipse | Ticket transcript</title>
<style>body{background:#0b090a;color:#eee;font:16px system-ui;max-width:820px;margin:5% auto;padding:1rem;overflow-wrap:anywhere}
article{border-top:1px solid #444;padding:18px 0}b,h1,a{color:#ffb703}time,small{color:#bbb}p{white-space:pre-wrap}</style><body>"""
FOOTER = b"</body></html>"


def message_html(msg):
    esc = html.escape
    attachments = " ".join(
        f'<a href="{esc(a.url)}">{esc(a.filename)}</a>'
        for a in msg.attachments
        if a.url.startswith("https://")
    )
    body = esc(msg.content)
    embeds = "".join(f"<p>{esc(e.title or '')} {esc(e.description or '')}</p>" for e in msg.embeds)
    return (
        f"<article><b>{esc(str(msg.author))}</b> <small>{msg.author.id} · {msg.id}</small> "
        f"<time>{msg.created_at.isoformat()}</time><p>{body}</p>{embeds}{attachments}</article>"
    ).encode()


async def transcript(channel, row, limit=7_500_000):
    start = (
        HEADER
        + f"<h1>#{html.escape(channel.name)}</h1><p>{html.escape(row['category'])} · Member {row['owner']} · Agent {row['agent'] or 'Unclaimed'}</p>".encode()
    )
    part = io.BytesIO()
    part.write(start)
    async for msg in channel.history(limit=None, oldest_first=True):
        content = message_html(msg)
        if part.tell() + len(content) + len(FOOTER) > limit:
            part.write(FOOTER)
            part.seek(0)
            yield part
            part = io.BytesIO()
            part.write(start)
        part.write(content)
    part.write(FOOTER)
    part.seek(0)
    yield part


async def export(channel, row, destination, description):
    permissions = channel.permissions_for(channel.guild.me)
    if not permissions.read_message_history or not permissions.view_channel:
        raise ValueError("Eclipse needs Read Message History in this ticket.")
    async for index, chunk in enumerate_parts(transcript(channel, row)):
        file = discord.File(chunk, filename=f"ticket-{channel.id}-{index}.html")
        if isinstance(destination, discord.TextChannel):
            await destination.send(description, file=file)
        else:
            await destination.send(description, file=file, ephemeral=True)


async def enumerate_parts(parts):
    index = 0
    async for part in parts:
        index += 1
        yield index, part


class TicketView(discord.ui.View):
    def __init__(self, service):
        super().__init__(timeout=None)
        self.service = service

    async def on_error(self, interaction, error, item):
        if isinstance(error, ValueError):
            message = str(error)
        else:
            log.error("Ticket action failed", exc_info=error)
            message = "Action failed. Check the bot’s permissions, ticket settings and Discord availability."
        if interaction.response.is_done():
            await interaction.followup.send(message, ephemeral=True)
        else:
            await interaction.response.send_message(message, ephemeral=True)


class OpenButton(discord.ui.Button):
    def __init__(self, category):
        super().__init__(
            label=category,
            custom_id="eclipse:open:" + category,
            style=discord.ButtonStyle.secondary,
        )
        self.category = category

    async def callback(self, interaction):
        await interaction.response.defer(ephemeral=True, thinking=True)
        await self.view.service.open(interaction, self.category)


class Panel(TicketView):
    def __init__(self, service, categories=CATEGORIES):
        super().__init__(service)
        for category in categories:
            self.add_item(OpenButton(category))


class Controls(TicketView):
    @discord.ui.button(label="Claim", style=discord.ButtonStyle.success, custom_id="eclipse:claim")
    async def claim(self, i, button):
        await self.service.action(i, "claim")

    @discord.ui.button(label="HTML transcript", custom_id="eclipse:transcript")
    async def download(self, i, button):
        await self.service.action(i, "export")

    @discord.ui.button(label="Close", style=discord.ButtonStyle.danger, custom_id="eclipse:close")
    async def close_ticket(self, i, button):
        await i.response.send_message(
            "Save a transcript to the private log and delete this channel?",
            view=Confirm(self.service),
            ephemeral=True,
        )


class Confirm(TicketView):
    def __init__(self, service):
        super().__init__(service)
        self.timeout = 90

    @discord.ui.button(label="Archive and delete", style=discord.ButtonStyle.danger)
    async def confirm(self, i, button):
        await self.service.action(i, "close")


class TicketService:
    def __init__(self, bot):
        self.bot = bot
        self.db = bot.db
        self.locks = [asyncio.Lock() for _ in range(128)]

    def register(self):
        self.bot.add_view(Panel(self))
        self.bot.add_view(Controls(self))

    async def deploy(self, guild, cfg):
        channel = guild.get_channel(int(cfg.panel))
        file = discord.File(await banner("panel"), filename="eclipse.gif")
        message = await channel.send(file=file, view=Panel(self, cfg.categories))
        return message.jump_url

    async def open(self, i, category):
        guild = i.guild
        member = i.user
        async with self.locks[hash((guild.id, member.id)) % 128]:
            cfg = (await self.db.config(guild.id))[0].tickets
            if not cfg.enabled or category not in cfg.categories or str(i.channel_id) != cfg.panel:
                raise ValueError(
                    "This option is no longer active. Ask a server manager for the current panel."
                )
            support = guild.get_role(int(cfg.support or 0))
            if (
                not support
                or support.is_default()
                or support.managed
                or not private_log(guild.get_channel(int(cfg.log or 0)))
            ):
                raise ValueError(
                    "A manager needs to configure a support role and private log first."
                )
            row = await self.db.one(
                "SELECT channel FROM tickets WHERE gid=? AND owner=?", guild.id, member.id
            )
            if row:
                try:
                    existing = guild.get_channel(row[0]) or await guild.fetch_channel(row[0])
                except discord.NotFound:
                    await self.db.remove_ticket(row[0])
                else:
                    await i.followup.send(
                        f"You already have a ticket in {existing.mention}.", ephemeral=True
                    )
                    return
            access = discord.PermissionOverwrite(
                view_channel=True, send_messages=True, read_message_history=True, attach_files=True
            )
            overwrites = {
                guild.default_role: discord.PermissionOverwrite(view_channel=False),
                member: access,
                support: access,
                guild.me: discord.PermissionOverwrite(
                    view_channel=True,
                    send_messages=True,
                    manage_channels=True,
                    read_message_history=True,
                    attach_files=True,
                ),
            }
            channel = await guild.create_text_channel(
                f"ticket-{member.id}",
                overwrites=overwrites,
                topic=f"Eclipse • {category} • {member.id}",
                reason="Eclipse private support",
            )
            try:
                await self.db.record_ticket(channel.id, guild.id, member.id, category)
                await channel.send(
                    f"**{category}**  ·  {member.mention}\nDescribe your request here. {support.mention} can claim it. Messages are archived when the ticket closes.",
                    view=Controls(self),
                )
            except Exception:
                with suppress(discord.HTTPException):
                    await channel.delete(reason="Incomplete Eclipse ticket")
                    await self.db.remove_ticket(channel.id)
                raise
            await i.followup.send(f"Your ticket is ready in {channel.mention}.", ephemeral=True)

    async def action(self, i, action):
        await i.response.defer(ephemeral=True, thinking=True)
        channel = i.channel
        async with self.locks[hash(str(channel.id)) % 128]:
            row = await self.db.ticket(i.guild_id, channel.id)
            if not row:
                raise ValueError("This ticket is no longer active.")
            cfg = (await self.db.config(i.guild_id))[0].tickets
            staff = manager(i.user) or any(str(r.id) == cfg.support for r in i.user.roles)
            if not staff and not (action == "close" and i.user.id == row["owner"]):
                raise ValueError("This action is restricted to ticket staff.")
            if action == "claim":
                if row["agent"]:
                    raise ValueError(f"Already claimed by <@{row['agent']}>.")
                await self.db.execute(
                    "UPDATE tickets SET agent=? WHERE channel=?", i.user.id, channel.id
                )
                await channel.send(f"Claimed by {i.user.mention}.")
                await i.followup.send("Ticket claimed.", ephemeral=True)
            elif action == "export":
                await export(channel, row, i.followup, "Private ticket transcript")
            else:
                destination = i.guild.get_channel(int(cfg.log or 0))
                if destination == channel or not private_log(destination):
                    raise ValueError("Configure a private, writable ticket log before closing.")
                await export(
                    channel,
                    row,
                    destination,
                    f"Archive for {channel.name} · Close requested by {i.user.mention}",
                )
                await i.followup.send("Transcript saved. Closing ticket.", ephemeral=True)
                await channel.delete(reason=f"Ticket closed by {i.user.id}")
                await self.db.remove_ticket(channel.id)
