"""One voice session and FIFO per guild. All state mutations run on the bot loop."""

import asyncio
import logging
import time
from contextlib import suppress
from dataclasses import dataclass

import discord

from music_source import MusicError, resolve, youtube_query

log = logging.getLogger(__name__)
IDLE_SECONDS = 75
MAX_QUEUE = 20


def voice_of(member):
    return getattr(getattr(member, "voice", None), "channel", None)


def request_channel(guild, config):
    if config.channel:
        return guild.get_channel(int(config.channel))
    matches = [ch for ch in guild.text_channels if ch.name == "music"]
    return matches[0] if len(matches) == 1 else None


def can_request(channel):
    if not isinstance(channel, discord.TextChannel):
        return False
    perms = channel.permissions_for(channel.guild.me)
    return perms.view_channel and perms.send_messages and perms.embed_links


async def say(channel, text):
    with suppress(discord.HTTPException):
        await channel.send(text, allowed_mentions=discord.AllowedMentions.none())


@dataclass
class Request:
    query: str
    member: discord.Member


class PlayerButtons(discord.ui.View):
    def __init__(self, session):
        super().__init__(timeout=None)
        self.session = session

    async def interaction_check(self, i):
        s = self.session
        if s.buttons is not self or s.closing or not s.voice or not s.voice.is_connected():
            await i.response.send_message("انتهى تشغيل هالأغنية.", ephemeral=True)
            return False
        if voice_of(i.user) != s.room:
            await i.response.send_message(
                "ادخل نفس الروم الصوتي حتى تتحكم بالتشغيل.", ephemeral=True
            )
            return False
        return True

    @discord.ui.button(label="إيقاف مؤقت", emoji="⏸️", style=discord.ButtonStyle.secondary)
    async def pause(self, i, button):
        voice = self.session.voice
        if voice.is_paused():
            voice.resume()
            button.label = "إيقاف مؤقت"
            button.emoji = "⏸️"
        else:
            voice.pause()
            button.label = "استئناف"
            button.emoji = "▶️"
        await i.response.edit_message(view=self)

    @discord.ui.button(label="تخطي", emoji="⏭️", style=discord.ButtonStyle.primary)
    async def skip(self, i, button):
        self.session.voice.stop()
        await i.response.send_message("تم التخطي.", ephemeral=True)

    @discord.ui.button(label="الطابور", emoji="🎶")
    async def queue(self, i, button):
        lines = [
            f"{n}. {discord.utils.escape_markdown(req.query.removeprefix('ytsearch1:')[:65])}"
            for n, req in enumerate(self.session.pending, 1)
        ]
        await i.response.send_message(
            "\n".join(lines)[:1950] or "ماكو أغاني بالانتظار.",
            ephemeral=True,
            allowed_mentions=discord.AllowedMentions.none(),
        )

    @discord.ui.button(label="إنهاء", emoji="⏹️", style=discord.ButtonStyle.danger)
    async def stop_playing(self, i, button):
        await i.response.defer(ephemeral=True, thinking=True)
        await self.session.close()
        await i.followup.send("وقف التشغيل وانمسح الطابور.", ephemeral=True)


class Session:
    def __init__(self, service, channel, room):
        self.service = service
        self.channel = channel
        self.guild = channel.guild
        self.room = room
        self.voice = None
        self.buttons = None
        self.closing = False
        self.pending = []
        self.ready = asyncio.Event()
        self.active = False
        self.cooldowns = {}
        self.task = asyncio.create_task(self.run())

    async def close(self):
        if not self.closing:
            self.closing = True
            self.task.cancel()
        with suppress(asyncio.CancelledError):
            await self.task
        self.release()

    def release(self):
        if self.service.sessions.get(self.guild.id) is self:
            self.service.sessions.pop(self.guild.id, None)

    async def run(self):
        try:
            while not self.closing:
                if not self.pending:
                    self.ready.clear()
                    try:
                        await asyncio.wait_for(self.ready.wait(), IDLE_SECONDS)
                    except TimeoutError:
                        if not self.pending:
                            break
                if self.closing or not self.pending:
                    break
                request = self.pending.pop(0)
                self.active = True
                try:
                    await self.play(request)
                except MusicError as exc:
                    await say(self.channel, str(exc))
                except (
                    discord.DiscordException,
                    TimeoutError,
                    OSError,
                    RuntimeError,
                    ValueError,
                    TypeError,
                    ImportError,
                    AttributeError,
                ) as exc:
                    # Do not log signed stream URLs or credentials.
                    log.warning(
                        "Playback error in guild %s (%s)", self.guild.id, type(exc).__name__
                    )
                    await say(
                        self.channel,
                        "تعذّر تشغيل الصوت. تأكد من صلاحيات الروم واتصال الاستضافة بديسكورد ويوتيوب.",
                    )
                finally:
                    self.active = False
                if not self.voice and not self.pending:
                    break
        finally:
            self.closing = True
            self.pending.clear()
            try:
                voice = self.voice or self.guild.voice_client
                if voice:
                    with suppress(discord.DiscordException, TimeoutError, OSError):
                        async with asyncio.timeout(12):
                            await voice.disconnect(force=True)
            finally:
                self.release()

    async def play(self, req):
        if voice_of(req.member) != self.room:
            return
        async with self.service.lookups:
            track = await resolve(req.query)
        if voice_of(req.member) != self.room or self.closing:
            return
        if not self.voice:
            if self.guild.voice_client:
                raise MusicError("البوت مشغول بروم ثاني.")
            self.voice = await self.room.connect(timeout=20, reconnect=True, self_deaf=True)
        if not self.voice.is_connected() or self.voice.channel != self.room:
            raise MusicError("انقطع اتصال الروم الصوتي.")
        if voice_of(req.member) != self.room:
            return
        loop = asyncio.get_running_loop()
        finished = loop.create_future()

        def done(error):
            if not finished.done():
                finished.set_result(error)

        def after(error):
            loop.call_soon_threadsafe(done, error)

        source = track.source()
        try:
            self.voice.play(source, after=after)
        except BaseException:
            source.cleanup()
            raise
        self.buttons = PlayerButtons(self)
        post = None
        try:
            mins, secs = divmod(track.duration, 60)
            embed = discord.Embed(
                title=discord.utils.escape_markdown(track.title)[:250],
                url="https://www.youtube.com/watch?v=" + track.video_id,
                description=f"طلب {req.member.mention}  •  {mins}:{secs:02d}",
                colour=0xFFB703,
            )
            embed.set_author(name="ECLIPSE  •  شغّال هسه")
            embed.set_thumbnail(url=f"https://i.ytimg.com/vi/{track.video_id}/mqdefault.jpg")
            post = await self.channel.send(
                embed=embed, view=self.buttons, allowed_mentions=discord.AllowedMentions.none()
            )
            async with asyncio.timeout(track.duration + 900):
                error = await finished
            if error:
                raise MusicError("توقف البث من يوتيوب. جرّب رابط ثاني.")
        finally:
            self.voice.stop()
            self.buttons.stop()
            self.buttons = None
            if post:
                with suppress(discord.HTTPException, TimeoutError):
                    async with asyncio.timeout(5):
                        embed.set_author(name="ECLIPSE  •  انتهى التشغيل")
                        await post.edit(embed=embed, view=None)


class MusicService:
    def __init__(self):
        self.sessions = {}
        # Keep peak extractor/JS memory limited on small hosts.
        self.lookups = asyncio.Semaphore(1)

    async def request(self, message):
        text = message.content.strip()
        if not text or message.type not in (discord.MessageType.default, discord.MessageType.reply):
            return
        room = voice_of(message.author)
        if not isinstance(room, discord.VoiceChannel):
            await say(
                message.channel, "ادخل روم صوتي أول، وبعدين اكتب اسم الأغنية أو رابط يوتيوب هنا."
            )
            return
        p = room.permissions_for(message.guild.me)
        if not (p.view_channel and p.connect and p.speak):
            await say(message.channel, "أحتاج View Channel وConnect وSpeak بهالروم.")
            return
        if not can_request(message.channel):
            await say(message.channel, "أحتاج صلاحية Embed Links بقناة الأغاني.")
            return
        try:
            query = youtube_query(text)
        except MusicError as exc:
            await say(message.channel, str(exc))
            return
        gid = message.guild.id
        session = self.sessions.get(gid)
        if session and (
            session.room != room or session.closing or session.channel != message.channel
        ):
            await say(message.channel, "البوت مشغول. ادخل نفس الروم الصوتي أو انتظر انتهاء الجلسة.")
            return
        if not session:
            session = self.sessions[gid] = Session(self, message.channel, room)
        now = time.monotonic()
        session.cooldowns = {uid: until for uid, until in session.cooldowns.items() if until > now}
        if message.author.id in session.cooldowns:
            await say(message.channel, "انتظر 5 ثواني بين الطلبات.")
            return
        if len(session.pending) >= MAX_QUEUE:
            await say(message.channel, "طابور الأغاني ممتلئ. جرّب بعدين.")
            return
        session.cooldowns[message.author.id] = now + 5
        position = len(session.pending) + int(session.active)
        session.pending.append(Request(query, message.author))
        session.ready.set()
        if position:
            await say(message.channel, f"انضاف طلبك للطابور 🎶 رقم {position} بالانتظار.")
        else:
            await say(message.channel, "🔎 دا أبحث عن الأغنية…")

    async def stop(self, gid):
        if session := self.sessions.get(gid):
            await session.close()

    async def close(self):
        await asyncio.gather(
            *(s.close() for s in list(self.sessions.values())), return_exceptions=True
        )

    async def voice_changed(self, member, before, after):
        session = self.sessions.get(member.guild.id)
        if not session or session.closing:
            return
        if (
            member.id == member.guild.me.id
            and before.channel == session.room
            and after.channel != session.room
        ) or (
            not member.bot
            and before.channel == session.room
            and after.channel != session.room
            and not any(not m.bot for m in session.room.members)
        ):
            await session.close()
