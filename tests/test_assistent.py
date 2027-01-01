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
