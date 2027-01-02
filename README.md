# peBs Google Play

Alle **Käufe und Abos aus Google Play** automatisch in Home Assistant – aus den Belegen und Mitteilungen, die Google
Play per Mail schickt. Mit Status jedes Abos, nächster Abbuchung, Kosten im Monat, Hinweisen vor dem Ende eines
Probeabos und einer Karte zum Nachsehen.

> **Start von Home Assistant (ab 1.8.1):** Neu geholt wird erst, wenn Home Assistant fertig gestartet ist – so hält das
> Einlesen den Start nicht auf. Ein paar Minuten danach ist alles aktuell.

## Was die Integration macht

- **Immer aktuell:** Alle paar Stunden (Standard 3, einstellbar) und auf Knopfdruck holt sie neue Mails von Google
  Play aus dem Postfach – über den [peBs Assistenten](https://github.com/bryce2071/peBs-ha-assistent) und sein
  E-Mail-Postfach, nur lesend. Beim ersten Mal liest sie alles ab dem eingestellten Datum (Standard 2012). Jede Mail
  wird nur einmal gelesen.
- **Was sie versteht:** Belege (Kauf, In-App-Kauf, Abo abgeschlossen, Verlängerung, erste Zahlung nach dem
  Probeabo, Abo geändert, Kauf eines Familienmitglieds), Anmeldung zum Probeabo mit Ende des Testzeitraums und
  späterem Preis, Erinnerungen („Testzeitraum endet“, „wird verlängert“, „Vorteile enden bald“), Kündigungen (auch
  englisch), „wieder abonniert“, Wechsel des Abos, Preiserhöhungen und -senkungen, Erstattungsanträge mit Antwort.
  Dazu PayPal-Belege zu Zahlungen an Google – so erscheinen auch Abos, die Google direkt abrechnet (z. B. YouTube
  Premium im Browser). Mails ohne Bezug zu Käufen (Play Points, Einstellungen, Nutzungsbedingungen) zählen nicht;
  unbekannte Mails zu Käufen oder Abos zeigt die Karte mit Betreff und Datum.
- **Auch ältere Mails und Guthaben-Käufe (ab 1.1.0):** Belege bis 2012 zurück (auch Google Play Musik und die alten
  Bestellnummern von Google Wallet), Stornierungen als Erstattung und Käufe, die ganz mit Play-Guthaben bezahlt
  wurden (mit ihrem Preis, aber ohne Abbuchung vom Konto). Kostenlose „Käufe“ (0,00 €) zählen nicht.
- **Übersteht Neustarts:** Das Gelesene wird nach jeder Runde gespeichert; startet Home Assistant während eines
  Abrufs neu, geht es dort weiter. Beim Beenden von Home Assistant wird ein laufender Abruf abgebrochen.
- **Abos:** Ein Abo erkennt sie an der Bestellnummer, die jede Verlängerung weiterführt. Daraus: Status (Probeabo,
  läuft, gekündigt – läuft noch, beendet, „keine Zahlung mehr“), Preis und Rhythmus, nächste Zahlung, Kosten im
  Monat (Jahresabos anteilig), angekündigte Preisänderung, Zahlungen und Summe, Zahlungsart und der ganze Verlauf.
  Wechselt ein Abo auf eine andere Stufe (neue Bestellnummer), gilt das alte als „ersetzt“. Kam eine fällige Zahlung
  nicht, heißt es zuerst „keine Zahlung mehr“, nach 90 Tagen „beendet – keine Zahlung mehr“. Den Status kann man je
  Abo selbst festlegen und eine Notiz dazuschreiben.
- **Hinweise:** Probeabo endet (ab 14 Tage vorher), Jahresabo verlängert sich (ab 30 Tage vorher), Preisänderung,
  keine Zahlung mehr, Kauf eines Familienmitglieds, Stand einer Erstattung – abzuhaken wie „Zu tun“ im peBs Assistenten (ab 1.6.0: offen, zu prüfen, zu klären,
  wartet auf Antwort, später … bis zu einem Tag, erledigt, nichts zu tun, nein – mache ich nicht, ignoriert; mit „Rückgängig“).
- **Kalender** „peBs Google Play Abos“ mit den erwarteten Abbuchungen, dem Ende von Probeabos und gekündigten Abos
  und Preisänderungen. Eine angekündigte Preisänderung ist keine eigene Abbuchung: Sie steht bei der ersten Abbuchung
  zum neuen Preis („neuer Preis, bisher …“); nur wenn im Zeitraum keine mehr kommt, als eigener Termin ohne Betrag.
- **Für andere Integrationen:** [peBs Kontoauszüge](https://github.com/bryce2071/peBs-ha-kontoauszuege) holt die Belege
  von hier (Dienst `kaeufe`) und zeigt an jeder Abbuchung von Google, was gekauft wurde.

## Karte

`custom:pebs-google-play-karte` wird automatisch geladen:

```yaml
type: custom:pebs-google-play-karte
titel: Google Play   # optional
tab: abos            # optional: uebersicht, abos, kaeufe, hinweise, abruf
```

Tabs: **Übersicht** (Kacheln, wichtige Hinweise, nächste Termine – Besonderes wie „gekündigt“ oder ein neuer Preis als farbige Marke, Ausgaben je Monat, wofür am meisten),
**Abos** (laufend, gekündigt, beendet; aufgeklappt mit Verlauf, Links zum Verwalten, eigenem Status und Notiz),
**Käufe** (alle Zahlungen und Erstattungen mit Suche und Filtern, Bestellnummer und PayPal-Code zum Kopieren),
**Hinweise** und **Abruf & Hilfe** (Stand, „Jetzt abrufen“, „Alle Mails neu lesen“, nicht erkannte Mails). Jeder
Tab hat eine zugeklappte Erklärung „So funktioniert's“, die Karte oben „Wichtig zu wissen“.

Unter Listen, die nur etwas zeigen, steht der Kasten **„Für dich“** (ab 1.17): grün = nichts zu tun, blau = freiwillig, orange = eine
Antwort fehlt, mit dem Weg dorthin.

## Einrichtung

Voraussetzung ist der peBs Assistent mit eingerichtetem E-Mail-Postfach (das Postfach, in dem die Mails von Google
Play ankommen). Dann *Einstellungen → Geräte & Dienste → Integration hinzufügen → peBs Google Play*. In den Optionen:
wie oft geholt wird (1–48 Stunden) und ab welchem Datum Mails gelesen werden.

## Entitäten

Sensoren für laufende Abos, Abokosten im Monat und im Jahr, Ausgaben in diesem Jahr, nächste Abbuchung, Probeabos,
offene Hinweise und den letzten Abruf; Kalender „peBs Google Play Abos“; Knöpfe „Jetzt abrufen“ und „Alle Mails
neu lesen“.

## Dienste

| Dienst | Zweck |
| --- | --- |
| `pebs_google_play.aktualisieren` | Neue Mails jetzt holen (`neu`: alle neu lesen; `warten`: bis zu 25 s auf das Ergebnis warten, sonst läuft der Abruf im Hintergrund weiter) |
| `pebs_google_play.daten` | Auswertung für die Karte (`teile`: nur diese Teile) |
| `pebs_google_play.kaeufe` | Für andere Integrationen: alle Belege (Play und PayPal) wie gelesen, optional `ab` Datum |
| `pebs_google_play.antwort` | Zustand eines Hinweises wie „Zu tun“ (ab 1.6.0): `hinweis_id`, `antwort` (offen, zu_pruefen, zu_klaeren, wartet, spaeter mit `spaeter` = Tag – ohne 7 Tage –, erledigt, hat_sich_erledigt, abgelehnt, ignoriert; ignorieren und wieder gelten weiter). Antwort `{ok, status, spaeter, text, vorher}` |
| `pebs_google_play.eintrag_erledigt` | Ab 1.7.0, ruft der peBs Assistent auf: Claude hakt einen Hinweis ab, wenn du in der Rückfrage sagst, dass er für dich erledigt ist (`rueckgaengig`: wieder wie davor) |
| `pebs_google_play.abo` | Eigener Status (`aktiv`, `probe`, `gekuendigt`, `beendet`, leer = wie erkannt) und Notiz eines Abos; `zuruecksetzen` |

Kommen neue Belege dazu, feuert das Ereignis `pebs_google_play_neue_belege` (Zahl der neuen und aller Belege).

## Datenschutz

Gelesen wird nur über den peBs Assistenten, nur Mails von Google Play und PayPal-Belege zu Zahlungen an Google.
Gespeichert werden daraus nur die Angaben zum Kauf bzw. Abo (ohne Mailadressen und Kontonummern) und welche Mails
schon gelesen sind – lokal in Home Assistant. Diagnose-Daten enthalten nur Anzahlen.

## Lizenz

MIT – siehe [LICENSE](LICENSE).

## Haftungsausschluss

Privates Hobbyprojekt – kostenlos und ohne Gewähr. Die Nutzung erfolgt auf eigene Gefahr; prüfe Ergebnisse und
Einstellungen selbst, bevor du dich darauf verlässt. Die Erkennung arbeitet mit dem Aufbau der Mails und kann sich irren – maßgeblich sind die
Angaben bei Google Play (Bestellverlauf, Abos) und im Google-Zahlungscenter.

*Private hobby project, provided free of charge and without any warranty – use at your own risk.*
