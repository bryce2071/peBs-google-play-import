"""Hinweise für „Zu entscheiden“ im peBs Assistenten (ab 1.10.0).

Wunsch des Nutzers vom 31.12.2026: Fragen und Entscheidungen stehen nur noch im Persönlichen Berater (peBs
Assistent). Diese Integration liefert ihre Hinweise über ``assistent_offen`` und nimmt die Antwort über
``assistent_entscheiden`` an; in der eigenen Karte bleibt je Hinweis eine Zeile mit Sprung direkt zum Eintrag.
„Status selbst festlegen“ am Abo ist eine Korrektur und bleibt in der Karte.

Reine Logik ohne Home Assistant (testbar mit ``python -m pytest tests``). Vorlage: peBs Strom & Wasser 2.3.0
(``hinweis_eintrag`` / ``hinweis_antwort``); der Aufbau der Antworten steht in der README des peBs Assistenten.
"""

from __future__ import annotations

from typing import Any

from . import hinweise as hinw

GRUPPE_HINWEISE = "hinweise"

ART_NAME = {"probe": "Probeabo", "verlaengerung": "Verlängerung", "preis": "Preisänderung", "unklar": "Abo unklar"}
SCHWERE_NAME = {"hoch": "Wichtig", "mittel": "Prüfen", "niedrig": "Tipp", "info": "Info"}

# Zustände, die das Formular „Anders beantworten …“ anbietet (Reihenfolge wie in der Karte)
FORM_ZUSTAND = ("zu_pruefen", "zu_klaeren", "wartet", "spaeter", "falsch", "abgelehnt", "ignoriert")

AKTION_ERLEDIGT = {"key": "erledigt", "name": "Erledigt", "icon": "mdi:check", "haupt": True}
AKTION_NICHTS = {"key": "hat_sich_erledigt", "name": "Nichts zu tun", "icon": "mdi:check-circle-outline"}
AKTION_ANDERS = {"key": "anders", "name": "Anders beantworten …", "icon": "mdi:dots-horizontal-circle-outline",
                 "formular": True}
AKTION_OFFEN = {"key": "offen", "name": "Wieder öffnen", "icon": "mdi:restore"}


def _eur(wert: Any) -> str:
    try:
        return f"{float(wert):,.0f} €".replace(",", ".")
    except (TypeError, ValueError):
        return ""


def _datum(iso: Any) -> str:
    s = str(iso or "")[:10]
    return f"{s[8:10]}.{s[5:7]}.{s[0:4]}" if len(s) == 10 else ""


def _quellen(quellen: Any) -> str:
    teile = []
    for q in quellen or []:
        if isinstance(q, dict):
            titel, url = str(q.get("titel") or "").strip(), str(q.get("url") or "").strip()
            if titel or url:
                teile.append(f"{titel} ({url})" if titel and url else titel or url)
        elif q:
            teile.append(str(q))
    return "Quellen: " + " · ".join(teile) if teile else ""


def _felder(status: str, spaeter: str, notiz: str) -> list[dict[str, Any]]:
    return [
        {"key": "zustand", "name": "Zustand", "typ": "auswahl", "pflicht": True,
         "wert": status if status in FORM_ZUSTAND else "",
         "optionen": [{"wert": k, "name": hinw.STATUS_TEXT[k]} for k in FORM_ZUSTAND]},
        {"key": "wieder_am", "name": "Bei „später“: wieder zeigen ab", "typ": "datum", "wert": spaeter or "",
         "hinweis": "Leer lassen = in 7 Tagen."},
        {"key": "eigene_antwort", "name": "Eigene Antwort (statt Zustand)", "typ": "text", "wert": "",
         "hinweis": "Freier Text, z. B. „ist längst bezahlt“. Er wird gedeutet (erledigt, stimmt nicht …); "
                    "gelingt das nicht, steht der Hinweis auf „zu klären“."},
    ]


VERLAUF_ART = {"abo": "Abo abgeschlossen", "verlaengerung": "Verlängerung", "probe_start": "Probeabo begonnen",
               "probe_ende": "Erste Zahlung nach dem Probeabo", "kuendigung": "Kündigung", "abonniert": "Wieder abonniert",
               "preisaenderung": "Preisänderung", "aenderung": "Abo geändert", "ende_bald": "Endet bald",
               "probe_erinnerung": "Erinnerung: Probeabo endet", "verlaengerung_erinnerung": "Erinnerung: Verlängerung",
               "abo_wechsel": "Abo-Wechsel", "zahlung": "Zahlung"}
VERLAUF_ZEILEN = 8
ABOS_URL = "https://play.google.com/store/account/subscriptions"


def belege(h: dict[str, Any], ergebnis: dict[str, Any] | None) -> dict[str, Any]:
    """Ab 1.15.0 (Regel des Nutzers vom 2.1.2027: Jede Frage bringt alles zum Beantworten mit): die Daten des Abos bzw.
    Kaufs, die letzten Zahlungen und der Link zu den Abos bei Google Play."""
    erg = ergebnis or {}
    a = next((x for x in erg.get("abos") or [] if x.get("id") == h.get("abo")), None) if h.get("abo") else None
    k = next((x for x in erg.get("kaeufe") or [] if x.get("id") == h.get("kauf")), None) if h.get("kauf") else None
    if a:
        zeilen = [("Abo", a.get("name"), ""), ("App", a.get("app"), ""), ("Stand", a.get("status_text"), ""),
                  ("Preis", a.get("preis"), "€"), ("Abrechnung", a.get("zyklus"), ""), ("Neuer Preis", a.get("preis_neu"), "€"),
                  ("Neuer Preis ab", _datum(a.get("preis_ab")), ""), ("Läuft seit", _datum(a.get("beginn")), ""),
                  ("Probeabo bis", _datum(a.get("probe_ende")), ""), ("Nächste Zahlung", _datum(a.get("naechste")), ""),
                  ("Letzte Zahlung", _datum(a.get("letzte")), ""), ("Bisher bezahlt", a.get("summe"), "€"),
                  ("Bezahlt mit", a.get("zahlung"), ""), ("Käufer", a.get("kaeufer"), ""), ("Notiz", a.get("notiz"), "")]
        verlauf = sorted(a.get("verlauf") or [], key=lambda v: str(v.get("datum") or ""), reverse=True)
        aus: dict[str, Any] = {"quellen": [{"titel": "Deine Abos bei Google Play", "url": ABOS_URL}]}
        if verlauf:
            aus["details_titel"] = "Zahlungen und Mails zu diesem Abo" + (
                f" (die letzten {VERLAUF_ZEILEN} von {len(verlauf)})" if len(verlauf) > VERLAUF_ZEILEN else "")
            aus["details"] = [{
                "id": f"v{i}", "datum": str(v.get("datum") or "")[:10],
                "titel": VERLAUF_ART.get(str(v.get("art") or ""), str(v.get("art") or "Zahlung")),
                **({"betrag": v["betrag"]} if v.get("betrag") is not None else {}),
                **({"text": f"Preis {v['preis']} €"} if v.get("betrag") is None and v.get("preis") else {}),
            } for i, v in enumerate(verlauf[:VERLAUF_ZEILEN])]
    elif k:
        e = k.get("erstattung") or {}
        zeilen = [("Gekauft", k.get("produkt"), ""), ("App", k.get("app"), ""), ("Datum", _datum(k.get("datum")), ""),
                  ("Betrag", k.get("betrag"), "€"), ("Käufer", k.get("kaeufer"), ""), ("Bezahlt mit", k.get("zahlung"), ""),
                  ("Bestellnummer", k.get("nr"), ""), ("Erstattung", e.get("status"), ""),
                  ("Erstattung am", _datum(e.get("datum")), "")]
        aus = {}
    else:
        return {}
    aus["tabelle_titel"] = "Das Abo" if a else "Der Kauf"
    aus["tabelle"] = [{"name": n, "wert": w, **({"einheit": x} if x else {})} for n, w, x in zeilen if w not in (None, "")]
    return aus


def hinweis_eintrag(h: dict[str, Any], heute: str, ergebnis: dict[str, Any] | None = None) -> tuple[dict[str, Any], bool]:
    """Ein Hinweis als Eintrag für „Zu entscheiden“ – (eintrag, offen)."""
    a = h.get("antwort") or {}
    st = str(a.get("status") or "offen")
    unter = [ART_NAME.get(h.get("art"), ""), SCHWERE_NAME.get(h.get("schwere"), "")]
    if h.get("ersparnis"):
        unter.append(f"bis {_eur(h['ersparnis'])}/Jahr")
    if h.get("frist"):
        unter.append(f"Frist {_datum(h['frist'])}")
    if st != "offen":
        unter.append(hinw.STATUS_TEXT.get(st, st) + (f" bis {_datum(a.get('spaeter'))}" if st == "spaeter" else ""))
    text = [str(h.get("text") or "").strip(), _quellen(h.get("quellen"))]
    if a.get("notiz"):
        text.append(f"Notiz: {a['notiz']}")
    offen = bool(h.get("offen", True))
    e: dict[str, Any] = {
        "id": str(h["id"]), "datum": str(h.get("datum") or heute)[:10], "titel": str(h.get("titel") or ""),
        "unter": " · ".join(x for x in unter if x), "hinweis": "\n".join(x for x in text if x),
    }
    if h.get("betrag"):
        e["betrag"] = h["betrag"]
    e.update(belege(h, ergebnis))
    if offen:
        e["aktionen"] = [dict(AKTION_ERLEDIGT), dict(AKTION_NICHTS), dict(AKTION_ANDERS)]
        e["felder"] = _felder(st, str(a.get("spaeter") or ""), str(a.get("notiz") or ""))
    else:
        e["aktionen"] = [dict(AKTION_OFFEN)]
    return e, offen


def hinweis_antwort(aktion: str, werte: dict[str, Any] | None) -> dict[str, Any]:
    """Aktion aus „Zu entscheiden“ → {antwort, spaeter, notiz} für ``async_beantworten`` – ValueError mit Text für
    den Nutzer, wenn etwas fehlt."""
    werte = werte or {}
    notiz = str(werte.get("notiz") or "").strip() or None
    if aktion in ("erledigt", "hat_sich_erledigt", "offen"):
        return {"antwort": aktion, "spaeter": None, "notiz": None}
    if aktion != "anders":
        raise ValueError(f"Unbekannte Aktion „{aktion}“.")
    zustand = str(werte.get("zustand") or "").strip()
    eigen = " ".join(str(werte.get("eigene_antwort") or "").split())[:60]
    if eigen:  # eigene Antwort geht vor dem Zustand
        return {"antwort": "eigen:" + eigen, "spaeter": str(werte.get("wieder_am") or "").strip()[:10] or None,
                "notiz": str(werte.get("notiz") or "").strip() or None}
    if zustand not in FORM_ZUSTAND:
        raise ValueError("Bitte einen Zustand wählen.")
    spaeter = str(werte.get("wieder_am") or "").strip()[:10] or None
    return {"antwort": zustand, "spaeter": spaeter if zustand == "spaeter" else None, "notiz": notiz}


def gruppen(ergebnis: dict[str, Any] | None, heute: str, mit_verworfen: bool = False) -> list[dict[str, Any]]:
    """Gruppe für ``assistent_offen``: die Hinweise zu Abos (Probeabo endet, Verlängerung, Preisänderung, keine
    Zahlung mehr)."""
    offen_h: list[dict[str, Any]] = []
    zu_h: list[dict[str, Any]] = []
    for h in (ergebnis or {}).get("hinweise") or []:
        if not h.get("id"):
            continue
        e, offen = hinweis_eintrag(h, heute, ergebnis)
        (offen_h if offen else zu_h).append(e)
    return [
        {"key": GRUPPE_HINWEISE, "titel": "Google Play: Hinweise", "icon": "mdi:google-play",
         "text": "Hinweise aus peBs Google Play: Probeabo endet, Abo verlängert sich, Preisänderung, keine Zahlung mehr.\n"
                 "„Erledigt“ und „Nichts zu tun“ schließen ab; „Anders beantworten …“ bietet zu prüfen, zu klären, "
                 "wartet auf Antwort, später, nein – mache ich nicht und ignoriert.\n"
                 "Abgeschlossenes verschwindet hier und in der Karte; „Wieder öffnen“ holt es zurück.\n"
                 "Den Status eines Abos selbst festlegen geht weiter in der Karte am Abo.",
         "leer": "Keine offenen Hinweise.", "eintraege": offen_h, "verworfen": zu_h if mit_verworfen else []},
    ]
