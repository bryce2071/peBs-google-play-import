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


def _methode(name):
    """Eine Methode des Koordinators ohne Home Assistant (nur sie wird übersetzt)."""
    import ast
    from pathlib import Path
    from typing import Any

    from custom_components.pebs_google_play import hinweise

    pfad = Path(verbund.__file__).with_name("koordinator.py")
    baum = ast.parse(pfad.read_text(encoding="utf-8"))
    knoten = next(n for n in ast.walk(baum) if isinstance(n, ast.AsyncFunctionDef) and n.name == name)
    raum = {"verbund": verbund, "hinweise": hinweise, "Any": Any}
    exec(compile(ast.Module([knoten], []), str(pfad), "exec"), raum)  # noqa: S102 – eigener Quelltext
    return raum[name]


def test_claude_hakt_hinweis_ab():
    """Ab 1.7.0: Dienst eintrag_erledigt – Claude hakt einen nicht abgeschlossenen Hinweis ab (Zustand „erledigt“,
    von claude); „Rückgängig“ stellt ihn wie davor, nur solange er so steht."""
    import asyncio
    import functools
    from types import SimpleNamespace

    gemeldet: list[str] = []

    async def berechnen(_grund):
        return None

    async def melden(_hid, _status):
        return None

    antworten = {"probe:a2": {"status": "offen", "spaeter": "2027-01-10", "zeit": "2026-12-20T10:00:00",
                              "von": "hand"},
                 "erstattung:k1": {"status": "ignoriert", "zeit": "2026-12-20T10:00:00", "von": "hand"}}
    erg = {"hinweise": [{"id": "preis:a1", "titel": "Preiserhöhung: Muster Cloud"},
                        {"id": "probe:a2", "titel": "Probeabo endet"},
                        {"id": "erstattung:k1", "titel": "Erstattet"}]}
    gp = SimpleNamespace(daten={"antworten": antworten}, ergebnis=erg, heute=lambda: "2026-12-27",
                         _jetzt=lambda: "2026-12-27T18:00:00", _speichern_spaeter=lambda: None,
                         async_berechnen=berechnen, _verbund_melden=melden,
                         hass=SimpleNamespace(async_create_task=lambda c: (gemeldet.append("plan"), c.close())))
    gp._antwort_ersetzen = functools.partial(_methode("_antwort_ersetzen"), gp)
    erledigen = _methode("async_eintrag_erledigt")
    los = lambda **d: asyncio.run(erledigen(gp, **d))  # noqa: E731

    r = los(ziel="hinweis:preis:a1", auftrag="f1", grund="Passt so")
    assert r["ok"] and r["ziele"] == ["hinweis:preis:a1"] and gemeldet == ["plan"]
    assert antworten["preis:a1"] == {"status": "erledigt", "zeit": "2026-12-27T18:00:00", "von": "claude",
                                     "auftrag": "f1", "notiz": "Von Claude abgehakt – deine Antwort: Passt so"}
    assert los(ziel="hinweis:preis:a1", auftrag="f2")["ziele"] == []  # schon abgeschlossen
    assert los(ziel="hinweis:erstattung:k1", auftrag="f2")["ziele"] == []  # ignoriert bleibt
    # zurückgestellt („später“) → abhaken; Rückgängig stellt „später“ wieder her
    assert los(ziel="hinweis:probe:a2", auftrag="f3")["ziele"] == ["hinweis:probe:a2"]
    assert not los(ziel="hinweis:probe:a2", auftrag="anders", rueckgaengig=True)["ok"]
    assert los(ziel="hinweis:probe:a2", auftrag="f3", rueckgaengig=True, ziele=["hinweis:probe:a2"])["ok"]
    assert antworten["probe:a2"]["spaeter"] == "2027-01-10" and antworten["probe:a2"]["von"] == "hand"
    assert not los(ziel="hinweis:gibts_nicht")["ok"] and not los(ziel="abo:a1")["ok"]
    assert los(ziel="hinweis:preis:a1", auftrag="f1", rueckgaengig=True)["ok"] and "preis:a1" not in antworten
    los(ziel="hinweis:preis:a1", auftrag="f4")
    antworten["preis:a1"] = {"status": "hat_sich_erledigt", "zeit": "2026-12-27T19:00:00", "von": "hand"}  # von Hand
    assert not los(ziel="hinweis:preis:a1", auftrag="f4", rueckgaengig=True)["ok"]
