"""Abos aus Belegen und Ereignissen: Status, Preis, nächste Zahlung, Probeabo, Kündigung, Verlauf.

Ein Abo von Google Play hat eine Bestellnummer („GPA.3300-1111-2222-33333“); jede Verlängerung hängt „..0“, „..1“ …
an. Belege, Probeabo-Anmeldung, Kündigung und „wieder abonniert“ nennen die Nummer – darüber gehören sie sicher
zusammen. Erinnerungen („Testzeitraum endet“, „wird verlängert“, „Vorteile enden bald“) und Preisänderungen nennen nur
die App; sie gehören zu dem Abo der App, das zu der Zeit lief. Abos, die Google direkt abrechnet (z. B. im
Browser abgeschlossen), kennt nur PayPal: sie entstehen aus der Serie der PayPal-Belege (``google.serien_ergaenzen``).

Status: ``probe`` (Testzeitraum läuft), ``aktiv`` (verlängert sich), ``gekuendigt`` (läuft noch bis zum Ende),
``beendet``, ``unklar`` (keine Zahlung mehr, obwohl eine fällig war – vielleicht gekündigt, ohne dass eine Mail kam).
Ohne Home Assistant testbar.
"""

from __future__ import annotations

import re
from collections import Counter
from typing import Any

from .google import _app_kurz, produkt
from .hilfen import je_monat, plus_tage, plus_zyklus, r2, tage, text_norm

STATUS = {"probe": "Probeabo", "aktiv": "läuft", "gekuendigt": "gekündigt", "beendet": "beendet",
          "unklar": "keine Zahlung mehr"}
ABO_ARTEN = ("abo", "verlaengerung", "probe_ende", "aenderung")
# so lange nach der erwarteten Zahlung gilt ein Abo noch als laufend (Google bucht manchmal ein paar Tage später)
UNKLAR_TAGE = 90  # so lange nach der fälligen Zahlung heißt es „keine Zahlung mehr“, danach „beendet“
SPIELRAUM_TAGE = {"Woche": 4, "Monat": 10, "Quartal": 15, "Jahr": 25}
_ALLGEMEIN = {"app", "apps", "the", "der", "die", "das", "und", "and", "for", "fur", "fuer", "mit", "with", "pro",
              "plus", "premium", "von", "by"}


def basis_nr(nr: Any) -> str:
    """Bestellnummer ohne die Nummer der Verlängerung: „GPA.3300-1111-2222-33333..4“ → „GPA.3300-1111-2222-33333“."""
    return str(nr or "").split("..")[0].strip()


def app_norm(app: Any) -> str:
    """App-Name zum Vergleichen: Kurzname, klein, ohne Sonderzeichen („Muster VPN: Schnell & Sicher“ → „muster vpn“)."""
    return re.sub(r"[^a-z0-9]+", " ", text_norm(_app_kurz(str(app or "")))).strip()


def _woerter(n: str) -> set[str]:
    return {w for w in n.split() if len(w) >= 2 and w not in _ALLGEMEIN}


def aehnlich(a: str, b: str) -> bool:
    """Gleiche App? Gleicher Kurzname oder alle Wörter des einen im anderen („weather“ ↔ „wetter weather“)."""
    if not a or not b:
        return False
    if a == b:
        return True
    wa, wb = _woerter(a), _woerter(b)
    return bool(wa and wb and (wa <= wb or wb <= wa))


def _neues_abo(key: str, quelle: str) -> dict[str, Any]:
    return {"id": key, "quelle": quelle, "nr": key if "." in key and ":" not in key else "", "app": "", "artikel": "",
            "entwickler": "", "namen": set(), "zahlungen": [], "ereignisse": [], "probe": None, "kuendigung": None,
            "abonniert": None, "termine": [], "preise": [], "zyklus": "", "zahlung": "", "kaeufer": ""}


def _merken(a: dict[str, Any], x: dict[str, Any]) -> None:
    """App, Artikel, Entwickler (die neuesten gewinnen) und alle Namen der App für den Vergleich."""
    for feld in ("app", "artikel", "entwickler"):
        if x.get(feld):
            a[feld] = x[feld]
    if x.get("app"):
        a["namen"].add(app_norm(x["app"]))
    elif x.get("artikel") and not a["app"]:
        a["namen"].add(app_norm(x["artikel"]))


def _zahlung_aus(x: dict[str, Any]) -> dict[str, Any]:
    return {"id": x["id"], "datum": x["datum"], "betrag": x.get("betrag"), "gesamt": x.get("gesamt") or x.get("betrag"),
            "art": x.get("art") or "", "nr": x.get("nr") or "", "code": x.get("code") or "",
            "zahlung": x.get("zahlung") or "", "kaeufer": x.get("kaeufer") or "",
            "richtung": x.get("richtung") or "aus"}


def _passendes(abos: dict[str, dict[str, Any]], e: dict[str, Any], tage_davor: int = 400) -> dict[str, Any] | None:
    """Abo der App, das zur Zeit des Ereignisses lief (oder zuletzt begann). Ein Jahresabo läuft auch dann noch, wenn
    ein Beleg im Postfach fehlt (bis gut zwei Jahre nach dem letzten) oder ein angekündigter Termin noch kommt; ein
    gekündigtes, schon beendetes Abo nicht mehr."""
    n = app_norm(e.get("app"))
    kandidaten = []
    for a in abos.values():
        if not any(aehnlich(n, m) for m in a["namen"]):
            continue
        k = a.get("kuendigung")
        if k and (k.get("ende") or "9999") < e["datum"]:
            continue
        beginn = a.get("_beginn") or "9999"
        letzte = a.get("_letzte") or beginn
        abstand = tage(letzte, e["datum"])
        laeuft = (abstand <= tage_davor or "Jahr" in (a.get("zyklus") or "") and abstand <= 800
                  or any((t.get("termin") or "") >= plus_tage(e["datum"], -40) for t in a["termine"]))
        if beginn <= plus_tage(e["datum"], 3) and laeuft:
            kandidaten.append((beginn, a["id"], a))
    return max(kandidaten)[2] if kandidaten else None


def _zeiten(a: dict[str, Any]) -> None:
    daten = [z["datum"] for z in a["zahlungen"]]
    if a["probe"]:
        daten.append(a["probe"]["datum"])
    if a["abonniert"]:
        daten.append(a["abonniert"]["datum"])
    if a["kuendigung"] and a["kuendigung"].get("bestelldatum"):
        daten.append(a["kuendigung"]["bestelldatum"])
    a["_beginn"] = min(daten) if daten else None
    a["_letzte"] = max(daten + [e["datum"] for e in a["ereignisse"]]) if daten or a["ereignisse"] else None


def sammeln(belege: list[dict[str, Any]], ereignisse: list[dict[str, Any]]) -> dict[str, dict[str, Any]]:
    """Belege (zusammengeführt) und Ereignisse → Abos (noch ohne Status)."""
    abos: dict[str, dict[str, Any]] = {}
    # 1. Zahlungen von Google Play zu einem Abo – über die Bestellnummer
    for x in sorted(belege, key=lambda b: (b["datum"], b["id"])):
        if x.get("quelle") != "play" or x.get("richtung") == "ein":
            continue
        if x.get("art") not in ABO_ARTEN and not x.get("abo"):
            continue
        key = basis_nr(x.get("nr")) or f"pl:{x['id']}"
        a = abos.setdefault(key, _neues_abo(key, "play"))
        a["zahlungen"].append(_zahlung_aus(x))
        _merken(a, x)
        a["zyklus"] = x.get("abo") or a["zyklus"]
        a["zahlung"] = x.get("zahlung") or a["zahlung"]
        a["kaeufer"] = x.get("kaeufer") or a["kaeufer"]
        preis = x.get("preis") or (x.get("gesamt") if x.get("art") != "aenderung" else None) or x.get("betrag")
        a["preise"].append({"datum": x["datum"], "preis": preis, "zyklus": x.get("abo") or "", "quelle": "beleg"})
        if x.get("naechste"):
            a["termine"].append({"datum": x["datum"], "termin": x["naechste"], "quelle": "beleg"})
    # 2. Ereignisse mit Bestellnummer: Probeabo-Anmeldung, Kündigung, wieder abonniert
    ohne_nr = []
    for e in sorted(ereignisse, key=lambda e: (e["datum"], e["id"])):
        key = basis_nr(e.get("nr"))
        if e["art"] in ("probe_start", "kuendigung", "abonniert") and key:
            a = abos.setdefault(key, _neues_abo(key, "play"))
            _merken(a, e if e.get("app") else {**e, "app": ""})
            if e["art"] == "probe_start":
                a["probe"] = e
                a["zyklus"] = a["zyklus"] or e.get("abo") or ""
                a["zahlung"] = a["zahlung"] or e.get("zahlung") or ""
                if e.get("preis"):
                    a["preise"].append({"datum": e["datum"], "preis": e["preis"], "zyklus": e.get("abo") or "",
                                        "quelle": "probe"})
            elif e["art"] == "kuendigung":
                if not a["kuendigung"] or e["datum"] >= a["kuendigung"]["datum"]:
                    a["kuendigung"] = e
            else:
                a["abonniert"] = e
                a["zyklus"] = a["zyklus"] or e.get("abo") or ""
                if e.get("naechste"):
                    a["termine"].append({"datum": e["datum"], "termin": e["naechste"], "quelle": "abonniert"})
                if e.get("preis"):
                    a["preise"].append({"datum": e["datum"], "preis": e["preis"], "zyklus": e.get("abo") or "",
                                        "quelle": "abonniert"})
            a["ereignisse"].append(e)
        elif e["art"] in ("ende_bald", "probe_erinnerung", "verlaengerung_erinnerung", "preisaenderung",
                          "abo_wechsel"):
            ohne_nr.append(e)
    for a in abos.values():
        _zeiten(a)
    # 3. Abos, die nur PayPal kennt (Google rechnet direkt ab, z. B. YouTube): Serie je Produkt
    for x in sorted(belege, key=lambda b: (b["datum"], b["id"])):
        if x.get("quelle") != "paypal" or x.get("richtung") == "ein" or not x.get("abo"):
            continue
        key = "pp:" + produkt(x)[1]
        a = abos.setdefault(key, _neues_abo(key, "paypal"))
        a["zahlungen"].append(_zahlung_aus(x))
        _merken(a, {**x, "app": x.get("app") or x.get("artikel") or ""})
        a["zyklus"] = x.get("abo") or a["zyklus"]
        a["zahlung"] = "PayPal"
        a["preise"].append({"datum": x["datum"], "preis": x.get("betrag"), "zyklus": x.get("abo") or "",
                            "quelle": "beleg"})
        _zeiten(a)
    # 4. Ereignisse ohne Bestellnummer gehören zum Abo der App, das zu der Zeit lief
    for e in ohne_nr:
        a = _passendes(abos, e)
        if a is None:
            key = f"app:{app_norm(e.get('app'))}:{e['datum']}"
            a = abos.setdefault(key, _neues_abo(key, "play"))
        _merken(a, e)
        a["ereignisse"].append(e)
        if e["art"] == "probe_erinnerung":
            a["probe"] = a["probe"] or {**e, "art": "probe_start", "probe_ende": e.get("ende")}
            if not a["probe"].get("probe_ende"):
                a["probe"] = {**a["probe"], "probe_ende": e.get("ende")}
            a["zyklus"] = a["zyklus"] or e.get("abo") or ""
        if e.get("preis") and e["art"] in ("probe_erinnerung", "verlaengerung_erinnerung"):
            a["preise"].append({"datum": e["datum"], "preis": e["preis"], "zyklus": e.get("abo") or "",
                                "quelle": e["art"]})
            a["zyklus"] = e.get("abo") or a["zyklus"]
        if e["art"] == "verlaengerung_erinnerung" and e.get("termin"):
            a["termine"].append({"datum": e["datum"], "termin": e["termin"], "quelle": "erinnerung"})
        if e["art"] == "ende_bald" and not a["kuendigung"]:
            a["kuendigung"] = {**e, "art": "kuendigung", "aus": "ende_bald"}
        _zeiten(a)
    _ersetzt(abos)
    return abos


def _ersetzt(abos: dict[str, dict[str, Any]]) -> None:
    """Abo geändert (Upgrade, anderer Tarif): Google Play vergibt eine neue Bestellnummer – das bisherige Abo derselben
    App endet mit der Änderung („ersetzt“), sonst zählten beide als laufend."""
    play = sorted((a for a in abos.values() if a["quelle"] == "play" and a.get("_beginn")),
                  key=lambda a: a["_beginn"])
    for b in play:
        erste = min(b["zahlungen"], key=lambda z: (z["datum"], z["id"]), default=None)
        if not erste or erste["art"] != "aenderung":
            continue
        for a in play:
            if a is b or a["_beginn"] >= b["_beginn"] or a.get("ersetzt"):
                continue
            if not any(aehnlich(m, n) for m in a["namen"] for n in b["namen"]):
                continue
            if (a.get("_letzte") or "") > erste["datum"]:
                continue
            a["ersetzt"] = {"datum": erste["datum"], "durch": b["id"]}


def _erwartet(a: dict[str, Any], heute: str) -> str | None:
    """Nächste Zahlung: angekündigter Termin in der Zukunft, sonst letzte Zahlung + Zeitraum."""
    letzte = max((z["datum"] for z in a["zahlungen"] if z["richtung"] == "aus"), default=None)
    angekuendigt = [t["termin"] for t in a["termine"] if t["termin"] and (not letzte or t["termin"] > letzte)]
    if angekuendigt:
        return max(angekuendigt)
    if letzte and a["zyklus"]:
        tag_im_monat = None
        if a["zyklus"] in ("Monat", "Jahr"):  # üblicher Tag der letzten Zahlungen (Google verschiebt ihn manchmal)
            tage_liste = [z["datum"][8:10] for z in sorted(a["zahlungen"], key=lambda z: z["datum"])[-3:]]
            tag_im_monat = int(Counter(tage_liste).most_common(1)[0][0])
        return plus_zyklus(letzte, a["zyklus"], 1, tag_im_monat)
    return None


def _spielraum(zyklus: str) -> int:
    for k, v in SPIELRAUM_TAGE.items():
        if k in zyklus:
            return v
    return 10


def bewerten(a: dict[str, Any], heute: str) -> dict[str, Any]:
    """Status, Preis, nächste Zahlung, Kosten und Verlauf eines Abos (Ausgabe für Karte, Sensoren, Kalender)."""
    zahlungen = sorted((z for z in a["zahlungen"] if z["richtung"] == "aus"), key=lambda z: (z["datum"], z["id"]))
    letzte = zahlungen[-1]["datum"] if zahlungen else None
    preise = sorted((p for p in a["preise"] if p.get("preis")), key=lambda p: p["datum"])
    preis = preise[-1]["preis"] if preise else None
    zyklus = a["zyklus"] or (preise[-1]["zyklus"] if preise else "")
    # Preisänderung (angekündigt oder schon gültig)
    preis_neu = preis_ab = None
    for e in sorted((e for e in a["ereignisse"] if e["art"] == "preisaenderung" and e.get("preis")),
                    key=lambda e: e["datum"]):
        if e.get("ab") and e["ab"] > heute:
            preis_neu, preis_ab = e["preis"], e["ab"]
        elif not letzte or not e.get("ab") or e["ab"] >= letzte:
            preis = e["preis"]
            zyklus = e.get("abo") or zyklus
    probe = a["probe"]
    kuendigung = a["kuendigung"]
    wieder = a["abonniert"]
    if kuendigung and wieder and wieder["datum"] > kuendigung["datum"]:
        kuendigung = None  # danach wieder abonniert
    if kuendigung and letzte and letzte > kuendigung["datum"] and (not kuendigung.get("ende")
                                                                     or letzte > kuendigung["ende"]):
        kuendigung = None  # nach der Kündigung wieder bezahlt (neu abgeschlossen)
    naechste = None
    ende = None
    ohne_zahlung = False  # fällige Zahlung kam nicht (ohne Kündigungsmail)
    ersetzt = a.get("ersetzt")
    if ersetzt and not [z for z in zahlungen if z["datum"] > ersetzt["datum"]]:
        status, ende = "beendet", ersetzt["datum"]
    elif kuendigung:
        ende = kuendigung.get("ende") or (letzte and plus_zyklus(letzte, zyklus)) or None
        status = "gekuendigt" if ende and ende >= heute else "beendet"
    elif probe and not [z for z in zahlungen if z["datum"] >= probe["datum"]]:
        ende_probe = probe.get("probe_ende")
        if ende_probe and ende_probe >= heute:
            status, naechste = "probe", ende_probe
        elif ende_probe and tage(ende_probe, heute) <= 3:
            status, naechste = "aktiv", ende_probe  # erste Zahlung steht noch aus
        else:
            status, ende = "beendet", ende_probe
    elif zahlungen or a["termine"]:
        naechste = _erwartet(a, heute)
        if naechste and naechste < heute and tage(naechste, heute) > _spielraum(zyklus):
            # länger als UNKLAR_TAGE ohne die fällige Zahlung: beendet (nur kurz danach „keine Zahlung mehr“)
            status = "unklar" if tage(naechste, heute) <= UNKLAR_TAGE else "beendet"
            ende, naechste, ohne_zahlung = naechste, None, True
        elif not naechste:
            if letzte and tage(letzte, heute) <= 35:
                status = "aktiv"
            else:
                status = "unklar" if letzte and tage(letzte, heute) <= UNKLAR_TAGE + 35 else "beendet"
                ohne_zahlung = True
        else:
            status = "aktiv"
    else:
        juengstes = max((e["datum"] for e in a["ereignisse"]), default=None)
        status = "unklar" if juengstes and tage(juengstes, heute) <= 400 else "beendet"
        ohne_zahlung = True
    if a.get("eigen_status"):
        status = a["eigen_status"]
        if status in ("beendet", "gekuendigt"):
            naechste = None
    preis_monat = je_monat(preis, zyklus)
    beginn = a.get("_beginn")
    name = produkt({"artikel": a["artikel"], "app": a["app"]})[0] if (a["artikel"] or a["app"]) else "Abo"
    # Verlauf für die Karte: Zahlungen und Ereignisse in zeitlicher Folge
    verlauf = [{"datum": z["datum"], "art": z["art"] or "zahlung", "betrag": z["gesamt"] or z["betrag"],
                "nr": z["nr"],
                "zahlung": z["zahlung"]} for z in zahlungen]
    if probe:
        verlauf.append({"datum": probe["datum"], "art": "probe_start", "bis": probe.get("probe_ende"),
                        "betrag": probe.get("preis")})
    for e in a["ereignisse"]:
        if e["art"] == "probe_start":
            continue
        verlauf.append({k: e.get(k) for k in ("datum", "art", "ende", "termin", "ab", "preis", "preis_alt",
                                              "richtung", "naechste") if e.get(k) is not None})
    verlauf.sort(key=lambda v: (v["datum"], v["art"]))
    return {
        "id": a["id"], "name": name, "app": a["app"], "artikel": a["artikel"], "entwickler": a["entwickler"],
        "quelle": a["quelle"], "nr": a["nr"], "status": status,
        "status_text": ("ersetzt" if ersetzt and status == "beendet" and not a.get("eigen_status")
                        else "beendet – keine Zahlung mehr" if ohne_zahlung and status == "beendet"
                        and not a.get("eigen_status") else STATUS[status]),
        "ersetzt_durch": ersetzt["durch"] if ersetzt and status == "beendet" else None,
        "beginn": beginn, "ende": ende, "naechste": naechste if status in ("aktiv", "probe") else None,
        "probe_ende": probe.get("probe_ende") if probe else None,
        "gekuendigt_am": kuendigung["datum"] if kuendigung and kuendigung.get("aus") != "ende_bald" else None,
        "preis": r2(preis), "zyklus": zyklus, "preis_monat": preis_monat,
        "kosten_monat": preis_monat if status == "aktiv" else 0.0,
        "preis_neu": r2(preis_neu), "preis_ab": preis_ab,
        "zahlungen": len(zahlungen), "summe": r2(sum(z["gesamt"] or z["betrag"] or 0.0 for z in zahlungen)),
        "letzte": letzte, "zahlung": a["zahlung"], "kaeufer": a["kaeufer"],
        "verlauf": verlauf[-40:], "eigen": bool(a.get("eigen_status")), "notiz": a.get("notiz") or "",
        "schluessel": produkt({"artikel": a["artikel"], "app": a["app"]})[1],
    }


ORDNUNG = {"probe": 0, "aktiv": 1, "gekuendigt": 2, "unklar": 3, "beendet": 4}


def abos(belege: list[dict[str, Any]], ereignisse: list[dict[str, Any]], heute: str,
         anpassungen: dict[str, Any] | None = None) -> list[dict[str, Any]]:
    """Alle Abos, bewertet – zuerst Probeabos, dann laufende (nächste Zahlung zuerst), gekündigte, beendete."""
    eigene = (anpassungen or {}).get("abos") or {}
    aus = []
    for a in sammeln(belege, ereignisse).values():
        e = eigene.get(a["id"]) or {}
        a["eigen_status"] = e.get("status") or None
        a["notiz"] = e.get("notiz") or ""
        aus.append(bewerten(a, heute))
    aus.sort(key=_sortierung)
    return aus


def _sortierung(a: dict[str, Any]) -> tuple[Any, ...]:
    if a["status"] in ("probe", "aktiv"):
        return ORDNUNG[a["status"]], a["naechste"] or "9999-99-99", a["name"].lower()
    datum = (a["ende"] or a["letzte"] or "0000-00-00").replace("-", "")
    return ORDNUNG[a["status"]], -int(datum[:8] or 0), a["name"].lower()
