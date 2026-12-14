"""Mails lesen: Belege, Probeabo-Anmeldung und die übrigen Mails von Google Play (erfundene Mails)."""

import beispiel as b

from custom_components.pebs_google_play import google
from custom_components.pebs_google_play import nachrichten as n
from custom_components.pebs_google_play.lesen import mail_lesen


def ereignis(mail):
    art, e = mail_lesen("play", mail)
    assert art == "ereignis", (art, mail["betreff"])
    return e


def test_probeabo_anmeldung():
    e = ereignis(b.VPN_PROBE)
    assert (e["art"], e["probe_ende"], e["preis"], e["abo"], e["app"], e["nr"]) == (
        "probe_start", "2026-03-15", 8.49, "Monat", "Muster VPN: Schnell & Sicher", "GPA.3300-1111-0000-00011")
    assert e["id"] == "ev11" and e["zahlung"] == "Mastercard ··1234"


def test_belege():
    art, x = mail_lesen("play", b.APP_VERL)
    assert art == "beleg" and x["id"] == "pl22"
    assert (x["art"], x["betrag"], x["abo"], x["naechste"]) == ("verlaengerung", 3.49, "Monat", "2026-12-09")
    art, x = mail_lesen("play", b.RECHNER_NEU)
    # Abo geändert: „Ab dem 21.12.2026: 45,00 €/Monat“ – nächste Zahlung, Zeitraum und regulärer Preis
    assert (art, x["art"], x["naechste"], x["abo"], x["preis"], x["artikel"]) == (
        "beleg", "aenderung", "2026-12-21", "Monat", 45.0, "Muster Rechner Max")
    art, x = mail_lesen("play", b.STICKER)
    assert (x["art"], x["kaeufer"], x["betrag"]) == ("familie", "Mia", 3.29)


def test_kuendigung_deutsch_und_englisch():
    e = ereignis(b.VPN_KUENDIGUNG)
    assert (e["art"], e["app"], e["ende"], e["nr"], e["bestelldatum"]) == (
        "kuendigung", "Muster VPN: Super Proxy", "2026-04-15", "GPA.3300-1111-0000-00011", "2026-03-12")
    e = ereignis(b.WETTER_EN)
    assert (e["art"], e["app"], e["ende"], e["nr"]) == (
        "kuendigung", "Muster Wetter - 14 Days", "2027-08-27", "GPA.3300-5555-0000-00051")


def test_erinnerungen():
    e = ereignis(b.VPN_ERINNERUNG)
    assert (e["art"], e["ende"], e["preis"], e["abo"], e["artikel"]) == (
        "probe_erinnerung", "2026-03-15", 8.49, "Monat", "1 month subscription")
    e = ereignis(b.CLOUD_ERINNERUNG)
    assert (e["art"], e["termin"], e["preis"], e["abo"], e["artikel"]) == (
        "verlaengerung_erinnerung", "2026-12-20", 49.99, "Jahr", "1 TB")
    # „endet am 15. Apr..“ – ohne Jahr: das nächste solche Datum nach der Mail
    e = ereignis(b.VPN_ENDE_BALD)
    assert (e["art"], e["ende"], e["artikel"]) == ("ende_bald", "2026-04-15", "1 month subscription")


def test_tag_ohne_jahr_ueber_den_jahreswechsel():
    assert n.tag_ohne_jahr("endet am 3. Jan..", "2025-12-27") == "2026-01-03"
    assert n.tag_ohne_jahr("endet am 26. Sept..", "2026-09-19") == "2026-09-26"


def test_preisaenderung_beide_formen():
    e = ereignis(b.CLOUD_PREIS)
    assert (e["art"], e["app"], e["artikel"], e["preis"], e["preis_alt"], e["ab"], e["richtung"]) == (
        "preisaenderung", "Muster Cloud", "1 TB", 44.99, 49.99, "2027-02-01", "runter")
    e = ereignis(b.LISTE_PREIS)
    assert (e["preis"], e["preis_alt"], e["abo"], e["ab"], e["app"]) == (
        1.49, 1.99, "Monat", "2026-05-05", "Muster Liste (Pro)")


def test_wieder_abonniert_und_wechsel():
    e = ereignis(b.LISTE_WIEDER)
    assert (e["art"], e["naechste"], e["preis"], e["abo"], e["app"], e["artikel"]) == (
        "abonniert", "2026-10-05", 9.99, "Jahr", "Muster Liste (Pro)", "Muster Liste Premium")
    e = ereignis(b.LISTE_WECHSEL)
    assert (e["art"], e["artikel"], e["preis"], e["abo"], e["artikel_alt"], e["preis_alt"], e["app"]) == (
        "abo_wechsel", "Premium Monat", 1.99, "Monat", "Premium", 9.99, "Muster Liste (Pro)")


def test_erstattungen():
    assert [ereignis(m)["art"] for m in (b.ERSTATTUNG_ANTRAG, b.ERSTATTUNG_OK, b.ERSTATTUNG_NEIN)] == [
        "erstattung_antrag", "erstattung", "erstattung_abgelehnt"]
    e = ereignis(b.ERSTATTUNG_OK)
    assert (e["betrag"], e["nr"], e["artikel"], e["app"]) == (
        3.29, "GPA.3300-6666-0000-00061", "Muster Möbelpaket", "Musterwelt ®")


def test_ohne_bedeutung_und_unbekannt():
    assert mail_lesen("play", b.POINTS) == ("info", None)
    assert mail_lesen("play", b.EINSTELLUNGEN) == ("info", None)
    assert mail_lesen("play", b.UNBEKANNT) == (None, None)  # Abo-Mail, die (noch) nicht gelesen werden kann


def test_paypal():
    art, x = mail_lesen("paypal", b.VIDEO[0])
    assert (art, x["betrag"], x["artikel"], x["code"], x["datum"]) == (
        "beleg", 9.49, "Muster Video Premium", "1AA00000000000090", "2026-06-12")


def test_nur_mit_guthaben_bezahlt():
    art, x = mail_lesen("play", b.MUENZEN)
    assert art == "beleg"
    assert (x["betrag"], x["gesamt"], x["guthaben"], x["zahlung"], x["zahlart"], x["art"]) == (
        0.0, 2.99, 2.99, "Google Play-Guthaben", "guthaben", "kauf")
    # für peBs Kontoauszüge bleibt es ohne Beleg (keine Abbuchung)
    assert google.mail_lesen("play", b.MUENZEN) is None


def test_alte_belege_und_stornierung():
    art, x = mail_lesen("play", b.ALT_MUSIK)
    assert art == "beleg" and (x["nr"], x["datum"], x["betrag"], x["art"]) == ("GPM.1234567890123456", "2015-06-14",
                                                                                7.49, "kauf")
    assert "Muster Album" in x["artikel"] and "1234" in x["zahlung"]
    art, x = mail_lesen("play", b.ALT_WALLET)
    assert art == "beleg" and (x["nr"], x["datum"], x["betrag"], x["artikel"], x["app"]) == (
        "12345678901234567890.1234567890123456", "2014-11-03", 3.79, "Jahreslizenz", "Muster Antivirus")
    art, e = mail_lesen("play", b.ALT_STORNO)
    assert art == "ereignis" and (e["art"], e["nr"], e["betrag"], e["entwickler"]) == (
        "erstattung", "1234567890123456", 0.35, "Muster Studio")
    art, e = mail_lesen("play", b.ALT_PROBE)
    assert art == "ereignis" and (e["art"], e["app"], e["ende"]) == ("probe_erinnerung", "Muster Verbinder",
                                                                     "2021-05-12")
