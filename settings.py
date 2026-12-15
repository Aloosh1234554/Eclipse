import os
from dataclasses import dataclass
from pathlib import Path
from typing import Annotated, Literal
from urllib.parse import urlsplit

from pydantic import BaseModel, ConfigDict, Field, field_validator

ROOT = Path(__file__).resolve().parent
Snowflake = Annotated[str, Field(pattern=r"^[1-9][0-9]{0,18}$|^1[0-7][0-9]{18}$")]
Category = Literal["General Support", "Report", "VIP"]
CATEGORIES = ["General Support", "Report", "VIP"]


@dataclass(frozen=True, repr=False)
class Environment:
    token: str
    client_id: str
    secret: str
    redirect: str
    db_path: str

    @property
    def origin(self):
        url = urlsplit(self.redirect)
        return f"{url.scheme}://{url.netloc}"

    @classmethod
    def load(cls):
        keys = ["DISCORD_TOKEN", "CLIENT_ID", "CLIENT_SECRET", "REDIRECT_URI"]
        missing = [k for k in keys if not os.getenv(k, "").strip()]
        if missing:
            raise RuntimeError("Missing environment variables: " + ", ".join(missing))
        env = cls(
            *(os.environ[k].strip() for k in keys), os.getenv("DB_PATH") or "./data/eclipse.sqlite3"
        )
        url = urlsplit(env.redirect)
        local = url.scheme == "http" and url.hostname in ("localhost", "127.0.0.1", "::1")
        if (
            not url.hostname
            or url.username
            or not (url.scheme == "https" or local)
            or env.redirect != env.origin + "/auth/callback"
        ):
            raise RuntimeError(
                "REDIRECT_URI must be an HTTPS URL ending in /auth/callback (HTTP allowed on localhost)."
            )
        if not env.client_id.isdecimal():
            raise RuntimeError("CLIENT_ID must be numeric.")
        return env


class Model(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True)


class Module(Model):
    enabled: bool = False


class Music(Module):
    enabled: bool = True
    channel: Snowflake | None = None


class Welcome(Module):
    channel: Snowflake | None = None
    role: Snowflake | None = None
    message: str = Field(
        default="Welcome to {server}, {user}! You’re member #{count}.",
        min_length=1,
        max_length=1000,
    )

    @field_validator("message")
    @classmethod
    def valid_message(cls, message):
        if not message.strip():
            raise ValueError("Enter a welcome message.")
        return message


class Tickets(Module):
    panel: Snowflake | None = None
    log: Snowflake | None = None
    support: Snowflake | None = None
    categories: list[Category] = Field(
        default_factory=lambda: CATEGORIES.copy(), min_length=1, max_length=3
    )

    @field_validator("categories")
    @classmethod
    def distinct(cls, value):
        if len(set(value)) != len(value):
            raise ValueError("Choose distinct categories.")
        return value


class Reward(Model):
    level: int = Field(ge=1, le=10000)
    role: Snowflake


class Levels(Module):
    channel: Snowflake | None = None
    cooldown: int = Field(default=60, ge=5, le=86400)
    rate: int = Field(default=15, ge=1, le=100)
    rewards: list[Reward] = Field(default_factory=list, max_length=25)

    @field_validator("rewards")
    @classmethod
    def distinct(cls, value):
        if len({r.role for r in value}) != len(value):
            raise ValueError("Each reward role can only be used once.")
        return sorted(value, key=lambda r: r.level)


class Settings(Model):
    music: Music = Field(default_factory=Music)
    welcome: Welcome = Field(default_factory=Welcome)
    tickets: Tickets = Field(default_factory=Tickets)
    levels: Levels = Field(default_factory=Levels)
