import logging
import re
from importlib.util import find_spec

import discord
from discord import app_commands

from music import MusicService, request_channel
from permissions import grantable
from storage import level
from tickets import TicketService
from utils.gif_engine import banner

log = logging.getLogger(__name__)


def welcome_text(template, member):
    values = {
        "user": member.mention,
        "server": member.guild.name,
        "count": str(member.guild.member_count or len(member.guild.members)),
    }
    return re.sub(r"\{(user|server|count)\}", lambda match: values[match[1]], template)[:2000]


class Eclipse(discord.Client):
    def __init__(self, env, db):
        intents = discord.Intents.none()
        intents.guilds = True
        intents.members = True
        intents.voice_states = True
        intents.guild_messages = True
        intents.message_content = True
        super().__init__(
            intents=intents, allowed_mentions=discord.AllowedMentions.none(), max_messages=None
        )
        self.env = env
        self.db = db
        self.tickets = TicketService(self)
        self.music = MusicService()
        self.tree = app_commands.CommandTree(
            self,
            allowed_contexts=app_commands.AppCommandContext(
                guild=True, dm_channel=False, private_channel=False
            ),
        )
        self.commands()

    def is_ready(self):
        # The cache can remain ready while Discord is resuming a connection.
        return super().is_ready() and self.ws is not None and self.ws.open

    async def setup_hook(self):
        if str(self.user.id) != self.env.client_id:
            raise RuntimeError("Bot token and OAuth application do not match.")
        self.tickets.register()
        await self.tree.sync()

    async def on_ready(self):
        log.info("Eclipse online in %d guilds", len(self.guilds))
        missing = [
            mod
            for mod in ("yt_dlp", "yt_dlp_ejs", "deno", "imageio_ffmpeg")
            if find_spec(mod) is None
        ]
        if not discord.voice_client.has_nacl:
            missing.append("PyNaCl")
        if not discord.voice_client.has_dave:
            missing.append("davey")
        if missing:
            log.warning(
                "Eclipse Music missing dependencies: %s. Install requirements.txt",
                ", ".join(missing),
            )
        else:
            log.info("Eclipse Music loaded | Voice libraries and media packages detected")
        for guild in self.guilds:
            if not guild.unavailable:
                await self.reconcile(guild)

    async def reconcile(self, guild):
        rows = await self.db.ticket_channels(guild.id)
        for row in rows:
            if guild.get_channel(row[0]) is None:
                try:
                    await guild.fetch_channel(row[0])
                except discord.NotFound:
                    await self.db.remove_ticket(row[0])
                except discord.HTTPException:
                    log.warning("Ticket lookup failed for %s", row[0])

    async def close(self):
        await self.music.close()
        await super().close()

    async def on_voice_state_update(self, member, before, after):
        await self.music.voice_changed(member, before, after)

    async def on_guild_remove(self, guild):
        await self.music.stop(guild.id)

    async def on_guild_channel_delete(self, channel):
        player = self.music.sessions.get(channel.guild.id)
        if player and channel in (player.channel, player.room):
            await self.music.stop(channel.guild.id)
        await self.db.remove_ticket(channel.id)

    async def give(self, member, role_id):
        role = member.guild.get_role(int(role_id))
        if grantable(role) and role not in member.roles:
            try:
                await member.add_roles(role, reason="Eclipse role automation")
            except discord.HTTPException:
                log.exception("Could not grant role %s", role_id)

    async def card(self, kind, member):
        try:
            avatar = await member.display_avatar.replace(size=256, format="png").read()
        except discord.HTTPException:
            avatar = b""
        xp, rank = await self.db.rank(member.guild.id, member.id) if kind != "welcome" else (0, 0)
        data = await banner(kind, member.display_name, avatar, xp, rank, member.guild.name)
        return discord.File(data, filename="eclipse.gif")

    async def on_member_join(self, member):
        if member.bot:
            return
        await self.db.joined(member.guild.id)
        cfg = (await self.db.config(member.guild.id))[0].welcome
        if not cfg.enabled:
            return
        if cfg.role:
            await self.give(member, cfg.role)
        channel = member.guild.get_channel(int(cfg.channel or 0))
        if isinstance(channel, discord.TextChannel):
            await channel.send(
                welcome_text(cfg.message, member),
                file=await self.card("welcome", member),
                allowed_mentions=discord.AllowedMentions(
                    users=[member], roles=False, everyone=False
                ),
            )

    async def on_message(self, message):
        if (
            not message.guild
            or message.author.bot
            or message.webhook_id
            or message.is_system()
            or not isinstance(message.author, discord.Member)
        ):
            return
        guild = message.guild
        settings, _ = await self.db.config(guild.id)
        if (
            settings.music.enabled
            and isinstance(message.channel, discord.TextChannel)
            and (settings.music.channel or message.channel.name == "music")
            and str(message.channel.id) != settings.tickets.log
            and request_channel(guild, settings.music) == message.channel
        ):
            await self.music.request(message)
            return
        cfg = settings.levels
        if not cfg.enabled:
            return
        xp = await self.db.award(guild.id, message.author.id, cfg)
        if xp is None or level(xp) == level(xp - cfg.rate):
            return
        for reward in cfg.rewards:
            if reward.level <= level(xp):
                await self.give(message.author, reward.role)
        channel = guild.get_channel(int(cfg.channel or 0))
        if isinstance(channel, discord.TextChannel):
            await channel.send(
                f"{message.author.mention} reached **level {level(xp)}**!",
                file=await self.card("level", message.author),
            )

    def commands(self):
        @self.tree.command(name="dashboard", description="Open the Eclipse dashboard")
        async def dashboard(i: discord.Interaction):
            await i.response.send_message(f"{self.env.origin}/?guild={i.guild_id}", ephemeral=True)

        @self.tree.command(name="rank", description="Show an animated XP card")
        @app_commands.describe(member="Choose a member or leave blank for your own rank")
        @app_commands.checks.cooldown(1, 10.0, key=lambda i: i.user.id)
        async def rank(i: discord.Interaction, member: discord.Member | None = None):
            if not (await self.db.config(i.guild_id))[0].levels.enabled:
                await i.response.send_message("Levels are disabled here.", ephemeral=True)
                return
            await i.response.defer(thinking=True)
            await i.followup.send(file=await self.card("rank", member or i.user))

        @self.tree.command(name="leaderboard", description="See the top ten members by XP")
        async def leaderboard(i: discord.Interaction):
            if not (await self.db.config(i.guild_id))[0].levels.enabled:
                await i.response.send_message("Levels are disabled here.", ephemeral=True)
                return
            rows = await self.db.top(i.guild_id)
            lines = [
                f"**{n}.** <@{r['uid']}>  ·  Level {level(r['xp'])}  ·  {r['xp']:,} XP"
                for n, r in enumerate(rows, 1)
            ]
            await i.response.send_message(
                embed=discord.Embed(
                    title="☀  Solar leaderboard",
                    description="\n".join(lines) or "Send a message to begin earning XP.",
                    colour=0xFFB703,
                )
            )

        @self.tree.error
        async def failed(i: discord.Interaction, error):
            if isinstance(error, app_commands.CommandOnCooldown):
                text = f"Try again in {error.retry_after:.0f} seconds."
            else:
                log.error("Slash command failed", exc_info=error)
                text = "Couldn’t complete this command. Check Eclipse permissions or try again."
            if i.response.is_done():
                await i.followup.send(text, ephemeral=True)
            else:
                await i.response.send_message(text, ephemeral=True)
