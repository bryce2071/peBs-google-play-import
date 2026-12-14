"""Knöpfe: neue Mails jetzt holen; alle Mails neu lesen."""

from __future__ import annotations

from homeassistant.components.button import ButtonEntity
from homeassistant.config_entries import ConfigEntry
from homeassistant.const import EntityCategory
from homeassistant.core import HomeAssistant
from homeassistant.helpers.entity_platform import AddConfigEntryEntitiesCallback

from .const import DOMAIN
from .koordinator import GooglePlay


async def async_setup_entry(hass: HomeAssistant, entry: ConfigEntry, async_add_entities: AddConfigEntryEntitiesCallback
                            ) -> None:
    async_add_entities([Holen(entry.runtime_data), NeuLesen(entry.runtime_data)])


class Holen(ButtonEntity):
    _attr_has_entity_name = True
    _attr_name = "Jetzt abrufen"
    _attr_icon = "mdi:email-sync-outline"

    def __init__(self, gp: GooglePlay) -> None:
        self.gp = gp
        self._attr_unique_id = f"{DOMAIN}_abrufen"
        self.entity_id = "button.pebs_google_play_abrufen"
        self._attr_device_info = gp.geraet_info()

    async def async_press(self) -> None:
        await self.gp.async_holen("Knopf")


class NeuLesen(ButtonEntity):
    _attr_has_entity_name = True
    _attr_name = "Alle Mails neu lesen"
    _attr_icon = "mdi:email-multiple-outline"
    _attr_entity_category = EntityCategory.CONFIG

    def __init__(self, gp: GooglePlay) -> None:
        self.gp = gp
        self._attr_unique_id = f"{DOMAIN}_neu_lesen"
        self.entity_id = "button.pebs_google_play_neu_lesen"
        self._attr_device_info = gp.geraet_info()

    async def async_press(self) -> None:
        await self.gp.async_holen("Neu lesen", neu=True)
