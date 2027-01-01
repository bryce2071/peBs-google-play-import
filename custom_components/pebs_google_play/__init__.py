"""peBs Google Play – alle Käufe und Abos aus Google Play, automatisch aus dem Postfach.

Über den peBs Assistenten (``pebs_assistent.postfach_lesen``) liest die Integration alle Mails von Google Play und die
PayPal-Belege zu Zahlungen an Google – nur lesend. Daraus entstehen alle Käufe (mit Bestellnummer, App, Entwickler,
Zahlungsart, Käufer in der Familie) und alle Abos mit Status (Probeabo, läuft, gekündigt, beendet), Preis, nächster
Zahlung und Kosten im Monat und Jahr, dazu Hinweise (Probeabo endet, Jahresabo verlängert sich, Preisänderung) und ein
Kalender. Die Karte ``custom:pebs-google-play-karte`` wird automatisch auf allen Dashboards geladen.
"""

from __future__ import annotations

from pathlib import Path
from typing import Any

import voluptuous as vol
from homeassistant.components import frontend
from homeassistant.components.http import StaticPathConfig
from homeassistant.config_entries import ConfigEntry, ConfigEntryState
from homeassistant.const import Platform
from homeassistant.core import HomeAssistant, ServiceCall, ServiceResponse, SupportsResponse
from homeassistant.exceptions import ServiceValidationError
from homeassistant.helpers import config_validation as cv
from homeassistant.helpers.typing import ConfigType

from .auswertung import ANTWORTEN
from .const import (
    ABO_STATUS,
    DIENST_ABO,
    DIENST_AKTUALISIEREN,
    DIENST_ANTWORT,
    DIENST_DATEN,
    DIENST_ASSISTENT_ENTSCHEIDEN,
    DIENST_ASSISTENT_OFFEN,
    DIENST_EINTRAG_ERLEDIGT,
    DIENST_KAEUFE,
    DIENST_VERBUND_EINTRAEGE,
    DIENST_VERBUND_STATUS,
    DIENST_VERBUND_SUCHEN,
    VERBUND_STATUS,
    DOMAIN,
    KARTE_URL,
    STATIC_URL,
    TEILE,
)
from .koordinator import GooglePlay

PLATFORMS = [Platform.SENSOR, Platform.BUTTON, Platform.CALENDAR]
CONFIG_SCHEMA = cv.config_entry_only_config_schema(DOMAIN)

type GooglePlayConfigEntry = ConfigEntry[GooglePlay]

SCHEMA_AKTUALISIEREN = vol.Schema({vol.Optional("neu", default=False): cv.boolean,
                                   vol.Optional("warten", default=False): cv.boolean})
SCHEMA_DATEN = vol.Schema({vol.Optional("teile"): vol.All(cv.ensure_list, [vol.In(TEILE)])})
SCHEMA_KAEUFE = vol.Schema({vol.Optional("ab"): vol.Any(None, cv.date)})
SCHEMA_ANTWORT = vol.Schema({vol.Required("hinweis_id"): cv.string, vol.Required("antwort"): vol.Any(vol.In(ANTWORTEN), vol.Match(r"^eigen:\S.{0,79}$")),
                             vol.Optional("spaeter"): cv.string})
SCHEMA_VERBUND_STATUS = vol.Schema({
    vol.Required("id"): cv.string, vol.Required("status"): vol.In(VERBUND_STATUS),
    vol.Optional("von", default=""): cv.string, vol.Optional("von_name"): cv.string, vol.Optional("notiz"): cv.string,
})
SCHEMA_VERBUND_SUCHEN = vol.Schema({vol.Required("bezuege"): vol.All(cv.ensure_list, [cv.string], vol.Length(max=300))})
SCHEMA_ABO = vol.Schema({
    vol.Required("id"): cv.string, vol.Optional("status"): vol.Any(None, "", vol.In(ABO_STATUS)),
    vol.Optional("notiz"): vol.Any(None, cv.string), vol.Optional("zuruecksetzen", default=False): cv.boolean,
})


# ab 1.7.0: Claude hakt einen Hinweis ab – ruft der peBs Assistent auf (Aufbau wie in peBs Kontoauszüge)
SCHEMA_EINTRAG_ERLEDIGT = vol.Schema({
    vol.Required("ziel"): vol.All(cv.string, vol.Length(min=1, max=160)),
    vol.Optional("auftrag", default=""): vol.All(cv.string, vol.Length(max=40)),
    vol.Optional("grund", default=""): vol.All(cv.string, vol.Length(max=500)),
    vol.Optional("antwort", default=""): vol.All(cv.string, vol.Length(max=1000)),
    vol.Optional("rueckgaengig", default=False): cv.boolean,
    vol.Optional("ziele", default=list): vol.All(cv.ensure_list, vol.Length(max=20),
                                                 [vol.All(cv.string, vol.Length(max=160))]),
}, extra=vol.REMOVE_EXTRA)


def _gp(hass: HomeAssistant) -> GooglePlay:
    for eintrag in hass.config_entries.async_entries(DOMAIN):
        if eintrag.state is ConfigEntryState.LOADED:
            return eintrag.runtime_data
    raise ServiceValidationError("peBs Google Play ist nicht eingerichtet oder noch nicht geladen.")


async def async_setup(hass: HomeAssistant, config: ConfigType) -> bool:
    """Dienste einmalig anmelden (sie greifen auf den geladenen Eintrag zu)."""

    async def _aktualisieren(call: ServiceCall) -> ServiceResponse:
        return await _gp(hass).async_holen("Dienst", neu=call.data["neu"], warten=call.data["warten"])

    async def _daten(call: ServiceCall) -> ServiceResponse:
        gp = _gp(hass)
        erg = gp.ergebnis or {}
        teile = call.data.get("teile") or TEILE

        def teil(t: str) -> Any:
            if t == "abruf":  # live
                return gp.abruf()
            if t == "unbekannt":
                return sorted(gp.daten.get("unbekannt", {}).values(), key=lambda x: x["datum"], reverse=True)[:100]
            return erg.get(t)

        return {t: teil(t) for t in teile}

    async def _kaeufe(call: ServiceCall) -> ServiceResponse:
        ab = call.data.get("ab")
        return _gp(hass).kaeufe_fuer_andere(ab.isoformat() if ab else None)

    async def _assistent_offen(call: ServiceCall) -> ServiceResponse:
        return _gp(hass).assistent_offen(bool(call.data.get("mit_verworfen")))

    async def _assistent_entscheiden(call: ServiceCall) -> ServiceResponse:
        d = call.data
        return await _gp(hass).async_assistent_entscheiden(d["gruppe"], d["id"], d["aktion"], d.get("werte"))

    async def _antwort(call: ServiceCall) -> ServiceResponse:
        return await _gp(hass).async_antwort(call.data["hinweis_id"], call.data["antwort"],
                                             spaeter=call.data.get("spaeter"))

    async def _verbund_eintraege(call: ServiceCall) -> ServiceResponse:
        return _gp(hass).verbund_eintraege()

    async def _verbund_status(call: ServiceCall) -> ServiceResponse:
        d = call.data
        return await _gp(hass).async_verbund_status(d["id"], d["status"], d.get("von") or "", d.get("von_name"))

    async def _eintrag_erledigt(call: ServiceCall) -> ServiceResponse:
        d = call.data
        return await _gp(hass).async_eintrag_erledigt(d["ziel"], d["auftrag"], d["grund"], d["antwort"],
                                                      d["rueckgaengig"], d["ziele"])

    async def _verbund_suchen(call: ServiceCall) -> ServiceResponse:
        return _gp(hass).verbund_suchen(list(call.data["bezuege"]))

    async def _abo(call: ServiceCall) -> ServiceResponse:
        return await _gp(hass).async_abo(call.data["id"], call.data.get("status"), call.data.get("notiz"),
                                         call.data["zuruecksetzen"])

    def anmelden(name: str, funktion: Any, schema: vol.Schema, antwort: SupportsResponse) -> None:
        hass.services.async_register(DOMAIN, name, funktion, schema=schema, supports_response=antwort)

    anmelden(DIENST_AKTUALISIEREN, _aktualisieren, SCHEMA_AKTUALISIEREN, SupportsResponse.OPTIONAL)
    anmelden(DIENST_DATEN, _daten, SCHEMA_DATEN, SupportsResponse.ONLY)
    anmelden(DIENST_KAEUFE, _kaeufe, SCHEMA_KAEUFE, SupportsResponse.ONLY)
    anmelden(DIENST_ANTWORT, _antwort, SCHEMA_ANTWORT, SupportsResponse.OPTIONAL)
    anmelden(DIENST_ABO, _abo, SCHEMA_ABO, SupportsResponse.OPTIONAL)
    # ab 1.10.0: Hinweise stehen im peBs Assistenten unter „Zu entscheiden“
    anmelden(DIENST_ASSISTENT_OFFEN, _assistent_offen,
             vol.Schema({vol.Optional("mit_verworfen", default=False): cv.boolean}, extra=vol.REMOVE_EXTRA),
             SupportsResponse.ONLY)
    anmelden(DIENST_ASSISTENT_ENTSCHEIDEN, _assistent_entscheiden, vol.Schema({
        vol.Required("gruppe"): vol.All(cv.string, vol.Length(max=40)),
        vol.Required("id"): vol.All(cv.string, vol.Length(max=160)),
        vol.Required("aktion"): vol.All(cv.string, vol.Length(max=40)),
        vol.Optional("werte"): vol.Any(None, dict),
        vol.Optional("trotzdem", default=False): cv.boolean,
    }, extra=vol.REMOVE_EXTRA), SupportsResponse.OPTIONAL)
    anmelden(DIENST_VERBUND_EINTRAEGE, _verbund_eintraege, vol.Schema({}), SupportsResponse.ONLY)
    anmelden(DIENST_VERBUND_STATUS, _verbund_status, SCHEMA_VERBUND_STATUS, SupportsResponse.OPTIONAL)
    anmelden(DIENST_VERBUND_SUCHEN, _verbund_suchen, SCHEMA_VERBUND_SUCHEN, SupportsResponse.ONLY)
    anmelden(DIENST_EINTRAG_ERLEDIGT, _eintrag_erledigt, SCHEMA_EINTRAG_ERLEDIGT, SupportsResponse.OPTIONAL)
    return True


async def async_setup_entry(hass: HomeAssistant, entry: GooglePlayConfigEntry) -> bool:
    gp = GooglePlay(hass, entry)
    entry.runtime_data = gp
    await gp.async_laden()
    entry.async_on_unload(gp.async_stop)
    await _karte_anmelden(hass)
    entry.async_on_unload(lambda: _karte_abmelden(hass))
    await hass.config_entries.async_forward_entry_setups(entry, PLATFORMS)
    await gp.async_start()
    entry.async_on_unload(entry.add_update_listener(_optionen_geaendert))
    return True


async def async_unload_entry(hass: HomeAssistant, entry: GooglePlayConfigEntry) -> bool:
    return await hass.config_entries.async_unload_platforms(entry, PLATFORMS)


async def _optionen_geaendert(hass: HomeAssistant, entry: GooglePlayConfigEntry) -> None:
    await hass.config_entries.async_reload(entry.entry_id)


async def _karte_anmelden(hass: HomeAssistant) -> None:
    """Karte ausliefern und auf allen Dashboards laden (keine Dashboard-Ressource nötig)."""
    merker = hass.data.setdefault(DOMAIN, {})
    if not merker.get("statisch"):
        await hass.http.async_register_static_paths(
            [StaticPathConfig(STATIC_URL, str(Path(__file__).parent / "frontend"), True)]
        )
        merker["statisch"] = True
    frontend.add_extra_js_url(hass, KARTE_URL)
    merker["karte"] = True


def _karte_abmelden(hass: HomeAssistant) -> None:
    merker = hass.data.setdefault(DOMAIN, {})
    if merker.pop("karte", False):
        frontend.remove_extra_js_url(hass, KARTE_URL)
