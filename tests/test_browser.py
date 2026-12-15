"""Headless integration test. Use local Chromium or playwright install chromium."""

import shutil
import socket
import threading
import time

import pytest
import uvicorn
from playwright.sync_api import expect, sync_playwright

from preview import app


@pytest.fixture(scope="module")
def ui():
    with socket.socket() as sock:
        sock.bind(("127.0.0.1", 0))
        address = f"http://127.0.0.1:{sock.getsockname()[1]}"
        server = uvicorn.Server(uvicorn.Config(app, log_level="warning"))
        thread = threading.Thread(target=server.run, kwargs={"sockets": [sock]}, daemon=True)
        thread.start()
        for _ in range(100):
            if server.started:
                break
            time.sleep(0.02)
        try:
            with sync_playwright() as playwright:
                browser = playwright.chromium.launch(executable_path=shutil.which("chromium"))
                yield browser, address
                browser.close()
        finally:
            server.should_exit = True
            thread.join(4)


@pytest.mark.parametrize("width", [1440, 390])
def test_controls(ui, width):
    browser, address = ui
    page = browser.new_page(viewport={"width": width, "height": 900})
    errors = []
    page.on("pageerror", lambda e: errors.append(e))
    page.set_default_timeout(3000)
    page.goto(address)
    page.get_by_text("Explore demo").click()
    expect(page.locator("h1")).to_have_text("Solar Haven")
    assert not page.evaluate("document.body.scrollWidth>innerWidth")
    page.locator('[data-toggle="welcome"]').click()
    expect(page.locator('[data-toggle="welcome"]')).to_have_attribute("aria-checked", "false")
    page.locator('main [data-page="welcome"]').first.click()
    page.locator("textarea").fill("Hello {user}! <script>")
    expect(page.locator("#preview")).to_have_text("Hello @Luna! <script>")
    page.get_by_text("Save changes").click()
    page.locator(".back").click()
    page.locator('main [data-page="music"]').first.click()
    page.locator('select[name="channel"]').select_option("6")
    page.get_by_text("Save changes").click()
    page.locator('[data-toggle="music"]').click()
    expect(page.locator('[data-toggle="music"]')).to_have_attribute("aria-checked", "false")
    expect(page.locator('select[name="channel"]')).to_have_value("6")
    page.locator(".back").click()
    page.locator('main [data-page="tickets"]').first.click()
    page.get_by_text("Report", exact=True).click()
    page.get_by_text("Save changes").click()
    page.get_by_text("Deploy Ticket Panel").click()
    expect(page.locator("dialog")).to_contain_text("VIP")
    expect(page.locator("dialog")).not_to_contain_text("Report")
    page.keyboard.press("Escape")
    page.locator(".back").click()
    page.locator('main [data-page="levels"]').first.click()
    page.get_by_text("Add reward").click()
    page.locator('select[name="reward"]').last.select_option("5")
    page.locator('input[name="level"]').last.fill("25")
    page.get_by_text("Save changes").click()
    expect(page.locator(".reward")).to_have_count(3)
    assert not page.evaluate("document.body.scrollWidth>innerWidth")
    if width < 1000:
        page.get_by_label("Open navigation").click()
    page.locator("aside .server").click()
    page.get_by_text("Lunar Lounge", exact=True).click()
    expect(page.locator("h1")).to_have_text("Lunar Lounge")
    assert not errors
    page.close()
