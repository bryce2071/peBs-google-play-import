"""Hinweise für „Zu entscheiden“ im peBs Assistenten (ab 1.10.0) – erfundene Abos."""

from __future__ import annotations

import pytest

from custom_components.pebs_google_play import assistent as assi

HEUTE = "2027-01-01"


def _erg() -> dict:
    return {"hinweise": [
        {"id": "probe:a1", "schwere": "hoch", "abo": "a1", "datum": "2027-01-03", "art": "probe",
         "titel": "Probeabo Muster-App endet übermorgen", "text": "Am 03.01.2027 wird es kostenpflichtig.",
         "antwort": {"status": "offen", "offen": True}, "offen": True},
        {"id": "preis:a2:2027-02-01", "schwere": "mittel", "abo": "a2", "datum": "2027-02-01", "art": "preis",
         "titel": "Preiserhöhung: Muster-Abo", "text": "Ab 01.02.2027 mehr.",
         "antwort": {"status": "erledigt", "zu": True, "offen": False}, "offen": False},
    ]}


def test_gruppe_mit_offenen_und_abgeschlossenen():
    g = assi.gruppen(_erg(), HEUTE, True)[0]
    assert g["key"] == "hinweise" and [e["id"] for e in g["eintraege"]] == ["probe:a1"]
    e = g["eintraege"][0]
    assert e["datum"] == "2027-01-03" and "Probeabo" in e["unter"] and "kostenpflichtig" in e["hinweis"]
    assert [a["key"] for a in e["aktionen"]] == ["erledigt", "hat_sich_erledigt", "anders"]
    assert [f["key"] for f in e["felder"]] == ["zustand", "wieder_am", "eigene_antwort"]
    assert [e["id"] for e in g["verworfen"]] == ["preis:a2:2027-02-01"] and g["verworfen"][0]["aktionen"][0]["key"] == "offen"
    assert assi.gruppen(_erg(), HEUTE)[0]["verworfen"] == []


def test_antworten():
    assert assi.hinweis_antwort("hat_sich_erledigt", None)["antwort"] == "hat_sich_erledigt"
    assert assi.hinweis_antwort("anders", {"zustand": "spaeter", "wieder_am": "2027-01-20"})["spaeter"] == "2027-01-20"
    with pytest.raises(ValueError):
        assi.hinweis_antwort("anders", {})


def test_belege_in_der_frage():
    """Ab 1.15.0: Abo-Daten, letzte Zahlungen und Link stehen in der Frage."""
    erg = {**_erg(), "abos": [{"id": "a1", "name": "Muster-App", "preis": 4.99, "zyklus": "Monat", "status_text": "Probeabo",
                               "verlauf": [{"datum": f"2026-{m:02d}-01", "art": "verlaengerung", "betrag": 4.99}
                                           for m in range(1, 11)]}]}
    e = assi.gruppen(erg, HEUTE)[0]["eintraege"][0]
    assert {"name": "Preis", "wert": 4.99, "einheit": "€"} in e["tabelle"]
    assert len(e["details"]) == 8 and e["details"][0]["datum"] == "2026-10-01" and "von 10" in e["details_titel"]
    assert e["quellen"][0]["url"].startswith("https://play.google.com/")
    k = {"hinweise": [{"id": "erstattung:k1", "kauf": "k1", "titel": "T", "text": "", "offen": True}],
         "kaeufe": [{"id": "k1", "produkt": "Musterspiel", "betrag": 2.0, "erstattung": {"status": "erstattet"}}]}
    assert assi.gruppen(k, HEUTE)[0]["eintraege"][0]["tabelle_titel"] == "Der Kauf"
