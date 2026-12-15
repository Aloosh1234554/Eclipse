import asyncio
import logging
import secrets
import sqlite3
import time
from collections import OrderedDict
from urllib.parse import urlencode

import discord
import httpx
from fastapi import FastAPI, HTTPException, Request
from fastapi.responses import FileResponse, JSONResponse, RedirectResponse
from fastapi.staticfiles import StaticFiles
from pydantic import Field, ValidationError

from music import can_request
from permissions import can_post, grantable, manager, private_log
from settings import ROOT, Levels, Model, Music, Tickets, Welcome
from storage import Conflict, level

API = "https://discord.com/api/v10"
log = logging.getLogger(__name__)
MODULES = {"welcome": Welcome, "tickets": Tickets, "levels": Levels, "music": Music}


class Change(Model):
    revision: int = Field(ge=0)
    values: dict


class ExpiringStore:
    def __init__(self, ttl):
        self.items = OrderedDict()
        self.ttl = ttl

    def add(self, value):
        now = time.monotonic()
        while self.items and (len(self.items) >= 4096 or next(iter(self.items.values()))[0] <= now):
            self.items.popitem(last=False)
        key = secrets.token_urlsafe(32)
        self.items[key] = (now + self.ttl, value)
        return key

    def get(self, key, *, consume=False):
        record = self.items.pop(key, None) if consume else self.items.get(key)
        if record and record[0] > time.monotonic():
            return record[1]
        return None


def session(request):
    data = request.app.state.sessions.get(request.cookies.get("eclipse"))
    if not data:
        raise HTTPException(401, "Please sign in again.")
    if request.method != "GET" and not secrets.compare_digest(
        request.headers.get("x-csrf-token", "").encode(), data["csrf"].encode()
    ):
        raise HTTPException(403, "Invalid session token. Refresh this page.")
    return data


async def access(request, gid, bot):
    data = session(request)
    if not bot.is_ready():
        raise HTTPException(503, "Discord is reconnecting. Please retry shortly.")
    guild = bot.get_guild(gid) if gid in data["guilds"] else None
    if not guild:
        raise HTTPException(403, "Server access denied.")
    if guild.unavailable:
        raise HTTPException(503, "Server temporarily unavailable.")
    actor = guild.get_member(data["id"])
    if request.method != "GET" or not actor:
        try:
            actor = await guild.fetch_member(data["id"])
        except discord.NotFound:
            actor = None
    if not manager(actor):
        raise HTTPException(403, "You need Manage Server or Administrator.")
    return guild, actor


def options(guild, actor):
    channels = [
        c for c in guild.text_channels if c.permissions_for(actor).view_channel and can_post(c)
    ]
    return {
        "musicChannels": [
            {"id": str(c.id), "name": "# " + c.name}
            for c in guild.text_channels
            if c.permissions_for(actor).view_channel and can_request(c)
        ],
        "channels": [
            {"id": str(c.id), "name": "# " + c.name, "private": private_log(c)} for c in channels
        ],
        "roles": [
            {"id": str(r.id), "name": r.name, "assignable": grantable(r, actor)}
            for r in reversed(guild.roles)
            if not r.is_default() and not r.managed
        ],
    }


def validate(guild, actor, config, module, previous=None):
    values = getattr(config, module)

    def check_channel(cid, required=False):
        if not cid and not required:
            return
        c = guild.get_channel(int(cid or 0))
        if not can_post(c) or not c.permissions_for(actor).view_channel:
            raise HTTPException(
                422,
                "Choose a channel you can see where Eclipse can send messages and attach files.",
            )
        return c

    def check_role(rid):
        if rid and (
            not guild.me.guild_permissions.manage_roles
            or not grantable(guild.get_role(int(rid)), actor)
        ):
            raise HTTPException(
                422,
                "Choose a non-moderator role below both you and Eclipse. Both need Manage Roles.",
            )

    if (
        not values.enabled
        and previous
        and values == getattr(previous, module).model_copy(update={"enabled": False})
    ):
        return
    if module == "music":
        if values.channel:
            c = guild.get_channel(int(values.channel))
            if not can_request(c) or not c.permissions_for(actor).view_channel:
                raise HTTPException(
                    422,
                    "Choose a text channel you can see where Eclipse can send messages and embed links.",
                )
            if values.channel == config.tickets.log:
                raise HTTPException(422, "Pick a music channel separate from the ticket log.")
    elif module == "tickets":
        if values.log and values.log == config.music.channel:
            raise HTTPException(422, "Keep music and private ticket logs separate.")
        check_channel(values.panel, values.enabled)
        dest = check_channel(values.log, values.enabled)
        if dest and (not private_log(dest) or values.log == values.panel):
            raise HTTPException(422, "Choose a separate log channel hidden from @everyone.")
        support = guild.get_role(int(values.support or 0))
        if (values.enabled or values.support) and (
            not support or support.is_default() or support.managed
        ):
            raise HTTPException(422, "Select a support role.")
        p = guild.me.guild_permissions
        if values.enabled and not (
            p.manage_channels
            and p.manage_roles
            and p.read_message_history
            and p.view_channel
            and p.send_messages
            and p.attach_files
        ):
            raise HTTPException(
                422,
                "Eclipse needs Manage Channels, Manage Roles, View Channel, Send Messages, Attach Files and Read Message History.",
            )
    else:
        check_channel(values.channel, values.enabled and module == "welcome")
        if module == "welcome":
            check_role(values.role)
        else:
            for reward in values.rewards:
                check_role(reward.role)
    if config.tickets.support and config.tickets.support in [
        config.welcome.role,
        *(r.role for r in config.levels.rewards),
    ]:
        raise HTTPException(422, "A support role cannot be an automatic role or level reward.")


async def identify(http, env, code):
    response = await http.post(
        API + "/oauth2/token",
        data={
            "client_id": env.client_id,
            "client_secret": env.secret,
            "grant_type": "authorization_code",
            "code": code,
            "redirect_uri": env.redirect,
        },
    )
    response.raise_for_status()
    headers = {"Authorization": "Bearer " + response.json()["access_token"]}
    user = (await http.get(API + "/users/@me", headers=headers)).raise_for_status().json()
    guilds = []
    after = 0
    while True:
        page = (
            (
                await http.get(
                    API + "/users/@me/guilds",
                    params={"limit": 200, "after": after},
                    headers=headers,
                )
            )
            .raise_for_status()
            .json()
        )
        guilds.extend(int(g["id"]) for g in page if g.get("owner") or int(g["permissions"]) & 0x28)
        if len(page) < 200:
            break
        after = max(int(g["id"]) for g in page)
    avatar = (
        f"https://cdn.discordapp.com/avatars/{user['id']}/{user['avatar']}.png?size=64"
        if user.get("avatar")
        else None
    )
    return {
        "id": int(user["id"]),
        "name": user.get("global_name") or user["username"],
        "avatar": avatar,
        "guilds": guilds,
        "csrf": secrets.token_urlsafe(32),
    }


def create_app(bot, env, db, http):
    app = FastAPI(openapi_url=None, docs_url=None, redoc_url=None)
    app.mount("/static", StaticFiles(directory=ROOT / "static"), name="static")
    sessions = app.state.sessions = ExpiringStore(8 * 3600)
    states = ExpiringStore(600)
    cookie = {"httponly": True, "secure": env.origin.startswith("https:"), "samesite": "lax"}
    locks = [asyncio.Lock() for _ in range(64)]
    deployed = {}

    @app.middleware("http")
    async def headers(request, call_next):
        if request.method not in ("GET", "HEAD") and request.headers.get("origin") != env.origin:
            return JSONResponse({"detail": "Unexpected request origin."}, 403)
        response = await call_next(request)
        response.headers["Content-Security-Policy"] = (
            "default-src 'self'; img-src 'self' https://cdn.discordapp.com data:; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'"
        )
        response.headers["Referrer-Policy"] = "no-referrer"
        response.headers["X-Content-Type-Options"] = "nosniff"
        if not request.url.path.startswith("/static/"):
            response.headers["Cache-Control"] = "no-store"
        return response

    @app.exception_handler(discord.HTTPException)
    async def discord_error(request, exc):
        log.warning("Discord API error %s on %s", exc.status, request.url.path)
        return JSONResponse(
            {"detail": "Discord rejected the action. Check bot permissions and try again."}, 502
        )

    @app.get("/")
    async def home():
        return FileResponse(ROOT / "index.html")

    @app.api_route("/health", methods=["GET", "HEAD"])
    async def health():
        try:
            await asyncio.wait_for(db.one("SELECT COUNT(*) FROM settings"), timeout=3)
        except (sqlite3.Error, TimeoutError, ValueError):
            return JSONResponse({"status": "database unavailable"}, 503)
        ready = bot.is_ready()
        return JSONResponse(
            {"status": "ok" if ready else "connecting", "discord": ready, "database": True},
            200 if ready else 503,
        )

    @app.get("/auth/login")
    async def login(guild: str = ""):
        state = states.add(
            guild if guild.isascii() and guild.isdigit() and len(guild) <= 20 else ""
        )
        params = {
            "client_id": env.client_id,
            "redirect_uri": env.redirect,
            "response_type": "code",
            "scope": "identify guilds",
            "state": state,
        }
        response = RedirectResponse(
            "https://discord.com/oauth2/authorize?" + urlencode(params), 302
        )
        response.set_cookie("eclipse_state", state, max_age=600, **cookie)
        return response

    @app.get("/auth/callback")
    async def callback(request: Request, state: str = "", code: str = ""):
        if not code or not secrets.compare_digest(
            state.encode(), request.cookies.get("eclipse_state", "").encode()
        ):
            return RedirectResponse("/?error=login", 302)
        gid = states.get(state, consume=True)
        if gid is None:
            return RedirectResponse("/?error=login", 302)
        try:
            user = await identify(http, env, code)
        except (httpx.HTTPError, KeyError, ValueError):
            log.warning("Discord OAuth exchange failed")
            return RedirectResponse("/?error=login", 302)
        sessions.get(request.cookies.get("eclipse"), consume=True)
        response = RedirectResponse("/?guild=" + gid if gid else "/", 302)
        response.delete_cookie("eclipse_state")
        response.set_cookie("eclipse", sessions.add(user), max_age=sessions.ttl, **cookie)
        return response

    @app.post("/api/logout")
    async def logout(request: Request):
        session(request)
        sessions.get(request.cookies.get("eclipse"), consume=True)
        response = JSONResponse({"ok": True})
        response.delete_cookie("eclipse")
        return response

    @app.get("/api/me")
    async def profile(request: Request):
        user = sessions.get(request.cookies.get("eclipse"))
        if not user:
            return {"user": None}
        if not bot.is_ready():
            raise HTTPException(503, "Discord is connecting. Refresh shortly.")
        guilds = []
        for gid in user["guilds"]:
            g = bot.get_guild(gid)
            if g and not g.unavailable and manager(g.get_member(user["id"])):
                guilds.append(
                    {
                        "id": str(gid),
                        "name": g.name,
                        "icon": str(g.icon.with_size(64)) if g.icon else None,
                    }
                )
        return {
            "user": user["name"],
            "avatar": user["avatar"],
            "csrf": user["csrf"],
            "guilds": guilds,
            "invite": "https://discord.com/oauth2/authorize?"
            + urlencode(
                {
                    "client_id": env.client_id,
                    "scope": "bot applications.commands",
                    "permissions": discord.Permissions(
                        view_channel=True,
                        send_messages=True,
                        attach_files=True,
                        embed_links=True,
                        read_message_history=True,
                        connect=True,
                        speak=True,
                        manage_roles=True,
                        manage_channels=True,
                    ).value,
                }
            ),
        }

    async def snapshot(guild):
        rows = await db.top(guild.id, 5)
        top = []
        for r in rows:
            m = guild.get_member(r["uid"])
            top.append(
                {
                    "name": m.display_name if m else str(r["uid"]),
                    "avatar": str(m.display_avatar.with_size(64)) if m else None,
                    "level": level(r["xp"]),
                    "xp": r["xp"],
                }
            )
        return {
            "members": guild.member_count or len(guild.members),
            "channelCount": len(guild.channels),
            "roleCount": len(guild.roles) - 1,
            "stats": await db.stats(guild.id),
            "top": top,
            "latency": round(bot.latency * 1000) if 0 <= bot.latency < 1000 else None,
        }

    @app.get("/api/guilds/{gid}")
    async def details(request: Request, gid: int, stats: bool = False):
        guild, actor = await access(request, gid, bot)
        result = await snapshot(guild)
        if not stats:
            cfg, revision = await db.config(gid)
            result.update(config=cfg.model_dump(), revision=revision, **options(guild, actor))
        return result

    @app.patch("/api/guilds/{gid}/{module}")
    async def update(request: Request, gid: int, module: str, change: Change):
        guild, actor = await access(request, gid, bot)
        if module not in MODULES:
            raise HTTPException(404, "Unknown module.")
        async with locks[gid % 64]:
            before, rev = await db.config(gid)
            if rev != change.revision:
                raise HTTPException(409, "Settings changed elsewhere. Refresh before saving.")
            try:
                values = MODULES[module].model_validate(
                    {**getattr(before, module).model_dump(), **change.values}
                )
            except ValidationError as e:
                raise HTTPException(422, e.errors()[0]["msg"]) from e
            cfg = before.model_copy(update={module: values})
            validate(guild, actor, cfg, module, before)
            if module == "tickets":
                open_channels = {str(r[0]) for r in await db.ticket_channels(gid)}
                if cfg.tickets.log in open_channels or cfg.tickets.panel in open_channels:
                    raise HTTPException(422, "Choose permanent channels outside active tickets.")
                if (
                    open_channels
                    and cfg.tickets.support != before.tickets.support
                    and guild.get_role(int(before.tickets.support or 0))
                ):
                    raise HTTPException(
                        409, "Close existing tickets before changing the support role."
                    )
            try:
                revision = await db.save(gid, cfg, rev)
            except Conflict as e:
                raise HTTPException(409, "Refresh before saving.") from e
            if module == "music" and before.music != cfg.music:
                await bot.music.stop(gid)
            return {"config": cfg.model_dump(), "revision": revision}

    @app.post("/api/guilds/{gid}/panel")
    async def panel(request: Request, gid: int, revision: int):
        guild, actor = await access(request, gid, bot)
        async with locks[gid % 64]:
            cfg, current = await db.config(gid)
            if current != revision:
                raise HTTPException(409, "Refresh before deploying.")
            if not cfg.tickets.enabled:
                raise HTTPException(422, "Enable tickets before deploying.")
            validate(guild, actor, cfg, "tickets")
            if time.monotonic() - deployed.get(gid, -60) < 30:
                raise HTTPException(429, "Please wait 30 seconds between panel deployments.")
            url = await bot.tickets.deploy(guild, cfg.tickets)
            deployed[gid] = time.monotonic()
            return {"url": url}

    return app
