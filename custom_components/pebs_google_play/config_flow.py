"""Einrichtung und Optionen: wie oft die Mails geholt werden und ab welchem Datum."""

from __future__ import annotations

import datetime as dt
from typing import Any

import voluptuous as vol
from homeassistant.config_entries import ConfigEntry, ConfigFlow, ConfigFlowResult, OptionsFlow
from homeassistant.core import callback
from homeassistant.helpers import selector

from .const import CONF_AB, CONF_INTERVALL, DOMAIN, NAME, STANDARD


def _schema(werte: dict[str, Any]) -> vol.Schema:
    return vol.Schema({
        vol.Optional(CONF_INTERVALL, default=werte.get(CONF_INTERVALL, 3)): selector.NumberSelector(
            selector.NumberSelectorConfig(min=1, max=48, step=1, mode=selector.NumberSelectorMode.BOX,
                                          unit_of_measurement="h")),
        vol.Optional(CONF_AB, default=werte.get(CONF_AB, "2012-01-01")): selector.DateSelector(),
    })


def _bereinigen(eingabe: dict[str, Any]) -> dict[str, Any]:
    ab = str(eingabe.get(CONF_AB) or STANDARD[CONF_AB])[:10]
    try:
        dt.date.fromisoformat(ab)
    except ValueError:
        ab = STANDARD[CONF_AB]
    return {CONF_INTERVALL: max(1, min(48, int(eingabe.get(CONF_INTERVALL) or 3))), CONF_AB: ab}


class GooglePlayConfigFlow(ConfigFlow, domain=DOMAIN):
    VERSION = 1

    async def async_step_user(self, user_input: dict[str, Any] | None = None) -> ConfigFlowResult:
        if self._async_current_entries():
            return self.async_abort(reason="single_instance_allowed")
        if user_input is not None:
            return self.async_create_entry(title=NAME, data={}, options=_bereinigen(user_input))
        return self.async_show_form(step_id="user", data_schema=_schema(STANDARD))

    @staticmethod
    @callback
    def async_get_options_flow(config_entry: ConfigEntry) -> OptionsFlow:
        return GooglePlayOptionsFlow()


class GooglePlayOptionsFlow(OptionsFlow):
    async def async_step_init(self, user_input: dict[str, Any] | None = None) -> ConfigFlowResult:
        if user_input is not None:
            return self.async_create_entry(data=_bereinigen(user_input))
        werte = {**STANDARD, **(self.config_entry.options or {})}
        return self.async_show_form(step_id="init", data_schema=_schema(werte))
