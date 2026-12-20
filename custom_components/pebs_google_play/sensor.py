"""Sensoren: laufende Abos, Abokosten im Monat und Jahr, nächste Abbuchung, Probeabos, Ausgaben im Jahr, offene
Hinweise, letzter Abruf."""

from __future__ import annotations

import datetime as dt
from typing import Any

from homeassistant.components.sensor import SensorDeviceClass, SensorEntity, SensorStateClass
from homeassistant.config_entries import ConfigEntry
from homeassistant.const import MATCH_ALL, EntityCategory
from homeassistant.core import HomeAssistant, callback
from homeassistant.helpers.dispatcher import async_dispatcher_connect
from homeassistant.helpers.entity_platform import AddConfigEntryEntitiesCallback
from homeassistant.util import dt as dt_util

from .const import DOMAIN, SIGNAL_NEU
from .koordinator import GooglePlay

EURO = "€"


async def async_setup_entry(hass: HomeAssistant, entry: ConfigEntry, async_add_entities: AddConfigEntryEntitiesCallback
                            ) -> None:
    gp: GooglePlay = entry.runtime_data
    async_add_entities([
        AbosAktiv(gp), Betrag(gp, "abokosten_monat", "Abokosten im Monat", "mdi:cash-sync", "kosten_monat"),
        Betrag(gp, "abokosten_jahr", "Abokosten im Jahr", "mdi:cash-multiple", "kosten_jahr"),
        Betrag(gp, "ausgaben_jahr", "Ausgaben dieses Jahr", "mdi:google-play", "ausgaben_jahr"),
        NaechsteAbbuchung(gp), Probeabos(gp), Hinweise(gp), LetzterAbruf(gp),
    ])


class Basis(SensorEntity):
    _attr_has_entity_name = True
    _attr_should_poll = False
    _unrecorded_attributes = frozenset({MATCH_ALL})

    def __init__(self, gp: GooglePlay, key: str, name: str, icon: str) -> None:
        self.gp = gp
        self._attr_unique_id = f"{DOMAIN}_{key}"
        self.entity_id = f"sensor.pebs_google_play_{key}"
        self._attr_name = name
        self._attr_icon = icon
        self._attr_device_info = gp.geraet_info()

    async def async_added_to_hass(self) -> None:
        self.async_on_remove(async_dispatcher_connect(self.hass, SIGNAL_NEU, self._neu))

    @callback
    def _neu(self) -> None:
        self.async_write_ha_state()

    @property
    def erg(self) -> dict[str, Any]:
        return self.gp.ergebnis or {}

    @property
    def kz(self) -> dict[str, Any]:
        return self.erg.get("kennzahlen") or {}

    @property
    def available(self) -> bool:
        return self.gp.ergebnis is not None


class AbosAktiv(Basis):
    _attr_native_unit_of_measurement = "Abos"
    _attr_state_class = SensorStateClass.MEASUREMENT

    def __init__(self, gp: GooglePlay) -> None:
        super().__init__(gp, "abos_aktiv", "Laufende Abos", "mdi:autorenew")

    @property
    def native_value(self) -> int | None:
        return self.kz.get("abos_aktiv")

    @property
    def extra_state_attributes(self) -> dict[str, Any]:
        abos = [a for a in self.erg.get("abos") or [] if a["status"] in ("aktiv", "probe", "gekuendigt")]
        return {"probeabos": self.kz.get("abos_probe"), "gekuendigt_laufend": self.kz.get("abos_gekuendigt"),
                "abos": [{"name": a["name"], "status": a["status_text"], "preis": a["preis"], "zyklus": a["zyklus"],
                          "naechste": a["naechste"], "ende": a["ende"]} for a in abos[:40]]}


class Betrag(Basis):
    _attr_device_class = SensorDeviceClass.MONETARY
    _attr_native_unit_of_measurement = EURO
    _attr_suggested_display_precision = 2

    def __init__(self, gp: GooglePlay, key: str, name: str, icon: str, feld: str) -> None:
        super().__init__(gp, key, name, icon)
        self._feld = feld

    @property
    def native_value(self) -> float | None:
        return self.kz.get(self._feld)


class NaechsteAbbuchung(Basis):
    _attr_device_class = SensorDeviceClass.DATE

    def __init__(self, gp: GooglePlay) -> None:
        super().__init__(gp, "naechste_abbuchung", "Nächste Abbuchung", "mdi:calendar-clock")

    @property
    def native_value(self) -> dt.date | None:
        n = self.kz.get("naechste")
        return dt.date.fromisoformat(n["datum"]) if n else None

    @property
    def extra_state_attributes(self) -> dict[str, Any]:
        n = self.kz.get("naechste") or {}
        # Preisänderungen: bei der ersten Zahlung zum neuen Preis „preis_alt“, eine eigene Zeile („art“ preis)
        # ohne Betrag – sie ist keine Abbuchung
        return {"name": n.get("name"), "betrag": n.get("betrag"), "art": n.get("art"),
                "naechste": [{"datum": t["datum"], "name": t["name"], "betrag": t["betrag"], "art": t["art"],
                              **{k: t[k] for k in ("preis_alt", "preis_neu") if t.get(k) is not None}}
                             for t in (self.erg.get("termine") or [])[:10]]}


class Probeabos(Basis):
    _attr_native_unit_of_measurement = "Abos"

    def __init__(self, gp: GooglePlay) -> None:
        super().__init__(gp, "probeabos", "Probeabos", "mdi:timer-sand")

    @property
    def native_value(self) -> int | None:
        return self.kz.get("abos_probe")

    @property
    def extra_state_attributes(self) -> dict[str, Any]:
        p = self.kz.get("probe_ende") or {}
        return {"naechstes_ende": p.get("datum"), "name": p.get("name"), "preis_danach": p.get("betrag"),
                "danach_im_monat": self.kz.get("nach_probe_monat")}


class Hinweise(Basis):
    _attr_native_unit_of_measurement = "Hinweise"

    def __init__(self, gp: GooglePlay) -> None:
        super().__init__(gp, "hinweise", "Offene Hinweise", "mdi:alert-circle-outline")

    @property
    def native_value(self) -> int | None:
        return self.kz.get("hinweise_offen")

    @property
    def extra_state_attributes(self) -> dict[str, Any]:
        return {"wichtig": self.kz.get("hinweise_hoch"),
                "hinweise": [{"titel": h["titel"], "schwere": h["schwere"]} for h in self.erg.get("hinweise") or []
                             if h["offen"]][:15]}


class LetzterAbruf(Basis):
    _attr_device_class = SensorDeviceClass.TIMESTAMP
    _attr_entity_category = EntityCategory.DIAGNOSTIC

    def __init__(self, gp: GooglePlay) -> None:
        super().__init__(gp, "letzter_abruf", "Letzter Abruf", "mdi:email-sync-outline")

    @property
    def available(self) -> bool:
        return True

    @property
    def native_value(self) -> dt.datetime | None:
        zeit = self.gp.abruf().get("zeit")
        return dt_util.parse_datetime(zeit) if zeit else None

    @property
    def extra_state_attributes(self) -> dict[str, Any]:
        a = self.gp.abruf()
        return {k: a.get(k) for k in ("verfuegbar", "laeuft", "fehler", "gelesen", "belege", "ereignisse",
                                      "unbekannt", "neu_zuletzt", "intervall_h")}
