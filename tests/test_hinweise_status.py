"""Hinweise abhaken wie „Zu tun“ im peBs Assistenten (ab 1.6.0) – erfundene Antworten."""

from __future__ import annotations

from custom_components.pebs_google_play import hinweise as hs
from custom_components.pebs_google_play import verbund

HEUTE = "2026-12-27"
ZEIT = "2026-12-27T18:00:00+01:00"


def test_alte_antworten():
    alt = {"a": {"antwort": "erledigt", "zeit": ZEIT}, "b": {"antwort": "ignorieren", "zeit": ZEIT},
           "c": {"antwort": "spaeter", "bis": "2027-01-03", "zeit": ZEIT},
           "d": {"antwort": "spaeter", "bis": "2026-12-20", "zeit": "2026-12-13T10:00:00+01:00"}}
    assert hs.umstellen(alt) == 4
    assert alt["a"] == {"status": "erledigt", "zeit": ZEIT} and alt["b"]["status"] == "ignoriert"
    assert hs.stand(alt["c"], HEUTE)["status"] == "spaeter" and hs.stand(alt["c"], HEUTE)["spaeter"] == "2027-01-03"
    assert hs.stand(alt["d"], HEUTE)["status"] == "offen" and hs.stand(alt["d"], HEUTE)["wieder"] == "2026-12-20"
    # „wieder“ und ohne Tag 7 Tage wie bisher
    assert hs.antwort_neu("wieder", None, HEUTE, ZEIT) is None
    assert hs.antwort_neu("spaeter", None, HEUTE, ZEIT)["spaeter"] == "2027-01-03"


def test_stand_im_verbund():
    assert verbund.status({"antwort": "ignorieren"}) == "ignoriert"  # nur das Wort (bis 1.5)
    assert verbund.status({"antwort": {"status": "abgelehnt"}}, HEUTE) == "ignoriert"
    assert verbund.status({"antwort": {"status": "hat_sich_erledigt"}}, HEUTE) == "erledigt"
    assert verbund.status({"antwort": {"status": "offen", "spaeter": "2027-02-01"}}, HEUTE) == "spaeter"
    assert verbund.status({"antwort": hs.stand({"status": "wartet"}, HEUTE)}) == "offen"
    assert verbund.status({"antwort": None}) == "offen"
