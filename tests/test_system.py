import asyncio
import io
from datetime import UTC, datetime
from types import SimpleNamespace as Obj
from unittest.mock import AsyncMock, MagicMock
from urllib.parse import parse_qs, urlsplit

import discord
import httpx
import pytest
from PIL import Image

from bot import Eclipse, welcome_text
from settings import Environment, Levels, Settings
from storage import Conflict, Database, level
from tickets import Controls, Panel, TicketService, transcript
from utils.gif_engine import banner
from web import create_app


async def test_db_reopen_concurrency_and_isolation(tmp_path):
    path = tmp_path / "nested" / "db"
    async with Database(path) as db:
        cfg = Settings(levels=Levels(enabled=True, rate=50, cooldown=30))
        assert await db.save(1, cfg, 0) == 1
        with pytest.raises(Conflict):
            await db.save(1, cfg, 0)
        awards = await asyncio.gather(*(db.award(1, 55, cfg.levels, 100) for _ in range(10)))
        assert awards.count(50) == 1
        assert (await db.rank(2, 55)) == (0, 0)
        await db.record_ticket(20, 1, 55, "VIP")
        await db.joined(1)
    async with Database(path) as db:
        loaded, rev = await db.config(1)
        assert (loaded, rev) == (cfg, 1)
        assert await db.award(1, 55, cfg.levels, 129) is None
        assert level(await db.award(1, 55, cfg.levels, 130)) == 1
        await db.award(1, 21, cfg.levels, 130)
        await db.award(1, 21, cfg.levels, 160)
        assert await db.rank(1, 55) == (100, 2)
        assert (await db.top(1))[0]["uid"] == 21
        stats = await db.stats(1)
        assert stats["open"] == stats["joins"][-1] == stats["tickets"][-1] == 1
        assert stats["xp"][-1] == 200
        assert (await db.ticket(1, 20))["owner"] == 55


@pytest.mark.parametrize("kind", ["panel", "level", "rank", "welcome"])
async def test_banners(kind):
    pic = io.BytesIO()
    Image.effect_noise((256, 256), 100).convert("RGB").save(pic, "PNG")
    buf = await banner(kind, "مرحبا Nova" * 5, pic.getvalue(), 1150, 3, "Solar")
    assert 0 < len(buf.getvalue()) < 4_000_000
    with Image.open(buf) as gif:
        assert gif.format == "GIF" and gif.n_frames == 32 and gif.size == (720, 240)
        gif.seek(25)
        gif.load()


def test_welcome_tokens():
    member = Obj(mention="<@31>", guild=Obj(name="test {user}", member_count=12))
    assert (
        welcome_text("{user} {server} #{count} {other}", member) == "<@31> test {user} #12 {other}"
    )


async def test_commands_and_persistent_controls():
    bot = Eclipse(None, None)
    assert {c.name for c in bot.tree.get_commands()} == {"rank", "leaderboard", "dashboard"}
    views = [Controls(bot.tickets), Panel(bot.tickets)]
    assert all(view.is_persistent() and view.timeout is None for view in views)
    assert len({item.custom_id for view in views for item in view.children}) == 6
    bot.tickets.register()
    assert len(bot.persistent_views) == 2


async def test_transcript_escaped_and_split():
    async def history(**kwargs):
        for i in range(10):
            yield Obj(
                id=i,
                content="<script>bad()</script>" + "a" * 200,
                attachments=[Obj(url="https://cdn.discordapp.com/files?a=1&b=2", filename="<img>")],
                embeds=[],
                created_at=datetime.now(UTC),
                author=Obj(id=1),
            )

    row = {"category": "VIP", "owner": 1, "agent": None}
    parts = [p.read() async for p in transcript(Obj(name="support", history=history), row, 1500)]
    assert len(parts) > 1 and all(p.endswith(b"</html>") and len(p) <= 1500 for p in parts)
    assert b"".join(parts).count(b"&lt;script&gt;") == 10
    assert b"<img>" not in b"".join(parts)


def guild_fixture():
    actor = Obj(
        id=12,
        mention="<@12>",
        guild_permissions=discord.Permissions(manage_guild=True, manage_roles=True),
    )
    guild = Obj(
        id=42,
        name="Guild",
        icon=None,
        owner_id=12,
        unavailable=False,
        member_count=3,
        me=MagicMock(guild_permissions=discord.Permissions.all()),
        default_role=object(),
        get_member=lambda uid: actor,
        fetch_member=AsyncMock(return_value=actor),
        roles=[],
        channels=[],
        text_channels=[],
    )
    for cid in (24, 25):
        channel = MagicMock(spec=discord.TextChannel)
        channel.id = cid
        channel.guild = guild
        channel.name = "test"
        channel.permissions_for.side_effect = lambda member, private=cid == 25: (
            discord.Permissions.none()
            if member is guild.default_role and private
            else discord.Permissions.all()
        )
        guild.text_channels.append(channel)
    guild.get_channel = lambda cid: next((c for c in guild.text_channels if c.id == cid), None)
    guild.get_role = lambda rid: Obj(is_default=lambda: False, managed=False) if rid == 19 else None
    return guild, actor


async def test_oauth_and_guild_routes(tmp_path):
    env = Environment(
        "token",
        "1",
        "secret",
        "https://app.example.org/auth/callback",
        str(tmp_path / "test.sqlite"),
    )
    guild, actor = guild_fixture()
    bot = Obj(
        is_ready=lambda: True,
        get_guild=lambda gid: guild if gid == 42 else None,
        latency=0.1,
        music=Obj(stop=AsyncMock()),
        tickets=Obj(deploy=AsyncMock(return_value="https://discord.com/channels/42/24/91")),
    )

    def oauth(req):
        result = {
            "/api/v10/oauth2/token": {"access_token": "short-lived"},
            "/api/v10/users/@me": {"id": "12", "username": "kai"},
            "/api/v10/users/@me/guilds": [
                {"id": "42", "permissions": "32"},
                {"id": "43", "permissions": "0"},
            ],
        }
        return httpx.Response(200, json=result[req.url.path])

    async with (
        Database(env.db_path) as db,
        httpx.AsyncClient(transport=httpx.MockTransport(oauth)) as http,
    ):
        app = create_app(bot, env, db, http)
        async with httpx.AsyncClient(
            transport=httpx.ASGITransport(app=app), base_url=env.origin
        ) as client:
            path = "/api/guilds/42"
            assert (await client.get("/health")).status_code == 200
            assert (await client.get(path)).status_code == 401
            url = (await client.get("/auth/login?guild=42")).headers["location"]
            params = parse_qs(urlsplit(url).query)
            assert params["redirect_uri"] == [env.redirect]
            assert (
                "error" in (await client.get("/auth/callback?state=bad&code=q")).headers["location"]
            )
            response = await client.get(
                "/auth/callback", params={"state": params["state"][0], "code": "q"}
            )
            assert response.headers["location"] == "/?guild=42"
            assert (
                "HttpOnly" in response.headers["set-cookie"]
                and "Secure" in response.headers["set-cookie"]
            )
            me = (await client.get("/api/me")).json()
            assert me["user"] == "kai" and len(me["guilds"]) == 1
            assert (await client.get(path)).json()["members"] == 3
            assert (await client.get("/api/guilds/43")).status_code == 403
            patch = {"revision": 0, "values": {"enabled": True, "rate": 30}}
            assert (await client.patch(path + "/levels", json=patch)).status_code == 403
            client.headers["origin"] = env.origin
            assert (await client.patch(path + "/levels", json=patch)).status_code == 403
            client.headers["x-csrf-token"] = me["csrf"]
            assert (await client.patch(path + "/levels", json=patch)).json()["revision"] == 1
            assert (await client.patch(path + "/levels", json=patch)).status_code == 409
            bad = {"revision": 1, "values": {"cooldown": 0}}
            assert (await client.patch(path + "/levels", json=bad)).status_code == 422
            ticket = {
                "revision": 1,
                "values": {"support": "19", "panel": "24", "log": "24", "enabled": True},
            }
            assert (await client.patch(path + "/tickets", json=ticket)).status_code == 422
            ticket["values"]["log"] = "25"
            assert (await client.patch(path + "/tickets", json=ticket)).status_code == 200
            assert (await client.post(path + "/panel?revision=2")).status_code == 200
            assert (await client.post(path + "/panel?revision=2")).status_code == 429
            settings = {"revision": 2, "values": {"channel": "25", "enabled": True}}
            assert (await client.patch(path + "/music", json=settings)).status_code == 422
            settings["values"]["channel"] = "24"
            updated = await client.patch(path + "/music", json=settings)
            assert updated.status_code == 200
            assert updated.json()["config"]["music"] == settings["values"]
            bot.music.stop.assert_awaited_once_with(42)
            actor.guild_permissions = discord.Permissions.none()
            assert (await client.patch(path + "/music", json=settings)).status_code == 403
            assert (await client.get(path)).status_code == 403
            assert (await client.patch(path + "/levels", json=patch)).status_code == 403
            assert (await client.post("/api/logout")).status_code == 200
            assert (await client.get(path)).status_code == 401
            bot.is_ready = lambda: False
            assert (await client.get("/health")).status_code == 503


async def test_ticket_lifecycle_and_failed_archive(tmp_path):
    guild, actor = guild_fixture()
    actor.roles = []
    channel = MagicMock(spec=discord.TextChannel)
    channel.id = 91
    channel.guild = guild
    channel.name = "ticket-15"
    channel.permissions_for.return_value = discord.Permissions.all()

    async def empty(**kwargs):
        for item in []:
            yield item

    channel.history = empty
    channel.send = AsyncMock()
    channel.delete = AsyncMock()
    guild.create_text_channel = AsyncMock(return_value=channel)
    guild.get_channel(25).send = AsyncMock(side_effect=RuntimeError("upload failed"))
    member = MagicMock(spec=discord.Member)
    member.id = 15
    member.roles = []
    member.guild_permissions = discord.Permissions.none()
    i = Obj(
        user=member,
        channel=channel,
        channel_id=24,
        guild=guild,
        guild_id=42,
        response=AsyncMock(),
        followup=AsyncMock(),
    )
    async with Database(tmp_path / "tickets") as db:
        service = TicketService(Obj(db=db))
        cfg = Settings()
        cfg.tickets.enabled = True
        cfg.tickets.support = "19"
        cfg.tickets.log = "25"
        cfg.tickets.panel = "24"
        await db.save(42, cfg, 0)
        guild.get_role = lambda rid: MagicMock(managed=False, is_default=lambda: False)
        await service.open(i, "VIP")
        assert (await db.ticket(42, 91))["owner"] == 15
        with pytest.raises(ValueError):
            await service.action(i, "claim")
        i.user = actor
        await service.action(i, "claim")
        assert (await db.ticket(42, 91))["agent"] == 12
        with pytest.raises(RuntimeError):
            await service.action(i, "close")
        channel.delete.assert_not_called()
        assert await db.ticket(42, 91)
        guild.get_channel(25).send = AsyncMock()
        await service.action(i, "close")
        channel.delete.assert_awaited_once()
        assert not await db.ticket(42, 91)


async def test_discord_events_and_safe_roles(tmp_path):
    guild, _ = guild_fixture()
    channel = guild.text_channels[0]
    channel.send = AsyncMock()
    role = MagicMock(spec=discord.Role)
    role.is_assignable.return_value = True
    role.is_default.return_value = False
    role.managed = False
    role.permissions = discord.Permissions.none()
    guild.get_role = lambda rid: role
    member = MagicMock(spec=discord.Member)
    member.id = 77
    member.mention = "<@77>"
    member.display_name = "Luna"
    member.bot = False
    member.guild = guild
    member.roles = []
    member.add_roles = AsyncMock()
    member.display_avatar.replace.return_value.read = AsyncMock(return_value=b"")
    message = Obj(
        guild=guild, channel=channel, author=member, is_system=lambda: False, webhook_id=None
    )
    async with Database(tmp_path / "events") as db:
        bot = Eclipse(None, db)
        cfg = Settings(
            welcome={"enabled": True, "channel": "24", "role": "19"},
            levels={
                "enabled": True,
                "channel": "24",
                "rate": 100,
                "rewards": [{"level": 1, "role": "19"}],
            },
        )
        await db.save(42, cfg, 0)
        await bot.on_member_join(member)
        assert "Welcome to Guild, <@77>" in channel.send.await_args.args[0]
        member.add_roles.assert_awaited_once()
        await bot.on_message(message)
        assert "level 1" in channel.send.await_args.args[0]
        assert member.add_roles.await_count == 2
        await bot.on_message(message)
        assert await db.rank(42, 77) == (100, 1)
        role.permissions = discord.Permissions(administrator=True)
        await bot.give(member, "19")
        assert member.add_roles.await_count == 2
