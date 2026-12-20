"""Kalender „Google Play“: erwartete Abbuchungen der Abos, Ende von Probeabos und gekündigten Abos,
Preisänderungen (bei der ersten Abbuchung zum neuen Preis, sonst als eigener Termin ohne Betrag)."""

from __future__ import annotations

import datetime as dt

from homeassistant.components.calendar import CalendarEntity, CalendarEvent
from homeassistant.config_entries import ConfigEntry
from homeassistant.core import HomeAssistant, callback
from homeassistant.helpers.dispatcher import async_dispatcher_connect
from homeassistant.helpers.entity_platform import AddConfigEntryEntitiesCallback

from .const import DOMAIN, SIGNAL_NEU
from .koordinator import GooglePlay

ART_TEXT = {"zahlung": "Abbuchung", "probe_ende": "Probeabo endet – danach kostenpflichtig",
            "ende": "Abo endet (gekündigt)", "preis": "Neuer Preis ab diesem Tag – keine Abbuchung"}


async def async_setup_entry(hass: HomeAssistant, entry: ConfigEntry, async_add_entities: AddConfigEntryEntitiesCallback
                            ) -> None:
    async_add_entities([Termine(entry.runtime_data)])


class Termine(CalendarEntity):
    _attr_has_entity_name = True
    _attr_name = "Abos"
    _attr_icon = "mdi:calendar-sync"

    def __init__(self, gp: GooglePlay) -> None:
        self.gp = gp
        self._attr_unique_id = f"{DOMAIN}_abos"
        self.entity_id = "calendar.pebs_google_play_abos"
        self._attr_device_info = gp.geraet_info()
        self._basis: object = None
        self._liste: list[CalendarEvent] = []

    async def async_added_to_hass(self) -> None:
        self.async_on_remove(async_dispatcher_connect(self.hass, SIGNAL_NEU, self._neu))

    @callback
    def _neu(self) -> None:
        self.async_write_ha_state()

    def _termine(self) -> list[CalendarEvent]:
        erg = self.gp.ergebnis
        if erg is self._basis:
            return self._liste
        aus = []
        for t in (erg or {}).get("termine") or []:
            tag = dt.date.fromisoformat(t["datum"])
            aus.append(CalendarEvent(start=tag, end=tag + dt.timedelta(days=1), summary=t["titel"],
                                     description=f"{ART_TEXT.get(t['art'], '')} · peBs Google Play",
                                     uid=f"{t['abo']}:{t['art']}:{t['datum']}"))
        self._basis, self._liste = erg, aus
        return aus

    @property
    def event(self) -> CalendarEvent | None:
        heute = dt.date.fromisoformat(self.gp.heute())
        return next((t for t in self._termine() if t.end > heute), None)

    async def async_get_events(self, hass: HomeAssistant, start_date: dt.datetime, end_date: dt.datetime
                               ) -> list[CalendarEvent]:
        von, bis = start_date.date(), end_date.date()
        return [t for t in self._termine() if t.end > von and t.start <= bis]
