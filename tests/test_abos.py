"""Abos, Käufe, Hinweise, Termine und Kennzahlen aus erfundenen Mails."""

import beispiel as b

from custom_components.pebs_google_play import auswertung as aw
from custom_components.pebs_google_play.lesen import mail_lesen


def gelesen(play=None, paypal=None):
    belege, ereignisse = [], []
    quellen = (("play", b.PLAY if play is None else play), ("paypal", b.VIDEO if paypal is None else paypal))
    for quelle, liste in quellen:
        for m in liste:
            art, x = mail_lesen(quelle, m)
            if art == "beleg":
                belege.append(x)
            elif art == "ereignis":
                ereignisse.append(x)
    return belege, ereignisse


def ergebnis(heute="2026-12-05", **kw):
    belege, ereignisse = gelesen()
    return aw.berechnen(belege, ereignisse, heute, **kw)


def abo(erg, name):
    return next(a for a in erg["abos"] if a["name"].startswith(name))


def test_status_der_abos():
    erg = ergebnis()
    vpn = abo(erg, "Muster VPN")
    assert (vpn["status"], vpn["ende"], vpn["gekuendigt_am"], vpn["zahlungen"]) == (
        "beendet", "2026-04-15", "2026-03-20", 1)
    app = abo(erg, "Musterapp Plus")
    assert (app["status"], app["naechste"], app["preis"], app["zyklus"], app["zahlungen"]) == (
        "aktiv", "2026-12-09", 3.49, "Monat", 2)
    wetter = abo(erg, "Muster Wetter")
    assert (wetter["status"], wetter["ende"], wetter["naechste"]) == ("gekuendigt", "2027-08-27", None)
    video = abo(erg, "Muster Video Premium")
    assert (video["status"], video["quelle"], video["naechste"], video["zahlungen"]) == (
        "aktiv", "paypal", "2026-12-12", 6)


def test_upgrade_ersetzt_das_alte_abo():
    erg = ergebnis()
    alt, neu = abo(erg, "Muster Rechner Pro"), abo(erg, "Muster Rechner Max")
    assert (alt["status"], alt["status_text"], alt["ende"], alt["ersetzt_durch"]) == (
        "beendet", "ersetzt", "2026-11-21", neu["id"])
    assert (neu["status"], neu["naechste"], neu["preis"], neu["zyklus"]) == ("aktiv", "2026-12-21", 45.0, "Monat")


def test_preisaenderung_und_verlaengerung():
    erg = ergebnis()
    cloud = abo(erg, "Muster Cloud")
    assert (cloud["status"], cloud["naechste"], cloud["preis"], cloud["preis_neu"], cloud["preis_ab"]) == (
        "aktiv", "2026-12-20", 49.99, 44.99, "2027-02-01")
    cloud_termine = [(t["datum"], t["art"], t["betrag"]) for t in erg["termine"] if t["abo"] == cloud["id"]]
    # die Preisänderung (ab 01.02.2027) ist keine eigene Abbuchung: sie steht bei der ersten Zahlung zum neuen Preis
    assert cloud_termine == [("2026-12-20", "zahlung", 49.99), ("2027-12-20", "zahlung", 44.99)]
    erste, zweite = [t for t in erg["termine"] if t["abo"] == cloud["id"]]
    assert not erste.get("neuer_preis") and "preis_alt" not in erste
    assert (zweite["neuer_preis"], zweite["preis_alt"]) == (True, 49.99)
    assert zweite["titel"] == "Muster Cloud – 1 TB: 44,99 € (neuer Preis, bisher 49,99 €)"


def _abo(**kw):
    a = {"id": "GPA.3300-0000-0000-00099", "name": "Muster Cloud – 1 TB", "status": "aktiv", "naechste": "2026-12-20",
         "zyklus": "Jahr", "preis": 49.99, "preis_neu": 44.99, "preis_ab": "2027-02-01", "probe_ende": None,
         "ende": None}
    a.update(kw)
    return a


def test_preisaenderung_ohne_zahlung_im_zeitraum_ist_keine_abbuchung():
    # nur 6 Monate: die Zahlung zum neuen Preis (20.12.2027) liegt dahinter – dann eine eigene Zeile ohne Betrag
    liste = aw.termine([_abo()], "2026-12-05", monate=6)
    assert [(t["datum"], t["art"], t["betrag"]) for t in liste] == [("2026-12-20", "zahlung", 49.99),
                                                                     ("2027-02-01", "preis", None)]
    preis = liste[1]
    assert (preis["preis_neu"], preis["preis_alt"]) == (44.99, 49.99)
    assert preis["titel"] == "Muster Cloud – 1 TB: neuer Preis 44,99 € statt 49,99 €"
    assert "neuer_preis" not in liste[0]


def test_preisaenderung_einen_tag_vor_der_zahlung():
    # angekündigt ab dem Tag vor der Verlängerung: nur eine Zeile – die Abbuchung zum neuen Preis
    liste = aw.termine([_abo(naechste="2027-02-06", preis_ab="2027-02-05")], "2026-12-20")
    assert [(t["datum"], t["art"], t["betrag"], t.get("preis_alt")) for t in liste] == [
        ("2027-02-06", "zahlung", 44.99, 49.99)]


def test_preisaenderung_monatsabo_nur_bei_der_ersten_zahlung():
    liste = aw.termine([_abo(zyklus="Monat", preis=4.99, preis_neu=5.99, naechste="2027-01-10",
                             preis_ab="2027-02-01")], "2027-01-01", monate=4)
    assert [(t["datum"], t["betrag"], t.get("preis_alt")) for t in liste] == [
        ("2027-01-10", 4.99, None), ("2027-02-10", 5.99, 4.99), ("2027-03-10", 5.99, None),
        ("2027-04-10", 5.99, None)]


def test_preisaenderung_beim_ende_des_probeabos():
    liste = aw.termine([_abo(status="probe", naechste="2027-01-15", probe_ende="2027-01-15", zyklus="Monat",
                             preis=8.49, preis_neu=9.49, preis_ab="2027-01-01")], "2026-12-20")
    assert [(t["art"], t["betrag"], t.get("preis_alt")) for t in liste] == [("probe_ende", 9.49, 8.49)]


def test_ereignisse_ohne_nummer_gehoeren_zum_abo_der_app():
    erg = ergebnis()
    liste = abo(erg, "Muster Liste")
    arten = [v["art"] for v in liste["verlauf"]]
    assert arten == ["abonniert", "abo_wechsel", "preisaenderung"]
    # nur „wieder abonniert“ (bezahlt bis 05.10.2026), danach kein Beleg mehr
    assert liste["status"] == "unklar"
    vpn = abo(erg, "Muster VPN")
    assert [v["art"] for v in vpn["verlauf"]] == ["probe_start", "probe_erinnerung", "probe_ende", "kuendigung",
                                                 "ende_bald"]


def test_probeabo_mit_hinweis_und_termin():
    belege, ereignisse = gelesen(play=[b.VPN_PROBE, b.VPN_ERINNERUNG], paypal=[])
    erg = aw.berechnen(belege, ereignisse, "2026-03-13")
    vpn = erg["abos"][0]
    assert (vpn["status"], vpn["probe_ende"], vpn["naechste"], vpn["preis"]) == ("probe", "2026-03-15", "2026-03-15",
                                                                                8.49)
    h = erg["hinweise"][0]
    assert (h["id"], h["schwere"], h["titel"]) == (f"probe:{vpn['id']}", "hoch", "Probeabo Muster VPN endet in 2 Tagen")
    assert erg["termine"][0]["art"] == "probe_ende" and erg["termine"][0]["betrag"] == 8.49
    kz = erg["kennzahlen"]
    assert (kz["abos_probe"], kz["nach_probe_monat"], kz["probe_ende"]["datum"]) == (1, 8.49, "2026-03-15")


def test_kaeufe_mit_erstattung():
    erg = ergebnis()
    sticker = next(k for k in erg["kaeufe"] if k["produkt"].startswith("Musterwelt"))
    assert (sticker["art"], sticker["kaeufer"], sticker["erstattung"]["status"], sticker["abo_id"]) == (
        "familie", "Mia", "erstattet", None)
    rechner = next(k for k in erg["kaeufe"] if k["nr"] == "GPA.3300-4444-0000-00041")
    assert rechner["erstattung"]["status"] == "abgelehnt" and rechner["abo_id"] == "GPA.3300-4444-0000-00041"


def test_hinweise_und_antworten():
    erg = ergebnis()
    arten = {h["art"] for h in erg["hinweise"]}
    assert {"verlaengerung", "preis", "familie", "erstattung"} <= arten
    verl = next(h for h in erg["hinweise"] if h["art"] == "verlaengerung")
    assert verl["titel"] == "Muster Cloud – 1 TB verlängert sich in 15 Tagen" and verl["offen"]
    erg2 = ergebnis(antworten={verl["id"]: {"antwort": "erledigt"}})
    assert not next(h for h in erg2["hinweise"] if h["id"] == verl["id"])["offen"]
    spaeter = ergebnis(antworten={verl["id"]: {"antwort": "spaeter", "bis": "2026-12-04"}})
    assert next(h for h in spaeter["hinweise"] if h["id"] == verl["id"])["offen"]  # „später“ ist abgelaufen


def test_kennzahlen():
    kz = ergebnis()["kennzahlen"]
    assert (kz["abos_aktiv"], kz["abos_gekuendigt"], kz["abos_beendet"], kz["abos_unklar"], kz["abos_probe"]) == (
        4, 1, 2, 1, 0)
    # 3,49 + 49,99/12 + 45,00 + 9,49
    assert (kz["kosten_monat"], kz["kosten_jahr"]) == (62.15, 745.8)
    assert kz["naechste"]["name"] == "Musterapp Plus" and kz["naechste"]["datum"] == "2026-12-09"


def test_eigener_status():
    erg = ergebnis()
    liste = abo(erg, "Muster Liste")
    erg2 = ergebnis(anpassungen={"abos": {liste["id"]: {"status": "beendet", "notiz": "per Mail gekündigt"}}})
    l2 = abo(erg2, "Muster Liste")
    assert (l2["status"], l2["eigen"], l2["notiz"]) == ("beendet", True, "per Mail gekündigt")


def test_kauf_mit_guthaben_zaehlt_mit_preis():
    belege, ereignisse = gelesen(play=[b.MUENZEN], paypal=[])
    erg = aw.berechnen(belege, ereignisse, "2026-05-10")
    k = erg["kaeufe"][0]
    assert (k["produkt"], k["betrag"], k["gesamt"], aw.wert(k)) == ("Muster Spiel – 500 Münzen", 0.0, 2.99, 2.99)
    assert erg["kennzahlen"]["ausgaben_jahr"] == 2.99
    assert erg["ausgaben"]["monate"][-1] == {"monat": "2026-05", "abos": 0.0, "kaeufe": 2.99}


def test_ohne_zahlung_lange_vorbei_ist_beendet():
    belege, ereignisse = gelesen(play=[], paypal=b.VIDEO)
    video = aw.berechnen(belege, ereignisse, "2027-01-02")["abos"][0]
    assert (video["status"], video["status_text"]) == ("unklar", "keine Zahlung mehr")
    video = aw.berechnen(belege, ereignisse, "2027-06-01")["abos"][0]
    assert (video["status"], video["status_text"], video["ende"]) == ("beendet", "beendet – keine Zahlung mehr",
                                                                     "2026-12-12")


def test_jahresabo_ohne_beleg_bekommt_spaete_preisaenderung():
    belege, ereignisse = gelesen(play=[b.CLOUD_ABO, b.CLOUD_ERINNERUNG, b.CLOUD_PREIS, b.CLOUD_PREIS_SPAET], paypal=[])
    erg = aw.berechnen(belege, ereignisse, "2027-06-10")
    assert len(erg["abos"]) == 1  # kein zweites Abo nur aus der Preismail
    cloud = erg["abos"][0]
    assert (cloud["preis_neu"], cloud["preis_ab"]) == (39.99, "2027-12-20")
