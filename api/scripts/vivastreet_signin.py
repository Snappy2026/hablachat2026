#!/usr/bin/env python3
"""Sign in to Vivastreet using a normal Chrome window (Cloudflare-friendly).

1. Starts real Chrome with a dedicated profile (not Playwright-driven).
2. You complete Cloudflare + login in that window.
3. After Log out appears, this script saves cookies for ClientEye.
"""

import re
import subprocess
import sys
import time
import traceback
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))

from app.vivastreet_check import (  # noqa: E402
    STATE_PATH,
    LOGIN_URL,
    ADS_URL,
    lookup_number,
    session_saved,
    status,
    _lock,
    _status,
    _extract_clienteye_uuid,
    _write_uuid,
)

PROFILE_DIR = ROOT / "data" / "viva-chrome-profile"
CDP_PORT = 9222
CHROME = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"


def _chrome_running_on_port() -> bool:
    import urllib.request
    try:
        with urllib.request.urlopen(f"http://127.0.0.1:{CDP_PORT}/json/version", timeout=1) as r:
            return r.status == 200
    except Exception:
        return False


def _start_chrome() -> subprocess.Popen:
    PROFILE_DIR.mkdir(parents=True, exist_ok=True)
    cmd = [
        CHROME,
        f"--remote-debugging-port={CDP_PORT}",
        f"--user-data-dir={PROFILE_DIR}",
        "--no-first-run",
        "--no-default-browser-check",
        LOGIN_URL,
    ]
    return subprocess.Popen(cmd, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)


def main() -> int:
    from playwright.sync_api import sync_playwright

    if STATE_PATH.exists():
        STATE_PATH.unlink()
    STATE_PATH.parent.mkdir(parents=True, exist_ok=True)

    with _lock:
        _status["connected"] = False
        _status["detail"] = "Waiting for you to sign in in normal Chrome"

    print("Starting normal Google Chrome (not test browser)…", flush=True)
    print("Complete Cloudflare, then sign in.", flush=True)
    print("This script waits until Log out appears (max 20 min).", flush=True)

    chrome = None
    if not _chrome_running_on_port():
        chrome = _start_chrome()
        # Wait for CDP
        for _ in range(40):
            if _chrome_running_on_port():
                break
            time.sleep(0.25)
        if not _chrome_running_on_port():
            print("FAILED: Chrome did not open debugging port", flush=True)
            return 1
    else:
        print("Reusing Chrome already on port 9222", flush=True)

    deadline = time.time() + 20 * 60
    try:
        with sync_playwright() as p:
            browser = p.chromium.connect_over_cdp(f"http://127.0.0.1:{CDP_PORT}")
            context = browser.contexts[0] if browser.contexts else browser.new_context()
            page = context.pages[0] if context.pages else context.new_page()
            try:
                if "vivastreet" not in (page.url or "").lower():
                    page.goto(LOGIN_URL, wait_until="domcontentloaded", timeout=90000)
            except Exception:
                page = context.new_page()
                page.goto(LOGIN_URL, wait_until="domcontentloaded", timeout=90000)

            logged_in = False
            last_beat = 0
            while time.time() < deadline:
                now = time.time()
                if now - last_beat >= 15:
                    print(
                        f"Still waiting… {int(deadline - now)}s left. "
                        "Finish Cloudflare + login in the Chrome window.",
                        flush=True,
                    )
                    last_beat = now

                # Prefer any page in the context that looks logged in
                pages = list(context.pages) or [page]
                for pg in pages:
                    try:
                        url = (pg.url or "").lower()
                    except Exception:
                        continue
                    pwd = 0
                    try:
                        pwd = pg.locator("input[type='password']").count()
                    except Exception:
                        pwd = 0
                    still_login = ("/user/login" in url) or (pwd > 0 and "login" in url)
                    logout = pg.locator("a, button").filter(
                        has_text=re.compile(r"^\s*(log\s*out|sign\s*out)\s*$", re.I)
                    )
                    has_logout = False
                    try:
                        has_logout = logout.count() > 0 and logout.first.is_visible()
                    except Exception:
                        has_logout = False
                    if (not still_login) and has_logout:
                        page = pg
                        logged_in = True
                        break
                if logged_in:
                    break
                time.sleep(1.5)

            if not logged_in:
                raise TimeoutError("Timed out waiting for Vivastreet Log out link")

            time.sleep(2)
            link = page.get_by_role("link", name=re.compile(r"my ads", re.I))
            if link.count():
                try:
                    if link.first.is_visible():
                        link.first.click()
                        page.wait_for_load_state("domcontentloaded")
                        time.sleep(1.5)
                except Exception:
                    pass

            context.storage_state(path=str(STATE_PATH))
            try:
                if "/user/account/ads" not in (page.url or ""):
                    page.goto(ADS_URL, wait_until="domcontentloaded", timeout=60000)
                    time.sleep(1.5)
            except Exception:
                pass
            uuid = _extract_clienteye_uuid(page)
            if uuid:
                _write_uuid(uuid)
                print("ClientEye UUID", uuid, flush=True)
            if not session_saved():
                raise RuntimeError("Login looked OK but no auth cookies were saved")

            # Leave Chrome open; just disconnect Playwright
            browser.close()

        with _lock:
            _status["connected"] = True
            _status["detail"] = "Signed in"
        print("SUCCESS", status(), flush=True)
        print("LOOKUP clear", repr(lookup_number("+447709067728")), flush=True)
        print("LOOKUP sample", repr(lookup_number("07123456789")), flush=True)
        print("You can close the Chrome window now.", flush=True)
        return 0
    except Exception as exc:
        traceback.print_exc()
        with _lock:
            _status["connected"] = session_saved()
            _status["detail"] = "Sign-in did not finish" if not session_saved() else "Signed in"
        print("FAILED", type(exc).__name__, exc, flush=True)
        return 1
    finally:
        # Do not kill Chrome — user may still need it if failed mid-way.
        _ = chrome


if __name__ == "__main__":
    raise SystemExit(main())
