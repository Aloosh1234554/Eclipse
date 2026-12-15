import asyncio
import math
import time
from contextlib import asynccontextmanager
from pathlib import Path

import aiosqlite

from settings import Settings

SCHEMA = """
CREATE TABLE IF NOT EXISTS settings(gid INTEGER PRIMARY KEY, revision INTEGER NOT NULL, config TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS scores(gid INTEGER, uid INTEGER, xp INTEGER NOT NULL, last INTEGER NOT NULL,
 PRIMARY KEY(gid,uid));
CREATE INDEX IF NOT EXISTS leaderboard ON scores(gid,xp DESC,uid);
CREATE TABLE IF NOT EXISTS tickets(channel INTEGER PRIMARY KEY, gid INTEGER NOT NULL, owner INTEGER NOT NULL,
 category TEXT NOT NULL, agent INTEGER, UNIQUE(gid,owner));
CREATE TABLE IF NOT EXISTS daily(gid INTEGER, day INTEGER, joins INTEGER DEFAULT 0,
 tickets INTEGER DEFAULT 0, xp INTEGER DEFAULT 0, PRIMARY KEY(gid,day));
"""


def level(xp):
    return math.isqrt(xp // 100)


class Conflict(Exception):
    pass


class Database:
    def __init__(self, path):
        self.path = path
        self.lock = asyncio.Lock()
        self.cache = {}

    async def __aenter__(self):
        Path(self.path).parent.mkdir(parents=True, exist_ok=True)
        self.db = await aiosqlite.connect(self.path, timeout=5)
        self.db.row_factory = aiosqlite.Row
        try:
            await self.db.executescript(
                "PRAGMA journal_mode=WAL; PRAGMA synchronous=FULL;" + SCHEMA
            )
        except BaseException:
            await self.db.close()
            raise
        return self

    async def __aexit__(self, *args):
        await self.db.close()

    @asynccontextmanager
    async def transaction(self):
        async with self.lock:
            try:
                yield
                await self.db.commit()
            except BaseException:
                await self.db.rollback()
                raise

    async def _one(self, sql, *params):
        async with self.db.execute(sql, params) as cur:
            return await cur.fetchone()

    async def one(self, sql, *params):
        async with self.lock:
            return await self._one(sql, *params)

    async def execute(self, sql, *params):
        async with self.transaction():
            cur = await self.db.execute(sql, params)
            return cur.rowcount

    async def config(self, gid):
        if gid not in self.cache:
            async with self.lock:
                row = await self._one("SELECT * FROM settings WHERE gid=?", gid)
                self.cache[gid] = (
                    (Settings.model_validate_json(row["config"]), row["revision"])
                    if row
                    else (Settings(), 0)
                )
        return self.cache[gid]

    async def save(self, gid, settings, revision):
        async with self.lock:
            try:
                row = await self._one("SELECT revision FROM settings WHERE gid=?", gid)
                if revision != (row[0] if row else 0):
                    raise Conflict
                await self.db.execute(
                    "INSERT OR REPLACE INTO settings VALUES(?,?,?)",
                    (gid, revision + 1, settings.model_dump_json()),
                )
                await self.db.commit()
            except BaseException:
                self.cache.pop(gid, None)
                await self.db.rollback()
                raise
            self.cache[gid] = (settings, revision + 1)
            return revision + 1

    async def _count(self, gid, joins=0, tickets=0, xp=0):
        day = int(time.time() // 86400)
        await self.db.execute(
            """INSERT INTO daily VALUES(?,?,?,?,?) ON CONFLICT(gid,day)
          DO UPDATE SET joins=joins+excluded.joins,tickets=tickets+excluded.tickets,xp=xp+excluded.xp""",
            (gid, day, joins, tickets, xp),
        )
        await self.db.execute("DELETE FROM daily WHERE gid=? AND day<?", (gid, day - 13))

    async def joined(self, gid):
        async with self.transaction():
            await self._count(gid, joins=1)

    async def award(self, gid, uid, levels, now=None):
        now = int(time.time()) if now is None else now
        async with self.transaction():
            row = await self._one("SELECT xp,last FROM scores WHERE gid=? AND uid=?", gid, uid)
            if row and now - row["last"] < levels.cooldown:
                return None
            xp = (row["xp"] if row else 0) + levels.rate
            await self.db.execute(
                "INSERT OR REPLACE INTO scores VALUES(?,?,?,?)", (gid, uid, xp, now)
            )
            await self._count(gid, xp=levels.rate)
            return xp

    async def rank(self, gid, uid):
        async with self.lock:
            row = await self._one("SELECT xp FROM scores WHERE gid=? AND uid=?", gid, uid)
            if not row:
                return 0, 0
            xp = row[0]
            ahead = await self._one(
                "SELECT COUNT(*) FROM scores WHERE gid=? AND (xp>? OR (xp=? AND uid<?))",
                gid,
                xp,
                xp,
                uid,
            )
            return xp, ahead[0] + 1

    async def top(self, gid, limit=10):
        async with self.lock:
            return await self.db.execute_fetchall(
                "SELECT uid,xp FROM scores WHERE gid=? ORDER BY xp DESC,uid LIMIT ?", (gid, limit)
            )

    async def record_ticket(self, channel, gid, owner, category):
        async with self.transaction():
            await self.db.execute(
                "INSERT INTO tickets(channel,gid,owner,category) VALUES(?,?,?,?)",
                (channel, gid, owner, category),
            )
            await self._count(gid, tickets=1)

    async def ticket_channels(self, gid):
        async with self.lock:
            return await self.db.execute_fetchall("SELECT channel FROM tickets WHERE gid=?", (gid,))

    async def ticket(self, gid, channel):
        return await self.one("SELECT * FROM tickets WHERE gid=? AND channel=?", gid, channel)

    async def remove_ticket(self, channel):
        await self.execute("DELETE FROM tickets WHERE channel=?", channel)

    async def stats(self, gid):
        today = int(time.time() // 86400)
        async with self.lock:
            rows = await self.db.execute_fetchall("SELECT * FROM daily WHERE gid=?", (gid,))
            opened = await self._one("SELECT COUNT(*) FROM tickets WHERE gid=?", gid)
        data = {r["day"]: r for r in rows}
        return {
            "open": opened[0],
            **{
                key: [data[d][key] if d in data else 0 for d in range(today - 6, today + 1)]
                for key in ("joins", "tickets", "xp")
            },
        }
