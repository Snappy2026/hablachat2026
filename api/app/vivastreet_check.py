"""Look up a caller's number via Vivastreet ClientEye.

Prefer the always-on Railway worker (CLIENTYE_WORKER_URL) so Playwright
stays off Vercel. Local Playwright remains a fallback for UUID sign-in/dev.
"""

import json
import os
import re
import threading
from pathlib import Path

import requests

STATE_PATH = Path(__file__).resolve().parents[1] / "data" / "vivastreet_state.json"
UUID_PATH = Path(__file__).resolve().parents[1] / "data" / "clienteye_uuid.txt"
LOGIN_URL = "https://www.vivastreet.co.uk/user/login"
ADS_URL = "https://www.vivastreet.co.uk/user/account/ads"
CLIENTYE_API = "https://ceye.app/vs-plugin-services.php"
UUID_ENV = "CLIENTYE_UUID"

_lock = threading.Lock()
_status = {"connected": False, "detail": "Not signed in", "warning": ""}
WARNING_KEY = "clienteye_warning"


def _worker_url() -> str:
    url = (os.getenv("CLIENTYE_WORKER_URL") or "").strip().rstrip("/")
    if url:
        return url
    try:
        from app.config import settings

        return (getattr(settings, "CLIENTYE_WORKER_URL", "") or "").strip().rstrip("/")
    except Exception:
        return ""


def _worker_key() -> str:
    key = (os.getenv("CLIENTYE_WORKER_KEY") or "").strip()
    if key:
        return key
    try:
        from app.config import settings

        return (getattr(settings, "CLIENTYE_WORKER_KEY", "") or "").strip()
    except Exception:
        return ""


def _worker_enabled() -> bool:
    return bool(_worker_url())


def _worker_headers() -> dict:
    key = _worker_key()
    return {"X-Api-Key": key, "Content-Type": "application/json"} if key else {"Content-Type": "application/json"}


def _worker_get(path: str) -> dict:
    res = requests.get(f"{_worker_url()}{path}", headers=_worker_headers(), timeout=20)
    res.raise_for_status()
    return res.json() if res.content else {}


def _worker_post(path: str, payload: dict) -> dict:
    res = requests.post(
        f"{_worker_url()}{path}",
        headers=_worker_headers(),
        json=payload,
        timeout=45,
    )
    res.raise_for_status()
    return res.json() if res.content else {}


_IGNORE_COOKIES = {
    "__cflb",
    "__cf_bm",
    "cf_clearance",
    "__ps_r",
    "__ps_sr",
    "__ps_lu",
    "__ps_slu",
    "__ps_did",
    "__ps_fva",
}


def _saved_uuid() -> str:
    env = (os.getenv(UUID_ENV) or "").strip()
    if env:
        return env
    if not UUID_PATH.is_file():
        return ""
    try:
        return UUID_PATH.read_text().strip()
    except Exception:
        return ""


def _write_uuid(uuid: str) -> None:
    if not uuid:
        return
    UUID_PATH.parent.mkdir(parents=True, exist_ok=True)
    UUID_PATH.write_text(uuid.strip())


def session_saved() -> bool:
    """True when ClientEye UUID is known, worker is connected, or local cookies exist."""
    if _worker_enabled():
        try:
            data = _worker_get("/status")
            if data.get("connected"):
                return True
        except Exception as exc:
            print("clienteye worker status:", exc)
    if _saved_uuid():
        return True
    if not STATE_PATH.is_file() or STATE_PATH.stat().st_size < 40:
        return False
    try:
        data = json.loads(STATE_PATH.read_text())
        cookies = data.get("cookies") or []
        useful = [
            c.get("name", "")
            for c in cookies
            if c.get("name") and c.get("name") not in _IGNORE_COOKIES
        ]
        return len(useful) >= 1
    except Exception:
        return False


def _read_warning() -> str:
    try:
        from app.database import SessionLocal
        from app.models import BotSetting

        db = SessionLocal()
        try:
            row = db.query(BotSetting).filter(BotSetting.key == WARNING_KEY).first()
            return (row.value or "").strip() if row else ""
        finally:
            db.close()
    except Exception:
        with _lock:
            return (_status.get("warning") or "").strip()


def _set_warning(message: str) -> None:
    text = (message or "").strip()
    with _lock:
        _status["warning"] = text
    try:
        from app.database import SessionLocal
        from app.models import BotSetting

        db = SessionLocal()
        try:
            row = db.query(BotSetting).filter(BotSetting.key == WARNING_KEY).first()
            if row:
                row.value = text
            else:
                db.add(BotSetting(key=WARNING_KEY, value=text))
            db.commit()
        finally:
            db.close()
    except Exception as exc:
        print("clienteye warning save:", exc)


def _clear_warning() -> None:
    _set_warning("")


def status() -> dict:
    warning = _read_warning()
    if _worker_enabled():
        try:
            data = _worker_get("/status")
            if data.get("connected"):
                # Drop stale local warnings once the Railway worker is healthy.
                if warning:
                    _clear_warning()
                warning = ""
            data["warning"] = warning or (data.get("warning") or "")
            data["detail"] = f"Worker: {data.get('detail') or 'ok'}"
            data["connected"] = bool(data.get("connected"))
            return data
        except Exception as exc:
            print("clienteye worker status:", exc)
            return {
                "connected": False,
                "detail": "ClientEye worker unreachable",
                "warning": warning or f"Worker error: {exc}",
            }
    with _lock:
        if _status["detail"].startswith("Waiting for you to sign in"):
            out = dict(_status)
            out["warning"] = warning or out.get("warning") or ""
            return out
        if _saved_uuid():
            detail = "Signed in (cloud)" if os.getenv(UUID_ENV) else "Signed in"
            return {
                "connected": True,
                "detail": detail,
                "warning": warning,
            }
        if session_saved():
            return {
                "connected": True,
                "detail": _status["detail"] if _status["connected"] else "Signed in",
                "warning": warning,
            }
        if _status["connected"] and not session_saved():
            _status["connected"] = False
            _status["detail"] = "Not signed in"
        out = dict(_status)
        out["warning"] = warning or "ClientEye not connected — inbound number checks are off"
        out["connected"] = False
        return out


def _digits(phone: str) -> str:
    digits = re.sub(r"\D", "", phone or "")
    if digits.startswith("44") and len(digits) > 10:
        return "0" + digits[2:]
    return digits


def _looks_logged_in(page) -> bool:
    """Require leaving the login URL and seeing a real logout/my-ads control."""
    url = (page.url or "").lower()
    if "/user/login" in url or "/login" in url:
        return False
    logout = page.get_by_role("link", name=re.compile(r"^(log\s*out|sign\s*out)$", re.I))
    if logout.count():
        return True
    # Fallback: header logout button/text, not footer marketing copy.
    for loc in (
        page.locator("a, button").filter(has_text=re.compile(r"^\s*(log\s*out|sign\s*out)\s*$", re.I)),
        page.get_by_role("link", name=re.compile(r"my ads", re.I)),
    ):
        if loc.count() and loc.first.is_visible():
            # Still reject if we remain on the login form.
            if page.locator("input[type='password']").count() and "/user/" in url and "login" in url:
                return False
            if loc.first.inner_text().strip().lower() in ("log out", "logout", "sign out", "signout"):
                return True
            if "my ads" in loc.first.inner_text().strip().lower() and "login" not in url:
                return True
    return False


def connect_session(timeout_s: int = 900) -> None:
    """Open Vivastreet so a person can sign in once, then keep that session.

    Stays open until a real Log out / Sign out control appears (not My Account).
    """
    import time
    from playwright.sync_api import sync_playwright

    STATE_PATH.parent.mkdir(parents=True, exist_ok=True)
    if STATE_PATH.exists():
        STATE_PATH.unlink()
    with _lock:
        _status["connected"] = False
        _status["detail"] = "Waiting for you to sign in — browser stays open until Log out appears"
    browser = None
    try:
        with sync_playwright() as p:
            try:
                browser = p.chromium.launch(
                    channel="chrome",
                    headless=False,
                    ignore_default_args=["--enable-automation"],
                    args=["--disable-blink-features=AutomationControlled", "--start-maximized"],
                )
            except Exception:
                browser = p.chromium.launch(
                    headless=False,
                    ignore_default_args=["--enable-automation"],
                    args=["--disable-blink-features=AutomationControlled", "--start-maximized"],
                )
            context = browser.new_context(
                no_viewport=True,
                user_agent=(
                    "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) "
                    "AppleWebKit/537.36 (KHTML, like Gecko) "
                    "Chrome/120.0.0.0 Safari/537.36"
                ),
                locale="en-GB",
            )
            page = context.new_page()
            page.add_init_script(
                "Object.defineProperty(navigator, 'webdriver', { get: () => undefined });"
            )
            page.goto(LOGIN_URL, wait_until="domcontentloaded")

            page.evaluate(
                """() => {
                  const note = document.createElement('div');
                  note.textContent = 'HablaChat: sign in now. Window stays open until Log out appears.';
                  note.style.cssText = 'position:fixed;z-index:2147483647;left:12px;right:12px;top:12px;padding:12px 16px;background:#351e2b;color:#fff5f7;font:14px/1.4 sans-serif;border-radius:10px;border:1px solid #ed87a5;box-shadow:0 8px 24px rgba(0,0,0,.35)';
                  document.body.appendChild(note);
                }"""
            )
            deadline = time.time() + timeout_s
            logged_in = False
            while time.time() < deadline:
                url = (page.url or "").lower()
                still_login = ("/user/login" in url) or (
                    page.locator("input[type='password']").count() > 0 and "login" in url
                )
                logout = page.locator("a, button").filter(
                    has_text=re.compile(r"^\s*(log\s*out|sign\s*out)\s*$", re.I)
                )
                has_logout = False
                try:
                    has_logout = logout.count() > 0 and logout.first.is_visible()
                except Exception:
                    has_logout = False
                if (not still_login) and has_logout:
                    logged_in = True
                    break
                time.sleep(1.5)
            if not logged_in:
                raise TimeoutError("Timed out waiting for Vivastreet Log out link")
            page.wait_for_timeout(2000)
            link = page.get_by_role("link", name=re.compile(r"my ads", re.I))
            if link.count() and link.first.is_visible():
                link.first.click()
                page.wait_for_load_state("domcontentloaded")
                page.wait_for_timeout(1500)
            context.storage_state(path=str(STATE_PATH))
            try:
                page.goto(ADS_URL, wait_until="domcontentloaded", timeout=60000)
                page.wait_for_timeout(1500)
            except Exception:
                pass
            uuid = _extract_clienteye_uuid(page)
            if uuid:
                _write_uuid(uuid)
                _clear_warning()
            if not session_saved():
                raise RuntimeError("Signed in visually but no login cookies were saved — try again")
            browser.close()
            browser = None
        with _lock:
            _status["connected"] = True
            _status["detail"] = "Signed in"
            _status["warning"] = ""
        if _saved_uuid():
            _clear_warning()
    except Exception as exc:
        with _lock:
            _status["connected"] = session_saved()
            _status["detail"] = "Sign-in did not finish" if not session_saved() else "Signed in"
        raise exc
    finally:
        # If something failed mid-flight, leave the window alone; Playwright context exit closes it.
        pass



def start_connect() -> dict:
    if _worker_enabled():
        st = status()
        if st.get("connected"):
            return st
        with _lock:
            _status["connected"] = False
            _status["detail"] = (
                "Use Railway worker: set CLIENTYE_UUID there (or POST /uuid). "
                "Interactive browser sign-in is local-only."
            )
        _set_warning(
            "ClientEye worker has no UUID — set CLIENTYE_UUID on Railway or POST /uuid with X-Api-Key"
        )
        return status()
    try:
        import playwright  # noqa: F401
    except ImportError:
        with _lock:
            _status["connected"] = False
            _status["detail"] = "Browser checker is not installed on this server — deploy clienteye-worker on Railway"
        return status()
    with _lock:
        waiting = _status["detail"].startswith("Waiting for you to sign in")
        if waiting:
            return status()
        if session_saved() and _status.get("connected"):
            return {"connected": True, "detail": "Signed in"}
        _status["detail"] = "Waiting for you to sign in — browser stays open until login finishes"
        _status["connected"] = False
    threading.Thread(target=_connect_worker, daemon=True).start()
    return status()



def _connect_worker() -> None:
    try:
        connect_session()
    except Exception as exc:
        print("vivastreet sign-in:", exc)


def lookup_number(phone: str) -> str:
    """Query ClientEye for reports on a phone number. Returns a short note."""
    if _worker_enabled():
        try:
            data = _worker_post("/lookup", {"phone": phone})
            note = (data.get("note") or "").strip()
            if note in ("Sign in again", "ClientEye lookup failed"):
                _set_warning(
                    "ClientEye worker needs UUID"
                    if note == "Sign in again"
                    else f"ClientEye lookup failed via worker"
                )
            elif note:
                _clear_warning()
            return note
        except Exception as exc:
            print("clienteye worker lookup:", exc)
            _set_warning(f"ClientEye worker lookup failed: {exc}")
            return "ClientEye lookup failed"
    number = _digits(phone)
    if len(number) < 10:
        return ""
    uuid = _saved_uuid() or _refresh_uuid_from_session()
    if not uuid:
        with _lock:
            _status["connected"] = False
            _status["detail"] = "Sign in again"
        _set_warning("ClientEye UUID missing — reconnect Client Verifications")
        return "Sign in again"
    try:
        data = _fetch_reports(uuid, number)
    except Exception as exc:
        print("clienteye lookup:", exc)
        _set_warning(f"ClientEye lookup failed: {exc}")
        return "ClientEye lookup failed"
    note = _format_reports(data)
    if note == "ClientEye lookup failed":
        _set_warning("ClientEye returned an invalid response")
    else:
        _clear_warning()
    return note


def _fetch_reports(uuid: str, number: str) -> dict:
    import urllib.parse
    import urllib.request

    portal = f"https://portal-limited.ceye.app/?UUID={uuid}"
    body = urllib.parse.urlencode(
        {
            "CAServ": "CAFetchReports",
            "ReporterUniqueID": uuid,
            "PhoneNumer": number,  # ClientEye's own misspelling
            "URL": portal.replace("&", "*"),
            "lang": "en",
        }
    ).encode()
    req = urllib.request.Request(
        CLIENTYE_API,
        data=body,
        method="POST",
        headers={
            "Content-Type": "application/x-www-form-urlencoded",
            "Origin": "https://portal-limited.ceye.app",
            "Referer": portal,
            "User-Agent": (
                "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) "
                "AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36"
            ),
        },
    )
    with urllib.request.urlopen(req, timeout=30) as resp:
        return json.loads(resp.read().decode("utf-8", errors="replace") or "{}")


def _format_reports(data: dict) -> str:
    if not isinstance(data, dict):
        return "ClientEye lookup failed"
    if str(data.get("success", "")).lower() != "true":
        return "Clear"
    reports = data.get("reportslist") or []
    if not reports:
        return "Clear"
    parts = []
    for rep in reports[:4]:
        if not isinstance(rep, dict):
            continue
        if str(rep.get("success", "")).lower() == "false":
            continue
        kind = (rep.get("ReportType") or rep.get("OrgReportType") or "Report").strip()
        desc = (rep.get("ReportDescription") or "").strip()
        area = (rep.get("ReporterArea") or "").strip()
        when = (rep.get("ReportSubmissionDate") or "").strip()
        bit = kind
        if when:
            bit += f" ({when})"
        if area:
            bit += f" — {area}"
        if desc:
            bit += f": {desc}"
        parts.append(bit.strip(" :—"))
    if not parts:
        return "Clear"
    return "Report: " + " | ".join(parts)[:400]


def _refresh_uuid_from_session() -> str:
    """Open My Ads with saved cookies and pull the ClientEye UUID from Check Now."""
    if not STATE_PATH.is_file():
        return ""
    from playwright.sync_api import sync_playwright

    try:
        with sync_playwright() as p:
            try:
                browser = p.chromium.launch(channel="chrome", headless=True)
            except Exception:
                browser = p.chromium.launch(headless=True)
            context = browser.new_context(storage_state=str(STATE_PATH))
            page = context.new_page()
            page.goto(ADS_URL, wait_until="domcontentloaded", timeout=60000)
            page.wait_for_timeout(2000)
            body = (page.inner_text("body") or "").lower()
            if "log out" not in body and "logout" not in body:
                browser.close()
                return ""
            uuid = _extract_clienteye_uuid(page)
            browser.close()
            if uuid:
                _write_uuid(uuid)
            return uuid or ""
    except Exception as exc:
        print("clienteye uuid refresh:", exc)
        return ""


def _extract_clienteye_uuid(page) -> str:
    """Slide to Check Now, open ClientEye, return UUID from the iframe src."""
    try:
        page.locator('button:text-is("Ok")').first.click(timeout=1500)
        page.wait_for_timeout(400)
    except Exception:
        pass
    for _ in range(12):
        box = page.evaluate(
            """() => {
              const b = [...document.querySelectorAll('button')]
                .find(x => /check\\s*now/i.test(x.innerText || ''));
              if (!b) return null;
              const r = b.getBoundingClientRect();
              return {x: r.x, y: r.y};
            }"""
        )
        if box and 0 <= box["x"] <= 1200:
            break
        page.evaluate(
            """() => document.querySelector('button[aria-label="Previous banner"]')?.click()"""
        )
        page.wait_for_timeout(450)
    page.evaluate(
        """() => {
          const b = [...document.querySelectorAll('button')]
            .find(x => /check\\s*now/i.test(x.innerText || ''));
          b && b.click();
        }"""
    )
    for _ in range(40):
        srcs = page.evaluate(
            """() => [...document.querySelectorAll('iframe')].map(e => e.src || '')"""
        )
        for src in srcs:
            m = re.search(r"UUID=([^&]+)", src or "")
            if m:
                return m.group(1).strip()
        page.wait_for_timeout(250)
    return ""
