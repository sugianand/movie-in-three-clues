#!/usr/bin/env python3
"""End-to-end browser smoke test for Three Clues.

Usage:  python3 tests/e2e/smoke.py
Env:    E2E_BASE_URL (default https://movie-in-three-clues.vercel.app)
        E2E_HEADED=1 to watch the browser
Needs:  pip install playwright && playwright install chromium
Exits non-zero on any failed check, page error, or same-origin /api/ 5xx.
"""
import os
import sys
import time
import traceback
from pathlib import Path
from urllib.parse import urlparse

from playwright.sync_api import sync_playwright, expect

BASE = os.environ.get("E2E_BASE_URL", "https://movie-in-three-clues.vercel.app").rstrip("/")
ART = Path(__file__).parent / "artifacts"
ART.mkdir(exist_ok=True)
T = 20_000  # default element timeout (ms)
ORIGIN = urlparse(BASE).netloc

problems = []  # page errors / api failures collected from all pages
results = []   # (name, status, detail)


def watch(page, label):
    page.on("pageerror", lambda e: problems.append(f"[{label}] pageerror: {e}"))

    def on_resp(r):
        u = urlparse(r.url)
        if u.netloc == ORIGIN and u.path.startswith("/api/") and r.status >= 500:
            problems.append(f"[{label}] {r.request.method} {u.path} -> {r.status}")

    page.on("response", on_resp)


def new_page(browser, label, width=1280, height=900):
    ctx = browser.new_context(viewport={"width": width, "height": height})
    ctx.set_default_timeout(T)
    page = ctx.new_page()
    watch(page, label)
    return ctx, page


def shot(page, name):
    try:
        page.screenshot(path=str(ART / f"{name}.png"))
    except Exception:
        pass


def poll(fn, timeout=90, every=1.0, what="condition"):
    end = time.time() + timeout
    while time.time() < end:
        try:
            if fn():
                return
        except Exception:
            pass
        time.sleep(every)
    raise AssertionError(f"timed out after {timeout}s waiting for {what}")


def check(name, fn):
    before = len(problems)
    try:
        fn()
        new = problems[before:]
        if new:
            raise AssertionError("; ".join(new))
        results.append((name, "PASS", ""))
        print(f"PASS  {name}", flush=True)
    except Exception as e:
        msg = str(e).strip().splitlines()[0] if str(e).strip() else repr(e)
        results.append((name, "FAIL", msg))
        print(f"FAIL  {name}: {msg}", flush=True)
        if os.environ.get("E2E_VERBOSE"):
            traceback.print_exc()


def no_hscroll(page):
    return page.evaluate("document.documentElement.scrollWidth <= document.documentElement.clientWidth")


# ---------------------------------------------------------------- checks

def home(browser):
    ctx, page = new_page(browser, "home", 1440, 900)
    try:
        page.goto(BASE, wait_until="domcontentloaded")
        expect(page.get_by_role("heading", name="Guess the movie in 3 clues")).to_be_visible()
        expect(page.get_by_role("link", name="Play with friends")).to_be_visible()
        expect(page.get_by_role("link", name="Daily Premiere")).to_be_visible()
        imgs = page.locator(".cinema-backdrop-reel img")
        poll(lambda: imgs.count() == 72, 30, 0.5, "72 poster imgs in .cinema-backdrop-reel (36 x2)")
        # every poster currently on screen must be loaded (off-screen ones are lazy and load before they scroll in)
        def loaded():
            return page.evaluate(
                "[...document.querySelectorAll('.cinema-backdrop-reel img')].filter((i=>{const r=i.getBoundingClientRect();return r.right>0&&r.left<innerWidth})).every(i=>i.complete&&i.naturalWidth>0)")
        try:
            poll(loaded, 30, 0.5, "poster images loaded")
        except AssertionError:
            bad = page.evaluate(
                "[...document.querySelectorAll('.cinema-backdrop-reel img')].filter((i=>{const r=i.getBoundingClientRect();return r.right>0&&r.left<innerWidth})).filter(i=>!(i.complete&&i.naturalWidth>0)).map(i=>i.currentSrc||i.src)")
            raise AssertionError(f"{len(bad)} poster(s) failed to load, e.g. {bad[:2]}")
        shot(page, "home-1440")
        assert no_hscroll(page), "horizontal scroll at 1440px"
        page.set_viewport_size({"width": 390, "height": 844})
        page.wait_for_timeout(500)
        shot(page, "home-390")
        assert no_hscroll(page), "horizontal scroll at 390px"
    finally:
        ctx.close()


def daily(browser):
    ctx, page = new_page(browser, "daily", 1280, 900)
    try:
        page.goto(f"{BASE}/?daily=1", wait_until="domcontentloaded")
        expect(page.get_by_text("What’s today’s movie?")).to_be_visible()
        clue = page.locator(".clue.active p")
        expect(clue).to_be_visible()
        assert clue.inner_text().strip(), "first clue is empty"
        shot(page, "daily-1-clue")
        # wrong guess
        page.fill("#daily-guess", "zzzz not a movie")
        page.get_by_role("button", name="Guess", exact=True).click()
        fb = page.locator(".daily-attempt")
        expect(fb.first).to_be_visible()
        expect(fb.first).to_contain_text("zzzz not a movie")
        shot(page, "daily-2-wrong")
        # skip: first Keep guessing on the dialog, then go through
        skip = page.get_by_role("button", name="Skip to clue", exact=False)
        giveup = page.get_by_role("button", name="Give up", exact=False)
        kept = False
        for _ in range(4):
            if page.locator("h2.daily-answer").count():
                break
            btn = skip if skip.count() else giveup
            expect(btn.first).to_be_visible()
            btn.first.click()
            dlg = page.get_by_role("alertdialog")
            expect(dlg).to_be_visible()
            if not kept:
                dlg.get_by_role("button", name="Keep guessing").click()
                expect(dlg).to_be_hidden()
                kept = True
                btn.first.click()
                expect(dlg).to_be_visible()
            shot(page, "daily-3-dialog")
            confirm = dlg.locator("button.leave-confirm")
            seen = page.locator(".daily-attempt").count()
            confirm.click()
            # Wait for the server's answer, however slow, before choosing the next step.
            page.wait_for_function(
                "seen => document.querySelector('h2.daily-answer')"
                " || document.querySelectorAll('.daily-attempt').length > seen",
                arg=seen,
            )
        answer = page.locator("h2.daily-answer")
        expect(answer).to_be_visible()
        assert answer.inner_text().strip(), "daily result has no answer title"
        shot(page, "daily-4-result")
    finally:
        ctx.close()


def multiplayer(browser):
    ca, a = new_page(browser, "host", 1280, 900)
    cb, b = new_page(browser, "guest", 1280, 900)
    try:
        a.goto(BASE, wait_until="domcontentloaded")
        a.get_by_role("link", name="Play with friends").click()
        expect(a.locator("#host-name")).to_be_visible()
        a.fill("#host-name", "Alice")
        a.get_by_role("button", name="Create a room").click()
        code_btn = a.locator(".room-code")
        expect(code_btn).to_be_visible()
        code = code_btn.inner_text().strip()
        assert len(code) == 6, f"unexpected room code {code!r}"
        shot(a, "mp-1-host-lobby")

        b.goto(BASE, wait_until="domcontentloaded")
        b.get_by_role("link", name="Play with friends").click()
        expect(b.get_by_role("tab", name="Join a room")).to_be_visible()
        b.get_by_role("tab", name="Join a room").click()
        b.fill("#guest-name", "Bob")
        b.fill("#code", code)
        b.get_by_role("button", name="Join room").click()
        expect(b.locator(".room-code")).to_have_text(code)

        for pg in (a, b):
            names = pg.locator(".players .player-name")
            poll(lambda: names.count() == 2, 30, 0.5, "2 players in list")
            txt = " ".join(names.all_inner_texts())
            assert "Alice" in txt and "Bob" in txt, f"player list wrong: {txt!r}"
        shot(b, "mp-2-guest-lobby")

        b.get_by_role("button", name="I'm ready").or_(b.get_by_role("button", name="I’m ready")).first.click()
        start = a.get_by_role("button", name="Start game")
        expect(start).to_be_visible()
        # host should see the guest flip to Ready before starting
        expect(a.locator(".rematch-ready-people")).to_contain_text("Bob · Ready", timeout=30_000)
        start.click()
        anyway = a.get_by_role("alertdialog").get_by_role("button", name="Start anyway")
        try:
            anyway.wait_for(timeout=2500)
            anyway.click()
        except Exception:
            pass

        for pg, who in ((a, "host"), (b, "guest")):
            expect(pg.locator(".timer").first).to_be_visible(timeout=45_000)
            expect(pg.locator(".clue.active .clue-num").first).to_have_text("01")
        shot(a, "mp-3-playing")

        a.fill("#guess", "zzzz not a movie")
        a.get_by_role("button", name="Guess", exact=True).click()
        page_err = a.locator("p.error[role=alert]")
        a.wait_for_timeout(800)
        assert page_err.count() == 0, f"guess produced error: {page_err.first.inner_text()}"
        shot(a, "mp-4-wrong-guess")

        for pg, who in ((a, "host"), (b, "guest")):
            ans = pg.locator("h1.answer")
            poll(lambda: ans.count() > 0 and ans.first.inner_text().strip() != "", 100, 1.0,
                 f"reveal answer title for {who}")
        shot(a, "mp-5-reveal-host")
        shot(b, "mp-5-reveal-guest")

        a.get_by_role("button", name="Leave room").first.click()
        dlg = a.get_by_role("alertdialog")
        expect(dlg).to_be_visible()
        dlg.get_by_role("button", name="Leave", exact=False).last.click()
        expect(a.get_by_role("link", name="Play with friends")).to_be_visible()
        shot(a, "mp-6-left")
    finally:
        ca.close()
        cb.close()


def practice(browser):
    ctx, page = new_page(browser, "practice", 1280, 900)
    try:
        page.goto(BASE, wait_until="domcontentloaded")
        expect(page.get_by_role("link", name="Play with friends")).to_be_visible()
        btn = page.get_by_role("link", name="Practice solo")
        if btn.count() == 0:
            raise Skip("no 'Practice solo' button on home page")
        btn.first.click()
        expect(page.locator("#practice-title")).to_be_visible()
        shot(page, "practice-setup")
        expect(page.locator("#practice-title")).to_contain_text("PRACTICE")
        expect(page.get_by_role("button", name="Start practice")).to_be_visible()
    finally:
        ctx.close()


class Skip(Exception):
    pass


def scratch_early_exit(browser):
    """Leaving after the last ticket, before "Cash in", must still count the roll once."""
    ctx, page = new_page(browser, "scratch", 390, 700)
    events = "() => (JSON.parse(localStorage['three-clues-progression-v1'] || '{}').events || []).filter(e => e.startsWith('so:')).length"
    page.goto(BASE + "/?scratch=1")
    page.get_by_role("button", name="Scratch today").click()
    for ticket in range(5):
        page.locator(".so-options button").first.click()
        expect(page.locator(".so-result")).to_be_visible()
        if ticket < 4:
            page.locator(".so-result .practice-primary").click()
    page.locator(".so-quit").click()
    expect(page.locator(".df-ticket[data-game=scratch]")).to_have_attribute("data-done", "true")
    assert page.evaluate(events) == 1, "the finished roll earned no XP"
    page.locator(".df-ticket[data-game=scratch]").click()
    page.get_by_role("button", name="See my tickets").click()
    expect(page.locator(".df-next")).to_be_visible()
    assert page.evaluate(events) == 1, "reopening the roll changed its XP"
    ctx.close()


def main_character(browser):
    """A pause hands the phone back, and a phone in the hand reads as a tilt up. Resuming must not skip the title."""
    ctx = browser.new_context(viewport={"width": 740, "height": 300}, has_touch=True, is_mobile=True)
    page = ctx.new_page()
    page.set_default_timeout(30000)
    watch(page, "main")
    page.add_init_script("""window.__hold=null;setInterval(()=>{if(window.__hold)window.dispatchEvent(
      new DeviceOrientationEvent('deviceorientation',{alpha:0,beta:window.__hold[0],gamma:window.__hold[1]}))},40);""")
    page.goto(f"{BASE}/?main=1", wait_until="domcontentloaded")
    page.get_by_role("button", name="Start the show").click()
    # No motion yet: tap buttons, on a phone held sideways with the browser bars showing.
    page.get_by_role("button", name="Start the clock").click()
    page.locator(".mc-title h2").wait_for()
    assert page.evaluate("()=>{const b=document.querySelector('.mc-title'),t=b.querySelector('h2');return t.offsetHeight<=b.clientHeight}"), "title is cut off"
    page.get_by_role("button", name="Pause").click()
    page.evaluate("window.__hold=[30,0]")
    page.get_by_role("button", name="Use buttons instead").wait_for()
    title = page.locator(".mc-title h2").inner_text()
    clock = int(page.locator(".mc-clock b").inner_text())
    page.get_by_role("button", name="Resume").click()
    page.wait_for_timeout(1500)
    assert page.locator(".mc-stage").get_attribute("data-phase") == "raise", "play went on with the phone in hand"
    page.evaluate("window.__hold=[0,-90]")
    page.locator(".mc-title h2").wait_for()
    assert page.locator(".mc-title h2").inner_text() == title, "resuming skipped the title"
    assert clock - int(page.locator(".mc-clock b").inner_text()) <= 2, "the clock ran while the phone was coming back up"
    shot(page, "main-character")
    ctx.close()


def box_office_resume(browser):
    """A Box Office run survives a refresh, and the numbers still add up after it."""
    ctx, page = new_page(browser, "box", 390, 844)
    page.goto(BASE + "/?box=1")
    page.get_by_role("button", name="Open the doors").click()
    page.locator(".bo-card").first.click()
    expect(page.locator(".bo-options")).to_be_visible()
    for title in range(2):
        while page.locator(".bo-options").count():
            page.locator(".bo-options button:not([disabled])").first.click()
            page.wait_for_timeout(120)
        expect(page.locator(".bo-sold .practice-primary")).to_contain_text("Next title")
        page.locator(".bo-sold .practice-primary").click()
        expect(page.locator(".bo-options")).to_be_visible()
    sold = page.locator(".bo-goal p span").inner_text()
    page.reload()
    page.get_by_role("button", name="Pick it up").click()
    expect(page.locator(".bo-play h2")).to_have_text("Title 3 of 3")
    assert page.locator(".bo-goal p span").inner_text() == sold, "the resumed night sold a different number"
    ctx.close()


def on_screen(page, selector):
    """True when the last match sits fully between the sticky header and the bottom edge."""
    box = page.locator(selector).last.bounding_box()
    return bool(box) and box["y"] >= 60 and box["y"] + box["height"] <= page.viewport_size["height"]


def sideways(browser):
    """On a sideways phone, answers and next buttons come into view. Left on Read pays XP on the last answer, not on the results screen."""
    ctx, page = new_page(browser, "sideways", 740, 360)
    page.goto(BASE + "/?box=1")
    page.get_by_role("button", name="Open the doors").click()
    page.locator(".bo-card").first.click()
    expect(page.locator(".bo-options")).to_be_visible()
    poll(lambda: on_screen(page, ".bo-options button"), timeout=5, every=0.2, what="Box Office answers on screen")
    while page.locator(".bo-options").count():
        page.locator(".bo-options button:not([disabled])").first.click()
        page.wait_for_timeout(120)
    poll(lambda: on_screen(page, ".bo-sold .practice-primary"), timeout=5, every=0.2, what="Box Office next button on screen")

    page.goto(BASE + "/?read=1")
    page.get_by_role("button", name="Open the chat").click()
    for chat in range(8):
        for _ in range(3):
            page.locator(".lr-quick button:not([disabled])").first.click()
            page.wait_for_timeout(120)
        if chat < 7:
            page.locator(".lr-next:not([disabled])").click()
    assert on_screen(page, ".lr-next"), "the Left on Read button is off screen"
    xp = page.evaluate("JSON.parse(localStorage.getItem('three-clues-progression-v1') || '{}').xp || 0")
    assert xp > 0, "leaving before the results would lose the XP"
    ctx.close()


def poster_packs(browser):
    """On sideways and small phones an opening pack fits the screen, and a pack that was handed out is kept without ripping one."""
    for label, w, h in (("packs sideways", 740, 360), ("packs small", 320, 568)):
        ctx, page = new_page(browser, label, w, h)
        page.goto(BASE + "/?packs=1")
        page.locator(".pk-go:not([disabled])").wait_for()
        poll(lambda: page.evaluate("JSON.parse(localStorage.getItem('three-clues-packs-v1') || '{}').packs") == 2, timeout=5, every=0.2, what="welcome packs saved")
        page.locator(".pk-go").click()
        page.locator(".pk-flip").wait_for()
        for part in (".pk-stack", ".pk-caption", ".pk-open > .pk-btn"):
            poll(lambda: on_screen(page, part), timeout=5, every=0.2, what=f"{part} on screen at {w}x{h}")
        ctx.close()


def channel_tv(browser):
    """The mode picker flips, filters, surfs to another channel and opens the game that is on."""
    ctx, page = new_page(browser, "channel tv", 390, 844)
    page.goto(BASE + "/")
    page.wait_for_load_state("networkidle")
    name = page.locator(".ch-copy strong")
    first = name.inner_text()
    page.get_by_role("button", name="Next channel").click()
    expect(name).not_to_have_text(first)
    page.get_by_role("button", name="With friends").click()
    expect(page.locator(".ch-guide li")).to_have_count(7)
    before = name.inner_text()
    page.get_by_role("button", name="Surprise me").click()
    expect(page.get_by_role("button", name="Stop here")).to_be_visible()
    expect(page.get_by_role("button", name="Surprise me")).to_be_visible()
    assert name.inner_text() != before, "the surf landed where it started"
    link = page.locator(".ch-picture").get_attribute("href")
    page.locator(".ch-picture").click()
    poll(lambda: page.url.endswith(link) and not page.locator(".ch").count(), timeout=10, every=0.2, what="the channel's game")
    ctx.close()


def tune_in(browser):
    """A typed number flips the TV, the tune-in covers the swap, a tap cuts it short, and a game that cannot load offers another try."""
    ctx, page = new_page(browser, "tune in")
    page.goto(BASE + "/")
    page.wait_for_load_state("networkidle")
    page.get_by_role("button", name="Surprise me").focus()
    page.keyboard.type("19")
    expect(page.locator(".ch-copy strong")).to_have_text("Cap or No Cap")
    page.keyboard.type("42")
    expect(page.locator(".ch-osd")).to_have_text("NO SIGNAL")
    page.locator(".ch-picture").click()
    expect(page.locator(".ti")).to_have_count(0)
    expect(page.locator(".gz-landing")).to_have_count(0)
    page.get_by_role("button", name="Back to game intro").click()
    page.route("**/*.js", lambda r: r.abort())
    page.get_by_role("link", name="Practice solo").click()
    again = page.get_by_role("button", name="Try again")
    expect(again).to_be_focused()
    page.get_by_role("button", name="Back to the TV").click()
    expect(page.locator(".ti")).to_have_count(0)
    page.unroute("**/*.js")
    page.get_by_role("link", name="Practice solo").click()
    expect(page.locator(".gz-landing")).to_have_count(0)
    assert page.url.endswith("?practice=1"), page.url
    ctx.close()


def claw_machine(browser):
    """The claw answers the stick and the keys, a pause stops the fuse, and the no-clock version can be lost and scored."""
    ctx, page = new_page(browser, "claw machine", 390, 844)
    page.goto(BASE + "/?claw=1")
    page.get_by_role("button", name="Insert coin").click()
    page.locator(".cw-banner").click()
    led = page.locator(".cw-led")
    poll(lambda: led.get_attribute("data-tone") in ("good", "edge"), timeout=15, every=0.2, what="a capsule under the claw")
    page.get_by_role("button", name="Show clue 2").click()
    expect(page.locator(".cw-clues li").nth(1)).to_have_attribute("data-state", "now")
    page.keyboard.press("Space")
    page.get_by_role("button", name="Pause").click()
    fuse = page.locator(".cw-fuse i")
    held = fuse.evaluate("e => e.style.transform")
    page.wait_for_timeout(700)
    assert held == fuse.evaluate("e => e.style.transform"), "the fuse ran while paused"
    assert no_hscroll(page), "horizontal scroll in the claw machine"
    page.get_by_role("button", name="Walk away").click()
    page.get_by_role("button", name="Just pick").click()
    page.get_by_role("button", name="Insert coin").click()
    expect(page.locator(".cw-pod")).to_have_count(9)
    for _ in range(3):
        page.get_by_role("button", name="Skip for a coin").click()
    expect(page.get_by_role("heading", name="0 points.")).to_be_visible()
    expect(page.locator(".cw-haul li")).to_have_count(3)
    ctx.close()


def end_credits(browser):
    """The sample film plays itself, pauses, quizzes and ends; three finished games make a real film with a link that opens."""
    ctx, page = new_page(browser, "end credits", 390, 844)
    page.goto(BASE + "/?credits=1")
    page.get_by_role("button", name="Watch a sample").click()
    scene = page.locator(".ec-scene")
    poll(lambda: scene.get_attribute("data-scene") == "total", timeout=12, every=0.2, what="the film to move on by itself")
    page.get_by_role("button", name="Pause").click()
    page.wait_for_timeout(6500)
    expect(scene).to_have_attribute("data-scene", "total")
    page.get_by_role("button", name="Next scene").click(position={"x": 200, "y": 780})
    page.locator(".ec-quiz button", has_text="Doomscroll").click()
    expect(page.get_by_text("Called it")).to_be_visible()
    page.keyboard.press("Escape")
    expect(page.locator(".ec-play")).to_have_count(0)
    page.evaluate("""() => localStorage.setItem('three-clues-diary-v1', JSON.stringify({v:1,since:1,games:{claw:2,cap:1},hours:[],days:['2026-12-01'],right:9}))""")
    page.reload()
    page.get_by_role("button", name="Roll my film").click()
    for _ in range(9):
        page.keyboard.press("ArrowRight")
    page.get_by_label("Name on the poster").fill("Smoke")
    expect(page.get_by_role("button", name="Share my poster")).to_be_enabled()
    expect(page.get_by_role("img", name="Poster: Smoke as")).to_be_visible()
    assert no_hscroll(page), "horizontal scroll in End Credits"
    page.goto(BASE + "/?credits=1.a-5y-c-2o-v-9-5-b-d-2-3.4-6-h-5-3-1-0-2-0-3-8-0-7-6-4.895100001001300101223457&by=Maya")
    expect(page.get_by_role("heading", name="Maya sent you their film")).to_be_visible()
    ctx.close()


def tic_tac_show(browser):
    """The bot answers a move, and a texted game goes there and back by link without giving anyone a second go."""
    ctx, page = new_page(browser, "tic tac show", 360, 640)
    page.goto(BASE + "/?tic=1")
    page.get_by_role("button", name="Deal the board").click()
    cells, log = page.locator(".tt-cell"), page.locator(".tt-log li")
    expect(cells).to_have_count(9)
    cells.nth(4).click()
    expect(page.locator(".tt-choices button")).to_have_count(4)
    assert no_hscroll(page), "horizontal scroll in Tic Tac Show"
    page.locator(".tt-choices button").first.click()
    expect(log).to_have_count(2)
    page.get_by_role("button", name="Leave the board").click()
    page.get_by_role("button", name="Text a friend").click()
    page.get_by_label("Your name").fill("Maya")
    page.get_by_role("button", name="Type it").click()
    page.get_by_role("button", name="Make the first move").click()
    cells.nth(0).click()
    page.get_by_label("Name a title that fits both").fill("The Dark Knight Rises")
    page.keyboard.press("Enter")
    expect(page.get_by_role("button", name="Send my move")).to_be_visible()
    first = page.url
    ctx2, friend = new_page(browser, "tic tac show, friend", 390, 844)
    friend.goto(first)
    expect(friend.get_by_role("heading", name="Maya wants to play.")).to_be_visible()
    friend.get_by_role("button", name="Play my move").click()
    friend.locator(".tt-cell").nth(8).click()
    friend.get_by_role("button", name="Pass my turn").click()
    expect(friend.get_by_role("button", name="Send my move")).to_be_visible()
    reply = friend.url
    friend.goto(first)
    expect(friend.locator(".tt-log li")).to_have_count(2)
    page.goto(reply)
    expect(page.get_by_role("heading", name="Your move.")).to_be_visible()
    page.goto(BASE + "/?tic=broken.link")
    expect(page.get_by_text("That game link is broken")).to_be_visible()
    ctx.close()
    ctx2.close()


def beat_drop(browser):
    """The drop opens the next clue by itself, a pause freezes the track, and a set with no rhythm can be finished and scored."""
    ctx, page = new_page(browser, "beat drop", 360, 740)
    page.goto(BASE + "/?beat=mixed.abcd23.300&track=chase")
    page.get_by_role("button", name="Accept the challenge").click()
    expect(page.locator(".bd-pad")).to_have_count(4)
    clues = page.locator(".bd-clues li")
    expect(clues).to_have_count(2, timeout=T)  # nobody called a poster, so the drop brought clue 2
    page.get_by_role("button", name="Pause").click()
    score = page.locator(".bd-score").inner_text()
    page.wait_for_timeout(8000)  # longer than a whole phrase of this track
    expect(clues).to_have_count(2)
    assert score == page.locator(".bd-score").inner_text(), "the track ran while paused"
    assert no_hscroll(page), "horizontal scroll in Beat Drop"
    page.get_by_role("button", name="Keep playing").click()
    expect(clues).to_have_count(3, timeout=T)
    page.get_by_role("button", name="Pause").click()
    page.get_by_role("button", name="End the set").click()
    page.get_by_role("button", name="No rhythm").click()
    page.get_by_role("button", name="Start the set").click()
    for _ in range(8):
        page.get_by_role("button", name="Show clue 2").click()
        page.get_by_role("button", name="Show clue 3").click()
        page.get_by_role("button", name="Skip this one").click()
    expect(page.get_by_role("heading", name="0 points.")).to_be_visible(timeout=T)
    expect(page.locator(".bd-haul li")).to_have_count(8)
    ctx.close()


def short_fuse(browser):
    """A right poster passes the phone on, a wrong one burns the fuse, a pause stops it, and the last one standing wins."""
    ctx, page = new_page(browser, "short fuse", 360, 740)
    page.goto(BASE + "/?fuse=1")
    page.get_by_role("button", name="Remove player 3").click()
    page.get_by_label("Player 1 name").fill("Maya")
    page.get_by_label("Player 2 name").fill("Leo")
    page.get_by_role("button", name="1", exact=True).click()
    page.get_by_role("button", name="Short", exact=True).click()
    page.get_by_role("button", name="Light the fuse").click()
    hand, arena = page.locator(".fz-hand h2"), page.locator(".fz-arena")
    first = hand.inner_text()
    assert first in ("Maya", "Leo"), first
    page.wait_for_timeout(600)
    page.get_by_role("button", name="Light it").click()
    expect(page.locator(".fz-grid button")).to_have_count(6)
    assert no_hscroll(page), "horizontal scroll in Short Fuse"
    for i in range(6):  # a right poster hands the bomb over; enough wrong ones can set it off first
        if arena.get_attribute("data-phase") != "play":
            break
        page.locator(".fz-grid button").nth(i).click()
        page.wait_for_timeout(750)
    if arena.get_attribute("data-phase") == "hand":
        assert hand.inner_text() != first, "the bomb stayed put"
        page.get_by_role("button", name="got it").click()
        page.get_by_role("button", name="Pause").click()
        page.wait_for_timeout(23000)  # longer than the longest short fuse
        expect(arena).to_have_attribute("data-phase", "play")
        page.get_by_role("button", name="Resume").click()
    expect(arena).to_have_attribute("data-phase", "boom", timeout=30_000)
    page.wait_for_timeout(600)
    page.get_by_role("button", name="See the results").click()
    expect(page.get_by_role("heading", name="wins.")).to_be_visible(timeout=T)
    expect(page.locator(".fz-table li")).to_have_count(2)
    ctx.close()


def never_seen(browser):
    """One card differs, letting go hides it, a caught faker gets a last chance, and a refresh keeps the table."""
    ctx, page = new_page(browser, "never seen it", 360, 740)
    page.goto(BASE + "/?seen=1")
    page.get_by_role("button", name="Remove player 4").click()
    for i, name in enumerate(("Maya", "Leo", "Zed")):
        page.get_by_label(f"Player {i + 1} name").fill(name)
    page.get_by_role("button", name="Deal the cards").click()
    faker, titles = None, set()
    for name in ("Maya", "Leo", "Zed"):
        expect(page.locator(".ns-hand h2")).to_have_text(name)
        page.wait_for_timeout(500)
        page.get_by_role("button", name=f"I’m {name}").click()
        card = page.locator(".ns-card")
        expect(card).to_have_attribute("aria-pressed", "false")
        card.focus()
        page.keyboard.press("Enter")
        label = card.get_attribute("aria-label")
        if "never seen it" in label:
            assert faker is None, "two fakers in round one"
            faker = name
        else:
            titles.add(label)
        page.keyboard.press("Enter")
        expect(card).to_have_attribute("aria-pressed", "false")
        page.wait_for_timeout(400)
        page.locator(".ns-deal .ns-big").click()
    assert faker and len(titles) == 1, (faker, titles)
    expect(page.locator(".ns-ring li")).to_have_count(3)
    assert no_hscroll(page), "horizontal scroll in Never Seen It"
    page.wait_for_timeout(500)
    page.get_by_role("button", name="We know already").click()
    expect(page.locator(".ns-accuse")).to_be_visible(timeout=T)
    page.wait_for_timeout(500)
    page.locator(".ns-accuse li button", has_text=faker).click()
    expect(page.locator(".ns-stamp")).to_contain_text("Never", timeout=T)
    page.wait_for_timeout(500)
    page.get_by_role("button", name="One last chance").click()
    page.wait_for_timeout(500)
    film = next(iter(titles)).split(", ")[0]
    expect(page.locator(".ns-steal li")).to_have_count(6)
    assert any(t in film or film in t for t in page.locator(".ns-steal li b").all_inner_texts()), film
    page.locator(".ns-steal li button").first.click()
    expect(page.locator(".ns-verdict")).to_be_visible(timeout=T)
    page.reload()
    expect(page.get_by_text("Round 2 of 5 is waiting")).to_be_visible(timeout=T)
    page.get_by_role("button", name="Carry on").click()
    expect(page.locator(".ns-hud")).to_contain_text("Round 2")
    ctx.close()


def star_hop(browser):
    """A friend's link races their ghost, a hop survives a refresh, the navigator leads to the finish, and a broken link says so."""
    ctx, page = new_page(browser, "star hop", 360, 740)
    page.goto(BASE + "/?hop=kcse.fg92.long.t0.3nke_3-wy6n_6-fg92_9")
    expect(page.get_by_role("heading", name="Race your friend.")).to_be_visible()
    page.get_by_role("button", name="Launch").click()
    expect(page.get_by_role("img", name="You are 3 hops away.")).to_be_visible()
    expect(page.locator(".sh-ghost")).to_be_visible()
    page.get_by_role("button", name="Steven Spielberg").click()
    page.get_by_role("button", name="Hop to Saving Private Ryan, 1998").click()
    expect(page.get_by_role("heading", name="Closer!")).to_be_visible()
    assert no_hscroll(page), "horizontal scroll in Star Hop"
    page.reload()
    page.get_by_role("button", name="Carry on").click()
    expect(page.locator(".sh-here b")).to_have_text("Saving Private Ryan")
    page.get_by_role("button", name="Ask the navigator").click()
    expect(page.locator(".sh-names button[data-good=true]").first).to_be_visible()
    page.get_by_role("button", name="Matt Damon").click()
    page.get_by_role("button", name="Hop to Interstellar, 2014").or_(page.get_by_role("button", name="Hop to Oppenheimer, 2023")).first.click()
    page.get_by_role("button", name="Christopher Nolan").click()
    page.get_by_role("button", name="Hop to Interstellar, 2014, the finish").click()
    expect(page.get_by_role("heading", name="Touchdown!")).to_be_visible()
    expect(page.get_by_role("heading", name="Your friend’s flight")).to_be_visible()
    assert no_hscroll(page), "horizontal scroll in Star Hop results"
    page.goto(BASE + "/?hop=broken")
    expect(page.get_by_text("That link is broken")).to_be_visible()
    ctx.close()


def hot_takes(browser):
    """A bracket plays to a winner, survives a refresh, and its link asks a friend to call the picks."""
    ctx, page = new_page(browser, "hot takes", 360, 740)
    page.goto(BASE + "/?take=1")
    page.get_by_role("button", name="8", exact=True).click()
    page.get_by_role("button", name="Start", exact=True).click()
    expect(page.get_by_role("heading", name="Quarter-finals")).to_be_visible()
    assert no_hscroll(page), "horizontal scroll in Hot Takes"

    def call(times):
        for _ in range(times):
            page.locator(".tk-ring[data-live=true] .tk-side").first.click()
            page.wait_for_timeout(200)

    call(2)
    expect(page.get_by_text("Match 3 of 4")).to_be_visible()
    page.reload()
    page.get_by_role("button", name="Carry on, 5 to go").click()
    call(5)
    expect(page.get_by_role("heading", name="wins.")).to_be_visible()
    page.get_by_role("button", name="Pass the phone").click()
    page.locator(".tk-faces button").first.click()
    page.get_by_role("button", name="Lock in").click()
    call(7)
    # The first poster won every match, so calling the left side each time is a perfect read.
    expect(page.get_by_role("heading", name="Same brain.")).to_be_visible()
    assert no_hscroll(page), "horizontal scroll in Hot Takes results"
    page.goto(BASE + "/?take=broken")
    expect(page.get_by_text("That link is broken")).to_be_visible()
    ctx.close()


def jump_cut(browser):
    """Orders arrive, a pause holds the clock, doing nothing ends the run, and a dare deals the same cuts."""
    ctx, page = new_page(browser, "jump cut", 360, 740)
    page.goto(BASE + "/?jump=mixed.demo2.2")
    expect(page.get_by_text("Beat 2", exact=True)).to_be_visible()
    assert no_hscroll(page), "horizontal scroll in Jump Cut"
    page.get_by_role("button", name="Take the dare").click()
    lens = page.get_by_role("slider", name="Lens")
    expect(lens).to_be_visible()
    page.keyboard.press("Escape")
    expect(page.get_by_role("button", name="Keep rolling")).to_be_focused()
    page.wait_for_timeout(6000)
    page.get_by_role("button", name="Keep rolling").click()
    expect(lens).to_be_visible()
    before = lens.input_value()
    page.keyboard.press("ArrowLeft")
    page.keyboard.press("ArrowRight")
    page.keyboard.press("ArrowLeft" if int(before) > 50 else "ArrowRight")
    assert lens.input_value() != before, "the arrow keys did not turn the lens"
    # Nobody plays the rest, so three misses end it.
    expect(page.get_by_role("heading", name="clean cut")).to_be_visible(timeout=60000)
    expect(page.get_by_role("heading", name="Blooper reel")).to_be_visible()
    assert no_hscroll(page), "horizontal scroll in Jump Cut results"
    page.get_by_role("button", name="Change setup").click()
    page.get_by_role("button", name="Rehearse Focus").click()
    expect(lens).to_be_visible()
    page.goto(BASE + "/?jump=broken")
    expect(page.get_by_text("That link is broken")).to_be_visible()
    ctx.close()


def getting_warmer(browser):
    """A guess comes back as a temperature, a refresh keeps the hunt, and a movie hidden for a friend can be found."""
    ctx, page = new_page(browser, "getting warmer", 360, 740)
    page.goto(BASE + "/?warm=hits.abcd23.420")
    page.get_by_role("button", name="Start the hunt").click()
    trail = page.locator(".wm-trail li")
    guess = page.get_by_label("Your guess")
    guess.fill("zzzz")
    page.keyboard.press("Enter")
    expect(page.get_by_text("No guess spent")).to_be_visible()
    expect(trail).to_have_count(0)
    guess.fill("Titanic")
    page.keyboard.press("Enter")
    expect(trail).to_have_count(1)
    page.locator(".wm-ideas button").first.click()
    expect(trail).to_have_count(2)
    page.get_by_role("button", name="First letters").click()
    expect(page.locator(".wm-shape")).to_be_visible()
    assert no_hscroll(page), "horizontal scroll in Getting Warmer"
    page.reload()
    page.get_by_role("button", name="Carry on").click()
    expect(trail).to_have_count(2)
    page.get_by_role("button", name="Leave the hunt").click()
    page.get_by_role("button", name="Hide one for a friend").click()
    page.get_by_label("Which movie?").fill("Inception")
    page.keyboard.press("Enter")
    expect(page.get_by_role("button", name="Send the link")).to_be_visible()
    page.goto(BASE + "/?warm=broken")
    expect(page.get_by_text("That link is broken")).to_be_visible()
    ctx.close()


def main():
    print(f"E2E smoke test against {BASE}", flush=True)
    with sync_playwright() as p:
        browser = p.chromium.launch(headless=not os.environ.get("E2E_HEADED"))
        try:
            check("1. Home page", lambda: home(browser))
            check("2. Daily Premiere", lambda: daily(browser))
            check("3. Multiplayer room", lambda: multiplayer(browser))

            check("5. Daily Scratch, left early", lambda: scratch_early_exit(browser))
            check("6. Main Character, pause and resume", lambda: main_character(browser))
            check("7. Box Office, resumed", lambda: box_office_resume(browser))
            check("8. Sideways phone, Box Office and Left on Read", lambda: sideways(browser))
            check("9. Poster Packs on small and sideways phones", lambda: poster_packs(browser))
            check("10. Channel TV", lambda: channel_tv(browser))
            check("11. Claw Machine", lambda: claw_machine(browser))
            check("12. End Credits", lambda: end_credits(browser))
            check("13. Tic Tac Show", lambda: tic_tac_show(browser))
            check("14. Getting Warmer", lambda: getting_warmer(browser))
            check("15. Beat Drop", lambda: beat_drop(browser))
            check("16. Short Fuse", lambda: short_fuse(browser))
            check("17. Never Seen It", lambda: never_seen(browser))
            check("19. Star Hop", lambda: star_hop(browser))
            check("20. Hot Takes", lambda: hot_takes(browser))
            check("21. Jump Cut", lambda: jump_cut(browser))
            check("18. Tune-in", lambda: tune_in(browser))

            def prac():
                try:
                    practice(browser)
                except Skip as s:
                    raise SkipResult(str(s))
            try:
                prac()
                results.append(("4. Practice solo", "PASS", ""))
                print("PASS  4. Practice solo", flush=True)
            except SkipResult as s:
                results.append(("4. Practice solo", "SKIP", str(s)))
                print(f"SKIP  4. Practice solo: {s}", flush=True)
            except Exception as e:
                msg = str(e).strip().splitlines()[0] if str(e).strip() else repr(e)
                results.append(("4. Practice solo", "FAIL", msg))
                print(f"FAIL  4. Practice solo: {msg}", flush=True)
        finally:
            browser.close()
    failed = [r for r in results if r[1] == "FAIL"]
    print(f"\n{len(results) - len(failed)}/{len(results)} checks ok, {len(failed)} failed. Screenshots: {ART}")
    return 1 if failed else 0


class SkipResult(Exception):
    pass


if __name__ == "__main__":
    sys.exit(main())
