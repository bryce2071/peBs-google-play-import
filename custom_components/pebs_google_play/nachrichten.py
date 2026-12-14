"""Mails von Google Play, die keine Zahlung sind, aber etwas über ein Abo oder einen Kauf sagen.

Belege (Kauf, Verlängerung, Abo-Änderung, Probeabo-Anmeldung) liest ``google.py``. Hier werden die übrigen Mails zu
Ereignissen:

- ``kuendigung`` – „Dein Abo für … wird gekündigt“ (Ende, Bestellnummer des Abos)
- ``ende_bald`` – „Die Vorteile deines Abos für … enden bald“ (Ende ohne Jahr: das nächste solche Datum)
- ``probe_erinnerung`` – „Dein Testzeitraum für … endet am …“ (Preis danach, Zahlungsdatum)
- ``verlaengerung_erinnerung`` – „Dein Abo für … wird am … verlängert“ (Preis, Zahlungsdatum)
- ``abonniert`` – „Du hast … abonniert“ (wieder abonniert, schon bezahlt: nächste Abbuchung)
- ``preisaenderung`` – „Preissenkung/Preiserhöhung für dein Abo …“ (alt, neu, ab wann)
- ``abo_wechsel`` – „Du hast dein Abo … aktualisiert“ ohne Zahlung (bisheriges und neues Abo)
- ``erstattung_antrag``, ``erstattung_abgelehnt``, ``erstattung`` – Erstattungsantrag bei Google Play

Mails ohne Bezug zu Käufen (Play Points, Einstellungen, Nutzungsbedingungen, Family Link) werden None. Ohne Home
Assistant testbar.
"""

from __future__ import annotations

import re
from typing import Any

from .google import _MONATE, _NR, _iso, _klammer_ende, _preise, _zahlungsart, _zyklus_nach, datum_lesen
from .hilfen import plus_tage

ARTEN = {
    "kuendigung": "Gekündigt", "ende_bald": "Endet bald", "probe_erinnerung": "Probeabo endet bald",
    "verlaengerung_erinnerung": "Verlängerung angekündigt", "abonniert": "Wieder abonniert",
    "preisaenderung": "Preisänderung", "abo_wechsel": "Abo gewechselt", "erstattung_antrag": "Erstattung beantragt",
    "erstattung_abgelehnt": "Erstattung abgelehnt", "erstattung": "Erstattung genehmigt",
}
_NUMMER = r"([A-Z]{2,5}\.\d{4}-\d{4}-\d{4}-\d{4,6}(?:\.\.\d+)?)"


def _flach(s: Any) -> str:
    return " ".join(str(s or "").replace("\xa0", " ").split())


def _basis(mail: dict[str, Any], art: str, **felder: Any) -> dict[str, Any]:
    uid = str(mail.get("uid") or "")
    aus = {"id": f"ev{uid}", "uid": uid, "art": art, "datum": str(mail.get("datum") or "")[:10],
           "zeit": str(mail.get("datum") or "")[:25]}
    aus.update({k: v for k, v in felder.items() if v not in (None, "")})
    return aus


def tag_ohne_jahr(text: str, bezug: str) -> str | None:
    """„26. Sept.“ oder „3. Jan.“ ohne Jahr → das nächste solche Datum ab dem Datum der Mail (``bezug``)."""
    m = re.search(r"(\d{1,2})\.\s*([A-Za-zÄäÖöÜü]{3,9})\.?", text or "")
    if not m or m.group(2).lower() not in _MONATE or not re.fullmatch(r"\d{4}-\d{2}-\d{2}", bezug or ""):
        return None
    tag, monat = int(m.group(1)), _MONATE[m.group(2).lower()]
    for jahr in (int(bezug[:4]), int(bezug[:4]) + 1):
        d = _iso(jahr, monat, tag)
        if d and d >= plus_tage(bezug, -7):
            return d
    return None


def _preis_zyklus(s: str | None) -> tuple[float | None, str]:
    p = _preise(s or "")
    if not p:
        return None, ""
    return p[0][0], _zyklus_nach((s or "")[p[0][2]:])


def _artikel_nach(text: str, app: str, ende: str) -> str:
    """„… für App (Artikel) <ende>“ → „Artikel“ (auch mit Klammern im App-Namen)."""
    m = re.search(re.escape(app) + r"\s*\((.+?)\)\s*" + ende, text)
    return m.group(1).strip() if m else ""


def _nummer(text: str) -> str:
    m = _NR.search(text) or re.search(r"Transaktions-ID\s*:?\s*" + _NUMMER, text)
    return m.group(1) if m else ""


def _zahlung(text: str) -> str:
    m = re.search(r"(?:Zahlungsmethode|Payment method)\s*:?\s*(.+?)(?:\s+(?:Google Commerce|Gesammelte|Gesamtausgaben"
                  r"|Widerrufsrecht)\b|$)", text)
    return _zahlungsart(m.group(1))[0] if m else ""


def kuendigung(mail: dict[str, Any], betreff: str, text: str) -> dict[str, Any] | None:
    m = re.match(r"(?:Dein Abo für (.+) wird gekündigt|Dein (.+)-Abo wird gekündigt|Your (.+) subscription will be "
                 r"canceled)$", betreff, re.I)
    if not m:
        return None
    app = next(g for g in m.groups() if g).strip()
    e = (re.search(r"wird am (\d{1,2}\.\d{1,2}\.\d{4}) gekündigt", text)
         or re.search(r"will be canceled on ([A-Za-z]{3,9}\.? \d{1,2}, \d{4})", text, re.I))
    b = re.search(r"(?:Bestelldatum|Order date)\s*:?\s*(\d{1,2}\.\d{1,2}\.\d{4}|[A-Za-z]{3,9}\.? \d{1,2}, \d{4})", text)
    return _basis(mail, "kuendigung", app=app, ende=datum_lesen(e.group(1)) if e else None, nr=_nummer(text),
                  bestelldatum=datum_lesen(b.group(1)) if b else None)


def ende_bald(mail: dict[str, Any], betreff: str, text: str) -> dict[str, Any] | None:
    m = re.match(r"Die Vorteile deines Abos für (.+) enden bald$", betreff)
    if not m:
        return None
    app = m.group(1).strip()
    e = re.search(r"endet am\s+(\d{1,2}\.\s*[A-Za-zÄäÖöÜü]{3,9}\.?(?:\s*\d{4})?)", text)
    ende = (datum_lesen(e.group(1)) or tag_ohne_jahr(e.group(1), str(mail.get("datum") or "")[:10])) if e else None
    return _basis(mail, "ende_bald", app=app, artikel=_artikel_nach(text, app, "endet am"), ende=ende)


def _zusammenfassung(text: str) -> tuple[float | None, str, str | None]:
    p = re.search(r"(?:Nächste Zahlung|Next payment)\s+(.{1,30}?€\S*)", text)
    preis, zyklus = _preis_zyklus(p.group(1)) if p else (None, "")
    d = re.search(r"(?:Zahlungsdatum|Payment date)\s+(\d{1,2}\.\s*[A-Za-zÄäÖöÜü]{3,9}\.?\s*\d{4}|[A-Za-z]{3,9}\.? "
                  r"\d{1,2}, \d{4})", text)
    return preis, zyklus, datum_lesen(d.group(1)) if d else None


def probe_erinnerung(mail: dict[str, Any], betreff: str, text: str) -> dict[str, Any] | None:
    m = (re.match(r"Dein Testzeitraum für (.+) endet am (.+)$", betreff)
         or re.match(r"Kostenloses Probeabo von (.+) endet am (.+)$", betreff))  # bis 2021
    if not m:
        return None
    app = m.group(1).strip()
    preis, zyklus, zahltag = _zusammenfassung(text)
    return _basis(mail, "probe_erinnerung", app=app, artikel=_artikel_nach(text, app, "bei Google Play"),
                  ende=datum_lesen(m.group(2)) or zahltag, preis=preis, abo=zyklus)


def verlaengerung_erinnerung(mail: dict[str, Any], betreff: str, text: str) -> dict[str, Any] | None:
    m = re.match(r"Dein Abo für (.+) wird am (.+) verlängert$", betreff)
    if not m:
        return None
    app = m.group(1).strip()
    preis, zyklus, zahltag = _zusammenfassung(text)
    return _basis(mail, "verlaengerung_erinnerung", app=app, artikel=_artikel_nach(text, app, "bei Google Play"),
                  termin=datum_lesen(m.group(2)) or zahltag, preis=preis, abo=zyklus)


def abonniert(mail: dict[str, Any], betreff: str, text: str) -> dict[str, Any] | None:
    m = re.match(r"Du hast (.+) abonniert\.?$", betreff)
    if not m:
        return None
    w = re.search(r"Du hast ein (.+?)-Abo bei .+? abgeschlossen", text)
    artikel, app = _klammer_ende(w.group(1)) if w else ("", m.group(1).strip())
    n = re.search(r"nächste Abbuchung über\s+(.{1,30}?€\S*)\s+erfolgt daher erst am (\d{1,2}\.\d{1,2}\.\d{4})", text)
    preis, zyklus = _preis_zyklus(n.group(1)) if n else (None, "")
    return _basis(mail, "abonniert", app=app or m.group(1).strip(), artikel=artikel, nr=_nummer(text),
                  naechste=datum_lesen(n.group(2)) if n else None, preis=preis, abo=zyklus, zahlung=_zahlung(text))


def preisaenderung(mail: dict[str, Any], betreff: str, text: str) -> dict[str, Any] | None:
    m = re.match(r"(?:Preis(senkung|erhöhung|änderung|anpassung) für dein Abo|Price (decrease|increase|change) for "
                 r"your subscription)\s*[„\"“](.+?)[“\"”]$", betreff, re.I)
    if not m:
        return None
    wort = (m.group(1) or m.group(2) or "").lower()
    app = m.group(3).strip()
    q = re.search(r"[„\"](.+?)[“\"]", text)
    vorne, innen = _klammer_ende(q.group(1)) if q else (app, "")
    alt = neu = None
    zyklus = ""
    v = re.search(r"\bvon\s+(.{1,30}?€\S*)\s+auf\s+(.{1,30}?€\S*)", text)
    k = re.search(r"kostet dann\s+(.{1,30}?€\S*)\s+anstelle von\s+(.{1,30}?€\S*)", text)
    if v:
        (alt, _), (neu, zyklus) = _preis_zyklus(v.group(1)), _preis_zyklus(v.group(2))
    elif k:
        (neu, zyklus), (alt, _) = _preis_zyklus(k.group(1)), _preis_zyklus(k.group(2))
    a = re.search(r"gilt ab dem\s+(\d{1,2}\.\s*[A-Za-zÄäÖöÜü]{3,9}\.?\s*\d{4}|\d{1,2}\.\d{1,2}\.\d{4})", text)
    if wort.startswith(("senk", "decr")):
        richtung = "runter"
    elif wort.startswith(("erh", "incr")):
        richtung = "rauf"
    else:
        richtung = "runter" if alt and neu and neu < alt else "rauf" if alt and neu and neu > alt else ""
    return _basis(mail, "preisaenderung", app=vorne if innen else app, artikel=innen, preis_alt=alt, preis=neu,
                  abo=zyklus, ab=datum_lesen(a.group(1)) if a else None, richtung=richtung)


def abo_wechsel(mail: dict[str, Any], betreff: str, text: str) -> dict[str, Any] | None:
    """„Du hast dein Abo … aktualisiert“ ohne Zahlung (mit Zahlung ist es ein Beleg, siehe google.play_lesen)."""
    if not re.search(r"aktualisiert|updated", betreff, re.I) or "Neues Abo" not in text or _NR.search(text):
        return None
    ende = r"\s*(?:Jahresabonnement|Monatsabonnement|Jahresabo|Monatsabo|Abonnement)\b"
    teile = {}
    for name, kopf in (("alt", r"Bisheriges Abo:"), ("neu", r"Neues Abo:")):
        b = re.search(kopf + r"\s*(.+?)" + ende, text)
        if not b:
            continue
        preis, zyklus = _preis_zyklus(b.group(1))
        p = _preise(b.group(1))
        rest = b.group(1)[p[0][2]:] if p else b.group(1)
        rest = re.sub(r"^\s*/\s*\S+", "", rest).strip()
        artikel, app = _klammer_ende(rest)
        teile[name] = {"artikel": artikel, "app": app, "preis": preis, "abo": zyklus}
    neu = teile.get("neu") or {}
    alt = teile.get("alt") or {}
    if not neu:
        return None
    return _basis(mail, "abo_wechsel", app=neu.get("app") or alt.get("app"), artikel=neu.get("artikel"),
                  preis=neu.get("preis"), abo=neu.get("abo"), artikel_alt=alt.get("artikel"),
                  preis_alt=alt.get("preis"), abo_alt=alt.get("abo"), zahlung=_zahlung(text))


def erstattung(mail: dict[str, Any], betreff: str, text: str) -> dict[str, Any] | None:
    if re.match(r"Stornierungsbestätigung", betreff):  # bis 2015: „… wurde storniert. Alle Gebühren werden erstattet.“
        g = re.search(r"Gesamt\s*:?\s*(\d[\d.,]*\s*€)", text)
        w = re.search(r"Ihr Kauf bei (.+?) auf Google Play wurde storniert", text)
        return _basis(mail, "erstattung", betrag=_preis_zyklus(g.group(1))[0] if g else None, nr=_nummer(text),
                      entwickler=w.group(1).strip() if w else "")
    if not re.search(r"Erstattung|refund", betreff, re.I):
        return None
    b = re.search(r"in Höhe von\s+(.{1,20}?€)", text)
    w = re.search(r"für (?:den Artikel )?[„\"]?(.+?)[“\"]?,\s*Transaktions-ID", text)
    artikel, app = _klammer_ende(w.group(1)) if w else ("", "")
    if re.search(r"genehmigt|approved", betreff, re.I) or re.search(r"Erstattung in Höhe von .+? veranlasst", text):
        art = "erstattung"
    elif re.search(r"nicht in Übereinstimmung|abgelehnt|nicht erstatten|nicht erstattet|declined", text, re.I):
        art = "erstattung_abgelehnt"
    else:
        art = "erstattung_antrag"
    return _basis(mail, art, betrag=_preis_zyklus(b.group(1))[0] if b else None, artikel=artikel, app=app,
                  nr=_nummer(text))


LESER = (kuendigung, ende_bald, probe_erinnerung, verlaengerung_erinnerung, abonniert, preisaenderung, abo_wechsel,
         erstattung)


# Mails von Google Play, die nichts mit einem Kauf zu tun haben (sie zählen nicht als „nicht erkannt“)
_OHNE_BEDEUTUNG = re.compile(
    r"Play Points|Play-Punkte|Gold-Level|Silber|Platin|Bronze|Bestätigung von Käufen|Nutzungsbedingungen|"
    r"Play Spiele|Play Games|Spielerprofil|möchte Google Play|Personalisierung|Wechselkurs|Abrechnungsoptionen|"
    r"Family Link|Familienbibliothek|Willkommen|neuer Google Play Pass|Budget|Sicherheit|Datenschutz|Newsletter",
    re.I)
_KAUF = re.compile(r"Abo|Beleg|Kauf|Bestellung|Testzeitraum|Probeabo|Erstattung|Preis|Zahlung|subscription|receipt|"
                   r"order|refund|trial|payment|price", re.I)


def ohne_bedeutung(mail: dict[str, Any]) -> bool:
    """Mail ohne Bezug zu Käufen oder Abos (Play Points, Einstellungen, Nutzungsbedingungen, Spieleprofil …) –
    oder eingelöste Play Points (Beleg ohne Geld)."""
    betreff = _flach(mail.get("betreff"))
    text = _flach(mail.get("text"))[:600]
    if re.search(r"Play Points für Play-Guthaben eingelöst|redeemed Google Play Points", text, re.I):
        return True
    if re.search(r"(?:Gesamt|Total)\s*:?\s*(?:0,00\s*€|€\s*0[.,]00)", _flach(mail.get("text"))):
        return True  # kostenloser „Kauf“ (Gratis-Album, Aktion) – kein Geld
    return bool(_OHNE_BEDEUTUNG.search(betreff)) or not _KAUF.search(betreff)


def lesen(mail: dict[str, Any]) -> dict[str, Any] | None:
    """Mail von Google Play (uid, datum, von, betreff, text) → Ereignis oder None."""
    betreff = _flach(mail.get("betreff"))
    text = _flach(mail.get("text"))
    for leser in LESER:
        e = leser(mail, betreff, text)
        if e:
            return e
    return None
