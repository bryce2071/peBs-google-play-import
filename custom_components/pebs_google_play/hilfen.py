"""Kleine Hilfen ohne Home Assistant: Datum, Beträge, Namen (wie in peBs Kontoauszüge)."""

from __future__ import annotations

import datetime as dt
import hashlib
import re
import statistics
from typing import Any

MONATSNAMEN = ("Januar", "Februar", "März", "April", "Mai", "Juni", "Juli", "August", "September", "Oktober",
               "November", "Dezember")


def tag(iso: str | dt.date) -> dt.date:
    if isinstance(iso, dt.date):
        return iso
    return dt.date.fromisoformat(str(iso)[:10])


def monat(iso: str) -> str:
    return str(iso)[:7]


def monat_plus(m: str, n: int) -> str:
    j, mo = int(m[:4]), int(m[5:7])
    gesamt = j * 12 + (mo - 1) + n
    return f"{gesamt // 12:04d}-{gesamt % 12 + 1:02d}"


def monate_zwischen(von: str, bis: str) -> list[str]:
    aus, m = [], monat(von)
    while m <= monat(bis):
        aus.append(m)
        m = monat_plus(m, 1)
    return aus


def monatsname(m: str, kurz: bool = False) -> str:
    name = MONATSNAMEN[int(m[5:7]) - 1]
    return (name[:3] if kurz else name) + f" {m[:4]}"


def plus_tage(iso: str, n: int) -> str:
    return (tag(iso) + dt.timedelta(days=n)).isoformat()


def plus_monate(iso: str, n: int, tag_im_monat: int | None = None) -> str:
    """Datum n Monate später; der Tag wird auf das Monatsende begrenzt (31.01. + 1 Monat = 28./29.02.)."""
    d = tag(iso)
    m = monat_plus(d.isoformat()[:7], n)
    j, mo = int(m[:4]), int(m[5:7])
    letzter = (dt.date(j + (mo == 12), mo % 12 + 1, 1) - dt.timedelta(days=1)).day
    return dt.date(j, mo, min(tag_im_monat or d.day, letzter)).isoformat()


def tage(a: str, b: str) -> int:
    """Tage von a bis b."""
    return (tag(b) - tag(a)).days


def r2(x: float | None) -> float | None:
    return None if x is None else round(float(x) + 0.0, 2)


def eur(x: float | None, nachkomma: int = 2) -> str:
    if x is None:
        return "–"
    s = f"{abs(x):,.{nachkomma}f}".replace(",", "X").replace(".", ",").replace("X", ".")
    return ("−" if x < 0 else "") + s + " €"


def prozent(x: float | None, nachkomma: int = 0) -> str:
    if x is None:
        return "–"
    return f"{x * 100:.{nachkomma}f}".replace(".", ",") + " %"


def median(werte: list[float]) -> float | None:
    w = [x for x in werte if x is not None]
    return statistics.median(w) if w else None


def kurz_id(*teile: Any, laenge: int = 10) -> str:
    return hashlib.sha1("|".join(str(t) for t in teile).encode()).hexdigest()[:laenge]


_UMLAUTE = (("ä", "ae"), ("ö", "oe"), ("ü", "ue"), ("ß", "ss"), ("é", "e"), ("è", "e"), ("á", "a"), ("à", "a"))


def text_norm(s: Any) -> str:
    t = str(s or "").lower()
    for a, b in _UMLAUTE:
        t = t.replace(a, b)
    return t


def slug(s: Any) -> str:
    t = text_norm(s)
    t = re.sub(r"[^a-z0-9]+", "_", t).strip("_")
    return t[:40] or "app"


def datum_de(iso: Any) -> str:
    """2026-09-01 → 01.09.2026 (ein Monat 2026-09 → 09/2026)."""
    s = str(iso or "")
    if len(s) >= 10 and s[4] == "-" and s[7] == "-":
        return f"{s[8:10]}.{s[5:7]}.{s[:4]}"
    if len(s) == 7 and s[4] == "-":
        return f"{s[5:7]}/{s[:4]}"
    return s


def plus_zyklus(iso: str, zyklus: str, n: int = 1, tag_im_monat: int | None = None) -> str | None:
    """Datum n Abo-Zeiträume später: „Monat“, „Jahr“, „3 Monate“, „2 Jahre“, „Woche“, „Quartal“; None bei unbekannt."""
    m = re.fullmatch(r"(?:(\d+) )?(Monat|Monate|Jahr|Jahre|Woche|Wochen|Quartal|Quartale|Tag|Tage)", str(zyklus or ""))
    if not m:
        return None
    zahl = int(m.group(1) or 1) * n
    e = m.group(2)
    if e.startswith("Monat"):
        return plus_monate(iso, zahl, tag_im_monat)
    if e.startswith("Quartal"):
        return plus_monate(iso, 3 * zahl, tag_im_monat)
    if e.startswith("Jahr"):
        return plus_monate(iso, 12 * zahl, tag_im_monat)
    return plus_tage(iso, (7 if e.startswith("Woche") else 1) * zahl)


def je_monat(preis: float | None, zyklus: str) -> float | None:
    """Preis je Monat: 120 €/Jahr → 10 €; 3 €/Woche → 13 €."""
    m = re.fullmatch(r"(?:(\d+) )?(Monat|Monate|Jahr|Jahre|Woche|Wochen|Quartal|Quartale|Tag|Tage)", str(zyklus or ""))
    if preis is None or not m:
        return None
    zahl = int(m.group(1) or 1)
    e = m.group(2)
    monate = (zahl if e.startswith("Monat") else 3 * zahl if e.startswith("Quartal") else 12 * zahl
              if e.startswith("Jahr") else zahl * 7 / 30.4375 if e.startswith("Woche") else zahl / 30.4375)
    return round(preis / monate, 2) if monate else None
