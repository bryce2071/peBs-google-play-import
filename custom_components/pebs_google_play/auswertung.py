"""Alles für Karte, Sensoren und Kalender: Käufe, Ausgaben, Abos, Hinweise, Termine und Kennzahlen.

``berechnen`` bekommt die gelesenen Belege (google.py) und Ereignisse (nachrichten.py) und gibt das Ergebnis, das der
Dienst ``daten`` an die Karte liefert. Ohne Home Assistant testbar.
"""

from __future__ import annotations

from typing import Any

from . import hinweise as hinw
from .abos import abos as abos_bewerten
from .abos import basis_nr
from .google import produkt, zusammenfuehren
from .hilfen import datum_de, eur, monat, monat_plus, plus_tage, plus_zyklus, r2, tage

KAUF_ARTEN = {"kauf": "Kauf", "abo": "Abo abgeschlossen", "verlaengerung": "Abo verlängert",
              "probe_ende": "erste Zahlung nach dem Probeabo", "aenderung": "Abo geändert",
              "familie": "Kauf eines Familienmitglieds", "zahlung": "Zahlung über PayPal",
              "karte": "Zahlung mit der PayPal Card", "rueckzahlung": "Erstattung"}
ZYKLUS_TEXT = {"Woche": "pro Woche", "Monat": "pro Monat", "Quartal": "pro Quartal", "Jahr": "pro Jahr"}
# ab 1.6.0 die Zustände von „Zu tun“ im peBs Assistenten (hinweise.STATUS) und „spaeter“ (mit Tag); die alten Werte
# (ignorieren, wieder) gelten weiter
ANTWORTEN = ("offen", "zu_pruefen", "zu_klaeren", "wartet", "spaeter", "erledigt", "hat_sich_erledigt", "abgelehnt",
             "ignoriert", "falsch", "stimmt_nicht", "ignorieren", "wieder", "zuruecksetzen", "nichts_zu_tun", "nein")
ERSTATTUNG_TITEL = {"erstattet": "Erstattet", "abgelehnt": "Erstattung abgelehnt", "beantragt": "Erstattung beantragt"}
SPAETER_TAGE = 7
PROBE_HINWEIS_TAGE = 14  # so lange vor dem Ende eines Probeabos erscheint der Hinweis
VERLAENGERUNG_HINWEIS_TAGE = 30  # Jahresabos: Hinweis vor der Verlängerung
TERMINE_MONATE = 13


def wert(k: dict[str, Any]) -> float:
    """Was ein Kauf gekostet hat: der Preis (auch der mit Play-Guthaben bezahlte Teil), Erstattungen negativ."""
    v = (k.get("gesamt") or k.get("betrag") or 0.0) if k.get("richtung") != "ein" else (k.get("betrag") or 0.0)
    return -v if k.get("richtung") == "ein" else v


def zyklus_text(zyklus: str) -> str:
    return ZYKLUS_TEXT.get(zyklus) or (f"alle {zyklus}" if zyklus else "")


def kaeufe(belege: list[dict[str, Any]], ereignisse: list[dict[str, Any]], abo_liste: list[dict[str, Any]]
           ) -> list[dict[str, Any]]:
    """Jede Zahlung an Google (und jede Erstattung) – mit Produkt, Abo und Stand einer beantragten Erstattung."""
    abo_von_nr = {a["nr"]: a["id"] for a in abo_liste if a["nr"]}
    abo_ids = {a["id"] for a in abo_liste}
    erstattungen: dict[str, list[dict[str, Any]]] = {}
    for e in ereignisse:
        if e["art"].startswith("erstattung") and e.get("nr"):
            erstattungen.setdefault(e["nr"], []).append(e)
    aus = []
    for x in belege:
        name, schluessel = produkt(x)
        abo_id = None
        if x.get("quelle") == "play" and (x.get("art") in ("abo", "verlaengerung", "probe_ende", "aenderung")
                                           or x.get("abo")):
            abo_id = abo_von_nr.get(basis_nr(x.get("nr")))
        elif x.get("quelle") == "paypal" and x.get("abo") and f"pp:{schluessel}" in abo_ids:
            abo_id = f"pp:{schluessel}"
        erstattung = None
        es = sorted(erstattungen.get(x.get("nr") or "", []), key=lambda e: e["datum"])
        if es:
            e = es[-1]
            erstattung = {"status": {"erstattung": "erstattet", "erstattung_abgelehnt": "abgelehnt"}.get(
                e["art"], "beantragt"), "datum": e["datum"], "betrag": e.get("betrag")}
        aus.append({
            "id": x["id"], "datum": x["datum"], "produkt": name, "schluessel": schluessel, "app": x.get("app") or "",
            "artikel": x.get("artikel") or "", "entwickler": x.get("entwickler") or "", "art": x.get("art") or "",
            "art_text": KAUF_ARTEN.get(x.get("art") or "", ""), "richtung": x.get("richtung") or "aus",
            "betrag": r2(x.get("betrag")), "gesamt": r2(x.get("gesamt")), "guthaben": r2(x.get("guthaben")) or 0.0,
            "zahlung": x.get("zahlung") or "", "kaeufer": x.get("kaeufer") or "", "nr": x.get("nr") or "",
            "code": x.get("code") or "", "quelle": x.get("quelle") or "", "abo": x.get("abo") or "",
            "abo_id": abo_id, "hinweis": x.get("hinweis") or "", "erstattung": erstattung,
            "haendler": x.get("haendler") or "",
        })
    aus.sort(key=lambda k: (k["datum"], k["id"]), reverse=True)
    return aus


def ausgaben(liste: list[dict[str, Any]], heute: str) -> dict[str, Any]:
    """Ausgaben je Monat (24 Monate, Abos und einzelne Käufe getrennt), je Jahr und je App."""
    je_monat: dict[str, dict[str, float]] = {}
    je_jahr: dict[str, float] = {}
    je_app: dict[str, dict[str, Any]] = {}
    for k in liste:
        v = wert(k)
        m = je_monat.setdefault(monat(k["datum"]), {"abos": 0.0, "kaeufe": 0.0})
        m["abos" if k["abo_id"] else "kaeufe"] += v
        je_jahr[k["datum"][:4]] = je_jahr.get(k["datum"][:4], 0.0) + v
        a = je_app.setdefault(k["schluessel"], {"produkt": k["produkt"], "schluessel": k["schluessel"], "summe": 0.0,
                                                "anzahl": 0, "letzte": "", "namen": set()})
        a["summe"] += v
        a["anzahl"] += 1
        a["namen"].add(k["produkt"])
        if k["datum"] >= a["letzte"]:
            a["letzte"], a["produkt"] = k["datum"], k["produkt"]
    monate = [monat_plus(monat(heute), -i) for i in range(23, -1, -1)]
    apps = []
    for a in je_app.values():
        namen = a.pop("namen")
        apps.append({**a, "summe": r2(a["summe"]), "artikel": len(namen)})
    apps.sort(key=lambda a: (-a["summe"], a["produkt"].lower()))
    return {
        "monate": [{"monat": m, "abos": r2(je_monat.get(m, {}).get("abos", 0.0)),
                    "kaeufe": r2(je_monat.get(m, {}).get("kaeufe", 0.0))} for m in monate],
        "jahre": [{"jahr": j, "summe": r2(s)} for j, s in sorted(je_jahr.items())],
        "apps": apps[:80],
    }


def _schwere_text(t: int) -> str:
    return "heute" if t == 0 else "morgen" if t == 1 else f"in {t} Tagen"


def hinweise(abo_liste: list[dict[str, Any]], liste: list[dict[str, Any]], heute: str,
             antworten: dict[str, Any] | None = None) -> list[dict[str, Any]]:
    """Was du wissen solltest: Probeabo endet, Jahresabo verlängert sich, Preisänderung, Abo ohne Zahlung,
    Kauf eines Familienmitglieds, Erstattung. Jeder Hinweis hat eine feste Kennung (für Erledigt/Ignorieren)."""
    h: list[dict[str, Any]] = []
    for a in abo_liste:
        name = a["name"]
        preis = f"{eur(a['preis'])} {zyklus_text(a['zyklus'])}".strip() if a["preis"] else "der Abopreis"
        if a["status"] == "probe" and a["probe_ende"]:
            t = tage(heute, a["probe_ende"])
            if 0 <= t <= PROBE_HINWEIS_TAGE:
                h.append({"id": f"probe:{a['id']}", "schwere": "hoch" if t <= 3 else "mittel", "abo": a["id"],
                          "datum": a["probe_ende"], "art": "probe",
                          "titel": f"Probeabo {name} endet {_schwere_text(t)}",
                          "text": f"Am {datum_de(a['probe_ende'])} wird es kostenpflichtig: {preis}. Wenn du es "
                                  "nicht behalten willst, kündige vorher bei Google Play unter „Abos“."})
        if a["status"] == "aktiv" and a["naechste"] and "Jahr" in (a["zyklus"] or ""):
            t = tage(heute, a["naechste"])
            if 0 <= t <= VERLAENGERUNG_HINWEIS_TAGE:
                h.append({"id": f"verl:{a['id']}:{a['naechste']}", "schwere": "mittel", "abo": a["id"],
                          "datum": a["naechste"], "art": "verlaengerung",
                          "titel": f"{name} verlängert sich {_schwere_text(t)}",
                          "text": f"Am {datum_de(a['naechste'])} für {preis}. Brauchst du es nicht mehr, kündige "
                                  "vorher bei Google Play unter „Abos“."})
        if a["preis_neu"] and a["preis_ab"] and a["status"] in ("aktiv", "probe"):
            rauf = a["preis_neu"] > (a["preis"] or 0)
            h.append({"id": f"preis:{a['id']}:{a['preis_ab']}", "schwere": "mittel" if rauf else "info",
                      "abo": a["id"], "datum": a["preis_ab"], "art": "preis",
                      "titel": f"{'Preiserhöhung' if rauf else 'Preissenkung'}: {name}",
                      "text": f"Ab {datum_de(a['preis_ab'])} {eur(a['preis_neu'])} statt {eur(a['preis'])} "
                              f"{zyklus_text(a['zyklus'])}.".replace(" .", ".")})
        if a["status"] == "unklar" and a["letzte"] and tage(a["letzte"], heute) <= 400:
            h.append({"id": f"unklar:{a['id']}", "schwere": "info", "abo": a["id"], "datum": a["ende"] or a["letzte"],
                      "art": "unklar", "titel": f"{name}: keine Zahlung mehr",
                      "text": (f"Fällig war sie am {datum_de(a['ende'])}. " if a["ende"] else "")
                      + "Vielleicht ist das Abo gekündigt, ohne dass eine Mail kam – oder der Beleg fehlt im Postfach. "
                        "Unter „Abos“ bei Google Play siehst du, ob es noch läuft."})
    for k in liste:
        if tage(k["datum"], heute) > 60:
            break
        if k["art"] == "familie" and tage(k["datum"], heute) <= 30:
            h.append({"id": f"familie:{k['id']}", "schwere": "info", "kauf": k["id"], "datum": k["datum"],
                      "art": "familie", "titel": f"{k['kaeufer'] or 'Ein Familienmitglied'} hat {k['produkt']} gekauft",
                      "text": f"{eur(wert(k))} am {datum_de(k['datum'])} mit der Familienzahlungsmethode"
                              f"{' (' + k['zahlung'] + ')' if k['zahlung'] and 'famili' not in k['zahlung'].lower()
                                 else ''}."})
        e = k.get("erstattung")
        if e and tage(e["datum"], heute) <= 60:
            h.append({"id": f"erstattung:{k['id']}:{e['status']}", "schwere": "info", "kauf": k["id"],
                      "datum": e["datum"], "art": "erstattung",
                      "titel": f"{ERSTATTUNG_TITEL.get(e['status'], 'Erstattung')}: {k['produkt']}",
                      "text": f"{eur(e.get('betrag') or k['betrag'])} – Stand vom {datum_de(e['datum'])}."
                              + (" Die Gutschrift kommt auf die Zahlungsmethode des Kaufs." if e["status"] ==
                                 "erstattet" else "")})
    antworten = antworten or {}
    for x in h:  # ab 1.6.0 mit den Zuständen von „Zu tun“ (hinweise.stand); antwort = Stand, nur wenn beantwortet
        a = antworten.get(x["id"])
        st = hinw.stand(a, heute)
        x["antwort"] = st if a else None
        x["offen"] = st["offen"]
        if isinstance(st.get("verbund"), dict) and st["status"] != "offen":  # ab 1.4.0: anderswo erledigt
            x["verbund"] = {k: st["verbund"].get(k) for k in ("von", "von_name", "status", "zeit")}
    reihenfolge = {"hoch": 0, "mittel": 1, "info": 2}
    h.sort(key=lambda x: (not x["offen"], reihenfolge[x["schwere"]], x["datum"] or ""))
    return h


def _neuer_preis(t: dict[str, Any], alt: float | None) -> None:
    """Termin als erste Zahlung zum neuen Preis kennzeichnen (bisheriger Preis in ``preis_alt``)."""
    t["neuer_preis"] = True
    t["preis_alt"] = alt
    if alt and t.get("betrag"):
        t["titel"] = f"{t['titel']} (neuer Preis, bisher {eur(alt)})"


def termine(abo_liste: list[dict[str, Any]], heute: str, monate: int = TERMINE_MONATE) -> list[dict[str, Any]]:
    """Erwartete Zahlungen, Ende von Probeabos und gekündigten Abos, Preisänderungen – für Kalender und Karte.

    Eine angekündigte Preisänderung ist keine Abbuchung: Sie steht bei der ersten Zahlung zum neuen Preis
    (``neuer_preis``, ``preis_alt``). Eine eigene Zeile (``art`` „preis“, ohne ``betrag``, mit ``preis_neu`` und
    ``preis_alt``) gibt es nur, wenn im Zeitraum keine Zahlung zum neuen Preis mehr kommt – sonst sah sie wie eine
    zweite Abbuchung aus."""
    bis = plus_tage(heute, int(monate * 30.5))
    aus: list[dict[str, Any]] = []
    for a in abo_liste:
        alt, neu, ab = a["preis"], a["preis_neu"], a["preis_ab"]
        preis_aenderung = bool(neu and ab and a["status"] in ("aktiv", "probe"))
        drin = False  # steht die Preisänderung schon bei einer Zahlung?
        if a["status"] == "probe" and a["probe_ende"]:
            neu_danach = preis_aenderung and a["probe_ende"] >= ab
            danach = neu if neu_danach else alt
            t = {"datum": a["probe_ende"], "art": "probe_ende", "abo": a["id"], "name": a["name"], "betrag": danach,
                 "titel": f"Probeabo {a['name']} endet – danach {eur(danach)}" if danach
                 else f"Probeabo {a['name']} endet"}
            if neu_danach and heute <= t["datum"] <= bis:
                _neuer_preis(t, alt)
                drin = True
            aus.append(t)
        if a["status"] == "aktiv" and a["naechste"]:
            d, n = a["naechste"], 0
            while d and d <= bis and n < 60:
                zum_neuen = preis_aenderung and d >= ab
                betrag = neu if zum_neuen else alt
                t = {"datum": d, "art": "zahlung", "abo": a["id"], "name": a["name"], "betrag": betrag,
                     "titel": f"{a['name']}: {eur(betrag)}" if betrag else a["name"]}
                if zum_neuen and not drin and d >= heute:
                    _neuer_preis(t, alt)
                    drin = True
                aus.append(t)
                if not a["zyklus"]:
                    break
                n += 1
                d = plus_zyklus(a["naechste"], a["zyklus"], n, int(a["naechste"][8:10]))
        if a["status"] == "gekuendigt" and a["ende"]:
            aus.append({"datum": a["ende"], "art": "ende", "abo": a["id"], "name": a["name"], "betrag": None,
                        "titel": f"{a['name']} endet (gekündigt)"})
        if preis_aenderung and ab >= heute and not drin:
            aus.append({"datum": ab, "art": "preis", "abo": a["id"], "name": a["name"], "betrag": None,
                        "preis_neu": neu, "preis_alt": alt,
                        "titel": f"{a['name']}: neuer Preis {eur(neu)}" + (f" statt {eur(alt)}" if alt else "")})
    aus = [t for t in aus if t["datum"] >= heute and t["datum"] <= bis]
    aus.sort(key=lambda t: (t["datum"], t["name"].lower()))
    return aus


def kennzahlen(abo_liste: list[dict[str, Any]], liste: list[dict[str, Any]], termin_liste: list[dict[str, Any]],
               hinweis_liste: list[dict[str, Any]], heute: str) -> dict[str, Any]:
    def summe(von: str, bis: str) -> float:
        return r2(sum(wert(k) for k in liste if von <= k["datum"] <= bis)) or 0.0

    aktiv = [a for a in abo_liste if a["status"] == "aktiv"]
    probe = [a for a in abo_liste if a["status"] == "probe"]
    kosten = r2(sum(a["kosten_monat"] or 0.0 for a in aktiv)) or 0.0
    zahlung = next((t for t in termin_liste if t["art"] in ("zahlung", "probe_ende") and t.get("betrag")), None)
    probe_ende = next((t for t in termin_liste if t["art"] == "probe_ende"), None)
    jahr = heute[:4]
    return {
        "heute": heute, "abos_aktiv": len(aktiv), "abos_probe": len(probe),
        "abos_gekuendigt": sum(1 for a in abo_liste if a["status"] == "gekuendigt"),
        "abos_unklar": sum(1 for a in abo_liste if a["status"] == "unklar"),
        "abos_beendet": sum(1 for a in abo_liste if a["status"] == "beendet"),
        "kosten_monat": kosten, "kosten_jahr": r2(kosten * 12),
        "nach_probe_monat": r2(sum(a["preis_monat"] or 0.0 for a in probe)) or 0.0,
        "naechste": {k: zahlung[k] for k in ("datum", "name", "betrag", "abo", "art")} if zahlung else None,
        "probe_ende": {k: probe_ende[k] for k in ("datum", "name", "betrag", "abo")} if probe_ende else None,
        "ausgaben_monat": summe(heute[:7] + "-01", heute),
        "ausgaben_jahr": summe(f"{jahr}-01-01", f"{jahr}-12-31"),
        "ausgaben_vorjahr": summe(f"{int(jahr) - 1}-01-01", f"{int(jahr) - 1}-12-31"),
        "ausgaben_12m": summe(plus_tage(heute, -365), heute),
        "kaeufe": len(liste), "familie_12m": sum(1 for k in liste if k["art"] == "familie"
                                                  and tage(k["datum"], heute) <= 365),
        "hinweise_offen": sum(1 for x in hinweis_liste if x["offen"]),
        "hinweise_hoch": sum(1 for x in hinweis_liste if x["offen"] and x["schwere"] == "hoch"),
        "erster_kauf": min((k["datum"] for k in liste), default=None),
        "letzter_kauf": max((k["datum"] for k in liste), default=None),
    }


def berechnen(belege: list[dict[str, Any]], ereignisse: list[dict[str, Any]], heute: str,
              anpassungen: dict[str, Any] | None = None, antworten: dict[str, Any] | None = None) -> dict[str, Any]:
    """Belege (Play und PayPal, wie gelesen) und Ereignisse → Ergebnis für Karte, Sensoren und Kalender."""
    # auch nur mit Play-Guthaben bezahlte Käufe (Betrag 0,00 €, Preis in „gesamt“)
    zus = zusammenfuehren([b for b in belege if b.get("betrag") or b.get("gesamt")])
    abo_liste = abos_bewerten(zus, ereignisse, heute, anpassungen)
    liste = kaeufe(zus, ereignisse, abo_liste)
    termin_liste = termine(abo_liste, heute)
    hinweis_liste = hinweise(abo_liste, liste, heute, antworten)
    return {
        "kennzahlen": kennzahlen(abo_liste, liste, termin_liste, hinweis_liste, heute),
        "abos": abo_liste, "kaeufe": liste, "ausgaben": ausgaben(liste, heute), "termine": termin_liste,
        "hinweise": hinweis_liste,
        "ereignisse": sorted(({k: e.get(k) for k in ("id", "art", "datum", "app", "artikel", "ende", "termin", "ab",
                                                      "probe_ende", "naechste", "richtung", "preis", "preis_alt",
                                                      "betrag", "nr") if e.get(k) is not None}
                              for e in ereignisse), key=lambda e: e["datum"], reverse=True)[:300],
    }
