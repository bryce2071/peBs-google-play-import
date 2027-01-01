"""Abruf der Mails über den peBs Assistenten, Speicher, Auswertung und Eingaben."""

from __future__ import annotations

import asyncio
import copy
import datetime as dt
import logging
from typing import Any

from homeassistant.config_entries import ConfigEntry
from homeassistant.const import EVENT_HOMEASSISTANT_STOP
from homeassistant.core import Event, HomeAssistant
from homeassistant.helpers.device_registry import DeviceEntryType, DeviceInfo
from homeassistant.helpers.dispatcher import async_dispatcher_send
from homeassistant.helpers.event import async_track_time_change
from homeassistant.helpers.storage import Store
from homeassistant.util import dt as dt_util

from . import assistent as assi
from . import lernen as ln
from . import auswertung, hinweise, verbund
from .const import (
    ASSISTENT_DOMAIN,
    ASSISTENT_POSTFACH,
    CONF_AB,
    CONF_INTERVALL,
    DOMAIN,
    EREIGNIS_NEU,
    ERKENNUNG_VERSION,
    NAME,
    PAKET,
    REPO,
    RUNDEN,
    SIGNAL_NEU,
    SPEICHER_VERSION,
    STANDARD,
    START_S,
    SUCHEN,
    TEXT_LAENGE,
    UNBEKANNT_MAX,
    VERBUND_EREIGNIS,
    VERBUND_ZENTRALE,
    VERSION,
    WARTEN_S,
)
from .nach_start import async_call_later, async_track_time_interval
from .lesen import leser_version, mail_lesen

_LOGGER = logging.getLogger(__name__)

LEER: dict[str, Any] = {
    "belege": {},  # id → Beleg (google.py: Play und PayPal, mit Geld)
    "ereignisse": {},  # id → Ereignis (nachrichten.py; Probeabo-Anmeldungen aus google.play_lesen)
    "gelesen": {},  # uid → id oder "" (gelesene Mails, auch solche ohne Bedeutung)
    "unbekannt": {},  # uid → {datum, betreff}: Mails von Google Play zu Käufen, die nicht gelesen werden konnten
    "leser": "",  # Version des Lesens – ändert sie sich, wird alles neu gelesen
    "erkennung": 0,  # ERKENNUNG_VERSION – ändert sie sich, werden die bisher unbekannten Mails noch einmal gelesen
    "abruf": {},  # zeit, fehler, grund, neu_zuletzt, gelesen_zuletzt
    "anpassungen": {"abos": {}},  # id → {status, notiz}
    "antworten": {},  # Hinweis-Kennung → {antwort, bis, zeit}
    "lernen": {"wissen": [], "eigene": {}},  # was aus deinen Antworten gelernt wurde (lernen.py)
}


def _leer() -> dict[str, Any]:
    return copy.deepcopy(LEER)


class GooglePlay:
    def __init__(self, hass: HomeAssistant, entry: ConfigEntry) -> None:
        self.hass = hass
        self.entry = entry
        self.speicher: Store[dict[str, Any]] = Store(hass, SPEICHER_VERSION, f"{DOMAIN}.daten")
        self.daten: dict[str, Any] = _leer()
        self.ergebnis: dict[str, Any] | None = None
        self._task: asyncio.Task[dict[str, Any]] | None = None
        self._sperre = asyncio.Lock()
        self._abmelden: list[Any] = []
        self.lernen = ln.Lernen(hass, DOMAIN, NAME, lambda: self.daten, lambda hid, wert: self.async_antwort(hid, wert),
                                lambda: self._speichern_spaeter(), stufen={"schwere": {"mittel": "info"}})

    # ------------------------------------------------------------------ Grundlagen

    @property
    def opt(self) -> dict[str, Any]:
        return {**STANDARD, **(self.entry.options or {})}

    def geraet_info(self) -> DeviceInfo:
        return DeviceInfo(identifiers={(DOMAIN, self.entry.entry_id)}, name=NAME, manufacturer="peBs",
                          model="Käufe und Abos aus Google Play", sw_version=VERSION,
                          entry_type=DeviceEntryType.SERVICE, configuration_url=REPO)

    def heute(self) -> str:
        return dt_util.now().date().isoformat()

    def _jetzt(self) -> str:
        return dt_util.now().isoformat(timespec="seconds")

    async def async_laden(self) -> None:
        gespeichert = await self.speicher.async_load() or {}
        daten = _leer()
        for k, v in gespeichert.items():
            if k in daten and isinstance(v, type(daten[k])):
                daten[k] = v
        daten["anpassungen"].setdefault("abos", {})
        hinweise.umstellen(daten["antworten"])  # Antworten bis 1.5 → Zustände von „Zu tun“ (ab 1.6.0)
        self.daten = daten

    def _speichern_spaeter(self) -> None:
        self.speicher.async_delay_save(lambda: self.daten, 10)

    async def async_start(self) -> None:
        self._abmelden.append(self.lernen.start())
        self.entry.async_create_background_task(self.hass, self.async_berechnen("Start"), f"{DOMAIN}_start")
        self._abmelden.append(async_call_later(self.hass, START_S, self._zeitplan))
        stunden = max(1, int(self.opt.get(CONF_INTERVALL) or 3))
        self._abmelden.append(async_track_time_interval(self.hass, self._zeitplan, dt.timedelta(hours=stunden)))
        # Tage bis zum Ende eines Probeabos usw. ändern sich jeden Tag
        self._abmelden.append(async_track_time_change(self.hass, self._neuer_tag, hour=0, minute=7, second=0))
        # Beim Beenden von Home Assistant den Abruf abbrechen – das Gelesene ist nach jeder Runde gespeichert
        self._abmelden.append(self.hass.bus.async_listen(EVENT_HOMEASSISTANT_STOP, self._beim_beenden))

    async def async_stop(self) -> None:
        for ab in self._abmelden:
            ab()
        self._abmelden.clear()
        if self._task and not self._task.done():
            self._task.cancel()
        await self.speicher.async_save(self.daten)

    async def _neuer_tag(self, _jetzt: Any = None) -> None:
        await self.async_berechnen("Neuer Tag")

    async def _beim_beenden(self, _ereignis: Event | None = None) -> None:
        if self._task and not self._task.done():
            self._task.cancel()
        self._speichern_spaeter()

    # ------------------------------------------------------------------ Abruf über den peBs Assistenten

    def verfuegbar(self) -> bool:
        return self.hass.services.has_service(ASSISTENT_DOMAIN, ASSISTENT_POSTFACH)

    def abruf(self) -> dict[str, Any]:
        """Stand des Abrufs (ohne Inhalte) – für Karte, Sensor und Diagnose."""
        a = self.daten.get("abruf") or {}
        return {"verfuegbar": self.verfuegbar(), "laeuft": bool(self._task and not self._task.done()),
                "zeit": a.get("zeit"), "fehler": a.get("fehler"), "grund": a.get("grund"),
                "gelesen": len(self.daten.get("gelesen") or {}), "belege": len(self.daten.get("belege") or {}),
                "ereignisse": len(self.daten.get("ereignisse") or {}),
                "unbekannt": len(self.daten.get("unbekannt") or {}), "neu_zuletzt": a.get("neu_zuletzt") or 0,
                "intervall_h": int(self.opt.get(CONF_INTERVALL) or 3), "ab": self.opt.get(CONF_AB)}

    async def _zeitplan(self, _jetzt: Any = None) -> None:
        # nicht auf das Ende warten: ein langer erster Abruf soll nichts aufhalten (auch nicht das Beenden)
        if self.verfuegbar() and not self.hass.is_stopping:
            await self.async_holen("Zeitplan")

    async def async_holen(self, grund: str, neu: bool = False, warten: bool = False,
                          zeitlimit: float | None = WARTEN_S) -> dict[str, Any]:
        """Neue Mails holen; läuft schon ein Abruf, wird auf ihn gewartet bzw. sein Stand gemeldet. Ohne ``warten``
        (oder nach ``zeitlimit`` Sekunden) läuft der Abruf im Hintergrund weiter – die Karte zeigt den Stand."""
        if not self.verfuegbar():
            return {"ok": False, "fehler": "Der peBs Assistent mit E-Mail-Postfach ist nicht eingerichtet – über ihn "
                                           "kommen die Mails.", **self.abruf()}
        if self.hass.is_stopping:
            return {"ok": False, "fehler": "Home Assistant wird gerade beendet.", **self.abruf()}
        if not self._task or self._task.done():
            self._task = self.entry.async_create_background_task(self.hass, self._lauf(grund, neu), f"{DOMAIN}_abruf")
            async_dispatcher_send(self.hass, SIGNAL_NEU)
        if not warten:
            return {"ok": True, **self.abruf()}
        try:
            erg = await asyncio.wait_for(asyncio.shield(self._task), zeitlimit)
        except TimeoutError:
            return {"ok": True, "im_hintergrund": True, **self.abruf()}
        return {**erg, **self.abruf()}

    async def _lauf(self, grund: str, neu: bool) -> dict[str, Any]:
        d = self.daten
        if neu or d.get("leser") != leser_version():
            d.update({"belege": {}, "ereignisse": {}, "gelesen": {}, "unbekannt": {}, "leser": leser_version()})
        if d.get("erkennung") != ERKENNUNG_VERSION:
            # Erkennung erweitert: nur die Mails noch einmal lesen, die bisher nichts ergaben (unbekannt oder ohne
            # Bedeutung) – nicht alle
            d["gelesen"] = {uid: i for uid, i in d["gelesen"].items() if i}
            d.update({"unbekannt": {}, "erkennung": ERKENNUNG_VERSION})
        neue_belege, neue, gelesen, fehler = 0, 0, 0, None
        try:
            for quelle, such in SUCHEN.items():
                for _runde in range(RUNDEN):
                    if self.hass.is_stopping:
                        break
                    antwort = await self.hass.services.async_call(
                        ASSISTENT_DOMAIN, ASSISTENT_POSTFACH,
                        {"suche": such["suche"], "absender": such["absender"], "ab": self.opt.get(CONF_AB),
                         "bekannte": list(d["gelesen"])[-5000:], "max": PAKET, "text_len": TEXT_LAENGE,
                         "textart": "einfach"}, blocking=True, return_response=True)
                    if not isinstance(antwort, dict) or not antwort.get("ok"):
                        fehler = str((antwort or {}).get("fehler") or "Postfach nicht lesbar")[:200]
                        break
                    mails = [m for m in antwort.get("mails") or [] if isinstance(m, dict) and m.get("uid")]
                    gelesen_jetzt = await self.hass.async_add_executor_job(
                        lambda q=quelle, ms=mails: [(m, *mail_lesen(q, m)) for m in ms])
                    for mail, art, ding in gelesen_jetzt:
                        uid = str(mail["uid"])
                        if art == "beleg" and ding:
                            d["belege"][ding["id"]] = ding
                            d["gelesen"][uid] = ding["id"]
                            neue_belege += 1
                            neue += 1
                        elif art == "ereignis" and ding:
                            d["ereignisse"][ding["id"]] = ding
                            d["gelesen"][uid] = ding["id"]
                            neue += 1
                        else:
                            d["gelesen"][uid] = ""
                            if art is None and quelle == "play":
                                d["unbekannt"][uid] = {"datum": str(mail.get("datum") or "")[:10],
                                                       "betreff": " ".join(str(mail.get("betreff") or "").split())
                                                       [:140]}
                    gelesen += len(mails)
                    self._speichern_spaeter()  # Fortschritt sichern – ein Neustart fängt nicht von vorn an
                    if len(mails) < PAKET:
                        break
                if fehler or self.hass.is_stopping:
                    break
        except asyncio.CancelledError:
            self._speichern_spaeter()
            raise
        except Exception as err:  # noqa: BLE001 – ohne Postfach geht es mit den gespeicherten Mails weiter
            _LOGGER.warning("Google-Play-Mails nicht abrufbar: %s", err)
            fehler = f"Postfach nicht erreichbar ({str(err)[:150]})"
        if len(d["unbekannt"]) > UNBEKANNT_MAX:
            d["unbekannt"] = dict(sorted(d["unbekannt"].items(), key=lambda x: x[1]["datum"])[-UNBEKANNT_MAX:])
        d["abruf"] = {"zeit": self._jetzt(), "fehler": fehler, "grund": grund, "neu_zuletzt": neue,
                      "gelesen_zuletzt": gelesen}
        self._speichern_spaeter()
        _LOGGER.debug("Google Play: %s Mails gelesen, %s neue Belege und Ereignisse", gelesen, neue)
        if neue or neu:
            await self.async_berechnen("Neue Mails")
        else:
            async_dispatcher_send(self.hass, SIGNAL_NEU)
        if neue_belege or neu:
            self.hass.bus.async_fire(EREIGNIS_NEU, {"neu": neue_belege, "belege": len(d["belege"])})
        return {"ok": not fehler, "fehler": fehler, "gelesen_jetzt": gelesen, "neu": neue}

    # ------------------------------------------------------------------ Auswertung

    async def async_berechnen(self, grund: str = "") -> dict[str, Any] | None:
        async with self._sperre:
            d = self.daten
            try:
                self.ergebnis = await self.hass.async_add_executor_job(
                    auswertung.berechnen, list(d["belege"].values()), list(d["ereignisse"].values()), self.heute(),
                    copy.deepcopy(d["anpassungen"]), copy.deepcopy(d["antworten"]))
            except Exception:  # noqa: BLE001 – ein Fehler in der Auswertung soll die Integration nicht stoppen
                _LOGGER.exception("Auswertung von peBs Google Play fehlgeschlagen (%s)", grund)
                return None
            self.lernen.anwenden((self.ergebnis or {}).get("hinweise") or [])
        async_dispatcher_send(self.hass, SIGNAL_NEU)
        self.hass.bus.async_fire(VERBUND_EREIGNIS, {"herkunft": DOMAIN})  # ab 1.4.0: Zentrale holt neu
        return self.ergebnis

    def kaeufe_fuer_andere(self, ab: str | None = None) -> dict[str, Any]:
        """Belege (Play und PayPal, wie gelesen) für andere peBs-Integrationen – z. B. peBs Kontoauszüge. Nur mit
        Play-Guthaben bezahlte Käufe (keine Abbuchung) bleiben hier."""
        belege = [b for b in self.daten["belege"].values() if (not ab or b.get("datum", "") >= ab)
                  and (b.get("betrag") or 0) > 0]
        return {"ok": True, "leser": leser_version(), "stand": (self.daten.get("abruf") or {}).get("zeit"),
                "anzahl": len(belege), "belege": belege}

    # ------------------------------------------------------------------ Eingaben

    def assistent_offen(self, mit_verworfen: bool = False) -> dict[str, Any]:
        """Für „Zu entscheiden“ im peBs Assistenten (ab 1.10.0): die Hinweise als Gruppe."""
        return {"ok": True, "name": NAME, "gruppen": self.lernen.gruppen(
            assi.gruppen(self.ergebnis, dt_util.now().date().isoformat(), mit_verworfen),
            (self.ergebnis or {}).get("hinweise"))}

    async def async_assistent_entscheiden(self, gruppe: str, eid: str, aktion: str,
                                          werte: dict[str, Any] | None) -> dict[str, Any]:
        """Antwort aus „Zu entscheiden“ (ab 1.10.0) – derselbe Weg wie die Karte (``async_antwort``)."""
        if gruppe == ln.GRUPPE:  # „Was bedeutet deine Antwort …?“ (lernen.py)
            return await self.lernen.entscheiden(eid, aktion)
        if gruppe != assi.GRUPPE_HINWEISE:
            return {"ok": False, "fehler": f"Unbekannter Bereich „{gruppe}“."}
        if not any(h.get("id") == eid for h in (self.ergebnis or {}).get("hinweise") or []):
            return {"ok": False, "fehler": "Diesen Hinweis gibt es nicht mehr."}
        try:
            a = assi.hinweis_antwort(aktion, werte)
        except ValueError as err:
            return {"ok": False, "fehler": str(err)}
        r = await self.async_antwort(eid, a["antwort"], spaeter=a["spaeter"])
        if not r.get("ok", True):
            return {"ok": False, "fehler": r.get("fehler") or "Nicht gespeichert."}
        return {"ok": True, "text": r.get("text") or "Gespeichert."}

    @ln.lernend
    async def async_antwort(self, hinweis_id: str, antwort: str, verbund_von: dict[str, Any] | None = None,
                            spaeter: str | None = None) -> dict[str, Any]:
        """Antwort auf einen Hinweis (ab 1.6.0 mit den Zuständen von „Zu tun“ im peBs Assistenten, ``hinweise``):
        offen, zu_pruefen, zu_klaeren, wartet, spaeter (mit Tag, ohne 7 Tage), erledigt, hat_sich_erledigt, abgelehnt,
        ignoriert; „ignorieren“ und „wieder“ gelten weiter. Antwort {ok, status, spaeter, text, vorher} – vorher für
        „Rückgängig“ in der Karte."""
        heute = dt_util.now().date().isoformat()
        alt = hinweise.neu_lesen(self.daten["antworten"].get(hinweis_id))
        vor = hinweise.stand(alt, heute)
        vorher = verbund.status({"antwort": alt}, heute)
        try:
            neu = hinweise.antwort_neu(antwort, spaeter, heute, self._jetzt(), "verbund" if verbund_von else "hand")
        except ValueError as err:
            return {"ok": False, "fehler": str(err)}
        if neu is None:
            self.daten["antworten"].pop(hinweis_id, None)
        else:
            if alt.get("notiz"):
                neu["notiz"] = alt["notiz"]
            if verbund_von:  # aus der Zentrale (ab 1.4.0): wer es wo erledigt hat
                neu["verbund"] = verbund_von
            self.daten["antworten"][hinweis_id] = neu
        self._speichern_spaeter()
        await self.async_berechnen("Antwort")
        nachher = verbund.status({"antwort": self.daten["antworten"].get(hinweis_id)}, heute)
        if not verbund_von and nachher != vorher:
            self.hass.async_create_task(self._verbund_melden(hinweis_id, nachher))
        st = hinweise.stand(self.daten["antworten"].get(hinweis_id), heute)
        return {"ok": True, "status": st["status"], "spaeter": st.get("spaeter", ""), "text": hinweise.text(st),
                "vorher": {"status": vor["status"], "spaeter": vor.get("spaeter", "")}}

    async def async_eintrag_erledigt(self, ziel: str, auftrag: str = "", grund: str = "", antwort: str = "",
                                     rueckgaengig: bool = False, ziele: list[str] | None = None) -> dict[str, Any]:
        """Für den peBs Assistenten (Dienst ``eintrag_erledigt``, ab 1.7.0): Claude hakt einen Hinweis ab, weil du
        in der Rückfrage („Claude fragen“) gesagt hast, dass er für dich erledigt ist – Zustand „erledigt“ mit von
        „claude“, auftrag und der Notiz „Von Claude abgehakt – deine Antwort: …“; die Antwort davor steht in
        ``frueher``. rueckgaengig: die damals abgehakten (ziele) wieder so stellen wie davor – nur, solange sie noch so
        stehen, wie Claude sie abgehakt hat. Antwort {ok, text, ziele}."""
        if not str(ziel or "").startswith("hinweis:"):
            return {"ok": False, "ziele": [],
                    "text": f"Diesen Eintrag gibt es in {verbund.QUELLE_NAME} nicht zum Abhaken."}
        hid = ziel.split(":", 1)[1]
        antworten = self.daten["antworten"]
        h = next((x for x in (self.ergebnis or {}).get("hinweise") or [] if x.get("id") == hid), None)
        titel = (h or {}).get("titel") or "Hinweis"
        if rueckgaengig:
            ids = [z.split(":", 1)[1] for z in (ziele or [ziel]) if str(z).startswith("hinweis:")]
            offen = [i for i in dict.fromkeys(ids) if (antworten.get(i) or {}).get("von") == "claude"
                     and antworten[i].get("status") == "erledigt"
                     and (not auftrag or antworten[i].get("auftrag") == auftrag)]
            if not offen:
                return {"ok": False, "ziele": [],
                        "text": f"„{titel}“ wurde inzwischen von Hand geändert – nichts zurückgenommen."}
            for i in offen:
                frueher = antworten[i].get("frueher")
                await self._antwort_ersetzen(i, dict(frueher) if frueher else None)
            return {"ok": True, "ziele": [f"hinweis:{i}" for i in offen],
                    "text": f"Hinweis „{titel}“ steht wieder so wie davor."}
        if h is None:
            return {"ok": False, "ziele": [], "text": "Den Hinweis gibt es nicht mehr."}
        alt = hinweise.neu_lesen(antworten.get(hid))
        st = hinweise.stand(alt, self.heute())
        if st["zu"]:
            return {"ok": True, "ziele": [],
                    "text": f"Hinweis „{titel}“ war schon „{hinweise.STATUS_TEXT.get(st['status'], st['status'])}“."}
        notiz = f"Von Claude abgehakt – deine Antwort: {grund}" if grund else "Von Claude abgehakt"
        if alt.get("notiz"):
            notiz = f"{alt['notiz']}\n{notiz}"
        neu: dict[str, Any] = {"status": "erledigt", "zeit": self._jetzt(), "von": "claude", "auftrag": auftrag[:40],
                               "notiz": notiz[:600]}
        if alt:
            neu["frueher"] = {k: v for k, v in alt.items() if k != "frueher"}
        await self._antwort_ersetzen(hid, neu)
        return {"ok": True, "ziele": [ziel], "text": f"Hinweis „{titel}“ als erledigt markiert."}

    async def _antwort_ersetzen(self, hid: str, neu: dict[str, Any] | None) -> None:
        """Antwort eines Hinweises ersetzen (None = wieder offen), neu rechnen und – wie ``async_antwort`` – den
        geänderten Stand an die Zentrale melden (ab 1.7.0, für ``async_eintrag_erledigt``)."""
        heute = self.heute()
        vorher = verbund.status({"antwort": self.daten["antworten"].get(hid)}, heute)
        if neu is None:
            self.daten["antworten"].pop(hid, None)
        else:
            self.daten["antworten"][hid] = neu
        self._speichern_spaeter()
        await self.async_berechnen("Antwort von Claude")
        nachher = verbund.status({"antwort": self.daten["antworten"].get(hid)}, heute)
        if nachher != vorher:
            self.hass.async_create_task(self._verbund_melden(hid, nachher))

    # ------------------------------------------------------------------ peBs-Verbund (ab 1.4.0)

    def verbund_eintraege(self) -> dict[str, Any]:
        return {"ok": True, "name": verbund.QUELLE_NAME, "karte": verbund.KARTE,
                "eintraege": verbund.eintraege(self.ergebnis or {}, self.daten.get("antworten") or {})}

    def verbund_suchen(self, bezuege: list[str]) -> dict[str, Any]:
        return {"ok": True, "name": verbund.QUELLE_NAME, "karte": verbund.KARTE,
                "treffer": verbund.suchen(self.ergebnis or {}, bezuege)}

    async def async_verbund_status(self, hid: str, status: str, von: str, von_name: str | None) -> dict[str, Any]:
        """Stand aus der Zentrale: in einer anderen Integration erledigt, ignoriert oder wieder geöffnet."""
        if not any(h.get("id") == hid for h in (self.ergebnis or {}).get("hinweise") or []):
            return {"ok": False, "fehler": "Hinweis nicht gefunden"}
        a = self.daten["antworten"].get(hid) or {}
        if verbund.status({"antwort": a}) == status or status == "spaeter":
            return {"ok": True, "unveraendert": True}
        if status == "offen":
            if not a.get("verbund"):  # nur zurücknehmen, was die Zentrale gesetzt hat
                return {"ok": True, "unveraendert": True}
            await self.async_antwort(hid, "offen", verbund_von={"von": von})
            return {"ok": True}
        await self.async_antwort(hid, "erledigt" if status == "erledigt" else "ignoriert", verbund_von={
            "von": von, "von_name": von_name or von, "status": status, "zeit": self._jetzt()})
        return {"ok": True}

    async def _verbund_melden(self, hid: str, status: str) -> None:
        """Eigene Antwort an die Zentrale (peBs Assistent ab 1.69.0) – dort gilt sie für dieselbe Sache überall."""
        if not self.hass.services.has_service(VERBUND_ZENTRALE, "verbund_status"):
            return
        e = next((x for x in verbund.eintraege(self.ergebnis or {}, self.daten.get("antworten") or {})
                  if x["id"] == hid), None)
        if not e:
            return
        try:
            await self.hass.services.async_call(VERBUND_ZENTRALE, "verbund_status", {
                "herkunft": DOMAIN, "id": hid, "status": status, "titel": e["titel"], "schluessel": e["schluessel"],
                "bezuege": e["bezuege"]}, blocking=True)
        except Exception as err:  # noqa: BLE001 – die Zentrale ist Zusatz
            _LOGGER.debug("Zentrale nicht erreicht: %s", err)

    async def async_abo(self, abo_id: str, status: str | None, notiz: str | None,
                        zuruecksetzen: bool = False) -> dict[str, Any]:
        abos = self.daten["anpassungen"].setdefault("abos", {})
        if zuruecksetzen:
            abos.pop(abo_id, None)
        else:
            e = abos.setdefault(abo_id, {})
            if status is not None:
                if status:
                    e["status"] = status
                else:
                    e.pop("status", None)
            if notiz is not None:
                if notiz.strip():
                    e["notiz"] = notiz.strip()[:300]
                else:
                    e.pop("notiz", None)
            if not e:
                abos.pop(abo_id, None)
        self._speichern_spaeter()
        await self.async_berechnen("Abo geändert")
        return {"ok": True, "abo": abos.get(abo_id) or {}}
