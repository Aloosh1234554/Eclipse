"""No-credentials UI preview. Run separately from production."""

import os

import uvicorn
from fastapi import FastAPI
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles

from settings import ROOT

app = FastAPI(openapi_url=None)
app.mount("/static", StaticFiles(directory=ROOT / "static"), name="static")


@app.get("/")
async def home():
    return FileResponse(ROOT / "index.html")


@app.get("/api/me")
async def me():
    return {"user": None}


@app.get("/auth/login")
async def login():
    return {
        "detail": "UI preview only. Configure Discord credentials and start main.py for sign-in."
    }


if __name__ == "__main__":
    uvicorn.run(app, host="0.0.0.0", port=int(os.getenv("PORT", "3000")))
