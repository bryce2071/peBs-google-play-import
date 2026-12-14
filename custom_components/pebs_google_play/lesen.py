"""Eine Mail lesen: Beleg (google.py), Ereignis (nachrichten.py), Mail ohne Bedeutung – ohne Home Assistant."""

from __future__ import annotations

from typing import Any

from . import google, nachrichten
from .const import NACHRICHTEN_VERSION
from .hilfen import kurz_id


def leser_version() -> str:
    return f"{google.LESER_VERSION}.{NACHRICHTEN_VERSION}"


def mail_lesen(quelle: str, mail: dict[str, Any]) -> tuple[str | None, dict[str, Any] | None]:
    """Mail → („beleg“, Beleg), („ereignis“, Ereignis), („info“, None) für Mails ohne Bedeutung oder (None, None)."""
    uid = str(mail.get("uid") or "")
    if quelle == "play":
        b = google.play_lesen(mail, probe=True, guthaben=True)
        if b and b.get("art") == "probe_start":
            return "ereignis", {**b, "id": f"ev{uid}"}
        if b:
            b["id"] = f"pl{uid or kurz_id(b.get('nr'), b['datum'], b['betrag'])}"
            return "beleg", b
        e = nachrichten.lesen(mail)
        if e:
            return "ereignis", e
        return ("info", None) if nachrichten.ohne_bedeutung(mail) else (None, None)
    b = google.mail_lesen("paypal", mail)
    return ("beleg", b) if b else ("info", None)
