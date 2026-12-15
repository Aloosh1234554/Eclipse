import asyncio
import io
import json
import shutil
import ssl
import subprocess
import threading
import wave
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from types import SimpleNamespace as Obj
from unittest.mock import AsyncMock, MagicMock

import certifi
import discord
import pytest

import music
import music_source
from bot import Eclipse
from music import MusicService, request_channel
from music_source import MusicError, Track, youtube_query
from settings import Music, Settings
from storage import Database


@pytest.mark.parametrize(
    "url",
    [
        "https://www.youtube.com/watch?v=aqz-KE-bpKQ&list=PLxyz",
        "<https://youtu.be/aqz-KE-bpKQ?t=30>",
        "https://music.youtube.com/watch?v=aqz-KE-bpKQ",
        "youtube.com/shorts/aqz-KE-bpKQ",
        "https://m.youtube.com/watch?v=aqz-KE-bpKQ",
    ],
)
def test_links(url):
    assert youtube_query(url) == "https://www.youtube.com/watch?v=aqz-KE-bpKQ"


@pytest.mark.parametrize(
    "url",
    [
        "https://example.com/song",
        "https://youtube.com.example.com/watch?v=aqz-KE-bpKQ",
        "https://youtube.com/playlist?list=PL123",
        "file:///song",
        "https://youtu.be/short",
        "",
        "a" * 251,
    ],
)
def test_reject(url):
    with pytest.raises(MusicError):
        youtube_query(url)


def test_query_and_streams():
    assert youtube_query("  أغنية    عربية ") == "ytsearch1:أغنية عربية"
    item = {
        "id": "aqz-KE-bpKQ",
        "duration": 161,
        "protocol": "https",
        "url": "https://r2.googlevideo.com/video",
        "title": "Demo",
    }
    assert Track.parse(item).title == "Demo"
    for bad in (
        {"duration": 3601},
        {"is_live": True},
        {"url": "http://local.test/song"},
        {"url": "https://googlevideo.com.example.org/"},
    ):
        with pytest.raises(MusicError):
            Track.parse({**item, **bad})


async def test_ytdlp_offline(tmp_path, monkeypatch):
    # Exercise the installed CLI and format selector without contacting YouTube.
    sample = tmp_path / "sample.info.json"
    sample.write_text(
        json.dumps(
            {
                "id": "aqz-KE-bpKQ",
                "title": "Sample song",
                "url": "https://r2.googlevideo.com/video",
                "duration": 160,
                "ext": "m4a",
                "extractor": "youtube",
                "extractor_key": "Youtube",
                "acodec": "aac",
                "vcodec": "none",
                "protocol": "https",
                "webpage_url": "https://www.youtube.com/watch?v=aqz-KE-bpKQ",
            }
        )
    )
    spawn = asyncio.create_subprocess_exec

    async def offline(*args, **kwargs):
        assert args[-2:] == ("--", "ytsearch1:أغنية")
        assert "DISCORD_TOKEN" not in kwargs["env"]
        assert "CLIENT_SECRET" not in kwargs["env"]
        return await spawn(*args[:-2], "--load-info-json", str(sample), **kwargs)

    monkeypatch.setenv("DISCORD_TOKEN", "local-test")
    monkeypatch.setenv("CLIENT_SECRET", "local-test")
    monkeypatch.setattr(asyncio, "create_subprocess_exec", offline)
    track = await music_source.resolve(youtube_query("أغنية"))
    assert (track.title, track.duration, track.video_id) == ("Sample song", 160, "aqz-KE-bpKQ")


async def test_youtube_refusal(monkeypatch):
    worker = Obj(
        communicate=AsyncMock(return_value=(b"", b"HTTP Error 403: Forbidden")),
        returncode=1,
    )
    monkeypatch.setattr(asyncio, "create_subprocess_exec", AsyncMock(return_value=worker))
    with pytest.raises(MusicError, match="يوتيوب رفض"):
        await music_source.resolve(youtube_query("Song"))


def fake_guild(gid):
    guild = Obj(id=gid, me=Obj(id=999), voice_client=None)
    chat = MagicMock(spec=discord.TextChannel)
    chat.id = 400 + gid
    chat.name = "music"
    chat.guild = guild
    chat.permissions_for.return_value = discord.Permissions.all()
    chat.send = AsyncMock(return_value=Obj(edit=AsyncMock()))
    guild.text_channels = [chat]
    guild.get_channel = lambda cid: chat if cid == chat.id else None
    room = MagicMock(spec=discord.VoiceChannel)
    room.permissions_for.return_value = discord.Permissions.all()
    voice = MagicMock()
    voice.channel = room
    voice.disconnect = AsyncMock()
    voice.is_connected.return_value = True
    voice.is_paused.return_value = False
    room.connect = AsyncMock(return_value=voice)

    def msg(uid=1, name="Song title"):
        member = MagicMock(spec=discord.Member)
        member.guild = guild
        member.bot = False
        member.id = uid
        member.voice = Obj(channel=room)
        return Obj(
            content=name,
            author=member,
            guild=guild,
            channel=chat,
            type=discord.MessageType.default,
            webhook_id=None,
            is_system=lambda: False,
        )

    return guild, room, voice, msg


def fake_track():
    return Obj(title="Music", video_id="aqz-KE-bpKQ", source=MagicMock(), duration=100)


async def until(cond):
    async with asyncio.timeout(3):
        while not cond():
            await asyncio.sleep(0.005)


async def test_queue_controls_and_isolation(monkeypatch):
    service = MusicService()
    resolver = AsyncMock(return_value=fake_track())
    monkeypatch.setattr(music, "resolve", resolver)
    g, _room, vc, msg = fake_guild(1)
    g2, room2, vc2, msg2 = fake_guild(2)
    try:
        await service.request(msg())
        await until(lambda: vc.play.called)
        await service.request(msg(2, "https://youtu.be/aqz-KE-bpKQ"))
        await service.request(msg2())
        await until(lambda: vc2.play.called)
        s = service.sessions[g.id]
        assert len(s.pending) == 1
        i = Obj(user=msg().author, response=AsyncMock())
        controls = s.buttons
        assert await controls.interaction_check(i)
        i.user.voice.channel = room2
        assert not await controls.interaction_check(i)
        await controls.pause.callback(i)
        vc.pause.assert_called_once()
        vc.is_paused.return_value = True
        await controls.pause.callback(i)
        vc.resume.assert_called_once()
        await controls.skip.callback(i)
        vc.stop.assert_called()
        await asyncio.to_thread(vc.play.call_args.kwargs["after"], None)
        await until(lambda: vc.play.call_count == 2)
        assert resolver.call_args.args[0].endswith("watch?v=aqz-KE-bpKQ")
        assert not await controls.interaction_check(i)
        await service.stop(g.id)
        assert g.id not in service.sessions and g2.id in service.sessions
        vc.disconnect.assert_awaited_once()
        await service.voice_changed(msg2().author, Obj(channel=room2), Obj(channel=None))
        vc2.disconnect.assert_awaited_once()
    finally:
        await service.close()


async def test_failures_and_idle(monkeypatch):
    service = MusicService()
    _guild, _room, vc, msg = fake_guild(42)
    resolver = AsyncMock(side_effect=[MusicError("unavailable"), fake_track()])
    monkeypatch.setattr(music, "resolve", resolver)
    monkeypatch.setattr(music, "IDLE_SECONDS", 0.015)
    await service.request(msg())
    await service.request(msg(2))
    await until(lambda: vc.play.called)
    assert resolver.await_count == 2
    vc.play.call_args.kwargs["after"](None)
    await until(lambda: not service.sessions)
    vc.disconnect.assert_awaited_once()


async def test_routing_and_permissions(tmp_path, monkeypatch):
    guild, room, _vc, msg = fake_guild(1)
    req = msg()
    assert request_channel(guild, Music()) == req.channel
    guild.text_channels.append(Obj(name="music"))
    assert request_channel(guild, Music()) is None
    guild.text_channels.pop()
    s = MusicService()
    req.author.voice = None
    await s.request(req)
    room.permissions_for.return_value = discord.Permissions.none()
    await s.request(msg())
    assert not s.sessions
    async with Database(tmp_path / "test.db") as db:
        bot = Eclipse(None, db)
        assert bot.intents.voice_states
        monkeypatch.setattr(bot.music, "request", AsyncMock())
        cfg = Settings.model_validate_json('{"levels":{"enabled":true}}')
        await db.save(guild.id, cfg, 0)
        await bot.on_message(msg())
        bot.music.request.assert_awaited_once()
        assert await db.rank(guild.id, 1) == (0, 0)
        await db.save(guild.id, cfg.model_copy(update={"music": Music(enabled=False)}), 1)
        await bot.on_message(msg())
        assert await db.rank(guild.id, 1) == (15, 1)


@pytest.mark.skipif(not shutil.which("openssl"), reason="Local TLS test requires OpenSSL")
def test_real_ffmpeg_opus_over_https(tmp_path, monkeypatch):
    cert = tmp_path / "cert.pem"
    key = tmp_path / "key.pem"
    subprocess.run(
        [
            "openssl",
            "req",
            "-x509",
            "-newkey",
            "rsa:2048",
            "-nodes",
            "-days",
            "1",
            "-subj",
            "/CN=localhost",
            "-addext",
            "subjectAltName=DNS:localhost",
            "-keyout",
            str(key),
            "-out",
            str(cert),
        ],
        check=True,
        capture_output=True,
    )
    monkeypatch.setattr(certifi, "where", lambda: str(cert))
    buf = io.BytesIO()
    with wave.open(buf, "wb") as fh:
        fh.setnchannels(1)
        fh.setsampwidth(2)
        fh.setframerate(48000)
        fh.writeframes(b"\x00\x10\x00\xf0" * 24000)

    class Clip(BaseHTTPRequestHandler):
        def do_GET(self):
            self.send_response(200)
            self.send_header("Content-Type", "audio/wav")
            self.send_header("Content-Length", str(len(buf.getvalue())))
            self.end_headers()
            self.wfile.write(buf.getvalue())

    with ThreadingHTTPServer(("127.0.0.1", 0), Clip) as server:
        ctx = ssl.SSLContext(ssl.PROTOCOL_TLS_SERVER)
        ctx.load_cert_chain(cert, key)
        server.socket = ctx.wrap_socket(server.socket, server_side=True)
        thread = threading.Thread(target=server.serve_forever, daemon=True)
        thread.start()
        source = Track(
            "Audio", "aqz-KE-bpKQ", f"https://localhost:{server.server_port}/audio.wav", 1, "test"
        ).source()
        try:
            packets = list(iter(source.read, b""))
            assert source.is_opus() and 48 <= len(packets) <= 55
        finally:
            source.cleanup()
            server.shutdown()
            thread.join(2)
