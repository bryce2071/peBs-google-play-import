"""peBs-Verbund (ab 1.4.0): Hinweise, Abos und Käufe für die Zentrale – erfundene Daten."""

from custom_components.pebs_google_play import verbund

ERG = {
    "abos": [{"id": "a1", "name": "Muster Cloud", "nr": "GPA.0000-1111-2222-33333", "preis": 2.99, "zyklus": "monatlich",
              "status_text": "aktiv", "verlauf": [{"nr": "GPA.0000-1111-2222-33333..1"},
                                                  {"nr": "GPA.0000-1111-2222-33333..2"}]}],
    "kaeufe": [{"id": "k1", "produkt": "Musterapp Pro", "nr": "GPA.9999-8888-7777-66666", "datum": "2026-10-01",
                "betrag": 4.99, "abo_id": None}],
    "hinweise": [{"id": "preis:a1:2026-12-01", "art": "preis", "abo": "a1", "titel": "Preiserhöhung: Muster Cloud",
                  "text": "Ab 01.12.2026 3,49 €", "schwere": "mittel", "datum": "2026-12-01", "antwort": ""},
                 {"id": "erstattung:k1:erstattet", "art": "erstattung", "kauf": "k1", "titel": "Erstattet",
                  "text": "", "schwere": "info", "datum": "2026-10-05", "antwort": "erledigt"}],
}


def test_eintraege():
    e = verbund.eintraege(ERG, {"erstattung:k1:erstattet": {"antwort": "erledigt", "zeit": "2026-10-06T10:00:00"}})
    assert e[0]["thema"] == "preiserhoehung" and e[0]["status"] == "offen"
    assert e[0]["bezuege"] == ["bestellnr:GPA.0000-1111-2222-33333"]
    assert e[0]["link"]["parameter"] == {"pebs_abo": "a1"}
    assert e[1]["thema"] == "erstattung" and e[1]["status"] == "erledigt"
    assert e[1]["bezuege"] == ["bestellnr:GPA.9999-8888-7777-66666"] and e[1]["link"]["parameter"] == {"pebs_kauf": "k1"}
    assert verbund.eintraege({"hinweise": [{"id": "unklar:a1", "art": "unklar"}]}, {})[0]["thema"] == "ausgeblieben"
    assert verbund.status({"antwort": "ignorieren"}) == "ignoriert"


def test_suchen():
    t = verbund.suchen(ERG, ["bestellnr:gpa.0000-1111-2222-33333", "bestellnr:GPA.9999-8888-7777-66666..3"])
    assert [(x["art"], x["id"]) for x in t] == [("abo", "a1"), ("kauf", "k1")]
    assert t[0]["text"] == "2,99 € monatlich · aktiv" and t[0]["link"]["parameter"] == {"pebs_abo": "a1"}
    assert verbund.suchen(ERG, ["buchung:x", "bestellnr:1"]) == []
