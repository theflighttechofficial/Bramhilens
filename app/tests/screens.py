"""Regenerate the phone screenshots used by the website and the README.

Run after `npm run build`:  python tests/screens.py
Needs Playwright for Python and Google Chrome (or set CHROME=/path/to/chrome).
"""
import asyncio
import os
import subprocess
import sys
import time
from pathlib import Path

from playwright.async_api import async_playwright

APP = Path(__file__).resolve().parent.parent
DOCS = APP.parent / 'docs' / 'screens'
PUBLIC = APP / 'public' / 'screens'
PORT = 4174


async def main() -> None:
    DOCS.mkdir(parents=True, exist_ok=True)
    srv = subprocess.Popen([sys.executable, '-m', 'http.server', str(PORT), '--directory', str(APP / 'dist')],
                           stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    time.sleep(1)
    try:
        async with async_playwright() as p:
            b = await p.chromium.launch(executable_path=os.environ.get('CHROME', '/usr/bin/google-chrome'), args=['--no-sandbox'])
            ctx = await b.new_context(viewport={'width': 390, 'height': 832}, device_scale_factor=2, color_scheme='light')
            await ctx.add_init_script("localStorage.setItem('kalmozhi.onboarded','1')")
            pg = await ctx.new_page()
            base = f'http://localhost:{PORT}/app.html'
            await pg.goto(base)
            await pg.wait_for_selector('text=Reader ready', timeout=90000)
            await pg.screenshot(path=str(DOCS / 'home.jpg'), quality=85, type='jpeg')

            await pg.click('.sample >> nth=1')
            await pg.wait_for_selector('.result', timeout=90000)
            await pg.wait_for_timeout(600)
            await pg.screenshot(path=str(PUBLIC / 'app-result.jpg'), quality=82, type='jpeg')
            await pg.screenshot(path=str(DOCS / 'read.jpg'), quality=85, type='jpeg')

            await pg.click('.tabs >> text=Write')
            await pg.fill('#write-text', 'Varun')
            await pg.wait_for_timeout(1500)
            await pg.screenshot(path=str(DOCS / 'write.jpg'), quality=85, type='jpeg')
            await pg.locator('.carve-card').scroll_into_view_if_needed()
            await pg.wait_for_timeout(300)
            await pg.screenshot(path=str(DOCS / 'carve.jpg'), quality=85, type='jpeg')

            await pg.click('.tabs >> text=Explore')
            await pg.wait_for_selector('.find')
            await pg.screenshot(path=str(DOCS / 'explore.jpg'), quality=85, type='jpeg')

            await pg.click('.tabs >> text=Learn')
            await pg.click('text=Start quiz')
            await pg.screenshot(path=str(DOCS / 'quiz.jpg'), quality=85, type='jpeg')
            await b.close()
    finally:
        srv.terminate()
    print('screens written to', DOCS, 'and', PUBLIC)


asyncio.run(main())
