"""peBs-Verbund (ab 1.4.0): Hinweise, Abos und Käufe für die Zentrale im peBs Assistenten (ab 1.69.0) – ohne HA.

Beschreibung des Verbunds: ``docs/verbund.md`` im Repo peBs-ha-assistent. Die Zentrale holt die Hinweise über
``verbund_eintraege``, meldet Antworten aus anderen Integrationen über ``verbund_status`` und sucht über
``verbund_suchen`` Abos und Käufe zu Bezügen anderer Integrationen.

Bezug ist die Bestellnummer ohne die Nummer der Verlängerung (``bestellnr:GPA.…``, ohne „..N“, groß, ohne Leerzeichen –
so schreibt sie auch peBs Kontoauszüge ab 1.36.0 an Google-Buchungen). Thema = Art des Hinweises; „preis“ heißt im
Verbund „preiserhoehung“ und „unklar“ (keine Zahlung mehr) „ausgeblieben“ – wie die Hinweise in peBs Kontoauszüge, damit
dieselbe Sache an beiden Stellen gemeinsam erledigt wird.
"""

from __future__ import annotations

import re
from datetime import date
from typing import Any

from . import hinweise

QUELLE_NAME = "peBs Google Play"
KARTE = "custom:pebs-google-play-karte"
THEMA = {"preis": "preiserhoehung", "unklar": "ausgeblieben"}
STATUS = ("offen", "erledigt", "ignoriert", "spaeter")
MAX_TREFFER = 25


def wg_schluessel(quelle: str, eintrag_id: str) -> str:
    """Schlüssel wie PebsWeitergeben.schluessel in den Karten (FNV-1a über UTF-16, Basis 36)."""
    h = 0x811C9DC5
    roh = f"{quelle}|{eintrag_id}".encode("utf-16-le")
    for i in range(0, len(roh), 2):
        h ^= roh[i] | (roh[i + 1] << 8)
        h = (h * 0x01000193) & 0xFFFFFFFF
    ziffern = "0123456789abcdefghijklmnopqrstuvwxyz"
    aus = ""
    while True:
        h, r = divmod(h, 36)
        aus = ziffern[r] + aus
        if not h:
            return f"w{aus}"


def nr_bezug(nr: Any) -> str:
    n = re.sub(r"\s+", "", str(nr or "").split("..")[0]).upper()
    return f"bestellnr:{n}" if len(re.sub(r"[^A-Z0-9]", "", n)) >= 5 else ""


def abo_bezuege(a: dict[str, Any]) -> list[str]:
    aus = [nr_bezug(a.get("nr"))] + [nr_bezug(v.get("nr")) for v in a.get("verlauf") or []]
    return list(dict.fromkeys(x for x in aus if x))[:20]


def hinweis_bezuege(h: dict[str, Any], abos: dict[str, dict[str, Any]], kaeufe: dict[str, dict[str, Any]]
                    ) -> list[str]:
    if h.get("abo") and h["abo"] in abos:
        return abo_bezuege(abos[h["abo"]])
    k = kaeufe.get(h.get("kauf") or "")
    return [x for x in [nr_bezug((k or {}).get("nr"))] if x]


def status(h: dict[str, Any], heute: str | None = None) -> str:
    """offen | erledigt | ignoriert | spaeter – ab 1.6.0 aus den Zuständen von „Zu tun“ (nichts zu tun → erledigt, nein –
    mache ich nicht → ignoriert). ``antwort`` darf der Stand am Hinweis, die gespeicherte Antwort oder (bis 1.5) nur das
    Wort sein."""
    a = h.get("antwort")
    if isinstance(a, str):
        a = {"antwort": a} if a else None
    a = a or {}
    st = a["status"] if "zu" in a and "offen" in a else hinweise.stand(a, heute or date.today().isoformat())["status"]
    return hinweise.VERBUND.get(st, "offen")


def eintraege(ergebnis: dict[str, Any], antworten: dict[str, Any]) -> list[dict[str, Any]]:
    abos = {a["id"]: a for a in ergebnis.get("abos") or []}
    kaeufe = {k["id"]: k for k in ergebnis.get("kaeufe") or []}
    aus = []
    for h in ergebnis.get("hinweise") or []:
        a = antworten.get(h["id"]) or {}
        link = {"pebs_abo": h["abo"]} if h.get("abo") else {"pebs_kauf": h.get("kauf") or ""}
        aus.append({
            "id": h["id"], "art": "hinweis", "thema": THEMA.get(h.get("art") or "", h.get("art") or ""),
            "titel": str(h.get("titel") or "")[:200], "text": str(h.get("text") or "")[:400], "status": status(h),
            "schwere": h.get("schwere") or "", "datum": h.get("datum"), "zeit": a.get("zeit"),
            "bezuege": hinweis_bezuege(h, abos, kaeufe), "schluessel": wg_schluessel(QUELLE_NAME, f"hinweis:{h['id']}"),
            "verbund": a.get("verbund"), "link": {"karte": KARTE, "parameter": link}})
    return aus


def suchen(ergebnis: dict[str, Any], bezuege: list[str]) -> list[dict[str, Any]]:
    """Abos und Käufe zu Bestellnummern anderer Integrationen (z. B. Google-Buchungen in peBs Kontoauszüge)."""
    wunsch = {}
    for t in bezuege or []:
        art, _, wert = str(t or "").partition(":")
        if art.strip().lower() == "bestellnr" and (b := nr_bezug(wert)):
            wunsch[b] = str(t)
    if not wunsch:
        return []
    treffer: list[dict[str, Any]] = []
    abo_ids = set()
    for a in ergebnis.get("abos") or []:
        hit = next((wunsch[x] for x in abo_bezuege(a) if x in wunsch), None)
        if not hit:
            continue
        abo_ids.add(a["id"])
        preis = f"{a['preis']:.2f} €".replace(".", ",") if isinstance(a.get("preis"), (int, float)) else ""
        treffer.append({"art": "abo", "id": a["id"], "titel": f"Abo: {a.get('name') or 'Google Play'}",
                        "text": " · ".join(x for x in (f"{preis} {a.get('zyklus') or ''}".strip(),
                                                       a.get("status_text") or "") if x),
                        "bezug": hit, "stark": True, "link": {"karte": KARTE, "parameter": {"pebs_abo": a["id"]}}})
    for k in ergebnis.get("kaeufe") or []:
        if len(treffer) >= MAX_TREFFER:
            break
        b = nr_bezug(k.get("nr"))
        if not b or b not in wunsch or (k.get("abo_id") in abo_ids):
            continue
        d = str(k.get("datum") or "")
        treffer.append({"art": "kauf", "id": k["id"], "titel": f"Kauf: {k.get('produkt') or 'Google Play'}",
                        "text": " · ".join(x for x in (f"{d[8:10]}.{d[5:7]}.{d[:4]}" if len(d) >= 10 else "",
                                                       f"{(k.get('betrag') or 0):.2f} €".replace(".", ",")) if x),
                        "datum": d[:10] or None, "betrag": k.get("betrag"), "bezug": wunsch[b], "stark": True,
                        "link": {"karte": KARTE, "parameter": {"pebs_kauf": k["id"]}}})
    return treffer[:MAX_TREFFER]
