"""Resolve one YouTube request at playback time. No files or playlists."""

import asyncio
import json
import os
import re
import shlex
import signal
import subprocess
import sys
from dataclasses import dataclass
from urllib.parse import parse_qs, urlsplit

import discord

HOSTS = {
    "youtube.com",
    "www.youtube.com",
    "music.youtube.com",
    "m.youtube.com",
    "youtu.be",
    "www.youtu.be",
}
ID = re.compile(r"[a-zA-Z0-9_-]{11}")
MAX_SECONDS = 3600


class MusicError(Exception):
    """An Arabic explanation safe to send to the request channel."""


def youtube_query(text):
    text = " ".join(text.strip().strip("<>").split())
    if not text or len(text) > 250:
        raise MusicError("اكتب اسم أغنية أو رابط فيديو واحد من يوتيوب، بحدّ أقصى 250 حرف.")
    if re.match(r"(?i)^(?:(?:www|music|m)\.)?(?:youtube\.com|youtu\.be)/", text):
        text = "https://" + text
    if not re.match(r"(?i)^https?://", text):
        if (
            "://" in text
            or text.startswith("//")
            or re.match(r"(?i)^(www\.|[^\s/]+\.[a-z]{2,}/)", text)
        ):
            raise MusicError("أقبل روابط يوتيوب فقط، أو اكتب اسم الأغنية.")
        return "ytsearch1:" + text
    try:
        url = urlsplit(text)
        if url.netloc.lower() not in HOSTS or any(c.isspace() for c in text):
            raise ValueError
        parts = url.path.strip("/").split("/")
        if url.hostname in {"youtu.be", "www.youtu.be"} and len(parts) == 1:
            video = parts[0]
        elif parts == ["watch"]:
            video = parse_qs(url.query).get("v", [""])[0]
        elif len(parts) == 2 and parts[0] in {"shorts", "live", "embed"}:
            video = parts[1]
        else:
            raise ValueError
        if not ID.fullmatch(video):
            raise ValueError
    except ValueError as exc:
        raise MusicError("الرابط غير صالح. أرسل رابط فيديو يوتيوب واحد أو اسم الأغنية.") from exc
    return "https://www.youtube.com/watch?v=" + video


@dataclass(frozen=True, repr=False)
class Track:
    title: str
    video_id: str
    stream: str
    duration: int
    agent: str

    @classmethod
    def parse(cls, data):
        stream = data.get("url") or ""
        url = urlsplit(stream)
        if (
            url.scheme != "https"
            or not url.netloc.lower().endswith(".googlevideo.com")
            or url.username is not None
            or not ID.fullmatch(data.get("id") or "")
            or data.get("protocol") != "https"
        ):
            raise MusicError("ما حصلت مسار صوت صالح من يوتيوب. جرّب رابط ثاني.")
        seconds = data.get("duration")
        if data.get("is_live") or not seconds or not 0 < seconds <= MAX_SECONDS:
            raise MusicError("اختار فيديو مسجّل مدته ساعة أو أقل.")
        ua = (data.get("http_headers") or {}).get("User-Agent", "")
        return cls(
            " ".join((data.get("title") or "YouTube").split())[:125],
            data["id"],
            stream,
            int(seconds),
            ua,
        )

    def source(self):
        import certifi
        from imageio_ffmpeg import get_ffmpeg_exe

        args = "-nostdin -protocol_whitelist https,tls,tcp -rw_timeout 15000000 -reconnect 1 -reconnect_streamed 1 -reconnect_delay_max 4"
        args += " -tls_verify 1 -ca_file " + shlex.quote(certifi.where())
        if self.agent and self.agent.isprintable():
            args += " -user_agent " + shlex.quote(self.agent)
        # Direct Opus output avoids requiring system libopus in a Python-only host.
        with open(os.devnull, "wb") as quiet:
            return discord.FFmpegOpusAudio(
                self.stream,
                executable=get_ffmpeg_exe(),
                bitrate=96,
                before_options=args,
                options=f"-vn -sn -dn -threads 1 -t {MAX_SECONDS}",
                stderr=quiet,
            )


async def resolve(query):
    from deno import find_deno_bin

    env = os.environ.copy()
    for key in ("DISCORD_TOKEN", "CLIENT_SECRET", "NGROK_AUTHTOKEN", "GITHUB_TOKEN", "GH_TOKEN"):
        env.pop(key, None)
    worker = await asyncio.create_subprocess_exec(
        sys.executable,
        "-m",
        "yt_dlp",
        "--ignore-config",
        "--no-cache-dir",
        "--no-playlist",
        "--no-warnings",
        "--quiet",
        "--no-progress",
        "--socket-timeout",
        "8",
        "--retries",
        "1",
        "--extractor-retries",
        "1",
        "--no-js-runtimes",
        "--js-runtimes",
        "deno:" + find_deno_bin(),
        "--format",
        "bestaudio[protocol=https]/best[protocol=https]",
        "--print",
        "%(.{id,title,url,duration,is_live,protocol,http_headers})j",
        "--",
        query,
        stdin=subprocess.DEVNULL,
        stdout=asyncio.subprocess.PIPE,
        stderr=asyncio.subprocess.PIPE,
        env=env,
        start_new_session=os.name == "posix",
    )
    try:
        async with asyncio.timeout(45):
            result, err = await worker.communicate()
    except TimeoutError as exc:
        raise MusicError("تأخر رد يوتيوب. جرّب مرة ثانية بعد شوي.") from exc
    finally:
        if worker.returncode is None:
            try:
                if os.name == "posix":
                    os.killpg(worker.pid, signal.SIGKILL)
                else:
                    worker.kill()
            except ProcessLookupError:
                pass
            await worker.communicate()
    if worker.returncode or not result.strip():
        if any(word in err.lower() for word in [b"sign in", b"403", b"429", b"not a bot"]):
            raise MusicError("يوتيوب رفض التشغيل من الاستضافة. جرّب فيديو متاح للكل أو انتظر شوي.")
        raise MusicError("ما گدرت أشغّل هالطلب. جرّب اسم أدق أو رابط فيديو متاح للكل.")
    return Track.parse(json.loads(result))
