import asyncio
import logging
import os

import httpx
import uvicorn
from dotenv import load_dotenv

from bot import Eclipse
from settings import Environment
from storage import Database
from web import create_app


async def main():
    load_dotenv()
    env = Environment.load()
    port = int(os.getenv("PORT", "8000"))
    async with (
        Database(env.db_path) as db,
        httpx.AsyncClient(timeout=12) as http,
        Eclipse(env, db) as bot,
    ):
        app = create_app(bot, env, db, http)
        server = uvicorn.Server(
            uvicorn.Config(
                app, host="0.0.0.0", port=port, access_log=False, timeout_graceful_shutdown=15
            )
        )

        async def gateway():
            try:
                await bot.start(env.token, reconnect=True)
            finally:
                server.should_exit = True

        async def website():
            try:
                await server.serve()
            finally:
                await bot.close()

        tasks = [asyncio.create_task(gateway()), asyncio.create_task(website())]
        try:
            await asyncio.gather(*tasks)
        finally:
            server.should_exit = True
            await bot.close()
            for task in tasks:
                if not task.done():
                    task.cancel()
            await asyncio.gather(*tasks, return_exceptions=True)


if __name__ == "__main__":
    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(name)s %(message)s")
    asyncio.run(main())
