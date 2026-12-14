"""Diagnose: Einstellungen, Stand des Abrufs und Zahlen – ohne Apps, Beträge, Bestellnummern oder Mailtexte."""

from __future__ import annotations

from typing import Any

from homeassistant.config_entries import ConfigEntry
from homeassistant.core import HomeAssistant

from .const import VERSION
from .lesen import leser_version


async def async_get_config_entry_diagnostics(hass: HomeAssistant, entry: ConfigEntry) -> dict[str, Any]:
    gp = entry.runtime_data
    e = gp.ergebnis or {}
    kz = e.get("kennzahlen") or {}
    abruf = gp.abruf()
    return {
        "version": VERSION, "leser": leser_version(), "optionen": dict(entry.options or {}),
        "abruf": {k: v for k, v in abruf.items() if k != "fehler"}, "fehler": bool(abruf.get("fehler")),
        "abos": {k: kz.get(k) for k in ("abos_aktiv", "abos_probe", "abos_gekuendigt", "abos_unklar", "abos_beendet")},
        "kaeufe": kz.get("kaeufe"),
        "ereignisse": _zaehlen(a.get("art") for a in (gp.daten.get("ereignisse") or {}).values()),
        "hinweise": [{"art": h["art"], "schwere": h["schwere"], "offen": h["offen"]} for h in e.get("hinweise") or []],
        "eigene_abos": len((gp.daten.get("anpassungen") or {}).get("abos") or {}),
    }


def _zaehlen(arten: Any) -> dict[str, int]:
    aus: dict[str, int] = {}
    for a in arten:
        aus[a] = aus.get(a, 0) + 1
    return aus
