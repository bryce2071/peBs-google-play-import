"""Erfundene Mails von Google Play und PayPal im Text, wie der peBs Assistent sie liefert (textart „einfach“).

Keine echten Apps, Beträge, Bestellnummern oder Adressen – nur der Aufbau der Mails ist echt.
"""

from __future__ import annotations

ENDE = ("Google Commerce Limited \nGordon House \nBarrow Street \nDublin 4 \nIreland \n Widerrufsrecht : Informationen "
        "zum Widerrufsrecht finden Sie in den angehängten Nutzungsbedingungen.")
VON = "Google Play <googleplay-noreply@google.com>"


def beleg(uid, datum, kopf, nr, zeit, artikel, preis, gesamt, zahlung, abo=True):
    """Beleg von Google Play (Kauf, Abo, Verlängerung, Probeabo-Anmeldung)."""
    return {"uid": uid, "datum": datum, "von": VON, "betreff": f"Beleg für deine Google Play-Bestellung vom {zeit[:10]}",
            "text": (f"Vielen Dank\n{kopf} \nBestellnummer: {nr}\nBestelldatum: {zeit} MEZ \n Dein Konto: "
                     f"erika@example.org \nArtikel \nPreis \n{artikel} \n{preis} \n"
                     + ("Abo mit automatischer Verlängerung \n" if abo else "")
                     + f" Gesamt : \n{gesamt} \n (enthält MwSt. in Höhe von 0,10 €)\nZahlungsmethode: \n{zahlung} \n"
                     + ENDE)}


def mail(uid, datum, betreff, text):
    return {"uid": uid, "datum": datum, "von": VON, "betreff": betreff, "text": text}


# ---------------------------------------------------------------- Muster VPN: Probeabo → bezahlt → gekündigt
VPN_PROBE = beleg(
    "11", "2026-03-12T09:07+01:00", "Du hast dich bei Google Play für ein Probeabo bei Google Commerce Limited "
    "angemeldet. Der Testzeitraum endet am 15.03.2026 . Wenn du das Abo nicht kündigst, wird dir am Ende des "
    "Probezeitraums der Abopreis in Höhe von \n(derzeit 8,49 €/Monat) automatisch in Rechnung gestellt . Du kannst das "
    "Abo jederzeit kündigen. Abos verwalten", "GPA.3300-1111-0000-00011", "12.03.2026 09:07:52",
    "1 month subscription (Muster VPN: Schnell & Sicher) \n(von Muster VPN Ltd.)", "0,00 €", " 0,00 €",
    "Mastercard-1234")
VPN_ERINNERUNG = mail(
    "12", "2026-03-13T09:07+01:00", "Dein Testzeitraum für Muster VPN: Schnell & Sicher endet am 15. März 2026",
    "Hallo Erika, \nWir möchten dich hiermit daran erinnern, dass dein Testzeitraum für Muster VPN: Schnell & Sicher "
    "(1 month subscription) bei Google Play am 15. März 2026 endet. Wenn du das Abo nicht kündigst, werden dir die "
    "Abogebühren automatisch über die angegebene Zahlungsmethode in Rechnung gestellt. \nZusammenfassung \nNächste "
    "Zahlung \n8,49 €/Monat \nZahlungsdatum \n15. März 2026 \nBewahre diesen Beleg bitte für deine Unterlagen auf.")
VPN_ZAHLUNG = beleg(
    "13", "2026-03-15T09:07+01:00", "Dein Probeabo von Muster VPN: Schnell & Sicher ist abgelaufen. Das Abo verlängert "
    "sich nun zum Preis von \n8,49 €/Monat.", "GPA.3300-1111-0000-00011..0", "15.03.2026 09:07:15",
    "1 month subscription (Muster VPN: Schnell & Sicher) \n(von Muster VPN Ltd.)", "8,49 €/Monat", "8,49 €/Monat",
    "Mastercard-1234")
VPN_KUENDIGUNG = mail(
    "14", "2026-03-20T00:50+01:00", "Dein Abo für Muster VPN: Super Proxy wird gekündigt",
    "Dein Muster VPN: Super Proxy-Abo von Google Commerce Limited bei Google Play wird am 15.04.2026 gekündigt. Es "
    "besteht kein Anspruch auf Erstattung ( Erstattungsrichtlinien ). \nBestellnummer: GPA.3300-1111-0000-00011\n"
    "Bestelldatum: 12.03.2026 09:07:52 MEZ \nSchau dir deinen Google Play-Bestellverlauf an.")
VPN_ENDE_BALD = mail(
    "15", "2026-04-08T09:07+02:00", "Die Vorteile deines Abos für Muster VPN: Schnell & Sicher enden bald",
    "Hallo Erika, \nDein Abo für Muster VPN: Schnell & Sicher (1 month subscription) endet am 15. Apr.. \nDanach "
    "verlierst du den Zugriff auf die Abovorteile. \nErneut abonnieren")

# ---------------------------------------------------------------- Musterapp: Monatsabo, läuft
APP_ABO = beleg(
    "21", "2026-10-09T10:00+02:00", "Du hast bei Google Play ein Abo von Google Commerce Limited gekauft. Dein Abo wird "
    "am 09.11.2026 automatisch verlängert , sofern du es nicht vorher kündigst.", "GPA.3300-2222-0000-00021",
    "09.10.2026 10:00:12", "Musterapp Plus (Musterapp - Notizen & Listen) \n(von Muster GmbH)", "3,49 €/Monat",
    "3,49 €/Monat", "PayPal: erika@example.org")
APP_VERL = beleg(
    "22", "2026-11-09T10:00+01:00", "Das Abo, das du über Google Play bei Google Commerce Limited abgeschlossen hast, "
    "wurde verlängert und der entsprechende Betrag wurde dir in Rechnung gestellt. Dein Abo wird am 09.12.2026 "
    "automatisch verlängert , sofern du es nicht vorher kündigst.", "GPA.3300-2222-0000-00021..0",
    "09.11.2026 10:00:15", "Musterapp Plus (Musterapp - Notizen & Listen) \n(von Muster GmbH)", "3,49 €/Monat",
    "3,49 €/Monat", "PayPal: erika@example.org")

# ---------------------------------------------------------------- Muster Cloud: Jahresabo, Verlängerung bald, Preis sinkt
CLOUD_ABO = beleg(
    "31", "2025-12-20T19:47+01:00", "Du hast bei Google Play ein Abo von Google Commerce Limited gekauft.",
    "GPA.3300-3333-0000-00031", "20.12.2025 19:47:56", "1 TB (Muster Cloud) \n(von Muster Cloud Inc.)",
    "49,99 €/Jahr", "49,99 €/Jahr", "Visa-5678")
CLOUD_ERINNERUNG = mail(
    "32", "2026-11-20T15:51+01:00", "Dein Abo für Muster Cloud wird am 20. Dez. 2026 verlängert",
    "Hallo Erika, \nWir möchten dich hiermit daran erinnern, dass dein Abo für Muster Cloud (1 TB) bei Google Play am "
    "20. Dez. 2026 automatisch verlängert wird. \nZusammenfassung \nNächste Zahlung \n49,99 €/Jahr \nZahlungsdatum \n"
    "20. Dez. 2026 \nBewahre diesen Beleg bitte für deine Unterlagen auf.")
CLOUD_PREIS = mail(
    "33", "2026-10-01T00:16+02:00", "Preissenkung für dein Abo „Muster Cloud“",
    "Muster Cloud Inc. senkt den Preis für dein Abo „Muster Cloud (1 TB)“. Die Änderung gilt ab dem 1. Februar 2027. "
    "„1 TB“ kostet dann 44,99 €/Jahr anstelle von 49,99 €/Jahr. \nDeine Zahlungsmethode wird automatisch mit dem "
    "Abopreis (zuzüglich Steuern) belastet, bis du das Abo kündigst.")

# ---------------------------------------------------------------- Muster Rechner: Upgrade (neue Bestellnummer)
RECHNER_ALT = beleg(
    "41", "2026-10-04T08:00+02:00", "Du hast bei Google Play ein Abo von Google Commerce Limited gekauft.",
    "GPA.3300-4444-0000-00041", "04.10.2026 08:00:00", "Muster Rechner Pro (Muster Rechner) \n(von Muster AG)",
    "9,00 €/Monat", "9,00 €/Monat", "Visa-5678")
RECHNER_NEU = mail(
    "42", "2026-11-21T14:05+01:00", "Du hast dein Abo für Muster AG aktualisiert",
    "Vielen Dank\nDu hast dein Abo von Google Commerce Limited bei Google Play aktualisiert. Wenn du nicht kündigst, "
    "wird dir automatisch der Abopreis wie unten beschrieben in Rechnung gestellt : \nHeute: 45,00 € \nAb dem "
    "21.12.2026: 45,00 €/Monat \nDu kannst das Abo jederzeit kündigen. Abos verwalten \nHeute wurde dir Folgendes in "
    "Rechnung gestellt: \nBestellnummer: GPA.3300-4444-0000-00042\nBestelldatum: 21.11.2026 14:04:58 MEZ \nPreis \n"
    "Muster Rechner Max (Muster Rechner) \n 45,00 € \n Gesamt : \n 45,00 € \n (enthält MwSt. in Höhe von 7,18 €)\n"
    "Zahlungsmethode: \nVisa-5678 \n" + ENDE)

# ---------------------------------------------------------------- Muster Wetter: Jahresabo, gekündigt, läuft noch
WETTER_ABO = beleg(
    "51", "2026-08-27T10:41+02:00", "Du hast bei Google Play ein Abo von Google Commerce Limited gekauft.",
    "GPA.3300-5555-0000-00051", "27.08.2026 10:41:48", "Premium Jährlich (Muster Wetter - 14 Tage) \n(von Muster "
    "Wetterdienst)", "5,49 €/Jahr", "5,49 €/Jahr", "PayPal: erika@example.org")
WETTER_KUENDIGUNG = mail(
    "52", "2026-09-08T10:30+02:00", "Dein Abo für Muster Wetter - 14 Tage wird gekündigt",
    "Dein Muster Wetter - 14 Tage-Abo von Google Commerce Limited bei Google Play wird am 27.08.2027 gekündigt. Es "
    "besteht kein Anspruch auf Erstattung ( Erstattungsrichtlinien ). \nBestellnummer: GPA.3300-5555-0000-00051\n"
    "Bestelldatum: 27.08.2026 10:41:48 MESZ")
WETTER_EN = mail(
    "53", "2026-09-08T10:30+02:00", "Your Muster Wetter - 14 Days subscription will be canceled",
    "Your Muster Wetter - 14 Days subscription from Google Commerce Limited on Google Play will be canceled on Aug 27, "
    "2027. \nOrder number: GPA.3300-5555-0000-00051\nOrder date: Aug 27, 2026 8:41:48 AM GMT")

# ---------------------------------------------------------------- Muster Sticker: Familienkauf, Erstattung
STICKER = beleg(
    "61", "2026-11-28T21:15+01:00", "Mia Muster hat bei Google Play einen Artikel von Google Commerce Limited gekauft "
    "und dazu die Familienzahlungsmethode verwendet.", "GPA.3300-6666-0000-00061", "28.11.2026 21:15:27",
    "Muster Möbelpaket (Musterwelt ®) \n(von Muster Games)", "3,29 €", "3,29 €", "Familienzahlungsmethode", abo=False)
ERSTATTUNG_ANTRAG = mail(
    "62", "2026-11-29T14:26+01:00", "Ihr Google Play-Erstattungsantrag wird geprüft",
    "Hallo,\n wir haben Ihren Erstattungsantrag in Höhe von 3,29 € für Muster Möbelpaket (Musterwelt ®), "
    "Transaktions-ID GPA.3300-6666-0000-00061, erhalten. Wir werden ihn prüfen und senden Ihnen innerhalb von 1 bis 4 "
    "Arbeitstagen eine Antwort.")
ERSTATTUNG_OK = mail(
    "63", "2026-11-30T17:50+01:00", "Ihre Google Play-Erstattung wurde genehmigt",
    "Hallo,\n wir haben eine Erstattung in Höhe von 3,29 € für den Artikel „Muster Möbelpaket (Musterwelt ®)“, "
    "Transaktions-ID GPA.3300-6666-0000-00061, veranlasst. Sie erfolgt an die Zahlungsmethode, die Sie für diesen Kauf "
    "verwendet haben.")
ERSTATTUNG_NEIN = mail(
    "64", "2026-11-30T17:50+01:00", "Informationen zu Ihrem Google Play-Erstattungsantrag",
    "Hallo,\n vielen Dank, dass du den Google Play-Support kontaktiert hast.\n Problemstatus \n Wir haben Ihren "
    "Erstattungsantrag in Höhe von 9,00 € für Muster Rechner Pro (Muster Rechner), Transaktions-ID "
    "GPA.3300-4444-0000-00041, erhalten. Dieser Kauf wurde jedoch nicht in Übereinstimmung mit unseren Richtlinien "
    "getätigt.")

# ---------------------------------------------------------------- Muster Liste: wieder abonniert, Wechsel, Preis
LISTE_WIEDER = mail(
    "71", "2026-02-10T19:47+01:00", "Du hast Muster Liste (Pro) abonniert.",
    "Du hast ein Muster Liste Premium (Muster Liste (Pro))-Abo bei Google Commerce Limited abgeschlossen. Für dieses "
    "Jahr hast du schon bezahlt. Die nächste Abbuchung über \n9,99 €/Jahr erfolgt daher erst am 05.10.2026. Abos "
    "verwalten \nHier ist die Bestellung deines letzten Kaufs als Referenz \nBestellnummer: GPA.3300-7777-0000-00071\n"
    "Bestelldatum: 05.10.2025 13:34:43 MESZ \nZahlungsmethode: \nVisa-5678 \n" + ENDE)
LISTE_WECHSEL = mail(
    "72", "2026-03-30T22:29+02:00", "Du hast dein Abo für Muster Liste AG aktualisiert",
    "Du hast dein Abo für Google Commerce Limited aktualisiert. Abos verwalten \nHier findest du eine Zusammenfassung "
    "der Änderungen: \nBisheriges Abo: \n9,99 €/Jahr \nPremium (Muster Liste (Pro)) \nJahresabonnement ‐ Storniert \n"
    "Neues Abo: \n1,99 €/Monat \nPremium Monat (Muster Liste (Pro)) \nMonatsabo ‐ Sofort aktiv \nZahlungsmethode: \n"
    "Visa-5678 \n" + ENDE)
LISTE_PREIS = mail(
    "73", "2026-04-06T20:25+02:00", "Preissenkung für dein Abo „Muster Liste (Pro)“",
    "Muster Liste AG senkt den Preis für dein Abo „Muster Liste (Pro) (Premium Monat)“ von 1,99 €/Monat auf 1,49 €/Monat. "
    "Die Änderung gilt ab dem 5. Mai 2026.")

# ---------------------------------------------------------------- nur mit Play-Guthaben bezahlt
MUENZEN = beleg(
    "17", "2026-05-02T14:00+02:00", "Du hast bei Google Commerce Limited auf Google Play eingekauft.",
    "GPA.3300-9999-0000-00017", "02.05.2026 14:00:00", "500 Münzen (Muster Spiel) \n(von Muster Games)", "2,99 €",
    "2,99 €", "Google Play-Guthaben", abo=False)

# ---------------------------------------------------------------- ältere Mails (bis 2015 bzw. 2021)
ALT_MUSIK = mail(
    "18", "2015-06-14T10:21+02:00", "Ihre Google Play Musik-Bestellung vom 14.06.2015: Bestätigung Ihrer Bestellung",
    "Vielen Dank.\n Sie haben ein Album auf Google Play gekauft.\n Bestellnummer: GPM.1234567890123456\n "
    "Bestelldatum: 14.06.2015\n Artikel\n Preis\n Album - Muster Band: Muster Album \n 7,49 € \n Kauf eines Albums\n "
    "Gesamt: 7,49 €\n (enthält MwSt. in Höhe von 1,20 €)\n Zahlungsart:\n MasterCard-1234\n Das von Ihnen gekaufte "
    "Album ist jetzt zum Anhören verfügbar.")
ALT_WALLET = mail(
    "19", "2014-11-03T14:02+01:00", "Beleg für Ihre Google Play-Bestellung vom 03.11.2014",
    "Vielen Dank.\n Sie haben bei Muster Software auf Google Play eingekauft.\n Bestellnummer: "
    "12345678901234567890.1234567890123456\n Bestelldatum: 03.11.2014 14:02:00 MEZ\n Artikel\n Preis\n Jahreslizenz "
    "(Muster Antivirus) \n 3,79 € \n Gesamt: 3,79 €\n (enthält MwSt. in Höhe von 0,00 €)\n Zahlungsart:\n "
    "MasterCard-1234\nDa Ihr Artikel für eine sofortige Lieferung verfügbar war, haben Sie eingewilligt.")
ALT_STORNO = mail(
    "20", "2012-05-20T18:40+02:00", "Stornierungsbestätigung für Ihre Bestellung bei Google Play (1234567890123456)",
    "Ihr Kauf bei Muster Studio auf Google Play wurde storniert. Alle Gebühren werden erstattet.\n Bestellnummer: "
    "1234567890123456\nBestelldatum: 20.05.2012 09:31 AM PDT\nZahlungsart: MASTERCARD xxx-1234\n Artikel\n Preis\n "
    "Muster Zoom\n 0,35 €\n Gesamt: 0,35 €")
ALT_PROBE = mail(
    "21", "2021-05-10T10:00+02:00", "Kostenloses Probeabo von Muster Verbinder endet am 12. Mai 2021",
    "Dein kostenloses Probeabo von Muster Verbinder endet am 12. Mai 2021. Danach kostet es 11,49 €/Jahr.")
CLOUD_PREIS_SPAET = mail(
    "34", "2027-06-01T00:16+02:00", "Preissenkung für dein Abo „Muster Cloud“",
    "Muster Cloud Inc. senkt den Preis für dein Abo „Muster Cloud (1 TB)“. Die Änderung gilt ab dem 20. Dezember 2027. "
    "„1 TB“ kostet dann 39,99 €/Jahr anstelle von 44,99 €/Jahr.")

# ---------------------------------------------------------------- ohne Bedeutung
POINTS = mail("81", "2026-12-01T05:07+01:00", "Du hast bei Google Play Points das Gold-Level erreicht",
              "Herzlichen Glückwunsch, du hast das Gold-Level erreicht")
EINSTELLUNGEN = mail("82", "2026-06-30T18:02+02:00",
                     "Einstellungen für die Bestätigung von Käufen bei Google Play geändert",
                     "Du hast deine Einstellungen für die Bestätigung von Käufen bei Google Play aktualisiert.")
UNBEKANNT = mail("83", "2026-07-01T10:00+02:00", "Dein Abo für Muster Neu wurde pausiert",
                 "Dein Abo für Muster Neu ist bis zum 01.08.2026 pausiert.")

# ---------------------------------------------------------------- PayPal: Abo, das Google direkt abrechnet
def paypal(uid, datum, code, betrag, artikel="Muster Video Premium"):
    tag = f"{datum[8:10]}.{datum[5:7]}.{datum[:4]}"
    return {"uid": uid, "datum": datum, "von": "PayPal <service@paypal.de>", "betreff": "Beleg für Ihre Zahlung an Google",
            "text": f"Hallo Erika Mustermann! \nSie haben {betrag} € EUR an Google gezahlt\nHändler Google \n "
                    f"noreply+support@goog... \nTransaktionsdatum {tag} \nBestellnummer 200000000000000001 \n"
                    f"Zahlungsdetails anzeigen [ \n{artikel} {betrag} € \nMenge: 1 \nZwischensumme {betrag} € \n"
                    f"Gesamtbetrag {betrag} € EUR \nGoogle bezahlt mit \nMusterbank eG\nGirokonto ••9876\n{betrag} € EUR\n"
                    f"Transaktionscode: {code} \nIhre Zahlung wurde gesendet von erika@example.org"}


VIDEO = [paypal(f"9{i}", f"2026-{m:02d}-12T21:14+02:00", f"1AA0000000000009{i}", "9,49") for i, m in
         enumerate(range(6, 12))]

PLAY = [VPN_PROBE, VPN_ERINNERUNG, VPN_ZAHLUNG, VPN_KUENDIGUNG, VPN_ENDE_BALD, APP_ABO, APP_VERL, CLOUD_ABO,
        CLOUD_ERINNERUNG, CLOUD_PREIS, RECHNER_ALT, RECHNER_NEU, WETTER_ABO, WETTER_KUENDIGUNG, WETTER_EN, STICKER,
        ERSTATTUNG_ANTRAG, ERSTATTUNG_OK, ERSTATTUNG_NEIN, LISTE_WIEDER, LISTE_WECHSEL, LISTE_PREIS, POINTS,
        EINSTELLUNGEN, UNBEKANNT]
