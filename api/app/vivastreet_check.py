"""Look up a caller's number on the signed-in Vivastreet My Ads page."""

import re
import threading
from pathlib import Path

STATE_PATH = Path(__file__).resolve().parents[1] / "data" / "vivastreet_state.json"
LOGIN_URL = "https://www.vivastreet.co.uk/user/login"

_lock = threading.Lock()
_status = {"connected": False, "detail": "Not signed in"}


def session_saved() -> bool:
    return STATE_PATH.is_file() and STATE_PATH.stat().st_size > 20


def status() -> dict:
    with _lock:
        if session_saved() and _status["detail"] != "Waiting for you to sign in":
            return {"connected": True, "detail": _status["detail"] if _status["connected"] else "Signed in"}
        return dict(_status)


def _digits(phone: str) -> str:
    digits = re.sub(r"\D", "", phone or "")
    if digits.startswith("44") and len(digits) > 10:
        return "0" + digits[2:]
    return digits


def connect_session(timeout_s: int = 240) -> None:
    """Open Vivastreet so a person can sign in once, then keep that session."""
    from playwright.sync_api import sync_playwright

    STATE_PATH.parent.mkdir(parents=True, exist_ok=True)
    with _lock:
        _status["connected"] = False
        _status["detail"] = "Waiting for you to sign in"
    try:
        with sync_playwright() as p:
            browser = p.chromium.launch(headless=False)
            context = browser.new_context()
            page = context.new_page()
            page.goto(LOGIN_URL, wait_until="domcontentloaded")
            page.wait_for_function(
                """() => {
                    const t = (document.body && document.body.innerText || '').toLowerCase();
                    return t.includes('my ads') || t.includes('log out') || t.includes('logout');
                }""",
                timeout=timeout_s * 1000,
            )
            link = page.get_by_role("link", name=re.compile(r"my ads", re.I))
            if link.count():
                link.first.click()
                page.wait_for_timeout(1200)
            context.storage_state(path=str(STATE_PATH))
            browser.close()
        with _lock:
            _status["connected"] = True
            _status["detail"] = "Signed in"
    except Exception as exc:
        with _lock:
            _status["connected"] = session_saved()
            _status["detail"] = "Sign-in did not finish" if not session_saved() else "Signed in"
        raise exc


def start_connect() -> dict:
    try:
        import playwright  # noqa: F401
    except ImportError:
        with _lock:
            _status["connected"] = False
            _status["detail"] = "Browser checker is not installed on this server"
        return status()
    if session_saved():
        with _lock:
            _status["connected"] = True
            _status["detail"] = "Signed in"
        return status()
    with _lock:
        if _status["detail"] == "Waiting for you to sign in":
            return status()
        _status["detail"] = "Waiting for you to sign in"
        _status["connected"] = False
    threading.Thread(target=_connect_worker, daemon=True).start()
    return status()


def _connect_worker() -> None:
    try:
        connect_session()
    except Exception as exc:
        print("vivastreet sign-in:", exc)


def lookup_number(phone: str) -> str:
    """Search the saved Vivastreet session and return a short result."""
    if not session_saved():
        return ""
    number = _digits(phone)
    if len(number) < 10:
        return ""
    from playwright.sync_api import sync_playwright

    with sync_playwright() as p:
        browser = p.chromium.launch(headless=True)
        context = browser.new_context(storage_state=str(STATE_PATH))
        page = context.new_page()
        page.goto("https://www.vivastreet.co.uk/", wait_until="domcontentloaded", timeout=45000)
        body = (page.inner_text("body") or "")
        lowered = body.lower()
        if "my ads" not in lowered and ("log in" in lowered or "login" in lowered):
            browser.close()
            with _lock:
                _status["connected"] = False
                _status["detail"] = "Sign in again"
            return "Sign in again"
        link = page.get_by_role("link", name=re.compile(r"my ads", re.I))
        if link.count():
            link.first.click()
            page.wait_for_load_state("domcontentloaded")
        page.wait_for_timeout(800)
        found = _open_clienteye(page)
        if not found:
            browser.close()
            return "Search not on this page"
        filled = _fill_number(page, number)
        if not filled:
            browser.close()
            return "Search not on this page"
        page.wait_for_timeout(2500)
        note = _read_result(page, number)
        browser.close()
        return note


def _open_clienteye(page) -> bool:
    for _ in range(8):
        text = (page.inner_text("body") or "")
        if re.search(r"client\s*eye", text, re.I):
            return True
        nxt = page.locator("button, a").filter(has_text=re.compile(r"^(>|›|next)$", re.I))
        if nxt.count():
            nxt.first.click()
            page.wait_for_timeout(400)
            continue
        return False
    return bool(re.search(r"client\s*eye", page.inner_text("body") or "", re.I))


def _fill_number(page, number: str) -> bool:
    box = page.locator(
        "input[type='tel'], input[type='search'], input[name*='phone' i], "
        "input[placeholder*='number' i], input[placeholder*='phone' i], input[placeholder*='search' i]"
    )
    if not box.count():
        box = page.locator("input[type='text']")
    if not box.count():
        return False
    target = box.first
    target.click()
    target.fill(number)
    button = page.get_by_role("button", name=re.compile(r"search|check|find", re.I))
    if button.count():
        button.first.click()
    else:
        target.press("Enter")
    return True


def _read_result(page, number: str) -> str:
    text = page.inner_text("body") or ""
    lines = [line.strip() for line in text.splitlines() if line.strip()]
    interesting = []
    for line in lines:
        low = line.lower()
        if number in re.sub(r"\D", "", line) or any(
            word in low for word in ("report", "no report", "no result", "not found", "timewaster", "no-show", "no show")
        ):
            interesting.append(line)
    snippet = " ".join(interesting[:4])[:400]
    if re.search(r"\bno reports?\b|\bno result\b|\bnot found\b|\b0 reports?\b", snippet, re.I):
        return "Clear"
    if re.search(r"report", snippet, re.I):
        return f"Report: {snippet}"
    if snippet:
        return snippet
    return "Clear"
