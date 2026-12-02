"""End-to-end test of the built website + app (online, offline, AI with a key).

Prereqs: npm run build; python -m http.server 4173 -d dist; python tests/mock_ai.py 9911
Run:     python tests/e2e.py [--shots DIR]
"""
import asyncio
import json
import os
import sys
import urllib.request
from pathlib import Path

from playwright.async_api import async_playwright, expect

BASE = "http://127.0.0.1:4173/"
MOCK = "http://127.0.0.1:9911"
SHOTS = Path(sys.argv[sys.argv.index("--shots") + 1]) if "--shots" in sys.argv else Path("/tmp/brahmilens-shots")
SHOTS.mkdir(parents=True, exist_ok=True)
CHROME = os.environ.get("CHROME", "/usr/bin/google-chrome")
results: list[tuple[str, bool, str]] = []


def check(name: str, ok: bool, info: str = "") -> None:
    results.append((name, ok, info))
    print(("PASS " if ok else "FAIL ") + name + (f" — {info}" if info else ""), flush=True)


async def wait_offline_cache(page) -> bool:
    for _ in range(120):
        ok = await page.evaluate("""async () => {
            if (!('caches' in window)) return false
            for (const k of await caches.keys()) {
                const c = await caches.open(k)
                const reqs = await c.keys()
                if (reqs.some(r => r.url.includes('model/glyphnet.bin'))) return reqs.length
            }
            return false }""")
        if ok:
            return True
        await page.wait_for_timeout(500)
    return False


def tab(page, name: str):
    return page.locator(".tabs button", has_text=name)


async def read_sample(page, idx: int) -> dict:
    await page.locator(".sample").nth(idx).click()
    await page.wait_for_selector(".result .script-brahmi", timeout=120_000)
    return await page.evaluate("""() => ({
        brahmi: document.querySelector('.script-brahmi')?.textContent ?? '',
        tamil: document.querySelector('.script-tamil')?.textContent ?? '',
        boxes: document.querySelectorAll('.overlay .box').length,
        stats: [...document.querySelectorAll('.stat')].map(s => s.textContent) })""")


async def reader_check_percent(page) -> int:
    await page.wait_for_selector(".reader-check", timeout=120_000)
    txt = await page.locator(".reader-check .match").text_content()
    return int(txt.split("%")[0])


async def main() -> None:
    async with async_playwright() as p:
        browser = await p.chromium.launch(executable_path=CHROME, args=["--no-sandbox"])
        ctx = await browser.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2, accept_downloads=True,
                                        service_workers="allow", permissions=["clipboard-read", "clipboard-write"])
        page = await ctx.new_page()
        errors: list[str] = []
        page.on("console", lambda m: errors.append(m.text) if m.type == "error" else None)
        page.on("pageerror", lambda e: errors.append(str(e)))

        # ---- Website
        await page.goto(BASE)
        await expect(page.locator("#w-brahmi")).not_to_have_text(" ")
        b = (await page.locator("#w-brahmi").text_content()).strip()
        check("website: English name → Tamil-Brahmi", b == "𑀯𑀭𑀼𑀡𑁆", b)
        await page.locator(".writer .chip", has_text="Thank you").click()
        await expect(page.locator("#w-tamil")).to_have_text("நன்றி")
        check("website: phrase translated (Thank you → நன்றி)", True)
        await page.wait_for_function("document.getElementById('w-stone').width > 100", timeout=20_000)
        check("website: stone carved in the browser", True)
        n_finds = await page.locator("#finds-row .find").count()
        check("website: famous finds gallery", n_finds >= 10, str(n_finds))
        apk = await page.locator('[data-dl="apk"]').get_attribute("href")
        check("website: APK link points to GitHub Releases", apk.endswith("/releases/latest/download/BrahmiLens.apk"), apk)
        await page.screenshot(path=str(SHOTS / "site-mobile.png"), full_page=True)

        # ---- App online, first run
        await page.goto(BASE + "app.html")
        await expect(page.locator(".onboard")).to_be_visible()
        await page.screenshot(path=str(SHOTS / "app-onboarding.png"))
        await page.get_by_role("button", name="Next").click()
        await page.get_by_role("button", name="Next").click()
        await page.get_by_role("button", name="Start exploring").click()
        await expect(page.locator(".onboard")).to_have_count(0)
        check("app: onboarding on first run", True)
        await page.wait_for_function("document.querySelector('.pill.ok') !== null", timeout=60_000)
        check("app: reader model loaded", True)
        check("app: offline cache populated", await wait_offline_cache(page))
        await page.screenshot(path=str(SHOTS / "app-home.png"), full_page=True)

        r = await read_sample(page, 0)
        check("read sample 1 online", r["boxes"] > 0 and len(r["tamil"].strip()) > 0, json.dumps(r, ensure_ascii=False))
        await page.screenshot(path=str(SHOTS / "app-result.png"))

        # glyph sheet + correction
        await page.locator(".overlay .box").first.dispatch_event("click")
        await expect(page.locator(".sheet")).to_be_visible()
        await page.locator(".sheet .alt").first.click()
        await expect(page.locator(".toast")).to_contain_text("Fixed")
        check("correct a letter", True)

        await page.get_by_role("tab", name="Meaning").click()
        await expect(page.locator(".meaning-card").first).to_be_visible()
        await page.get_by_role("tab", name="Letters").click()
        await expect(page.locator(".glyph-tile").first).to_be_visible()

        # save to library
        await page.get_by_role("button", name="Save", exact=True).click()
        await page.get_by_placeholder("e.g. Mangulam cave, bed 3").fill("Test stone")
        await page.get_by_placeholder("Village, district").fill("Mangulam, Madurai")
        await page.locator(".sheet.form button.primary").click()
        await expect(page.locator(".toast")).to_contain_text("Saved")
        check("save to library", True)

        # ---- Write: English → Tamil-Brahmi, carve, share, read back
        await tab(page, "Write").click()
        await page.get_by_role("tab", name="Spell a name").click()
        await page.locator("#write-text").fill("Karthik")
        await expect(page.locator("#write-tamil")).to_have_value("கார்த்திக்")
        wb = (await page.locator(".write-brahmi").text_content()).strip()
        check("write: name spelt by sound", wb == "𑀓𑀸𑀭𑁆𑀢𑁆𑀢𑀺𑀓𑁆", wb)
        await page.wait_for_selector(".stone-img", timeout=20_000)
        check("write: carved stone image", True)
        await page.screenshot(path=str(SHOTS / "app-write.png"), full_page=True)
        async with page.expect_download(timeout=20_000) as dl:
            await page.get_by_role("button", name="Share card").click()
        name = (await dl.value).suggested_filename
        check("write: share card image (download fallback)", name.endswith(".png"), name)
        await page.get_by_role("button", name="Read it back").click()
        pct = await reader_check_percent(page)
        check("write: reader reads the carving back", pct >= 80, f"{pct}%")
        await page.screenshot(path=str(SHOTS / "app-readback.png"))
        await tab(page, "Write").click()
        await page.get_by_role("tab", name="Translate words").click()
        await page.locator("#write-text").fill("Thank you")
        await expect(page.locator("#write-tamil")).to_have_value("நன்றி")
        check("write: phrasebook translation offline-ready", True)

        # ---- AI with a key (mock provider, three API shapes)
        for provider, label in [("custom", "Custom (OpenAI-compatible, e.g. Ollama)"), ("anthropic", "Claude (Anthropic)"), ("gemini", "Google Gemini")]:
            await page.get_by_role("button", name="Settings").click()
            await page.locator(".settings select").first.select_option(label=label)
            await page.locator('.settings input[autocomplete="off"]').first.fill("test-key-123")
            if not await page.locator(".settings details").first.evaluate("d => d.open"):
                await page.locator(".settings summary", has_text="Advanced").click()
            base = MOCK + ("/v1" if provider == "custom" else "" if provider == "anthropic" else "/v1beta")
            adv = page.locator(".settings details label", has_text="Base URL").locator("input")
            await adv.fill(base)
            await page.get_by_role("button", name="Test connection").click()
            res = page.locator(".settings .ok-text, .settings .set .error").first
            await expect(res).to_be_visible(timeout=20_000)
            txt = await res.text_content()
            check(f"AI test connection ({provider})", txt.startswith("✓"), txt)
            if provider == "custom":
                await page.screenshot(path=str(SHOTS / "app-settings.png"), full_page=True)
        # reading mode: thorough by default, fast and strict selectable
        await expect(page.get_by_role("radio", name="Thorough")).to_have_attribute("aria-checked", "true")
        await page.get_by_role("radio", name="Fast").click()
        mode = await page.evaluate("localStorage.getItem('kalmozhi.scanMode')")
        await page.get_by_role("radio", name="Thorough").click()
        await page.get_by_label("Strict checking", exact=False).check()
        strict = await page.evaluate("localStorage.getItem('kalmozhi.strict')")
        await page.get_by_label("Strict checking", exact=False).uncheck()
        check("settings: reading mode + strict checking", mode == "fast" and strict == "1", f"{mode} {strict}")
        await tab(page, "Write").click()
        await page.get_by_role("button", name="Translate the whole sentence with AI").click()
        await expect(page.locator("#write-tamil")).to_have_value("நன்றி நண்பரே", timeout=20_000)
        check("AI sentence translation in Write", True)
        await tab(page, "Read").click()
        await page.locator(".result-bar button", has_text="New").click()
        await page.locator(".sample").nth(0).click()
        await page.wait_for_selector(".result .script-brahmi", timeout=120_000)
        await page.get_by_role("tab", name="Meaning").click()
        await page.get_by_role("button", name="Translate with AI").click()
        await expect(page.locator(".ai-en")).to_be_visible(timeout=20_000)
        check("AI translation shown in reading", "Nanti" in (await page.locator(".ai-en").text_content()))
        log = json.loads(urllib.request.urlopen(MOCK).read())
        check("mock provider saw all request shapes", {e["kind"] for e in log} >= {"openai", "anthropic", "gemini"}, str({e["kind"] for e in log}))

        # ---- Explore
        await tab(page, "Explore").click()
        await expect(page.locator(".find").first).to_be_visible()
        n = await page.locator(".find").count()
        check("explore: famous inscriptions listed", n >= 10, str(n))
        await page.locator(".filter-row .chip", has_text="Found abroad").click()
        abroad = await page.locator(".find").count()
        check("explore: filter (found abroad)", abroad == 3, str(abroad))
        await page.locator(".filter-row .chip", has_text="All").click()
        await page.screenshot(path=str(SHOTS / "app-explore.png"))
        await page.locator("#find-mangulam").get_by_role("button", name="Carve it & let the reader try").click()
        pct = await reader_check_percent(page)
        check("explore: reader reads a recreated inscription", pct >= 70, f"{pct}%")

        # ---- Learn: quiz + letter of the day
        await tab(page, "Learn").click()
        await expect(page.locator(".lotd-glyph")).to_be_visible()
        await page.get_by_role("button", name="Start quiz").click()
        await page.locator(".quiz-opt").first.click()
        await expect(page.locator(".quiz-opt.right")).to_have_count(1)
        check("learn: quiz answers are marked", True)
        await page.screenshot(path=str(SHOTS / "app-quiz.png"))

        # ---- Offline
        await ctx.set_offline(True)
        await page.goto(BASE + "app.html")
        await page.wait_for_function("document.querySelector('.pill.ok') !== null", timeout=60_000)
        check("offline: app + model load from cache", True)
        await page.locator(".pill.warn").wait_for(timeout=5000)
        r2 = await read_sample(page, 1)
        check("offline: read sample 2", r2["boxes"] > 0 and len(r2["tamil"].strip()) > 0, json.dumps(r2, ensure_ascii=False))
        await page.get_by_role("tab", name="Meaning").click()
        check("offline: AI disabled, offline meaning shown", await page.get_by_role("button", name="Translate with AI").is_disabled())
        await tab(page, "Write").click()
        await page.get_by_role("tab", name="Spell a name").click()
        await page.locator("#write-text").fill("Priya")
        await expect(page.locator("#write-tamil")).to_have_value("ப்ரியா")
        await page.wait_for_selector(".stone-img", timeout=20_000)
        check("offline: write + carve", True)
        await tab(page, "Explore").click()
        await page.get_by_role("tab", name="Map").click()
        await expect(page.locator(".leaflet-container")).to_be_visible()
        check("offline: explore map outline", await page.locator(".leaflet-marker-icon").count() >= 10)
        await tab(page, "Library").click()
        await expect(page.locator(".scan").first).to_be_visible()
        check("offline: library persisted", "Test stone" in (await page.locator(".scan").first.text_content()))
        await page.locator(".scan-open").first.click()
        await page.wait_for_selector(".result .script-brahmi", timeout=60_000)
        check("offline: reopen saved reading", True)
        await tab(page, "Learn").click()
        await page.locator("#conv").fill("மகன்")
        out = await page.locator(".conv-out").text_content()
        check("offline: learn converter", out.strip() == "𑀫𑀓𑀷𑁆", out)
        await page.goto(BASE)
        check("offline: website loads", await page.locator("h1").count() > 0)
        await ctx.set_offline(False)

        # ---- Desktop layout + dark mode
        d = await browser.new_page(viewport={"width": 1366, "height": 900})
        await d.add_init_script("localStorage.setItem('kalmozhi.onboarded','1')")
        await d.goto(BASE)
        await d.wait_for_timeout(1200)
        await d.screenshot(path=str(SHOTS / "site-desktop.png"))
        await d.goto(BASE + "app.html")
        await d.wait_for_function("document.querySelector('.pill.ok') !== null", timeout=60_000)
        await d.locator(".sample").nth(2).click()
        await d.wait_for_selector(".result .script-brahmi", timeout=120_000)
        # light letters on this stone: thorough mode reads it both ways and must keep the light reading
        t3 = (await d.locator(".script-tamil").text_content()) or ""
        check("thorough: light-letter stone read both ways", "அதிட்டானம்" in t3, t3.replace("\n", " / "))
        await d.screenshot(path=str(SHOTS / "app-desktop-result.png"))
        await d.evaluate("document.documentElement.dataset.theme='dark'")
        await d.locator(".tabs button", has_text="Write").click()
        await d.wait_for_timeout(800)
        await d.screenshot(path=str(SHOTS / "app-desktop-dark-write.png"))

        bad = [e for e in errors if "favicon" not in e and "tile.openstreetmap" not in e and "ERR_INTERNET_DISCONNECTED" not in e]
        check("no console errors", not bad, "; ".join(bad[:5]))
        await browser.close()

    failed = [r for r in results if not r[1]]
    print(f"\n{len(results) - len(failed)}/{len(results)} checks passed")
    sys.exit(1 if failed else 0)


asyncio.run(main())
