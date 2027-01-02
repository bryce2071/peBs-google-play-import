# Hinweise für Claude

**Erster Schritt bei jeder Änderung** (Regel des Nutzers vom 2.1.2027): die Prüfliste durchgehen – `docs/pruefliste.md` im Repo
peBs-ha-assistent. Sind alle festen Regeln in dieser Karte enthalten und richtig umgesetzt, und stimmen die Hilfetexte hinter dem
Fragezeichen noch? Was fehlt oder falsch ist, gleich mit ändern und ihm danach sagen. Schnellprüfung (zeigt nur Abweichungen):
`python werkzeuge/karten_pruefen.py <Repo-Ordner>` im Repo peBs-ha-assistent.

## Versionsnummern und Releases

- Umbenannt am 28.12.2026: Das Repo hieß bis dahin `peBs-google-play-import`. GitHub leitet alte Adressen weiter; der Marketplace
  behält in Home Assistant Ordner, Domain und Karten-Adresse unverändert – dort heißt also nichts neu.
- Jede Änderung an `custom_components/` bekommt eine neue Versionsnummer `x.y.z`: Fehlerbehebung → z, neue Funktion → y, große Umstellung → x.
- Die Nummer steht an diesen Stellen und muss überall gleich sein (der Test `tests/test_paket.py` prüft das):
  - `custom_components/pebs_google_play/manifest.json` („version“)
  - `custom_components/pebs_google_play/const.py` (`VERSION`)
  - `custom_components/pebs_google_play/frontend/pebs-google-play-karte.js` (`VERSION`)
- Nach dem Push auf `main` legt die Action „Release“ (`.github/workflows/release.yml`) Tag und GitHub-Release mit dieser Nummer an (ohne „v“, z. B. `1.0.0`). Die Commit-Texte seit dem letzten Release werden zu den Release-Notes – deshalb als Betreff „x.y.z: Was ist neu“ und darunter kurz auf Deutsch, was sich ändert.
- Ohne neue Nummer gibt es kein Release, und der Marketplace in Home Assistant bietet kein Update an. Tags und Releases nicht von Hand anlegen oder verschieben.
- In Home Assistant installieren: warten, bis GitHub das Release zeigt (`git ls-remote --tags origin`), dann im Marketplace `update_information` und `download` für dieses Repo. Den Neustart nie selbst auslösen, sondern in die Neustart-Zentrale eintragen (`pebs_logs_auswertung.neustart`: vor der Installation `aktion: arbeite`, danach `aktion: wunsch`; Regel des Nutzers seit 29.12.2026).

## Datenschutz

- Das Repo ist öffentlich: keine echten Mails, Apps, Artikel, Beträge, Daten, Bestellnummern, PayPal-Codes, Namen, Mailadressen oder Kartenendungen in Code, Tests, Kommentaren oder Commits. Tests nutzen die erfundenen Mails in `tests/beispiel.py` (Muster VPN, Musterapp, Muster Cloud …).
- Die Integration liest nur – über `pebs_assistent.postfach_lesen` – und speichert keine Zugangsdaten, Mailadressen oder Kontonummern.
- Diagnose nur mit Anzahlen (keine Apps, Beträge, Betreffzeilen).

## Funktionen im Überblick (Grundstock bis 1.1.0, spätere Funktionen in den Abschnitten unten)

- Liest über den peBs Assistenten (sein Postfach, nur lesend) alle Mails von Google Play und die PayPal-Belege zu
  Zahlungen an Google – alle `intervall_stunden` (Standard 3, Optionen 1–48) ab `mails_ab` (Standard 2012-01-01),
  dazu „Jetzt abrufen“ und „Alle Mails neu lesen“ (Knöpfe und Dienst `aktualisieren`). Jede Mail wird einmal gelesen;
  täglich um 00:07 wird neu ausgewertet (Tage bis zum Ende eines Probeabos usw.).
- Erkennt Belege (Kauf, In-App-Kauf, Abo, Verlängerung, erste Zahlung nach dem Probeabo, Abo-Änderung, Kauf eines
  Familienmitglieds, nur mit Play-Guthaben bezahlt), Anmeldung zum Probeabo, Erinnerungen, Kündigungen (auch
  englisch), „wieder abonniert“, Abo-Wechsel, Preisänderungen, Erstattungen und Stornierungen – bis 2012 zurück.
- Abos mit Status (Probeabo, läuft, gekündigt – läuft noch, beendet, ersetzt, „keine Zahlung mehr“ bzw. nach 90 Tagen
  „beendet – keine Zahlung mehr“), Preis und Rhythmus, nächster Zahlung, Kosten im Monat (Jahresabos anteilig),
  angekündigter Preisänderung, Verlauf; eigener Status und Notiz je Abo (Dienst `abo`).
- Hinweise: Probeabo endet (ab 14 Tage vorher, die letzten 3 Tage „hoch“), Jahresabo verlängert sich (ab 30 Tage),
  Preisänderung, keine Zahlung mehr, Kauf eines Familienmitglieds (30 Tage), Erstattung – Antworten über den Dienst
  `antwort` (erledigt, ignorieren, später = 7 Tage, wieder).
- Entitäten: `sensor.pebs_google_play_abos_aktiv`, `_abokosten_monat`, `_abokosten_jahr`, `_ausgaben_jahr`,
  `_naechste_abbuchung`, `_probeabos`, `_hinweise`, `_letzter_abruf`; Kalender `calendar.pebs_google_play_abos`;
  Knöpfe `button.pebs_google_play_abrufen` und `button.pebs_google_play_neu_lesen`.
- Karte `custom:pebs-google-play-karte` (Optionen `titel`, `tab`): Tabs Übersicht (Kacheln, wichtige Hinweise, nächste
  Termine, Ausgaben je Monat, „Wofür am meisten“ – Tipp filtert „Käufe“), Abos (laufend/gekündigt/beendet/alle, Suche,
  aufgeklappt Verlauf, Links zum Verwalten bei Google Play/YouTube/Zahlungscenter, eigener Status und Notiz), Käufe
  (Suche, Jahr, Art, „Nur …“-Filter, Bestellnummer und PayPal-Code zum Kopieren), Hinweise, Abruf & Hilfe (Stand,
  nicht erkannte Mails, zuletzt gelesene Abo-Mails); „Wichtig zu wissen“ und je Tab „So funktioniert's“ zugeklappt.
- Eingebaut im Dashboard „Finanzen“ (url_path `dashboard-finanzen`) als Tab „Google Play“ (Pfad `google-play`,
  Ansicht `panel`, nach „Kontoauszüge“).
- peBs Kontoauszüge (ab 1.19) liest das Postfach nicht mehr selbst, sondern übernimmt die Belege von hier (Dienst
  `kaeufe`, Ereignis `pebs_google_play_neue_belege`); `google.py` ist in beiden Repos dieselbe Datei.

## Aufbau

- Reine Logik ohne Home Assistant (testbar mit `python -m pytest tests`): `google.py` (Belege von Google Play und PayPal lesen, zusammenführen – **gleiche Datei wie in peBs Kontoauszüge**, dort beim nächsten Release mitziehen; Änderungen am Lesen: `google.LESER_VERSION` erhöhen), `nachrichten.py` (Mitteilungen ohne Zahlung: Kündigung, Erinnerungen, „wieder abonniert“, Abo-Wechsel, Preisänderung, Erstattung; `ohne_bedeutung`; Änderungen: `const.NACHRICHTEN_VERSION` erhöhen), `lesen.py` (eine Mail → Beleg, Ereignis, Info oder unbekannt; `leser_version()`; erkennt eine Änderung nur bisher unbekannte Mails – z. B. eine neue Mailart –, reicht `const.ERKENNUNG_VERSION` erhöhen: dann werden nur die unbekannten noch einmal gelesen, nicht alle), `abos.py` (Abos sammeln und bewerten), `auswertung.py` (Käufe, Ausgaben, Hinweise, Termine, Kennzahlen; `berechnen`), `hilfen.py`.
- Home-Assistant-Teil: `koordinator.py` (Abruf, Speicher, Auswertung, Antworten, eigener Status), `config_flow.py`, `sensor.py`, `button.py`, `calendar.py`, `diagnostics.py`, Karte in `frontend/`.
- Abruf: `koordinator._lauf` ruft `pebs_assistent.postfach_lesen` in Paketen (`suche`, `ab` – ohne `ab` liest der Assistent nur ein Jahr zurück –, `bekannte`, `max`, `text_len`, `textart: einfach`; Antwort `ok`, `mails` [uid, datum, von, betreff, text], `ordner`). Ändert sich das im Assistenten, hier mitziehen. Wechselt `leser_version()`, werden alle Mails neu gelesen. Nach jeder Runde wird gespeichert (`_speichern_spaeter`), damit ein Neustart nicht von vorn anfängt; der Zeitplan wartet nie auf das Ende eines Abrufs, und beim Beenden von Home Assistant wird er abgebrochen (`_beim_beenden`) – sonst hält er das Beenden minutenlang auf.
- Abos (`abos.py`): Play-Belege nach der Bestellnummer ohne „..N“ (`basis_nr`); Ereignisse mit Nummer gehören zu diesem Abo, ohne Nummer zum Abo derselben App, das damals lief (`_passendes`, `aehnlich`); PayPal-Reihen als `pp:<Schlüssel>`. Ein neues Abo derselben App mit Beleg „aenderung“ ersetzt das ältere (`_ersetzt`). Eigener Status: `anpassungen.abos[id]`.
- Termine (`auswertung.termine`, für Karte „Nächste Termine“, Kalender und Sensor „Nächste Abbuchung“): Eine
  angekündigte Preisänderung ist keine Abbuchung – sie steht bei der ersten Zahlung zum neuen Preis (`neuer_preis`,
  `preis_alt`, Titel „… (neuer Preis, bisher …)“). Eine eigene Zeile `art` „preis“ gibt es nur, wenn im Zeitraum
  (`TERMINE_MONATE`) keine Zahlung zum neuen Preis mehr kommt – ohne `betrag`, mit `preis_neu`/`preis_alt`
  (sonst sah sie wie eine zweite Abbuchung aus). Tests: `tests/test_abos.py`.
- Die Karte bekommt das Ergebnis über den Dienst `daten` (`abruf` und `unbekannt` live). Neue Felder in der Karte mit `?.`/`ok()` absichern. Die Bausteine PebsSpeichern, PebsAktualisieren, PebsLeeren, PebsMarkieren und PebsWeitergeben sind dieselben wie in den anderen peBs-Karten – Änderungen dort übernehmen.
- Ältere Mails: Belege bis 2012 (Bestellnummern `GPM.<Ziffern>` und `<20 Ziffern>.<16 Ziffern>` von Google Wallet, „Zahlungsart:“), Stornierungen (`nachrichten.erstattung`), „Kostenloses Probeabo von … endet am …“ (bis 2021); kostenlose „Käufe“ (Gesamt 0,00 €) sind ohne Bedeutung. Status: kam eine fällige Zahlung nicht, erst `unklar`, nach `abos.UNKLAR_TAGE` „beendet – keine Zahlung mehr“. Ereignisse ohne Nummer: Jahresabos laufen in `_passendes` auch, wenn ein Beleg fehlt (bis 800 Tage, oder ein angekündigter Termin kommt noch).
- Nur mit Play-Guthaben bezahlte Käufe (`google.play_lesen(..., guthaben=True)`): Beleg mit `betrag` 0,00 € (keine Abbuchung) und dem Preis in `gesamt`; Summen rechnen mit `auswertung.wert` (Preis), `kaeufe` gibt sie anderen Integrationen nicht weiter.
- Andere Integrationen nutzen `pebs_google_play.kaeufe` mit `return_response` (Antwort `ok`, `leser`, `stand`, `anzahl`, `belege` wie von `google.py` gelesen) und das Ereignis `pebs_google_play_neue_belege`. peBs Kontoauszüge (ab 1.19) holt seine Google-Belege von hier – ändern sich Felder oder Antwort, dort (`koordinator._google_lauf`) mitziehen.
- Neue Funktionen in der Karte in der passenden zugeklappten Erklärung („So funktioniert's“ des Tabs bzw. „Wichtig zu wissen“) beschreiben.

## Position halten (gemeinsamer Baustein)

- `PebsPosition` steht vor den übrigen gemeinsamen Bausteinen und ist in allen peBs-Karten gleich (zuletzt aus peBs
  Kostenaufstellung 1.6.0) – Änderungen in allen Karten mitziehen. Eingebunden mit `PebsPosition.anbinden(this.shadowRoot)`
  direkt nach `attachShadow`: Was angetippt wurde, bleibt beim Neuzeichnen an seiner Stelle (verschwindet es, rückt das
  Nächste nach); ohne Tippen bleibt stehen, was oben im Bild ist. Eigenes Rollen, Mausrad, Tasten und eine Größenänderung
  des Bildes (Handy-Tastatur) beenden den Halt.
- Von selbst rollt die Karte nur über `PebsPosition.zeigen(el)`: nur so weit, dass der Anfang zu sehen ist
  (`{ ganz: true }`: das ganze Element, wenn es passt) – kein `scrollIntoView` mit `block: "start"`/`"center"`, nie von
  selbst ganz nach oben. `{ oben: true }` nur für Sprünge aus einer anderen Karte (Link mit Parameter).
- `PebsPosition` ab 1.4.1: fängt `wurzel.innerHTML = …` ab und hält die Höhe der Karte, bis die neue `ha-card` ihren
  Inhalt zeigt (Lit zeichnet erst im nächsten Microtask – vorher rollte die Seite beim Tippen ganz nach oben); beim
  Tippen gelten zuerst Elemente mit `data-…`/`id`, dann erst Klassen. Gleich in allen peBs-Karten (seit 24.12.2026).

## ✕ zum Leeren (gemeinsamer Baustein)

- Regel für alle peBs-Karten (Wunsch des Nutzers vom 8.12.2026): in jedem Eingabe- und Suchfeld ein ✕ zum Löschen des
  Eingetippten. `PebsLeeren` in `custom_components/pebs_google_play/frontend/pebs-google-play-karte.js` steht vor
  „Markieren und kopieren“ und ist in allen peBs-Karten mit Eingabefeldern gleich – Änderungen in allen Karten
  mitziehen; für neue Karten unverändert aus einer bestehenden nehmen. Eingebunden mit
  `PebsLeeren.anbinden(this.shadowRoot)` in `GooglePlayKarte`. Neue Felder brauchen nichts: Der Baustein kennzeichnet
  sie selbst (MutationObserver, Attribut `data-pebs-x`).
- Verhalten: Steht etwas im Feld, zeigt es rechts ein ✕ – in Suchfeldern immer (`type="search"` oder „such“, „search“,
  „filter“ in Name, Klasse, Platzhalter bzw. `data-*` → `data-pebs-x="suche"`), in anderen Feldern nur mit Fokus, am
  Rechner auch beim Darüberfahren. Schmale Felder (unter 110 px, `data-pebs-x-eng`) bekommen ein kleineres ✕,
  mehrzeilige eins oben rechts (links vom Rollbalken). Tipp aufs ✕: Feld leer, `input` sofort, `change` beim Verlassen
  des Felds wie beim Tippen – oder sofort, wenn es nicht ausgewählt war; ein nicht ausgewähltes Suchfeld bekommt dabei
  keinen Fokus (am Handy geht keine Tastatur auf). Strg+Z gleich danach holt den Text zurück.
- Technik: Das ✕ ist ein Hintergrundbild im Feld (kein zusätzliches Element, das Layout bleibt); der Tipp in seinen
  Bereich wird in der Capture-Phase der Wurzel abgefangen (`pointerdown`, `mousedown`, `click`). Felder ohne
  Platzhalter bekommen `placeholder=" "`, damit `:placeholder-shown` „leer“ erkennt. Seit 28.12.2026 (Version 1.8.2)
  prüft auch `mousedown` den Tipp, wenn kein `pointerdown` ankam – am Handy schluckt der Griff zum Vergrößern
  niedriger Textfelder (unten rechts, für Finger rund 30 px groß) sonst die Berührung, nur `mousedown` und `click`
  kommen an.
- Ohne ✕ bleiben Datum und Uhrzeit, Haken, Schieber und Dateiauswahl, schreibgeschützte Felder und Felder mit
  `data-pebs-x="aus"` – für Felder mit eigenem Knopf zum Leeren (hier keins).
- Erklärt zugeklappt in der Karte (Punkt „✕ zum Leeren“).

## peBs-Verbund (ab 1.4.0)

- Zentrale im peBs Assistenten (ab 1.69.0, Beschreibung dort in `docs/verbund.md`). `verbund.py` (ohne HA): Bezug
  `bestellnr:` = Bestellnummer ohne „..N“ (groß, ohne Leerzeichen – gleich wie peBs Kontoauszüge ab 1.36.0 an
  Google-Buchungen, `verbund.google_nr` dort), je Abo alle Nummern aus `nr` und `verlauf`, je Kauf seine Nummer. Thema =
  Art des Hinweises, außer `preis` → `preiserhoehung` und `unklar` → `ausgeblieben` (wie in peBs Kontoauszüge). Stand:
  erledigt | ignoriert | spaeter (ab 1.6.0 aus den Zuständen von „Zu tun“, siehe unten). Koordinator: Dienste `verbund_eintraege`, `verbund_status`
  (`async_verbund_status`: erledigt/ignoriert → Antwort mit `verbund`; offen nimmt nur zurück, was die Zentrale gesetzt
  hat), `verbund_suchen`; eigene Antworten meldet `_verbund_melden`, nach jeder Auswertung Ereignis
  `pebs_verbund_geaendert`. `auswertung.hinweise` gibt `verbund` (von_name …) an den Hinweis. Karte: gemeinsamer Baustein
  `PebsVerbund` (gleich in allen peBs-Karten, nach „Weitergeben“) unter jedem Hinweis und im aufgeklappten Abo,
  Marke „erledigt in …“, Sprung `?pebs_abo=<id>` / `?pebs_kauf=<id>` (`_sprungLesen`, wartet auf die Daten).
  Test: `tests/test_verbund.py`.

## Hinweise abhaken wie „Zu tun“ (ab 1.6.0)

- Wunsch des Nutzers (20./27.12.2026): Hinweise in allen peBs-Integrationen im gleichen Stil und mit denselben Antworten
  wie „Zu tun“ im peBs Assistenten (Vorlage peBs Krankenkassenleistungen 1.14.0, gleich in peBs Kontoauszüge 1.47.0,
  Strom & Wasser 1.26.0, Versicherungen 1.30.0).
- `hinweise.py` (ohne HA, wie in peBs Kontoauszüge; hier `ALIAS` „wieder“ = offen, `SPAETER_STANDARD_TAGE` = 7 wie bisher,
  `neu_lesen` liest das alte Feld `antwort` samt `bis`): Zustände, `antwort_neu`, `stand`, `VERBUND`, `text`,
  `umstellen` (Antworten bis 1.5 {antwort erledigt|ignorieren|spaeter, bis, zeit}, `async_laden` stellt um).
- `auswertung.hinweise`: `antwort` = Stand (nur wenn beantwortet, vorher nur das Wort), `offen` = stand.offen (zählt auch
  zu prüfen, zu klären, wartet), `verbund` wie bisher. `verbund.status(h, heute)` nimmt Stand, gespeicherte Antwort oder
  das alte Wort. Dienst `antwort` (Schema `auswertung.ANTWORTEN`, Feld `spaeter`) → `koordinator.async_antwort`
  (Antwort ok, status, spaeter, text, vorher).
- Karte (gleicher Aufbau wie in peBs Kontoauszüge): Konstanten `AUFGABE_STATUS` … `statusWahl`, `_hinweisHtml` (Kreis
  `hhaken`, Chips, `select.st-wahl[data-hinweis]` → `_aenderung` → `_hStatusWahl`, `_hSpaeterHtml`), `_hAntwort`,
  `_a_hzurueck` („Rückgängig“ in `_meldung(text, aktion)`), `_tab_hinweise` mit `_hBereichHtml` „Zurückgestellt“ und
  „Erledigt“ (Zahl `.g-zahl.grau`). Hilfe: „Wichtig zu wissen“ und Tab Hinweise. Test: `tests/test_hinweise_status.py`.

## Weitere zeigen: Ansicht bleibt stehen (ab 1.4.2)

- Jeder Knopf, der Zeilen nachlädt („Weitere zeigen“, „Alle … zeigen“), bekommt das Attribut `data-pebs-weiter` (bei
  Umschaltern nur zugeklappt). `PebsPosition` hält dann fest, was über dem Knopf steht; die neuen Zeilen wachsen nach unten.

## Dubletten (Regel für alle peBs-Integrationen, festgelegt am 27.12.2026)

- Wunsch des Nutzers: Vor jedem automatischen Anlegen oder Übernehmen prüfen, ob es das schon gibt.
  - Sicher doppelt: das neue Exemplar von selbst weg, das ältere bleibt mit allem, was daran hängt. Nur eine Meldung
    „… war eine Dublette“ – keine Aufgabe, zählt nirgends mit –, mit „Zurückholen“, wo es geht.
  - Unsicher: eine Frage „Ist das doppelt?“ mit Ja und Nein und beiden Dokumenten bzw. Einträgen direkt darunter
    (nebeneinander, am Handy untereinander). Nur dann eine Aufgabe.
  - Anderes Datum, anderer Betrag, andere Nummer oder eine andere Person im Haushalt: kein Doppel, keine Frage.
- Dokumente (Paperless, Synology Drive) prüft und löscht nur peBs Assistent; hier geht es um die eigenen Einträge.
  Vorbild: Repo peBs-ha-assistent, `dubletten_logik.py`, `dubletten.py`, in der Karte `_dublettenHtml` und
  `_dubletteFrageHtml` (dort in der CLAUDE.md: „Dubletten ab“).
- Diese Regel ist hier nur festgehalten. Was es in dieser Integration schon gegen Doppeltes gibt, steht oben; bei der
  nächsten passenden Änderung angleichen. Verlangt eine Regel oben ausdrücklich ein OK vor dem Löschen, vorher fragen.

## Aktualisieren-Knopf und „Zuletzt aktualisiert“ (feste Regel für alle peBs-Karten, 27.12.2026)

- Jeder Knopf, der Daten neu holt, nutzt den gemeinsamen Baustein `PebsAktualisieren` (Attribut `data-pebs-ak`, unverändert
  aus den anderen Karten): Solange es läuft, dreht sich das ⟳; danach kurz ✓ (grün) oder rot mit dem Grund. Holt die
  Integration von selbst Daten, setzt die Karte `data-pebs-ak="laeuft"`.
- Beim Knopf steht immer `pebsStand(zeit)`: „Zuletzt aktualisiert: TT.MM.JJJJ, HH:MM Uhr“ – mit Datum, nicht „Stand“,
  „heute“ oder „vor 5 Min.“. `zeit` ist der letzte gelungene Abruf der Integration; lädt der Knopf nur die Ansicht neu,
  der Zeitpunkt dieses Ladens. Nach dem Aktualisieren muss dort die neue Zeit stehen.
- `pebsStand` steht direkt hinter `PebsAktualisieren` und ist in allen peBs-Karten gleich.

## „Antworten“ im Baustein „Weitergeben“ (gemeinsamer Baustein, ab 1.3.0)

- Wunsch des Nutzers (20.12.2026): direkt unter Claudes Antwort antworten können, ohne woandershin zu springen.
- Unter der letzten beantworteten Rückfrage aus „Claude fragen“ steht „Antworten“ – das Feld öffnet sich genau dort
  (`fragenFormular(karte, k, auf)`), gesendet über `pebs_assistent.frage` mit `antwort_auf`; Claude sieht dabei Frage
  und Antwort davor. Erklärung zugeklappt in der Hilfe („Claude antworten (neu in 1.3)“). Abhaken durch Claude
  (`erledigen` → `<domain>.eintrag_erledigt`, peBs Assistent ab 1.68.0) gibt diese Karte ab 1.7.0 bei nicht
  abgeschlossenen Hinweisen mit (siehe „Claude hakt Hinweise ab“). Den Baustein in allen peBs-Karten gleich halten
  (Vorlage: eine aktuelle Karte, z. B. peBs Kontoauszüge).

## Claude hakt Hinweise ab (ab 1.7.0)

- Wunsch des Nutzers (20./27.12.2026): Rückfragen und Einträge in anderen Bereichen soll Claude selbst als erledigt
  markieren, nicht er. Dienst `eintrag_erledigt` (`koordinator.async_eintrag_erledigt`; ziel `hinweis:<id>`, auftrag,
  grund, antwort, rueckgaengig, ziele → ok, text, ziele), aufgerufen nur vom peBs Assistenten (`kern._eintrag_erledigen`,
  ab 1.68.0), wenn Claude eine Rückfrage aus „Claude fragen“ mit `erledigt: true` speichert.
- Baut auf den Zuständen von 1.6.0 auf (`hinweise.py` bleibt unverändert): abgehakt wird jeder nicht abgeschlossene
  Hinweis (auch „zu prüfen“ oder „später“) mit {status erledigt, von „claude“, auftrag, notiz „Von Claude abgehakt –
  deine Antwort: …“, frueher = die Antwort davor}. Zurück nur, solange status erledigt, von claude und auftrag passen –
  dann steht `frueher` wieder da. Beides über `_antwort_ersetzen` (neu rechnen, an die Zentrale melden wie
  `async_antwort`). Die Marke „· von Claude“ zeigt die Karte schon seit 1.6.0 (`s.von`).
- Karte: `_hinweisHtml` gibt nicht abgeschlossenen Hinweisen `erledigen` mit; Hilfe „Claude hakt mit ab (neu in 1.7)“
  unter „Wichtig zu wissen“. Test: `test_claude_hakt_hinweis_ab`.

## Fragen an Claude als orange Zahl (ab 1.8.0, Regel für alle peBs-Karten mit „Claude fragen“)

- Wunsch des Nutzers (27.12.2026): Alles, was er in Home Assistant in ein Claude-Feld eingibt, bekommt eine orange Zahl
  und zählt in jedem Bereich mit, wo das geht – vom Absenden, bis die Antwort gesehen ist.
- Der Baustein „Weitergeben“ (gleich in allen peBs-Karten, Stand peBs Assistent 1.97.0) schickt beim Fragen den Reiter
  mit (`pebsReiter()` der Karte) und hat die Helfer `claudeAnzahl` (je Eintrag, Schlüssel wie bei
  `PebsWeitergeben.knoepfe`), `claudeJeReiter` (Fragen ohne oder mit unbekanntem Reiter zählen beim angegebenen Reiter,
  so ergeben die Reiter zusammen alle Fragen der Karte), `claudeZahl` (orange mit Sprechblase, `.pebs-claude-zahl`) und
  `claudeNeu` (in `set hass`: neu zeichnen, wenn sich die Zahlen ändern). Daten: `sensor.pebs_assistent_in_arbeit`,
  Attribute `claude_schluessel` und `claude_reiter`. peBs Menü-Zahlen färbt die Zahl grau, wenn „Fragen an Claude“ der
  Karte nicht mitzählt.
- Hier: Reiter über `claudeJeReiter` (ältere Fragen ohne Reiter beim ersten Reiter), `_cz(...ids)` je Abo (`abo:`), Kauf (`kauf:`) und Hinweis (`hinweis:`), dazu die Bereiche Zurückgestellt/Erledigt der Hinweise. Hilfe: Punkt in „Wichtig zu wissen“.
- Neue Einträge mit „Claude fragen“ bekommen die Zahl ebenso, neue Bereiche die Summe ihrer Einträge.

## Zeitgeber erst nach dem Start (ab 1.8.1, gemeinsamer Baustein)

- `nach_start.py` ist in allen Integrationen mit diesem Baustein gleich (Änderungen überall mitziehen): `async_call_later`
  und `async_track_time_interval` von dort statt aus `homeassistant.helpers.event` nehmen – `tests/test_nach_start.py`
  prüft das. Die Zeit läuft erst ab dem fertigen Start. Grund: Home Assistant wartet am Ende des Starts auf alle
  angemeldeten Aufgaben, höchstens 5 Minuten; das Einlesen hielt den Start so lange auf. Auch der erste Lauf beim Start
  gehört dahin – kein `hass.async_create_task` in `async_start`.
  Eingebaut in (Stand 27.12.2026): Assistent, Kostenaufstellung, Versicherungen, Strom & Wasser, Gehaltsabrechnungen,
  Kontoauszüge, Krankenkassenleistungen, Diabetes-Live, Hausanalyse, Garantieablaufliste, Google Play, Laborwerte,
  Einkäufe, Update-Überwachung, Grundlast, YouTube-Serien, FRITZ!Box-Infos, BVB-Infos, Geräteverwaltung. Bewusst nicht:
  YourLoops und Medikamente (Alarme und Erinnerungen sollen nach einem Neustart nicht später kommen), Warmwasser und
  Aquarium (Steuerung), Logs-Auswertung (misst den Start selbst); Fahrtenbuch und Dawarich warten schon selbst mit
  `async_at_started`; die übrigen haben beim Start keine solche Aufgabe.

## Veröffentlichung: Lizenz, Haftungsausschluss, keine echten Daten

Das Repo ist öffentlich. Seit 6.12.2026 gilt (so für alle peBs-Repos festgelegt):

- Lizenz MIT (Datei `LICENSE`). Die README endet mit dem Abschnitt „Haftungsausschluss“ (privates Hobbyprojekt,
  kostenlos und ohne Gewähr, Nutzung auf eigene Gefahr, darunter eine englische Zeile) – beim Überarbeiten der
  README stehen lassen.
- Tests, Beispiele und Kommentare nur mit erfundenen Namen und Orten (z. B. „Musterstadt“): keine echten Namen,
  Adressen, Koordinaten, Kennzeichen, Vertrags- oder Versichertennummern, Zugangsdaten oder Messwerte.

## Fragezeichen und Zahnrad (ab 1.9.0, gemeinsamer Baustein `PebsLeiste`)

- Regel des Nutzers für alle peBs-Karten (30.12.2026, Muster: peBs FRITZ!Box-Infos 1.14.0): Erklärungen stehen nur hinter
  einem Fragezeichen, Einstellungen nur hinter einem Zahnrad – beide rechts außen in einer schmalen Zeile über der Karte.
  Nur die Zeichen öffnen (nicht die Zeile, kein Pfeil nach unten). Der Bereich geht direkt darunter auf: Erklärungen grün
  umrandet, Einstellungen blau (`#1976d2`), Kopf- und Fußzeile in der Rahmenfarbe mit Pfeil nach oben, beide schließen auf
  ganzer Breite. Abschnitte der Erklärungen als kräftige Balken: „Zu den Einstellungen“ (nur solange sie offen sind),
  „Zum Reiter …“ (nur der gerade offene Reiter – nicht überall dieselbe Hilfe), „Allgemein“.
- Baustein `PebsLeiste` (Block „Fragezeichen und Zahnrad (gleich in allen peBs-Karten)“, Vorlage: peBs-ha-update-ueberwachung (ab 1.3.0)) –
  unverändert übernehmen. Er hält Zeile und Bereiche in einem eigenen Knoten (`#pl`) und setzt ihn nach jedem Zeichnen an
  den Anfang des Schattenbaums: `PebsLeiste.zeichnen(this, { hilfe, einst, einstHilfe, geaendert, neu })` direkt nach
  dem Zeichnen, vor dem Anbinden der Klicks. Offen/zu: `PebsLeiste.offen(karte, name)`, `PebsLeiste.oeffnen(…)`.
- peBs Menü-Zahlen (ab 2.14.0): `pebsEinstellungenPlatz()` gibt `PebsLeiste.platz(this)` zurück – bei offenen
  Einstellungen `#pl-mz`, sonst `null`. Dort stehen die Schalter „Im Menü mitzählen“; Menü-Zahlen zeigt für die Karte kein
  eigenes Zahnrad mehr. Hat die Karte keine eigenen Einstellungen, zeigt sie das Zahnrad nur, wenn Menü-Zahlen nachfragt.
- In dieser Karte:
  - `_darstellen()` gibt `_hilfeTab(this._tab)` und `_hilfeAllgemein()` an `PebsLeiste` (mit `neu`); in der Karte selbst stehen keine Erklärungen mehr.
  - Der Reiter „Abruf & Hilfe“ heißt nur noch „Abruf“ (Kennung `abruf` unverändert) – seine Knöpfe und Listen bleiben dort.
- Auf- und Zuklappen: gemeinsamer Baustein `PebsKlappen` (unverändert aus peBs News 1.10.0), eingebunden mit
  `PebsKlappen.anbinden(shadowRoot)` – Doppelpfeil rechts an jeder aufklappbaren Zeile, ganze Zeile antippbar, Zeile
  „Zuklappen“ am Ende; ausnehmen mit `data-pebs-klapp="aus"`. Keine eigene `summary::after`-Gestaltung in der Karte.
- Neue Erklärungen weiter mit `_hilfe(…)` im betroffenen Reiter schreiben – sie landen von selbst hinter dem Fragezeichen.
  Nicht wieder unten in den Reiter oder als eigenen Reiter „Hilfe“/„Einstellungen“ bauen.
- Geprüft am 30.12.2026 im Test-Browser (echtes Chrome mit nachgebautem Home Assistant: Fragezeichen, Reiterwechsel,
  Zuklappen, Platz für Menü-Zahlen übersteht das Neuzeichnen); im echten Home Assistant vom Nutzer noch nicht angesehen.

### Zeilenfarben, Version in der Kopfzeile (ab 1.9.1, Baustein `PebsLeiste` wie in peBs-ha-youtube 1.26.5)

- Aufklappbare Zeilen im grünen und blauen Bereich hinterlegt (`--pl-zeile` grau, `--pl-zeile-offen` hellgrün/hellblau, oben und „Zuklappen“ unten) und schmaler.
- Im blauen Bereich keine Trennlinien (`section`, `hr`) und kein Leerraum vor den Überschriften-Balken.
- Versionsnummer rechts in der Kopfzeile: Getter `pebsVersion` der Karte (oder `version` an `PebsLeiste.zeichnen`); eigene Versionszeilen in Erklärungen/Einstellungen entfernt.

## Entscheiden im peBs Assistenten (ab 1.10.0)

- Wunsch des Nutzers (31.12.2026/1.1.2027): Fragen und Entscheidungen stehen nur noch im Persönlichen Assistenten
  (peBs Assistent ab 1.114.0, „Zu entscheiden“). Aus dieser Integration: die Hinweise. „Status selbst festlegen“ am
  Abo ist eine Korrektur und bleibt in der Karte (vom Nutzer so bestätigt).
- Logik: `assistent.py` (ohne Home Assistant, Test `tests/test_assistent.py`, Vorlage peBs Strom & Wasser 2.3.0) –
  `gruppen()` baut die Gruppe `hinweise`, `hinweis_antwort()` übersetzt die Aktion. Dienste `assistent_offen` und
  `assistent_entscheiden`; gespeichert wird über `async_antwort` wie aus der Karte (Verbund und Sensoren gleich).
- Karte: `_imBerater()` → `_hinweisHtml` zeichnet nur noch Titel, Stand und „Im Berater entscheiden“
  (`_a_berater`, Sprung mit `eintrag: <Kennung>` direkt zum Eintrag). Ohne Assistent bleibt die alte Bedienung.
- Regel „jedes Thema nur einmal“ (1.1.2027): Was an zwei Stellen dasselbe meint, steht im Assistenten einmal.
- In der Karte erklärt unter „Wichtig zu wissen“.

## Farbige Marken in „Nächste Termine“ und an Abos (ab 1.11.0)

- Wunsch des Nutzers (1.1.2027, Bildschirmfoto mit eingekreisten Stellen): Was an einem Termin besonders ist (gekündigt,
  Preisänderung …), soll farbig oder als Marke auffallen, damit man es sofort erfasst.
- Karte: Helfer `tMarke(farbe, icon, text)` und `preisMarke(neu, alt, text)` (direkt nach `TERMIN_ART`), Stil `.tmarke`
  (`rot`, `gruen`, `orange`), zweite Zeile als `.u.tz` (umbrechend, nichts wird abgeschnitten).
  - Rot: `art` „ende“ („gekündigt – endet“), neuer Preis teurer (Pfeil hoch, „· teurer“).
  - Grün: neuer Preis günstiger (Pfeil runter, „· günstiger“).
  - Orange: `probe_ende`, neuer Preis ohne bekannten alten Preis.
  - Normale Abbuchung: keine Marke.
- `_terminZeile` (Übersicht) und `_aboZeile` (Reiter „Abos“: „gekündigt – läuft bis …“, „Probeabo bis …“, „neuer Preis ab …“).
- Nur die Karte geändert, Daten und Kalender gleich. Erklärt hinter dem Fragezeichen (Reiter Übersicht und Abos).
- Neue Besonderheiten an Terminen ebenfalls als Marke in einer dieser drei Farben zeigen, nicht als grauen Text.

## Zustand als helles Feld mit Liste (ab 1.12.0, gemeinsamer Baustein `PebsAuswahl`)

- Wunsch des Nutzers (1.1.2027): Auswahlfelder sollen überall aussehen wie „Gerätekategorie“ in peBs Geräteverwaltung –
  helles Feld mit Wert und Pfeil, darunter klappt die Liste auf. Vorlage war „Stand“ in peBs Hausanalyse Live 1.31.0; nach
  seiner Freigabe am 1.1.2027 in allen Karten mit Zustands-Auswahl in einem Rutsch eingebaut (Krankenkassenleistungen,
  Kontoauszüge, Strom & Wasser, Versicherungen, Google Play, Update-Überwachung, Logs-Auswertung, Assistent).
- `PebsAuswahl` steht vor „✕ zum Leeren“ und ist in allen diesen Karten gleich – Änderungen überall mitziehen. Eingebunden
  mit `PebsAuswahl.anbinden(this.shadowRoot, "select.st-wahl")` direkt nach `PebsLeeren.anbinden(…)`.
- Das `<select class="st-wahl">` bleibt im HTML der Karte und in den Tests, wie es ist: Der Baustein blendet es aus
  (`pebs-aw-quelle`), stellt dahinter `button.pebs-aw-knopf` und beim Antippen `.pebs-aw-box` (ab 9 Einträgen mit
  Suchfeld, Gruppen aus `<optgroup>`), setzt beim Antippen einer Zeile den Wert und löst `change` aus. Nach dem
  Neuzeichnen der Karte öffnet er eine offene Liste wieder (Schlüssel aus den `data-…`-Attributen des Felds).
- Weitere Auswahlfelder der Karte bekommen den Baustein über die Auswahl im zweiten Argument von `anbinden` – bisher
  bewusst nur der Zustand; die übrigen Felder (Zeitraum, Sortierung, Filter …) sind normale Auswahlfelder geblieben.
- Hilfe: „Wichtig zu wissen“ (Punkt „Zustand als helles Feld mit Liste“). Geprüft am 1.1.2027 nur der Baustein allein im
  Test-Browser (Handybreite), nicht diese Karte im Bild.

## `PebsAuswahl` Fassung 2 (ab 1.12.1)

- Nur der gemeinsame Baustein ist ersetzt (gleich in allen Karten damit): kann jetzt auch `<input list>` und „neu
  anlegen“ (`data-pebs-aw-neu`), gebraucht in Geräteverwaltung und Medikamente. Hier ändert sich nichts Sichtbares.
- Entscheidung des Nutzers (1.1.2027): In dieser Karte bleibt es beim Zustand – die übrigen Auswahlfelder nicht umbauen.

## „Stimmt nicht“ und eigene Antworten (ab 1.13.0)

- Wunsch des Nutzers (1.1.2027): „stimmt nicht“ und eigene Antworten nicht nur in der Hausanalyse, sondern in jeder
  Karte mit „Stand“/„Zustand“. In einem Rutsch eingebaut in Krankenkassenleistungen, Kontoauszüge, Strom & Wasser,
  Versicherungen, Google Play, Update-Überwachung und Logs-Auswertung (Vorlage: peBs Hausanalyse Live 1.28.0).
- `hinweise.py` (Block gleich in allen diesen Integrationen – Änderungen überall mitziehen): Zustand `falsch`
  („stimmt nicht“, Alias `stimmt_nicht`; Abschluss ohne Tun; Verbund: ignoriert). Eigene Antwort = Dienst-Wert
  `eigen:<Text>` (höchstens 60 Zeichen): `deuten` (Muster `DEUTUNG`, Reihenfolge zählt) → Zustand, sonst „zu klären“;
  „später“ ohne Tag = 30 Tage. Der Text steht als `eigen` an der Antwort und im Stand (`stand()`).
- Dienstschema: Der Zustand nimmt zusätzlich `eigen:…` (`vol.Match`). Mit Assistent: `assistent.py` – `FORM_ZUSTAND`
  mit `falsch`, Feld `eigene_antwort` (geht vor dem Zustand).
- Karte: `AUFGABE_STATUS` mit „stimmt nicht“; `select.st-wahl` trägt `data-pebs-aw-neu` (Neues über das Suchfeld von
  `PebsAuswahl`), `_hStatusWahl` schickt dann `eigen:<Text>`; `statusWahl(st, spaeter, eigen)` zeigt die Gruppe „eigene
  Antworten“ aus `EIGENE_ANTWORTEN` (gesammelt aus den Hinweisen, die eine tragen – keine eigene Liste im Speicher).
- Seit 1.14.0 wird daraus gelernt und nach Unklarem gefragt (nächster Abschnitt) – bis dahin bewusst nicht.
- Test: `tests/test_stimmt_nicht.py`. Karte nur mit `node --check` geprüft, nicht im Bild.

## Aus Antworten lernen, nach unklaren fragen (ab 1.14.0)

- Wunsch des Nutzers (1.1.2027): Die Karten sollen immer aus seinen Antworten lernen, und bei unklaren eigenen Antworten
  soll der Persönliche Assistent nachfragen – in allen eigenen Integrationen mit „Stand“/„Zustand“.
- `lernen.py` (gleich in Krankenkassenleistungen, Kontoauszüge, Strom & Wasser, Versicherungen, Google Play,
  Update-Überwachung, Logs-Auswertung, Assistent – Änderungen überall mitziehen; Vorlage Hausanalyse 1.28.0/1.30.0):
  Speicher `daten["lernen"]` = `wissen` (Antworten von Hand mit „stimmt nicht“, Notiz oder eigenem Text, höchstens 300) und
  `eigene` (Bedeutungen). Dieselbe Sache = Kennung ohne Datum (`spur`) oder gleicher Titel ohne Zahlen (`titel_spur`, nur zum
  Anzeigen). Ab zweimal „stimmt nicht“ zur selben Kennung: mittlere Stufe → Info, wichtige nie. Wird eine Antwort ersetzt
  oder zurückgenommen, fällt ihr Eintrag weg (`@lernend`).
- Unklar (`hinweise.deuten` leer) → Gruppe `antworten` in `assistent_offen` („Was bedeutet deine Antwort …?“, nur wenn es
  etwas zu fragen gibt); die Wahl gilt für alle gleichen Antworten, steht in `hinweise.GELERNT` und geht als Ereignis
  `pebs_antwort_bedeutung` an die anderen peBs-Integrationen – jede Frage nur einmal.
- Hier: `async_berechnen` → `lernen.anwenden`; `async_antwort` trägt `@lernend`. Zurückgestuft wird `schwere` mittel → info.
- Karte: `wissenHtml` (blauer Kasten `.pebs-wissen`, Feld `wissen.satz`). Erklärt unter „Wichtig zu wissen“ („Lernt aus deinen
  Antworten“) samt Aufbewahrung. Neue Integrationen mit Hinweisen: `lernen.py` ebenso einbauen.
- Test: `tests/test_lernen.py`.

## Jede Frage bringt ihre Belege mit (ab 1.15.0, Regel für alle peBs-Integrationen)

- Nutzer, 2.1.2027: Jede Frage im Persönlichen Assistenten muss alles direkt dabeihaben, was man zum Beantworten braucht.
- `assistent.belege`: Tabelle mit den Daten des Abos bzw. Kaufs, darunter die letzten Zahlungen und Mails (`verlauf`), dazu der
  Link zu den Abos bei Google Play (`quellen`, Anzeige ab peBs Assistent 1.119.0). Test: `test_belege_in_der_frage`.

### „Was bedeutet deine Antwort …?“ zeigt die Hinweise dazu (ab 1.15.1)

- `lernen.py` (gleich in allen Integrationen damit): Die Frage bringt unter `details` die Hinweise mit, bei denen so geantwortet
  wurde – Titel, Tag, Text, Notiz (Regel vom 2.1.2027: Jede Frage bringt alles zum Beantworten mit).


## Aufklappen statt Springen, Doppelpfeil an jeder Zeile (ab 1.16.0)

- Regeln des Nutzers (2.1.2027) für alle peBs-Karten: (1) „So wenig wie möglich rumspringen“ – was er antippt, öffnet sich
  genau dort als aufklappender Bereich; springen darf nur der Weg in den Persönlichen Berater. (2) Jede aufklappbare Zeile
  hat rechts einen Doppelpfeil (kein einfacher Pfeil links – der sieht aus wie ein Haken), reagiert auf ganzer Breite und
  hat unten eine Zeile „Zuklappen“, ebenfalls auf ganzer Breite.
- Baustein `PebsKlappen` (Stand 02.01.2027, gleich in allen Karten) kann das auch für Bereiche mit eigenem Verfahren:
  `${PebsKlappen.kopf(offen)}` in die Zeile oben (`kopf(offen, true)` mit dem Wort „aufklappen“, `kopf(offen, false, true)`,
  wenn der Inhalt in derselben Zeile steckt), `${PebsKlappen.fuss('data-aktion="…"')}` ans Ende mit denselben data-Angaben,
  `${PebsKlappen.kopfKlein(offen)}` an kleine Knöpfe. Keine eigenen `mdi:chevron-up/down` mehr in solche Zeilen.
- Baustein `PebsEinblenden` („An Ort und Stelle aufklappen“, gleich in allen Karten): `PebsEinblenden.fuer(this)` mit `.aktionen` (wer
  bekommt den Doppelpfeil) und `.orte`; beim Antippen `.umschalten(el, () => html)`, nach jedem Zeichnen und vor dem Anbinden der
  Klicks `.zeichnen()`, beim Wechsel des Reiters `.leeren()`.

## Volle Breite

Regel des Nutzers (30.12.2026) für alle peBs-Karten: Die Karte nutzt immer die ganze Breite, passend zum Gerät. Keine feste
Höchstbreite (`max-width` in Pixeln) und kein `margin: 0 auto` am äußeren Rahmen (`:host`, `ha-card`, äußerster Behälter); begrenzt
werden dürfen nur Teile im Inneren. Steht eine Karte allein auf einer Ansicht, gehört sie in eine Ansicht vom Typ `panel`.
In der Karte hinter dem Fragezeichen erklärt („Volle Breite“).

## Rückweg aus dem peBs Assistenten (Erklärung ab 1.16.1)

- Regel des Nutzers vom 2.1.2027 für alle peBs-Karten: Ein Sprung in den Berater endet genau beim Eintrag, „Zurück zu …“ und die
  Zurück-Geste führen wieder an dieselbe Stelle hier – ist der Eintrag dort erledigt, zum nächsten.
- Das macht allein `pebs-rueckweg.js` im Repo peBs-ha-assistent (ab 1.126.0, Abschnitt „Sprung direkt zum Eintrag“ in dessen
  CLAUDE.md); hier ist dafür kein Code nötig. Voraussetzung: Der Knopf trägt die Kennung in einem `data-`Merkmal, und dieselbe geht
  als `eintrag` an `oeffnen`. Neue Felder für Reiter oder Filter dort in `FELDER` aufnehmen oder in `pebsZustand()` nennen.
- Erklärt hinter dem Fragezeichen („Sprung in den Berater – und genau dorthin zurück“); `werkzeuge/karten_pruefen.py` prüft das.

## Kasten „Für dich“ (ab 1.17.0, gemeinsamer Baustein `PebsFuerDich`)

- Wunsch des Nutzers (2.1.2027, Anlass: „Lücken im Export“ in peBs Kontoauszüge – „welchen Zweck hat das, was soll ich tun?“):
  Jeder Abschnitt, der nur etwas auflistet, sagt zuerst in einem Satz, was er zeigt, und dann im Kasten „Für dich“, was das
  heißt: `nichts` (grün, nichts zu tun), `kann` (blau, freiwillig), `frage` (orange, wartet auf eine Antwort – immer mit dem
  Weg dorthin). Neue Listen nicht ohne diesen Kasten ausliefern.
- `PebsFuerDich.html(art, text)`; eingebunden mit `PebsFuerDich.anbinden(this.shadowRoot)` nach `PebsLeeren.anbinden(…)`. Der
  Baustein steht vor „✕ zum Leeren“ und ist in allen Karten damit gleich – Änderungen überall mitziehen (peBs Kontoauszüge
  hat seit 1.62.0 dafür die eigene Methode `_fuerDich`).
- Hier: „Nicht erkannte Mails“ (`_fuerDichUnbekannt`: grün, wenn die neueste älter als ein Jahr ist, sonst blau); „Zuletzt gelesene Abo-Mails“ (grün, dazu ein Satz, was die Liste zeigt).
- `frage` nur, wenn es wirklich einen offenen Eintrag gibt – sonst entsteht eine Aufforderung ohne Ziel. Der Kasten zählt in
  keiner orangen Zahl mit.
