"""ClientEye lookup + optional headless UUID refresh (Playwright)."""

from __future__ import annotations

import json
import os
import re
import urllib.parse
import urllib.request
from pathlib import Path

ADS_URL = "https://www.vivastreet.co.uk/user/account/ads"
CLIENTYE_API = "https://ceye.app/vs-plugin-services.php"
UUID_ENV = "CLIENTYE_UUID"


def data_dir() -> Path:
    return Path(os.getenv("DATA_DIR") or "/data")


def uuid_path() -> Path:
    return data_dir() / "clienteye_uuid.txt"


def state_path() -> Path:
    return data_dir() / "vivastreet_state.json"


def saved_uuid() -> str:
    env = (os.getenv(UUID_ENV) or "").strip()
    if env:
        return env
    path = uuid_path()
    if not path.is_file():
        return ""
    try:
        return path.read_text().strip()
    except Exception:
        return ""


def write_uuid(uuid: str) -> None:
    if not uuid:
        return
    path = uuid_path()
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(uuid.strip())


def digits(phone: str) -> str:
    value = re.sub(r"\D", "", phone or "")
    if value.startswith("44") and len(value) > 10:
        return "0" + value[2:]
    return value


def fetch_reports(uuid: str, number: str) -> dict:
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


def format_reports(data: dict) -> str:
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


def lookup_number(phone: str) -> str:
    number = digits(phone)
    if len(number) < 10:
        return ""
    uuid = saved_uuid()
    if not uuid:
        uuid = refresh_uuid_from_session()
    if not uuid:
        return "Sign in again"
    try:
        data = fetch_reports(uuid, number)
    except Exception as exc:
        print("clienteye lookup:", exc)
        return "ClientEye lookup failed"
    return format_reports(data)


def _extract_clienteye_uuid(page) -> str:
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
            match = re.search(r"UUID=([^&]+)", src or "")
            if match:
                return match.group(1).strip()
        page.wait_for_timeout(250)
    return ""


def refresh_uuid_from_session() -> str:
    """Headless: open My Ads with saved cookies and pull ClientEye UUID."""
    path = state_path()
    if not path.is_file():
        return ""
    from playwright.sync_api import sync_playwright

    try:
        with sync_playwright() as p:
            browser = p.chromium.launch(headless=True)
            context = browser.new_context(storage_state=str(path))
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
                write_uuid(uuid)
            return uuid or ""
    except Exception as exc:
        print("clienteye uuid refresh:", exc)
        return ""


def status() -> dict:
    uuid = saved_uuid()
    has_state = state_path().is_file() and state_path().stat().st_size > 40
    if uuid:
        source = "env" if (os.getenv(UUID_ENV) or "").strip() else "file"
        return {
            "connected": True,
            "detail": f"Signed in ({source})",
            "has_session_state": has_state,
            "warning": "",
        }
    if has_state:
        return {
            "connected": False,
            "detail": "Session cookies saved — UUID missing (POST /refresh-uuid or /uuid)",
            "has_session_state": True,
            "warning": "ClientEye UUID missing — set CLIENTYE_UUID or refresh",
        }
    return {
        "connected": False,
        "detail": "Not signed in",
        "has_session_state": False,
        "warning": "ClientEye not connected — set CLIENTYE_UUID on this worker",
    }
