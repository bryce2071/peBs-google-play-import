"""Konstanten von peBs Google Play."""

from __future__ import annotations

from typing import Any

from . import google

DOMAIN = "pebs_google_play"
NAME = "peBs Google Play"
VERSION = "1.15.0"
REPO = "https://github.com/bryce2071/peBs-ha-google-play-importer"

SPEICHER_VERSION = 1
# Lesen der übrigen Mails (nachrichten.py): erhöhen, wenn gespeicherte Ereignisse falsch wären – dann wird zusammen mit
# google.LESER_VERSION (Belege) alles neu gelesen
NACHRICHTEN_VERSION = 1
# Erkennung erweitert, ohne dass Gelesenes falsch wäre: nur die bisher unbekannten Mails werden noch einmal gelesen
ERKENNUNG_VERSION = 3  # 2: nur mit Play-Guthaben bezahlte Käufe; 3: alte Belege (bis 2015), Stornierungen

STATIC_URL = f"/{DOMAIN}_dateien"
KARTE_URL = f"{STATIC_URL}/pebs-google-play-karte.js?v={VERSION}"
SIGNAL_NEU = f"{DOMAIN}_neu"
# nach neuen Belegen: andere Integrationen (peBs Kontoauszüge) holen sie über den Dienst „kaeufe“
EREIGNIS_NEU = f"{DOMAIN}_neue_belege"

# Die Mails kommen über den peBs Assistenten (sein Postfach): nur lesend, nur diese Absender
ASSISTENT_DOMAIN = "pebs_assistent"
ASSISTENT_POSTFACH = "postfach_lesen"
SUCHEN: dict[str, dict[str, Any]] = {
    # alle Mails von Google Play – Belege, Kündigungen, Probeabos, Erinnerungen, Preisänderungen, Erstattungen
    "play": {"suche": "from:googleplay-noreply@google.com", "absender": ["googleplay-noreply@google.com"]},
    # PayPal-Belege zu Zahlungen an Google (Transaktionscode; Abos, die Google direkt abrechnet) – wie in google.py
    "paypal": google.SUCHEN["paypal"],
}
PAKET = 20  # Mails je Abruf beim Assistenten (große Belege – lieber mehrere kleine Abrufe)
RUNDEN = 60  # höchstens so viele Abrufe je Quelle und Lauf (beim ersten Lauf dauert das ein paar Minuten)
TEXT_LAENGE = 5000
START_S = 180  # erster Abruf nach dem Start
WARTEN_S = 25  # so lange wartet der Dienst mit „warten“ auf das Ergebnis, dann läuft der Abruf im Hintergrund weiter
UNBEKANNT_MAX = 500  # gespeichert; die Karte bekommt die neuesten 100

CONF_INTERVALL = "intervall_stunden"
CONF_AB = "mails_ab"
STANDARD: dict[str, Any] = {CONF_INTERVALL: 3, CONF_AB: "2012-01-01"}

DIENST_AKTUALISIEREN = "aktualisieren"
DIENST_DATEN = "daten"
DIENST_KAEUFE = "kaeufe"
DIENST_ANTWORT = "antwort"
DIENST_ABO = "abo"
# peBs-Verbund (ab 1.4.0): Zentrale im peBs Assistenten (ab 1.69.0, docs/verbund.md dort)
DIENST_VERBUND_EINTRAEGE = "verbund_eintraege"  # Hinweise mit Stand, Thema, Bezügen und Link (nur Antwort)
DIENST_VERBUND_STATUS = "verbund_status"  # Stand aus der Zentrale
DIENST_ASSISTENT_OFFEN = "assistent_offen"  # ab 1.10.0: Hinweise für „Zu entscheiden“ im peBs Assistenten
DIENST_ASSISTENT_ENTSCHEIDEN = "assistent_entscheiden"  # ab 1.10.0: Antwort von dort
DIENST_EINTRAG_ERLEDIGT = "eintrag_erledigt"  # ab 1.7.0: Claude hakt einen Hinweis ab (ruft der Assistent auf)
DIENST_VERBUND_SUCHEN = "verbund_suchen"  # Abos und Käufe zu Bestellnummern (nur Antwort)
VERBUND_STATUS = ("offen", "erledigt", "ignoriert", "spaeter")
VERBUND_EREIGNIS = "pebs_verbund_geaendert"
VERBUND_ZENTRALE = "pebs_assistent"
TEILE = ("kennzahlen", "abos", "kaeufe", "ausgaben", "termine", "hinweise", "ereignisse", "abruf", "unbekannt")
ABO_STATUS = ("aktiv", "probe", "gekuendigt", "beendet")
