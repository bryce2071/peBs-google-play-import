/*
 * peBs Google Play – Karte für Home Assistant
 *
 * type: custom:pebs-google-play-karte
 * titel: Google Play             # optional
 * tab: uebersicht                # optional: Start-Tab (uebersicht, abos, kaeufe, hinweise, abruf)
 *
 * Alle Daten kommen von der Integration „peBs Google Play“ (Dienste pebs_google_play.daten, .aktualisieren,
 * .antwort, .abo). Quelle: peBs (MIT-Lizenz)
 */
(() => {
  const TAG = "pebs-google-play-karte";
  const VERSION = "1.17.0";
  if (customElements.get(TAG)) return;
  const DOMAIN = "pebs_google_play";
  const HERKUNFT = "peBs Google Play";

  const GRUEN = "var(--success-color, #43a047)";
  const ROT = "var(--error-color, #e53935)";
  const BLAU = "#1e88e5";
  const TABS = [
    ["uebersicht", "Übersicht", "mdi:view-dashboard-outline"],
    ["abos", "Abos", "mdi:autorenew"],
    ["kaeufe", "Käufe", "mdi:format-list-bulleted"],
    ["hinweise", "Hinweise", "mdi:lightbulb-on-outline"],
    ["abruf", "Abruf", "mdi:email-sync-outline"],
  ];

  // Hinweise abhaken (ab 1.6.0) – dieselben Zustände wie „Zu tun“ im peBs Assistenten, gleich in den peBs-Karten mit
  // Hinweisen. Abgeschlossen sind erledigt und die drei ohne Tun (nichts zu tun, nein – mache ich nicht, ignoriert);
  // „später“ stellt einen Hinweis bis zu einem Tag zurück.
  const AUFGABE_STATUS = [["offen", "offen"], ["zu_pruefen", "zu prüfen"], ["zu_klaeren", "zu klären"], ["wartet", "wartet auf Antwort"], ["erledigt", "erledigt"], ["hat_sich_erledigt", "nichts zu tun"], ["abgelehnt", "nein – mache ich nicht"], ["ignoriert", "ignoriert"], ["falsch", "stimmt nicht"]];
  const STATUS_NAME = { ...Object.fromEntries(AUFGABE_STATUS), spaeter: "später" };
  const STATUS_ABSCHLUSS = ["erledigt", "hat_sich_erledigt", "abgelehnt", "ignoriert", "falsch"];
  const STATUS_OHNE_TUN = { hat_sich_erledigt: "mdi:minus-circle-outline", abgelehnt: "mdi:close-circle-outline", ignoriert: "mdi:cancel", falsch: "mdi:alert-remove-outline" };
  const tagIso = (d) => new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
  const tagPlus = (n) => { const d = new Date(); d.setHours(12, 0, 0, 0); d.setDate(d.getDate() + n); return tagIso(d); };
  const monatPlus = (n) => {
    const d = new Date(); d.setHours(12, 0, 0, 0);
    const t = d.getDate(); d.setDate(1); d.setMonth(d.getMonth() + n);
    d.setDate(Math.min(t, new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate()));
    return tagIso(d);
  };
  const tagText = (iso) => new Date(`${String(iso).slice(0, 10)}T12:00:00`).toLocaleDateString("de-DE", { weekday: "short", day: "2-digit", month: "2-digit", year: String(iso).slice(0, 4) === String(new Date().getFullYear()) ? undefined : "2-digit" });
  const SPAETER_WAHL = [["Morgen", () => tagPlus(1)], ["In 3 Tagen", () => tagPlus(3)], ["In 1 Woche", () => tagPlus(7)], ["In 2 Wochen", () => tagPlus(14)], ["In 1 Monat", () => monatPlus(1)]];
  // Auswahl an jedem Hinweis: was noch zu tun ist (mit „später …“), darunter die Abschlüsse – wie im Assistenten
  const EIGENE_ANTWORTEN = new Set();
  const stEsc = (t) => String(t == null ? "" : t).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  // eigene Antworten (ab 1.13): Wert „eigen:<Text>“, gesammelt aus den Hinweisen, die eine tragen
  const statusWahl = (st, spaeter = "", eigen = "") => {
    if (eigen) EIGENE_ANTWORTEN.add(String(eigen));
    const eigene = [...EIGENE_ANTWORTEN].sort((a, b) => a.localeCompare(b, "de")).map((t) => [`eigen:${t}`, t]);
    const wahl = eigen ? `eigen:${eigen}` : st;
    return [
      ["noch zu tun", [...AUFGABE_STATUS.filter(([k]) => !STATUS_ABSCHLUSS.includes(k)), ["spaeter", st === "spaeter" && spaeter ? `später – ab ${tagText(spaeter)}` : "später …"]]],
      ["abschließen", AUFGABE_STATUS.filter(([k]) => STATUS_ABSCHLUSS.includes(k))],
      ...(eigene.length ? [["eigene Antworten", eigene]] : []),
    ].map(([titel, liste]) => `<optgroup label="${titel}">${liste.map(([k, n]) => `<option value="${stEsc(k)}" ${k === wahl ? "selected" : ""}>${stEsc(n)}</option>`).join("")}</optgroup>`).join("");
  };

  // ------------------------------------------------------------------ Hilfen
  const ok = (v) => typeof v === "number" && Number.isFinite(v);
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  // Was du früher zur selben Sache geantwortet hast (lernen.py)
  const wissenHtml = (x) => (x?.wissen?.satz ? `<p class="pebs-wissen"><ha-icon icon="mdi:school-outline"></ha-icon><span>${esc(x.wissen.satz)}</span></p>` : "");
  const nf = {};
  const zahlF = (v, d = 0) => {
    if (!ok(v)) return "–";
    const k = String(d);
    nf[k] = nf[k] || new Intl.NumberFormat("de-DE", { minimumFractionDigits: d, maximumFractionDigits: d });
    return nf[k].format(v).replace("-", "−");
  };
  const eur = (v, d) => (ok(v) ? `${zahlF(v, d ?? (Math.abs(v) >= 1000 ? 0 : 2))} €` : "–");
  const eurK = (v) => (!ok(v) ? "–" : Math.abs(v) >= 10000 ? `${zahlF(v / 1000, 0)} T€` : Math.abs(v) >= 1000 ? `${zahlF(v / 1000, 1)} T€` : `${zahlF(v, 0)} €`);
  const datum = (iso) => (iso ? `${iso.slice(8, 10)}.${iso.slice(5, 7)}.${iso.slice(0, 4)}` : "–");
  const datumK = (iso) => (iso ? `${iso.slice(8, 10)}.${iso.slice(5, 7)}.` : "–");
  const MONATE = ["Jan", "Feb", "Mär", "Apr", "Mai", "Jun", "Jul", "Aug", "Sep", "Okt", "Nov", "Dez"];
  const MONATE_L = ["Januar", "Februar", "März", "April", "Mai", "Juni", "Juli", "August", "September", "Oktober", "November", "Dezember"];
  const monatK = (m) => (m ? `${MONATE[Number(m.slice(5, 7)) - 1]} ${m.slice(2, 4)}` : "–");
  const monatL = (m) => (m ? `${MONATE_L[Number(m.slice(5, 7)) - 1]} ${m.slice(0, 4)}` : "–");
  const zeit = (iso) => (iso ? `${datum(iso.slice(0, 10))} ${iso.slice(11, 16)}` : "–");

  // ------------------------------------------------------------------ Google Play: Texte, Symbole, Links
  const RHYTHMUS = { Woche: "wöchentlich", Monat: "monatlich", Quartal: "vierteljährlich", Jahr: "jährlich" };
  const ZYKLUS_KURZ = { Woche: " / Woche", Monat: " / Monat", Quartal: " / Quartal", Jahr: " / Jahr" };
  const ERSTATTUNG = { erstattet: "erstattet", abgelehnt: "Erstattung abgelehnt", beantragt: "Erstattung beantragt" };
  // Was ein Kauf gekostet hat: der Preis (auch der mit Play-Guthaben bezahlte Teil); Erstattungen negativ
  const preisVon = (k) => (k.richtung === "ein" ? -(k.betrag || 0) : (k.gesamt || k.betrag || 0));
  const zahlungen = (n) => `${zahlF(n)} ${n === 1 ? "Zahlung" : "Zahlungen"}`;
  const STATUS_FARBE = { probe: "orange", aktiv: "gruen", gekuendigt: "rot", beendet: "grau", unklar: "grau" };
  const TERMIN_ART = { zahlung: "Abbuchung", probe_ende: "Probeabo endet – danach kostenpflichtig", ende: "endet (gekündigt)", preis: "neuer Preis – keine Abbuchung" };
  // Farbige Marke (ab 1.11.0) – rot, gruen oder orange, mit kleinem Symbol
  const tMarke = (farbe, icon, text) => `<span class="tmarke ${farbe}"><ha-icon icon="${icon}"></ha-icon>${esc(text)}</span>`;
  // Preisänderung: günstiger = grün (Pfeil runter), teurer = rot (Pfeil hoch), Richtung unbekannt = orange
  const preisMarke = (neu, alt, text) => {
    const n = Number(neu), a = Number(alt);
    const kennt = neu != null && alt != null && neu !== "" && alt !== "" && isFinite(n) && isFinite(a) && n !== a;
    return kennt ? (n < a ? tMarke("gruen", "mdi:arrow-down-bold", `${text} · günstiger`) : tMarke("rot", "mdi:arrow-up-bold", `${text} · teurer`)) : tMarke("orange", "mdi:tag-outline", text);
  };
  const LINKS = {
    abos: "https://play.google.com/store/account/subscriptions",
    verlauf: "https://play.google.com/store/account/orderhistory",
    zahlungen: "https://payments.google.com/",
    youtube: "https://www.youtube.com/paid_memberships",
    paypal: "https://www.paypal.com/myaccount/activities/",
  };
  const gmail = (such) => `https://mail.google.com/mail/#search/${encodeURIComponent(`"${such}"`)}`;
  const linkListe = (links) => links.map(([t, u]) => `<a href="${esc(u)}" target="_blank" rel="noopener noreferrer">${esc(t)}</a>`).join(" · ");
  const kopierKnopf = (text, titel) => (text ? `<button type="button" class="kopie" data-aktion="kopieren|${esc(encodeURIComponent(text))}" title="${esc(titel)}" aria-label="${esc(titel)}"><ha-icon icon="mdi:content-copy"></ha-icon></button>` : "");
  const istYoutube = (x) => /youtube/i.test(`${x?.name || ""} ${x?.produkt || ""} ${x?.app || ""}`);
  const aboSymbol = (a) => (istYoutube(a) ? "mdi:youtube" : a.quelle === "paypal" ? "mdi:google" : "mdi:google-play");
  const kaufSymbol = (k) => (k.richtung === "ein" ? "mdi:cash-refund" : istYoutube(k) ? "mdi:youtube" : k.art === "familie" ? "mdi:account-child-outline" : k.abo_id ? "mdi:autorenew" : k.quelle === "play" ? "mdi:google-play" : "mdi:google");
  const VERLAUF_ART = {
    kauf: "Kauf", zahlung: "Zahlung", abo: "Abo abgeschlossen – erste Zahlung", verlaengerung: "verlängert",
    probe_ende: "Probeabo vorbei – erste Zahlung", aenderung: "Abo geändert (anteilige Zahlung)",
    familie: "Kauf eines Familienmitglieds", karte: "Zahlung mit der PayPal Card", rueckzahlung: "Erstattung",
    ende_bald: "Erinnerung: die Vorteile enden bald", abo_wechsel: "Abo gewechselt",
    erstattung_antrag: "Erstattung beantragt", erstattung_abgelehnt: "Erstattung abgelehnt", erstattung: "Erstattung genehmigt",
  };
  const verlaufText = (v) => {
    switch (v.art) {
      case "probe_start": {
        const danach = ok(v.preis) && v.preis > 0 ? v.preis : ok(v.betrag) && v.betrag > 0 ? v.betrag : null;
        const bis = v.bis || v.probe_ende || v.ende;
        return `Probeabo begonnen${bis ? ` – kostenlos bis ${datum(bis)}` : ""}${danach ? `, danach ${eur(danach)}` : ""}`;
      }
      case "probe_erinnerung": return `Erinnerung: Probeabo endet am ${datum(v.ende)}${ok(v.preis) ? ` – danach ${eur(v.preis)}` : ""}`;
      case "verlaengerung_erinnerung": return `Erinnerung: wird am ${datum(v.termin)} verlängert${ok(v.preis) ? ` (${eur(v.preis)})` : ""}`;
      case "kuendigung": return `gekündigt${v.ende ? ` – läuft bis ${datum(v.ende)}` : ""}`;
      case "ende_bald": return `Erinnerung: endet${v.ende ? ` am ${datum(v.ende)}` : " bald"}`;
      case "abonniert": return `wieder abonniert${v.naechste ? ` – nächste Zahlung ${datum(v.naechste)}` : ""}`;
      case "preisaenderung": return `Preis${v.richtung === "runter" ? "senkung" : v.richtung === "rauf" ? "erhöhung" : "änderung"}${ok(v.preis_alt) ? ` von ${eur(v.preis_alt)}` : ""}${ok(v.preis) ? ` auf ${eur(v.preis)}` : ""}${v.ab ? ` ab ${datum(v.ab)}` : ""}`;
      case "abo_wechsel": return `Abo gewechselt${v.artikel ? ` zu „${v.artikel}“` : ""}${ok(v.preis) ? ` (${eur(v.preis)})` : ""}`;
      default: return VERLAUF_ART[v.art] || v.art || "";
    }
  };
  // Klartext zum Weitergeben (Kopieren, Teilen, Als Aufgabe, Claude fragen)
  const aboText = (a) => [
    `${a.name} – ${a.status_text}`,
    a.app && a.app !== a.name ? `App: ${a.app}${a.entwickler ? ` (${a.entwickler})` : ""}` : "",
    ok(a.preis) ? `Preis: ${eur(a.preis)} ${RHYTHMUS[a.zyklus] || a.zyklus || ""}`.trim() : "",
    a.status === "probe" && a.probe_ende ? `Probeabo bis ${datum(a.probe_ende)}` : "",
    a.naechste ? `Nächste Zahlung: ${datum(a.naechste)}` : "",
    a.gekuendigt_am ? `Gekündigt am ${datum(a.gekuendigt_am)}${a.ende ? `, endet am ${datum(a.ende)}` : ""}` : "",
    a.preis_neu ? `Neuer Preis ab ${datum(a.preis_ab)}: ${eur(a.preis_neu)}` : "",
    a.beginn ? `Seit ${datum(a.beginn)}: ${a.zahlungen ? `${zahlungen(a.zahlungen)}, zusammen ${eur(a.summe)}` : "noch keine Zahlung"}` : "",
    a.nr ? `Bestellnummer: ${a.nr}` : "",
    a.notiz ? `Notiz: ${a.notiz}` : "",
    `Abos verwalten: ${istYoutube(a) && a.quelle === "paypal" ? LINKS.youtube : LINKS.abos}`,
  ].filter(Boolean).join("\n");
  const kaufText = (k) => [
    `${k.produkt}: ${k.richtung === "ein" ? "+" : "−"}${eur(Math.abs(preisVon(k)))} am ${datum(k.datum)}${k.guthaben > 0 && !(k.betrag > 0) ? " (mit Play-Guthaben)" : ""}`,
    k.art_text || "",
    k.app && k.app !== k.produkt ? `App: ${k.app}${k.entwickler ? ` (${k.entwickler})` : ""}` : "",
    k.kaeufer ? `Gekauft von ${k.kaeufer}` : "",
    k.zahlung ? `Zahlung: ${k.zahlung}` : "",
    k.erstattung ? `${ERSTATTUNG[k.erstattung.status] || "Erstattung"} (Stand ${datum(k.erstattung.datum)})` : "",
    k.nr ? `Bestellnummer: ${k.nr}` : "",
    k.code ? `PayPal-Transaktionscode: ${k.code}` : "",
  ].filter(Boolean).join("\n");

  // ------------------------------------------------------------------ Diagramme (SVG, Tooltips über data-tip)
  function skala(min, max, n = 4) {
    if (!ok(min) || !ok(max)) return { lo: 0, hi: 1, ticks: [0, 1] };
    if (min === max) {
      const d = Math.abs(min) * 0.1 || 1;
      min -= d;
      max += d;
    }
    const roh = (max - min) / n;
    const mag = 10 ** Math.floor(Math.log10(roh));
    const norm = roh / mag;
    const step = (norm < 1.5 ? 1 : norm < 3 ? 2 : norm < 7 ? 5 : 10) * mag;
    const lo = Math.floor(min / step) * step;
    const hi = Math.ceil(max / step) * step;
    const ticks = [];
    for (let v = lo; v <= hi + step / 2; v += step) ticks.push(Number(v.toFixed(8)));
    return { lo, hi, ticks };
  }

  /** Säulen: labels[], gruppen [{name, farbe, werte[]}], gestapelt, linie {name, farbe, werte[]} */
  function saeulen(o) {
    const B = Math.max(260, o.breite);
    const H = o.hoehe || 200;
    const n = o.labels.length;
    if (!n) return `<div class="leer">Noch keine Daten</div>`;
    const yFmt = o.yFmt || eurK;
    let min = 0;
    let max = 0;
    for (let i = 0; i < n; i++) {
      if (o.gestapelt) {
        let pos = 0;
        let neg = 0;
        for (const g of o.gruppen) {
          const v = g.werte[i] || 0;
          if (v >= 0) pos += v;
          else neg += v;
        }
        max = Math.max(max, pos);
        min = Math.min(min, neg);
      } else {
        for (const g of o.gruppen) {
          const v = g.werte[i];
          if (ok(v)) {
            max = Math.max(max, v);
            min = Math.min(min, v);
          }
        }
      }
      if (o.linie && ok(o.linie.werte[i])) {
        max = Math.max(max, o.linie.werte[i]);
        min = Math.min(min, o.linie.werte[i]);
      }
    }
    const sk = skala(min, max, H < 170 ? 3 : 4);
    const L = Math.max(36, Math.max(...sk.ticks.map((t) => yFmt(t).length)) * 6.2 + 8);
    const R = 6;
    const T = 8;
    const U = 20;
    const Y = (v) => T + (1 - (v - sk.lo) / (sk.hi - sk.lo)) * (H - T - U);
    const slot = (B - L - R) / n;
    const anzahl = o.gestapelt ? 1 : o.gruppen.length;
    const bw = Math.max(2, Math.min(34, (slot * 0.74) / anzahl));
    let s = `<svg class="dia" width="${B}" height="${H}" viewBox="0 0 ${B} ${H}">`;
    for (const t of sk.ticks) {
      s += `<line x1="${L}" x2="${B - R}" y1="${Y(t).toFixed(1)}" y2="${Y(t).toFixed(1)}" class="gitter"/>`;
      s += `<text x="${L - 5}" y="${(Y(t) + 3.5).toFixed(1)}" class="achse" text-anchor="end">${esc(yFmt(t))}</text>`;
    }
    s += `<line x1="${L}" x2="${B - R}" y1="${Y(0).toFixed(1)}" y2="${Y(0).toFixed(1)}" class="null"/>`;
    const jedes = Math.max(1, Math.ceil(n / Math.max(1, Math.floor((B - L - R) / 44))));
    for (let i = 0; i < n; i++) {
      const x0 = L + slot * i + (slot - bw * anzahl) / 2;
      let pos = 0;
      let neg = 0;
      const tipZeilen = [];
      o.gruppen.forEach((g, gi) => {
        const v = g.werte[i];
        if (!ok(v) || v === 0) return;
        tipZeilen.push(`${g.name}: ${(o.tipFmt || eur)(v)}`);
        let y1;
        let y2;
        if (o.gestapelt) {
          if (v >= 0) {
            y1 = Y(pos + v);
            y2 = Y(pos);
            pos += v;
          } else {
            y1 = Y(neg);
            y2 = Y(neg + v);
            neg += v;
          }
        } else {
          y1 = Y(Math.max(v, 0));
          y2 = Y(Math.min(v, 0));
        }
        const x = o.gestapelt ? x0 : x0 + gi * bw;
        s += `<rect x="${x.toFixed(1)}" y="${y1.toFixed(1)}" width="${(bw - (o.gestapelt ? 0 : 1)).toFixed(1)}" height="${Math.max(1, y2 - y1).toFixed(1)}" rx="2" style="fill:${g.farbe}${o.blass && o.blass(i) ? ";opacity:.45" : ""}"/>`;
      });
      if (o.linie && ok(o.linie.werte[i])) tipZeilen.push(`${o.linie.name}: ${(o.tipFmt || eur)(o.linie.werte[i])}`);
      s += `<rect x="${(L + slot * i).toFixed(1)}" y="${T}" width="${slot.toFixed(1)}" height="${H - T - U}" fill="transparent" data-tip="${esc(`<b>${o.tipLabel ? o.tipLabel(i) : o.labels[i]}</b><br>${tipZeilen.join("<br>")}`)}"/>`;
      if (i % jedes === 0) s += `<text x="${(L + slot * i + slot / 2).toFixed(1)}" y="${H - 5}" class="achse" text-anchor="middle">${esc(o.labels[i])}</text>`;
    }
    if (o.linie) {
      let d = "";
      o.linie.werte.forEach((v, i) => {
        if (!ok(v)) return;
        d += `${d ? "L" : "M"}${(L + slot * i + slot / 2).toFixed(1)},${Y(v).toFixed(1)}`;
      });
      s += `<path d="${d}" fill="none" style="stroke:${o.linie.farbe};stroke-width:2;pointer-events:none"/>`;
      o.linie.werte.forEach((v, i) => {
        if (ok(v)) s += `<circle cx="${(L + slot * i + slot / 2).toFixed(1)}" cy="${Y(v).toFixed(1)}" r="2.6" style="fill:${o.linie.farbe};pointer-events:none"/>`;
      });
    }
    return `${s}</svg>`;
  }


  const STIL = `
    :host { display:block; }
    ha-card { overflow:hidden; position:relative; }
    .kopf { display:flex; align-items:center; gap:10px; padding:14px 16px 4px; }
    .kopf .t { font-size:1.2rem; font-weight:600; flex:1; }
    .kopf .stand { font-size:.8rem; color:var(--secondary-text-color); text-align:right; }
    .tabs { display:flex; gap:4px; overflow-x:auto; padding:6px 12px 8px; scrollbar-width:none; border-bottom:1px solid var(--divider-color); }
    .tabs::-webkit-scrollbar { display:none; }
    .tabs button { flex:none; display:flex; align-items:center; gap:5px; border:0; background:transparent; color:var(--secondary-text-color); padding:7px 10px; border-radius:18px; cursor:pointer; font:inherit; font-size:.88rem; }
    .tabs button.an { background:var(--primary-color); color:var(--text-primary-color, #fff); }
    .tabs ha-icon { --mdc-icon-size:18px; }
    .tabs .zahl { background:${ROT}; color:#fff; border-radius:9px; font-size:.7rem; padding:0 5px; }
    .inhalt { padding:12px 16px 16px; }
    .kpis { display:grid; grid-template-columns:repeat(auto-fill, minmax(min(150px, 46%), 1fr)); gap:8px; margin-bottom:12px; }
    .kpi { background:var(--secondary-background-color, rgba(127,127,127,.08)); border-radius:12px; padding:9px 11px; min-width:0; }
    .kpi .l { font-size:.76rem; color:var(--secondary-text-color); white-space:nowrap; overflow:hidden; text-overflow:ellipsis; display:flex; gap:4px; align-items:center; }
    .kpi .l ha-icon { --mdc-icon-size:15px; color:var(--primary-color); }
    .kpi .w { font-size:1.15rem; font-weight:700; margin-top:2px; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; font-variant-numeric:tabular-nums; }
    .kpi .s { font-size:.75rem; color:var(--secondary-text-color); white-space:nowrap; overflow:hidden; text-overflow:ellipsis; }
    .plus { color:${GRUEN}; } .minus { color:${ROT}; }
    h3 { font-size:.98rem; margin:18px 0 6px; display:flex; align-items:center; gap:6px; }
    h3 .r { margin-left:auto; font-size:.8rem; font-weight:400; color:var(--secondary-text-color); }
    .box { background:var(--secondary-background-color, rgba(127,127,127,.06)); border-radius:12px; padding:10px 12px; margin:8px 0; }
    .grid2 { display:grid; grid-template-columns:repeat(auto-fit, minmax(min(320px, 100%), 1fr)); gap:12px; }
    .dia text.achse, .dia .achse { font-size:10px; fill:var(--secondary-text-color); }
    .dia .gitter { stroke:var(--divider-color); stroke-width:1; }
    .dia .null { stroke:var(--secondary-text-color); stroke-width:1; opacity:.5; }
    .dia .hlabel { font-size:10px; font-weight:600; }
    .ring .ringGross { font-size:14px; font-weight:700; fill:var(--primary-text-color); }
    .ring .ringKlein { font-size:10px; fill:var(--secondary-text-color); }
    .chart { width:100%; overflow:hidden; }
    .leg { display:flex; flex-wrap:wrap; gap:4px 12px; font-size:.78rem; color:var(--secondary-text-color); margin:4px 0; }
    .leg i, .tip i, .pebs-mk-inhalt i { display:inline-block; width:9px; height:9px; border-radius:2px; margin-right:4px; vertical-align:middle; }
    .ringbox { display:flex; gap:14px; align-items:center; flex-wrap:wrap; }
    .ringbox .liste { flex:1; min-width:200px; }
    .hb { display:flex; flex-direction:column; gap:5px; }
    .hbz { display:grid; grid-template-columns:minmax(80px, 34%) 1fr auto; gap:8px; align-items:center; font-size:.84rem; }
    .hbz.klickbar { cursor:pointer; }
    .hbl { overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
    .hbb { background:var(--divider-color); border-radius:4px; height:10px; overflow:hidden; }
    .hbb div { height:100%; border-radius:4px; }
    .hbw { font-variant-numeric:tabular-nums; text-align:right; white-space:nowrap; }
    .zeile { display:grid; grid-template-columns:1fr auto; gap:2px 10px; padding:8px 2px; border-bottom:1px solid var(--divider-color); align-items:center; }
    .zeile.klickbar { cursor:pointer; }
    .zeile .n { font-weight:600; font-size:.9rem; overflow:hidden; text-overflow:ellipsis; }
    .zeile .u { font-size:.78rem; color:var(--secondary-text-color); overflow:hidden; text-overflow:ellipsis; }
    .zeile .b { text-align:right; font-weight:600; font-variant-numeric:tabular-nums; white-space:nowrap; }
    /* Marken in „Nächste Termine“ und an Abos (ab 1.11.0): rot = endet/teurer, grün = günstiger, orange = Achtung */
    .tmarke { display:inline-flex; align-items:center; gap:3px; padding:1px 8px 1px 6px; border-radius:10px; font-size:.74rem; font-weight:600; line-height:1.45; white-space:nowrap; vertical-align:1px; border:1px solid transparent; }
    .tmarke ha-icon { --mdc-icon-size:13px; display:inline-flex; }
    .tmarke.rot { color:#c62828; background:rgba(229,57,53,.13); border-color:rgba(229,57,53,.45); }
    .tmarke.gruen { color:#2e7d32; background:rgba(52,168,83,.15); border-color:rgba(52,168,83,.5); }
    .tmarke.orange { color:#b26a00; background:rgba(255,166,0,.16); border-color:rgba(255,166,0,.55); }
    @media (prefers-color-scheme: dark) { .tmarke.rot { color:#ff8a80; } .tmarke.gruen { color:#81c995; } .tmarke.orange { color:#ffc04d; } }
    .zeile .u.tz { display:flex; flex-wrap:wrap; align-items:center; gap:3px 6px; overflow:visible; }
    .zeile .bu { text-align:right; font-size:.76rem; color:var(--secondary-text-color); white-space:nowrap; }
    .zeile .det { grid-column:1/-1; font-size:.82rem; background:var(--secondary-background-color, rgba(127,127,127,.06)); border-radius:10px; padding:8px 10px; margin-top:4px; cursor:default; }
    /* Home Assistant sperrt im Dashboard das Markieren (hui-root: user-select:none) – Texte der Karte wieder markierbar */
    ha-card { -webkit-user-select:text; user-select:text; -webkit-touch-callout:default; }
    .tabs, button, select, label, summary, .chips, .seiten, .tip { -webkit-user-select:none; user-select:none; }
    .zeile .n ha-icon.eigen { --mdc-icon-size:14px; color:var(--secondary-text-color); margin-left:4px; vertical-align:-2px; }
    .zweck { display:flex; gap:4px; align-items:flex-start; }
    .zweck span { min-width:0; word-break:break-word; }
    button.kopie { flex:none; border:0; background:transparent; color:var(--secondary-text-color); padding:2px 4px; margin:-2px 0; border-radius:8px; cursor:pointer; line-height:0; }
    button.kopie ha-icon { --mdc-icon-size:18px; }
    button.kopie:hover { color:var(--primary-color); }
    .knoepfe button ha-icon { --mdc-icon-size:15px; vertical-align:-3px; }
    .knoepfe button.kopiert, button.kopie.kopiert { color:${GRUEN}; }
    label.haken { display:block; margin:4px 0; }
    .marke { display:inline-block; font-size:.68rem; font-weight:600; padding:1px 6px; border-radius:8px; margin-left:4px; vertical-align:middle; background:rgba(30,136,229,.15); color:${BLAU}; }
    .marke.rot { background:rgba(229,57,53,.15); color:${ROT}; } .marke.gruen { background:rgba(67,160,71,.15); color:${GRUEN}; }
    .marke.grau { background:rgba(127,127,127,.15); color:var(--secondary-text-color); } .marke.orange { background:rgba(251,140,0,.15); color:#fb8c00; }
    .u.best { display:flex; align-items:center; gap:4px; overflow:hidden; white-space:nowrap; text-overflow:ellipsis; }
    .u.best ha-icon, .bestellung ha-icon, .hinweis-kat ha-icon, .bestellbox .n ha-icon { --mdc-icon-size:14px; vertical-align:-2px; flex:none; }
    .bestellung { margin:6px 0; padding:6px 8px; border-left:3px solid ${BLAU}; border-radius:6px; background:rgba(30,136,229,.06); }
    .bestellung ul { margin:4px 0 4px 18px; padding:0; }
    .bestellbox { padding:0 10px; } .bestellbox h4 { margin:12px 0 4px; font-size:.86rem; }
    .u.best.grau { font-style:italic; opacity:.85; }
    .googlebox { border-left-color:#34a853; background:rgba(52,168,83,.07); }
    .googlebox ul { margin:4px 0 4px 18px; padding:0; } .googlebox a, .googlelinks a { color:var(--primary-color); }
    .googlebox button.kopie { margin:-4px 0 -4px 2px; vertical-align:middle; }
    .googletab tr.klickbar { cursor:pointer; } .googletab ha-icon { --mdc-icon-size:14px; vertical-align:-2px; }
    .wgzeile .u { white-space:normal; } .wgregel { margin-top:2px; } .wgregel button.k { padding:1px 8px; font-size:.72rem; }
    .wgfeld { display:flex; gap:4px; align-items:center; flex-wrap:wrap; justify-content:flex-end; }
    .wgfeld input { font:inherit; font-size:.82rem; padding:5px 8px; border-radius:10px; border:1px solid var(--divider-color); background:var(--card-background-color); color:var(--primary-text-color); width:min(240px, 52vw); box-sizing:border-box; }
    .beleg { display:flex; gap:8px; align-items:flex-start; margin:6px 0; padding:6px 8px; border-radius:8px; background:rgba(67,160,71,.08); font-size:.85rem; }
    .beleg ha-icon { --mdc-icon-size:18px; color:${GRUEN}; flex:none; margin-top:1px; }
    .beleg a { color:var(--primary-color); } .beleg .klein { margin-top:2px; }
    button.link { background:none; border:none; padding:0; font:inherit; color:var(--primary-color); cursor:pointer; text-decoration:underline; }
    .hinweis { border-left:4px solid ${BLAU}; padding:8px 10px; margin:8px 0; border-radius:8px; background:var(--secondary-background-color, rgba(127,127,127,.06)); }
    .hinweis.hoch { border-color:${ROT}; } .hinweis.mittel { border-color:#fb8c00; } .hinweis.zu { opacity:.55; }
    .hinweis .ht { font-weight:600; font-size:.9rem; }
    .hinweis .hx { font-size:.84rem; margin:3px 0; }
    .knoepfe { display:flex; gap:6px; flex-wrap:wrap; margin-top:4px; }
    button.k, .knoepfe button { font:inherit; font-size:.8rem; border:1px solid var(--divider-color); background:var(--card-background-color); color:var(--primary-text-color); border-radius:14px; padding:4px 10px; cursor:pointer; }
    button.k.haupt { background:var(--primary-color); color:var(--text-primary-color, #fff); border-color:var(--primary-color); }
    .filter { display:grid; grid-template-columns:repeat(auto-fill, minmax(min(150px, 46%), 1fr)); gap:6px; margin-bottom:8px; }
    .filter input, .filter select, .feld input, .feld select, .feld textarea { font:inherit; font-size:.86rem; padding:7px 9px; border-radius:10px; border:1px solid var(--divider-color); background:var(--card-background-color); color:var(--primary-text-color); width:100%; box-sizing:border-box; }
    .suche { grid-column:1/-1; }
    .feld { display:grid; grid-template-columns:repeat(auto-fill, minmax(min(180px, 100%), 1fr)); gap:6px; margin:6px 0; }
    .feld label { font-size:.74rem; color:var(--secondary-text-color); display:block; margin-bottom:2px; }
    .chips { display:flex; gap:5px; flex-wrap:wrap; margin:6px 0; }
    .chips button { font:inherit; font-size:.78rem; border:1px solid var(--divider-color); background:transparent; color:var(--primary-text-color); border-radius:14px; padding:3px 10px; cursor:pointer; }
    .chips button.an { background:var(--primary-color); border-color:var(--primary-color); color:var(--text-primary-color, #fff); }
    table { width:100%; border-collapse:collapse; font-size:.84rem; }
    th, td { padding:6px 4px; border-bottom:1px solid var(--divider-color); text-align:left; vertical-align:top; }
    th { font-size:.74rem; color:var(--secondary-text-color); font-weight:600; }
    td.z, th.z { text-align:right; font-variant-numeric:tabular-nums; white-space:nowrap; }
    .klein { font-size:.78rem; color:var(--secondary-text-color); }
    .leer { color:var(--secondary-text-color); font-size:.86rem; padding:10px 0; text-align:center; }
    .ablage { border:2px dashed var(--primary-color); border-radius:12px; padding:10px 12px; margin:8px 0; }
    .ablage .pfad { font-weight:700; font-size:1rem; margin:4px 0; word-break:break-word; }
    .tip { position:absolute; z-index:5; pointer-events:none; background:var(--card-background-color, #fff); color:var(--primary-text-color); border:1px solid var(--divider-color); border-radius:8px; padding:6px 8px; font-size:.78rem; box-shadow:0 2px 8px rgba(0,0,0,.18); max-width:260px; display:none; }
    .seiten { display:flex; flex-wrap:wrap; gap:6px; align-items:center; justify-content:center; margin:8px 0; font-size:.84rem; }
    .seiten .k ha-icon { --mdc-icon-size:16px; vertical-align:-3px; }
    .proseite { display:inline-flex; align-items:center; gap:6px; }
    .proseite select { font:inherit; font-size:.84rem; padding:4px 8px; border-radius:10px; border:1px solid var(--divider-color); background:var(--card-background-color); color:var(--primary-text-color); }
    .seiten .gespeichert { color:${GRUEN}; font-weight:600; }
    .lade { padding:24px; text-align:center; color:var(--secondary-text-color); }
    .fehler { padding:16px; color:${ROT}; }
    a { color:var(--primary-color); }
    details.pebs-hilfe { border:1px dashed var(--divider-color); border-radius:10px; padding:6px 10px; margin:6px 0 8px; }
    details.pebs-hilfe > summary { cursor:pointer; list-style:none; display:flex; gap:6px; align-items:center; color:var(--primary-color); font-size:.86rem; font-weight:500; }
    details.pebs-hilfe > summary::-webkit-details-marker { display:none; }
    details.pebs-hilfe > summary ha-icon { --mdc-icon-size:18px; flex:none; }
    details.pebs-hilfe .pebs-hilfe-pfeil { margin-left:auto; transition:transform .2s; }
    details.pebs-hilfe[open] .pebs-hilfe-pfeil { transform:rotate(180deg); }
    .pebs-hilfe-text { font-size:.84rem; line-height:1.45; padding-top:6px; color:var(--primary-text-color); }
    .pebs-hilfe-text ul { margin:0; padding-left:18px; display:flex; flex-direction:column; gap:5px; }
    .pebs-hilfe-text p { margin:6px 0 0; } .pebs-hilfe-text b { font-weight:600; }
    .zeile .n ha-icon.symbol { --mdc-icon-size:16px; margin-right:5px; vertical-align:-3px; color:var(--secondary-text-color); }
    .zeile[data-pebs-innen] > div:nth-child(2):not(.det) { padding-right:32px; }
    .zeile .det ul { margin:2px 0 6px 16px; padding:0; display:flex; flex-direction:column; gap:2px; }
    .zeile .det h4 { margin:8px 0 2px; font-size:.82rem; }
    table.verlauf td { padding:3px 4px; font-size:.8rem; }
    .knoepfe a.knopf { font-size:.8rem; border:1px solid var(--divider-color); border-radius:14px; padding:4px 10px; text-decoration:none; color:var(--primary-color); }
    .summe { margin:2px 0 4px; }
    .googlelinks { margin-top:8px; line-height:1.7; }
    button.kopie { vertical-align:middle; }
    /* Hinweise abhaken (ab 1.6.0) – wie „Zu tun“ im peBs Assistenten */
    .g-zahl { display:inline-flex; align-items:center; justify-content:center; box-sizing:border-box; min-width:20px; height:20px; padding:0 6px; border-radius:10px; font-size:12px; font-weight:600; line-height:1; background:var(--accent-color, #ff9800); color:var(--text-accent-color, #fff); }
    .g-zahl.grau { background:color-mix(in srgb, var(--secondary-text-color, #727272) 20%, transparent); color:var(--primary-text-color, #212121); }
    .hinweis .ht { display:flex; align-items:flex-start; gap:6px; } .hinweis .ht .htt { flex:1; min-width:0; }
    button.haken { flex:none; border:0; background:none; cursor:pointer; padding:0; margin:-2px 0 0 -2px; color:var(--secondary-text-color); line-height:0; }
    button.haken ha-icon { --mdc-icon-size:22px; } button.haken.an { color:${GRUEN}; } button.haken.an.ohne-tun { color:var(--secondary-text-color); }
    .hinweis.zu:not(.ohne-tun) .htt { text-decoration:line-through; } .hinweis.ohne-tun .htt { font-style:italic; }
    .hinweis.zurueck { border-left-style:dashed; }
    .chips.h-chips { display:flex; flex-wrap:wrap; align-items:center; gap:4px; margin:6px 0 2px; }
    .chip { display:inline-flex; align-items:center; gap:3px; font-size:11px; border-radius:10px; padding:0 7px; border:1px solid var(--divider-color); color:var(--secondary-text-color); white-space:nowrap; }
    .chip ha-icon { --mdc-icon-size:13px; }
    .chip.gut { color:${GRUEN}; border-color:color-mix(in srgb, ${GRUEN} 50%, transparent); }
    .chip.spaeter { color:var(--primary-color); border-color:color-mix(in srgb, var(--primary-color) 50%, transparent); }
    .chip.wieder { background:var(--primary-color); color:var(--text-primary-color, #fff); border-color:var(--primary-color); font-weight:600; }
    button.link.klein-link { font-size:11px; }
    .pebs-wissen { display: flex; gap: 6px; align-items: flex-start; margin: 6px 0; padding: 5px 8px; border-radius: 8px; font-size: 13px; line-height: 1.4; background: color-mix(in srgb, var(--info-color, #039be5) 10%, transparent); border: 1px solid color-mix(in srgb, var(--info-color, #039be5) 40%, transparent); }
    .pebs-wissen ha-icon { --mdc-icon-size: 18px; flex: none; color: var(--info-color, #039be5); }
    .st-wahl { border:1px solid var(--divider-color); border-radius:10px; background:transparent; color:var(--secondary-text-color); font:inherit; font-size:11px; padding:0 4px; height:20px; cursor:pointer; }
    .st-wahl option, .st-wahl optgroup { color:initial; }
    .st-wahl.st-zu_pruefen { color:color-mix(in srgb, var(--warning-color, #ffa600) 70%, var(--primary-text-color, #212121)); border-color:color-mix(in srgb, var(--warning-color, #ffa600) 60%, transparent); font-weight:600; }
    .st-wahl.st-zu_klaeren { color:color-mix(in srgb, #e65100 75%, var(--primary-text-color, #212121)); border-color:color-mix(in srgb, #e65100 60%, transparent); font-weight:600; }
    .st-wahl.st-wartet, .st-wahl.st-spaeter { color:var(--primary-color); border-color:color-mix(in srgb, var(--primary-color) 60%, transparent); font-weight:600; }
    .st-wahl.st-erledigt { color:${GRUEN}; }
    .st-wahl.st-hat_sich_erledigt, .st-wahl.st-abgelehnt, .st-wahl.st-ignoriert { font-style:italic; }
    .spaeter-form { display:grid; gap:6px; margin:4px 0 8px; padding:8px 10px; border:1px solid color-mix(in srgb, var(--primary-color) 45%, transparent); border-radius:10px; background:var(--card-background-color, #fff); }
    .spaeter-form > .klein ha-icon { --mdc-icon-size:16px; margin-right:4px; vertical-align:-3px; }
    .spaeter-form button small { opacity:.85; font-weight:400; margin-left:2px; }
    .sf-zeile { display:flex; gap:6px; align-items:center; flex-wrap:wrap; } .sf-zeile input { width:auto; min-width:150px; font:inherit; }
    .aufklapp { border:0; font:inherit; cursor:pointer; display:flex; align-items:center; }
    .aufklapp.bereich { width:100%; box-sizing:border-box; margin:16px 0 6px; padding:6px 10px; border-radius:8px; gap:8px; background:color-mix(in srgb, var(--primary-text-color, #212121) 6%, transparent); color:var(--secondary-text-color); font-size:14px; font-weight:600; text-align:left; }
    .aufklapp.bereich ha-icon { --mdc-icon-size:18px; color:var(--secondary-text-color); flex:none; }
    .aufklapp .ek-text { min-width:0; display:inline-flex; align-items:center; gap:6px; }
    .aufklapp.fuss-knopf { width:100%; box-sizing:border-box; justify-content:flex-end; gap:2px; margin:8px 0 14px; padding:6px 10px; border-radius:8px; background:color-mix(in srgb, var(--primary-text-color, #212121) 6%, transparent); color:var(--secondary-text-color); font-size:12px; font-weight:600; }
    .aufklapp.fuss-knopf ha-icon { --mdc-icon-size:18px; flex:none; }
    .meldung { position:sticky; top:8px; z-index:3; }
    button.link.meldung-knopf { font-weight:600; margin-left:6px; text-underline-offset:2px; }
    .meldung-knopf ha-icon { --mdc-icon-size:15px; vertical-align:-2px; margin-right:2px; }
  `;

  // ------------------------------------------------------------------ Position halten (gleich in allen peBs-Karten)
  // Was man antippt, bleibt beim Neuzeichnen der Karte genau an seiner Stelle auf dem Bildschirm – auch wenn sie kurz
  // nachlädt (solange hält die Karte ihre Höhe). Verschwindet es (z. B. ein erledigter Eintrag), rückt das Nächste an
  // seine Stelle. Zeichnet die Karte ohne Tippen neu (neue Daten), bleibt stehen, was oben im Bild ist. Rollt man selbst
  // (Wischen, Mausrad, Tasten), tippt man außerhalb der Karte oder ändert sich die Größe des Bildes (Tastatur auf dem
  // Handy), hält der Baustein nichts mehr fest; Elemente in einem Fenster über der Seite hält er nie. Von selbst rollt
  // eine Karte nie mehr ganz nach oben: PebsPosition.zeigen(el) bringt Aufgeklapptes nur so weit ins Bild, dass sein
  // Anfang zu sehen ist ({ ganz: true }: das ganze Element, wenn es passt); nur Sprünge aus einer anderen Karte dürfen
  // mit { oben: true } an den oberen Rand. Erkannt werden Elemente am Merkmal (data-…, id, name, for, href; sonst Tag und
  // Klassen) und ihrer Nummer darunter – so übersteht der Halt das Neuzeichnen (innerHTML).
  // „Weitere zeigen“ (Attribut data-pebs-weiter am Knopf, bei Umschaltern nur im zugeklappten Zustand): gehalten wird,
  // was über dem Knopf steht, nicht der Knopf oder das Nächste – neue Zeilen wachsen nach unten, die Ansicht bleibt stehen.
  // Einbinden: PebsPosition.anbinden(this.shadowRoot) direkt nach attachShadow; mehrfaches Anbinden schadet nicht.
  class PebsPosition {
    static anbinden(wurzel) {
      if (!wurzel || typeof MutationObserver === "undefined" || typeof wurzel.addEventListener !== "function") return null;
      let p = PebsPosition.gebunden.get(wurzel);
      if (!p) {
        try {
          p = new PebsPosition(wurzel);
        } catch (_e) {
          return null; // Tests ohne echtes DOM: ohne Halt
        }
        PebsPosition.gebunden.set(wurzel, p);
      }
      return p;
    }

    // Element ins Bild bringen, ohne zu springen: nur wenn sein Anfang nicht zu sehen ist, und nur so weit wie nötig.
    static zeigen(el, { oben = false, ganz = false, glatt = true } = {}) {
      if (!el?.isConnected || typeof el.getBoundingClientRect !== "function") return;
      for (const w of [el.shadowRoot, el.getRootNode?.()]) {
        const p = w && PebsPosition.gebunden.get(w);
        if (!p) continue;
        p.loslassen(); // die Karte will selbst dorthin – nichts mehr festhalten …
        p.frei = Date.now() + 1200; // … auch nicht beim gleich folgenden Neuzeichnen
      }
      const r = el.getBoundingClientRect();
      if (!r.height && !r.width) return;
      const kopf = PebsPosition.kopf(el);
      const hoehe = window.innerHeight || document.documentElement.clientHeight || 0;
      let dy = 0;
      if (oben || r.top < kopf) dy = r.top - kopf - 8;
      else {
        // so viel vom Anfang soll zu sehen sein: ein Drittel des Bildes – mit ganz das ganze Element, wenn es passt
        const passt = ganz && r.height <= hoehe - kopf - 16;
        const anfang = passt ? r.height : Math.min(r.height, Math.max(80, (hoehe - kopf) * 0.33));
        if (r.top + anfang > hoehe) dy = Math.min(r.top + anfang - hoehe + 8, r.top - kopf - 8);
      }
      if (Math.abs(dy) >= 1) PebsPosition.rollen(el, dy, glatt);
    }

    // Unterkante der Kopfleiste von Home Assistant (Titel und Tabs) – darunter beginnt das Sichtbare
    static kopf(start) {
      let n = start;
      for (let i = 0; i < 40 && n; i += 1) {
        const host = n.getRootNode?.()?.host;
        if (!host) break;
        if (host.localName === "hui-root") {
          const r = host.shadowRoot?.querySelector(".header")?.getBoundingClientRect();
          if (r) return r.height > 0 ? Math.max(0, r.bottom) : 0;
          break;
        }
        n = host;
      }
      try {
        const h = parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--header-height"));
        return Number.isFinite(h) && h > 0 ? h : 56;
      } catch (_e) {
        return 56;
      }
    }

    // Der Bereich, in dem die Karte rollt (in Home Assistant meist die ganze Seite)
    static rollbar(start) {
      for (let n = start; n;) {
        n = n.assignedSlot || n.parentElement || n.parentNode?.host || null;
        if (!n || n === document.body || n === document.documentElement) break;
        let oy = "";
        try {
          oy = getComputedStyle(n).overflowY;
        } catch (_e) {
          oy = "";
        }
        if (["auto", "scroll", "overlay"].includes(oy) && n.scrollHeight > n.clientHeight + 1) return n;
      }
      return document.scrollingElement || document.documentElement;
    }

    // Rollen; gibt den Bereich zurück und wie weit er sich (sofort) bewegt hat
    static rollen(start, dy, glatt = false) {
      const s = PebsPosition.rollbar(start);
      const vorher = s.scrollTop;
      let ruhig = false;
      try {
        ruhig = matchMedia("(prefers-reduced-motion: reduce)").matches;
      } catch (_e) {
        ruhig = false;
      }
      try {
        s.scrollBy({ top: dy, behavior: glatt && !ruhig ? "smooth" : "instant" });
      } catch (_e) {
        s.scrollTop += dy;
      }
      return { s, bewegt: s.scrollTop - vorher };
    }

    // Merkmal eines Elements, das das Neuzeichnen übersteht (leer: keins)
    static merkmal(el) {
      if (!el || el.nodeType !== 1 || !el.attributes) return "";
      const teile = [];
      for (const a of el.attributes) {
        const stark = (a.name.startsWith("data-") && !a.name.startsWith("data-pebs")) ||
          ["id", "name", "for", "href"].includes(a.name);
        if (stark && a.value.length <= 300) teile.push(`[${a.name}="${window.CSS.escape(a.value)}"]`);
      }
      if (teile.length) return el.localName + teile.join("");
      const klassen = [...(el.classList || [])].filter((k) => !/^(auf|zu|offen|aktiv|an|aus|busy|laeuft|neu|gewaehlt|markiert)$/.test(k));
      return klassen.length ? el.localName + klassen.map((k) => `.${window.CSS.escape(k)}`).join("") : "";
    }

    static global() {
      if (PebsPosition.angemeldet) return;
      PebsPosition.angemeldet = true;
      const nutzer = () => {
        const t = Date.now();
        for (const p of PebsPosition.alle) {
          if (!p.wurzel.host?.isConnected) PebsPosition.alle.delete(p); // kommt beim nächsten Tippen wieder dazu
          p.bewegt = t;
          p.loslassen();
        }
      };
      let startY = null;
      window.addEventListener("wheel", nutzer, { passive: true, capture: true });
      window.addEventListener("touchstart", (ev) => { startY = ev.touches?.[0]?.clientY ?? null; }, { passive: true, capture: true });
      window.addEventListener("touchmove", (ev) => {
        const y = ev.touches?.[0]?.clientY;
        if (startY === null || y === undefined || Math.abs(y - startY) > 10) nutzer(); // kleines Zittern beim Tippen zählt nicht
      }, { passive: true, capture: true });
      window.addEventListener("keydown", (ev) => {
        const t = ev.composedPath?.()[0];
        if (t && (t.isContentEditable || ["input", "textarea", "select"].includes(t.localName))) return;
        if (["PageDown", "PageUp", "ArrowDown", "ArrowUp", "Home", "End", " "].includes(ev.key)) nutzer();
      }, true);
      // Ein Tipp außerhalb einer Karte (auch auf die Bildlaufleiste) beendet ihren Halt
      window.addEventListener("pointerdown", (ev) => {
        const pfad = ev.composedPath?.() || [];
        for (const p of PebsPosition.alle) if (!pfad.includes(p.wurzel)) p.loslassen();
      }, { passive: true, capture: true });
      // Tastatur auf dem Handy, Drehen, anderes Fenster: das Bild ändert sich – der Browser rollt dann selbst
      window.addEventListener("resize", nutzer, { passive: true });
      window.visualViewport?.addEventListener("resize", nutzer, { passive: true });
    }

    constructor(wurzel) {
      this.wurzel = wurzel;
      this.halt = null; // nach dem Tippen: { kette, seit, ende, max, hoehe }
      this.oben = null; // ohne Tippen: was oben im Bild ist
      this.bewegt = 0;
      this.gerollt = 0;
      this.min = null;
      this.box = null;
      this.uhr = null;
      this.bild = 0;
      this.frei = 0; // bis dahin hält der Baustein nichts fest (die Karte rollt selbst, zeigen)
      const merken = (ev) => this.tippen(ev);
      wurzel.addEventListener("pointerdown", merken, true);
      wurzel.addEventListener("click", merken, true);
      wurzel.addEventListener("change", merken, true);
      wurzel.addEventListener("keydown", (ev) => { if (ev.key === "Enter" || ev.key === " ") merken(ev); }, true);
      PebsPosition.global();
      this.zeichnenAbfangen();
      this.beob = new MutationObserver(() => this.neu());
      this.beob.observe(wurzel, { childList: true, subtree: true });
    }

    // Zeichnet die Karte alles neu (wurzel.innerHTML = …), ist die neue ha-card einen Moment lang leer. Der Browser
    // rollte dann ganz nach oben. Deshalb vorher die Höhe festhalten; neu() gibt sie wieder frei.
    zeichnenAbfangen() {
      const art = typeof ShadowRoot === "undefined" ? null : Object.getOwnPropertyDescriptor(ShadowRoot.prototype, "innerHTML")
        || Object.getOwnPropertyDescriptor(window.Element?.prototype || {}, "innerHTML");
      if (!art?.set || !(this.wurzel instanceof ShadowRoot)) return;
      const p = this;
      Object.defineProperty(this.wurzel, "innerHTML", {
        configurable: true,
        get() { return art.get.call(this); },
        set(html) {
          const host = this.host;
          if (!p.min && host?.isConnected && host.style) {
            const h = host.getBoundingClientRect().height;
            if (h && PebsPosition.rollbar(host).scrollTop >= 1) {
              p.min = { alt: host.style.minHeight };
              host.style.minHeight = `${Math.round(h)}px`;
            }
          }
          art.set.call(this, html);
        },
      });
    }

    // Die neue ha-card, solange sie ihren Inhalt noch nicht zeigt (Lit zeichnet erst im nächsten Schritt)
    unfertig() {
      const k = this.wurzel.querySelector("ha-card");
      return k?.shadowRoot && !k.shadowRoot.querySelector("slot") ? k : null;
    }

    tippen(ev) {
      const jetzt = Date.now();
      if (ev.type !== "pointerdown" && this.halt && jetzt - this.halt.seit < 800) return; // schon gemerkt
      const host = this.wurzel.host;
      if (!host?.isConnected) return;
      const pfad = ev.composedPath?.() || [];
      const ziel = pfad.find((n) => n?.nodeType === 1 && n.getRootNode?.() === this.wurzel);
      const kette = [];
      for (let el = ziel; el && kette.length < 8; el = el.parentElement) {
        const k = this.eintrag(el);
        if (k) kette.push(k);
      }
      // Eindeutige Merkmale (data-…, id) zuerst: Klassen allein treffen nach dem Aufklappen leicht die nächste Zeile
      kette.sort((a, b) => b.sel.includes("[") - a.sel.includes("["));
      const oben = this.obenFinden();
      if (oben) kette.push(oben); // zur Not: was oben im Bild ist
      const weiter = pfad.find((n) => n?.nodeType === 1 && n.hasAttribute?.("data-pebs-weiter"));
      const fest = weiter ? this.darueber(weiter) : null;
      if (fest) kette.splice(0, kette.length, fest);
      if (!kette.length) return;
      PebsPosition.alle.add(this);
      this.anschliessen();
      this.mindestEnde();
      this.halt = { kette, seit: jetzt, ende: jetzt + PebsPosition.FENSTER, max: jetzt + PebsPosition.MAX,
        hoehe: host.getBoundingClientRect().height || 0 };
      this.wecker();
    }

    // Was über einem Knopf „Weitere zeigen“ steht (am Knopf hochsteigen, bis davor etwas mit Merkmal kommt)
    darueber(knopf) {
      for (let n = knopf; n && n.getRootNode?.() === this.wurzel; n = n.parentElement) {
        const oben = n.getBoundingClientRect().top;
        for (let v = n.previousElementSibling; v; v = v.previousElementSibling) {
          const k = v.getBoundingClientRect().bottom <= oben + 1 ? this.eintrag(v) : null;
          if (k) return { ...k, danach: null, davor: null };
        }
      }
      return null;
    }

    eintrag(el) {
      const sel = PebsPosition.merkmal(el);
      if (!sel) return null;
      const r = el.getBoundingClientRect();
      if (!r.height && !r.width) return null;
      return { sel, nr: this.nummer(el, sel), top: r.top, danach: this.nachbar(el, "nextElementSibling"),
        davor: this.nachbar(el, "previousElementSibling") };
    }

    nachbar(el, richtung) {
      let n = el[richtung];
      for (let i = 0; n && i < 6; i += 1, n = n[richtung]) {
        const sel = PebsPosition.merkmal(n);
        const r = n.getBoundingClientRect();
        if (sel && (r.height || r.width)) return { sel, nr: this.nummer(n, sel), top: r.top };
      }
      return null;
    }

    nummer(el, sel) {
      try {
        return Math.max(0, [...this.wurzel.querySelectorAll(sel)].indexOf(el));
      } catch (_e) {
        return 0;
      }
    }

    finden(sel, nr) {
      try {
        return this.wurzel.querySelectorAll(sel)[nr] || null;
      } catch (_e) {
        return null;
      }
    }

    // Nach dem Neuzeichnen (MutationObserver – noch vor dem nächsten Bild)
    neu(versuch = 0) {
      const jetzt = Date.now();
      if (this.halt && jetzt > this.halt.ende) this.loslassen(false);
      const host = this.wurzel.host;
      if (!host?.isConnected) {
        this.mindestEnde();
        return;
      }
      const karte = versuch < 5 ? this.unfertig() : null;
      if (karte) { // erst messen, wenn die ha-card fertig ist – noch vor dem nächsten Bild, notfalls im nächsten
        const weiter = () => this.neu(versuch + 1);
        if (versuch < 4) Promise.resolve(karte.updateComplete).then(weiter, weiter);
        else requestAnimationFrame(weiter);
        return;
      }
      PebsPosition.alle.add(this);
      this.anschliessen(); // ab jetzt merkt sich der Baustein beim Rollen, was oben im Bild ist
      if (jetzt < this.frei) {
        // die Karte rollt gerade selbst (zeigen) – nichts festhalten
      } else if (this.halt) {
        this.halt.ende = Math.min(this.halt.max, Math.max(this.halt.ende, jetzt + PebsPosition.NACHLAUF));
        this.mindestHalten(); // erst die Höhe halten, dann messen – sonst rollt der Browser schon nach oben
        if (this.halten(this.halt.kette, true)) this.mindestEnde();
        this.wecker();
      } else if (this.oben && jetzt - this.bewegt > 400 && jetzt - this.gerollt > 200) {
        this.halten([this.oben], false); // nicht, während die Seite noch rollt (Schwung nach dem Wischen)
      }
      if (!this.halt) this.mindestEnde();
      this.oben = this.obenFinden();
    }

    halten(kette, tipp) {
      for (const k of kette) {
        let el = this.finden(k.sel, k.nr);
        let soll = k.top;
        if (!el && k.danach) el = this.finden(k.danach.sel, k.danach.nr); // das Nächste rückt an die Stelle
        if (!el && k.davor) {
          el = this.finden(k.davor.sel, k.davor.nr);
          soll = k.davor.top;
        }
        if (!el) continue;
        const r = el.getBoundingClientRect();
        if (!r.height && !r.width) continue;
        const dy = r.top - soll;
        if (Math.abs(dy) < 1) return true;
        const { s, bewegt } = PebsPosition.rollen(this.wurzel.host, dy, false);
        if (Math.abs(bewegt) >= 1 && Math.abs(el.getBoundingClientRect().top - r.top) < 0.5) {
          // bleibt beim Rollen stehen (z. B. in einem Fenster über der Seite): zurück, das Nächste versuchen
          try {
            s.scrollBy({ top: -bewegt, behavior: "instant" });
          } catch (_e) {
            s.scrollTop -= bewegt;
          }
          continue;
        }
        return true;
      }
      return !tipp;
    }

    // Was oben im Bild ist (nur wenn die Karte oben aus dem Bild ragt)
    obenFinden() {
      const host = this.wurzel.host;
      if (!host?.isConnected || typeof this.wurzel.elementFromPoint !== "function") return null;
      const kopf = PebsPosition.kopf(host);
      const h = host.getBoundingClientRect();
      if (h.top >= kopf || h.bottom <= kopf + 20) return null;
      const x = Math.min(Math.max(h.left + h.width / 2, 1), (window.innerWidth || 1) - 1);
      let el = this.wurzel.elementFromPoint(x, kopf + 12);
      for (; el && el.getRootNode?.() === this.wurzel; el = el.parentElement) {
        const k = this.eintrag(el);
        if (k) return k;
      }
      return null;
    }

    anschliessen() {
      const s = PebsPosition.rollbar(this.wurzel.host);
      if (s === this.box) return;
      const auf = s === document.scrollingElement || s === document.documentElement ? window : s;
      if (this.box) (this.box === document.scrollingElement || this.box === document.documentElement ? window : this.box)
        .removeEventListener("scroll", this.beimRollen);
      this.beimRollen = this.beimRollen || (() => {
        this.gerollt = Date.now();
        if (this.bild) return;
        this.bild = requestAnimationFrame(() => {
          this.bild = 0;
          if (!this.halt) this.oben = this.obenFinden();
        });
      });
      auf.addEventListener("scroll", this.beimRollen, { passive: true });
      this.box = s;
    }

    mindestHalten() {
      const host = this.wurzel.host;
      if (this.min || !host?.style || !this.halt?.hoehe) return;
      this.min = { alt: host.style.minHeight };
      host.style.minHeight = `${Math.round(this.halt.hoehe)}px`;
    }

    mindestEnde() {
      const host = this.wurzel.host;
      if (!this.min) return;
      if (host?.style) host.style.minHeight = this.min.alt;
      this.min = null;
    }

    wecker() {
      clearTimeout(this.uhr);
      const h = this.halt;
      if (!h) return;
      this.uhr = setTimeout(() => {
        if (this.halt === h && Date.now() >= h.ende) this.loslassen();
        else if (this.halt === h) this.wecker();
      }, Math.max(50, h.ende - Date.now() + 20));
    }

    loslassen(freigeben = true) {
      this.halt = null;
      clearTimeout(this.uhr);
      if (freigeben) this.mindestEnde();
    }
  }
  PebsPosition.gebunden = new WeakMap();
  PebsPosition.alle = new Set();
  PebsPosition.angemeldet = false;
  PebsPosition.FENSTER = 2500; // so lange nach dem Tippen hält der Baustein fest …
  PebsPosition.NACHLAUF = 1500; // … und nach jedem Neuzeichnen noch so lange (die Antwort des Diensts kommt später) …
  PebsPosition.MAX = 10000; // … höchstens aber so lange

  // ------------------------------------------------------------------ Rückmeldung beim Speichern (gleich in allen peBs-Karten)
  // Der gedrückte Knopf blinkt „Wird gespeichert …“, danach steht dort „✓ Gespeichert“ oder „✗ Nicht gespeichert“ mit dem
  // Grund darunter. Der Zustand hängt am Merkmal des Knopfs (Aktion, Formular, Kennung, Beschriftung) und übersteht so
  // das Neuzeichnen der Karte. arbeit() meldet: false = nicht gespeichert, Text = nicht gespeichert mit Grund,
  // Fehler werfen = nicht gespeichert mit Fehlertext, null = abgebrochen bzw. Rückfrage (keine Anzeige),
  // alles andere = gespeichert.
  class PebsSpeichern {
    constructor(wurzel) {
      this.wurzel = wurzel;
      this.stand = null;
      this.geaendert = new Set();
      try {
        const blatt = new CSSStyleSheet();
        blatt.replaceSync(PebsSpeichern.STIL);
        wurzel.adoptedStyleSheets = [...wurzel.adoptedStyleSheets, blatt];
      } catch (e) {
        /* ohne eigenen Stil: nur der Text am Knopf wechselt */
      }
      this.beobachter = typeof MutationObserver === "undefined" ? null : new MutationObserver(() => this.anwenden());
    }

    static merkmal(knopf) {
      const attr = (el) => [...el.attributes]
        .filter((a) => /^(data-|id$|name$|value$|type$)/.test(a.name))
        .map((a) => `${a.name}=${a.value}`).join(",");
      const teile = [`${knopf.tagName}[${attr(knopf)}]`];
      const form = knopf.closest("form");
      if (form) {
        teile.push(`form[${attr(form)}]`);
        form.querySelectorAll('input[type="hidden"]').forEach((i) => teile.push(`${i.name}=${i.value}`));
      }
      for (let el = knopf.parentElement; el; el = el.parentElement) {
        const d = el.dataset || {};
        if (el !== form && (d.id || d.key || d.uid)) {
          teile.push(`${el.tagName}[${d.id || ""},${d.key || ""},${d.uid || ""}]`);
          break;
        }
      }
      teile.push(knopf._pebsSp ? knopf._pebsSp.text : (knopf.textContent || "").trim());
      return teile.join("|");
    }

    // arbeit ausführen und den Stand am Knopf zeigen; texte: {laeuft, ok, fehler} ersetzt die Standardtexte
    async speichern(knopf, arbeit, texte = {}) {
      if (!knopf || !knopf.isConnected) return arbeit();
      const merkmal = PebsSpeichern.merkmal(knopf);
      if (this.stand && this.stand.merkmal === merkmal && this.stand.phase === "laeuft") return undefined; // läuft schon
      this.beenden();
      const s = {
        merkmal, phase: "laeuft", grund: "",
        texte: { laeuft: "Wird gespeichert …", ok: "✓ Gespeichert", fehler: "✗ Nicht gespeichert", ...texte },
      };
      this.stand = s;
      this.anwenden();
      const beginn = Date.now();
      let ergebnis;
      let grund = "";
      try {
        ergebnis = await arbeit();
      } catch (e) {
        ergebnis = false;
        grund = String(e?.message || e || "");
      }
      if (ergebnis === null && !grund) {
        if (this.stand === s) this.beenden();
        return null;
      }
      if (typeof ergebnis === "string") grund = ergebnis;
      const ok = ergebnis !== false && typeof ergebnis !== "string" && !grund;
      const rest = 450 - (Date.now() - beginn); // „Wird gespeichert …“ kurz sichtbar lassen
      if (rest > 0) await new Promise((fertig) => setTimeout(fertig, rest));
      if (this.stand !== s) return ergebnis;
      s.phase = ok ? "ok" : "fehler";
      s.grund = ok ? "" : grund;
      this.anwenden();
      clearTimeout(this.uhr);
      this.uhr = setTimeout(() => {
        if (this.stand === s) this.beenden();
      }, ok ? 2500 : 6000);
      return ergebnis;
    }

    anwenden() {
      const s = this.stand;
      if (!s || !this.wurzel) return;
      this.beobachter?.disconnect();
      try {
        for (const k of this.wurzel.querySelectorAll("button")) {
          const merk = k._pebsSp ? k._pebsSp.merkmal : PebsSpeichern.merkmal(k);
          if (merk === s.merkmal) this.zeigen(k, s);
        }
      } finally {
        this.beobachter?.observe(this.wurzel, { childList: true, subtree: true });
      }
    }

    zeigen(k, s) {
      if (!k._pebsSp) {
        k._pebsSp = { merkmal: s.merkmal, html: k.innerHTML, text: (k.textContent || "").trim(), phase: "" };
        this.geaendert.add(k);
      }
      if (k._pebsSp.phase === s.phase) return;
      k._pebsSp.phase = s.phase;
      k.classList.remove("pebs-sp-laeuft", "pebs-sp-ok", "pebs-sp-fehler");
      k.classList.add(`pebs-sp-${s.phase}`);
      k.textContent = s.texte[s.phase];
      if (s.phase === "laeuft") k.setAttribute("aria-busy", "true");
      else k.removeAttribute("aria-busy");
      // Liegt der Knopf nach dem Neuzeichnen in einem zugeklappten Bereich, steht der Stand an dessen Überschrift
      let zu = null;
      for (let el = k.parentElement; el && el !== this.wurzel; el = el.parentElement) {
        if (el.tagName === "DETAILS" && !el.open) zu = el;
      }
      const ueberschrift = zu && zu.querySelector(":scope > summary");
      k._pebsSpMarke?.remove();
      k._pebsSpMarke = null;
      if (ueberschrift) {
        const m = document.createElement("span");
        m.className = `pebs-sp-marke pebs-sp-${s.phase}`;
        m.textContent = s.texte[s.phase];
        ueberschrift.appendChild(m);
        k._pebsSpMarke = m;
      }
      k._pebsSpGrund?.remove();
      if (s.phase === "fehler" && s.grund) {
        const g = document.createElement("span");
        g.className = "pebs-sp-grund";
        g.setAttribute("role", "alert");
        g.textContent = s.grund;
        if (k.parentElement) k.parentElement.appendChild(g); // unter die Knopfreihe, nicht zwischen die Knöpfe
        else k.insertAdjacentElement("afterend", g);
        k._pebsSpGrund = g;
      }
    }

    beenden() {
      clearTimeout(this.uhr);
      this.stand = null;
      this.beobachter?.disconnect();
      for (const k of this.geaendert) {
        k._pebsSpGrund?.remove();
        k._pebsSpMarke?.remove();
        if (k.isConnected && k._pebsSp) {
          k.innerHTML = k._pebsSp.html;
          k.classList.remove("pebs-sp-laeuft", "pebs-sp-ok", "pebs-sp-fehler");
          k.removeAttribute("aria-busy");
        }
        delete k._pebsSp;
        delete k._pebsSpGrund;
        delete k._pebsSpMarke;
      }
      this.geaendert.clear();
    }
  }
  PebsSpeichern.STIL = `
    .pebs-sp-laeuft { pointer-events:none; cursor:progress; animation:pebs-sp-blinken .9s ease-in-out infinite; }
    .pebs-sp-ok { background:var(--success-color, #43a047) !important; border-color:var(--success-color, #43a047) !important; color:#fff !important; }
    .pebs-sp-fehler { background:var(--error-color, #db4437) !important; border-color:var(--error-color, #db4437) !important; color:#fff !important; }
    .pebs-sp-marke { display:inline-block; margin-left:8px; padding:1px 8px; border-radius:10px; font-size:.78rem; font-weight:600; vertical-align:middle; }
    .pebs-sp-grund { display:block; flex-basis:100%; margin-top:4px; color:var(--error-color, #db4437); font-size:.8rem; line-height:1.3; }
    @keyframes pebs-sp-blinken { 50% { opacity:.35; } }
    @media (prefers-reduced-motion: reduce) { .pebs-sp-laeuft { animation:none; opacity:.6; } }
  `;

  // ------------------------------------------------------------------ Animierter Aktualisieren-Knopf (gleich in allen peBs-Karten)
  // Knöpfe, die Daten neu holen, tragen data-pebs-ak. Gedrückt dreht sich das ⟳, ein Lichtstreifen läuft über den Knopf und
  // dort steht „Wird aktualisiert …“; danach steht kurz „Aktualisiert“ mit ✓ (grün) oder „Nicht aktualisiert“ (rot, Grund
  // darunter). Läuft eine Aktualisierung im Hintergrund (Zeitplan, anderes Gerät), setzt die Karte data-pebs-ak="laeuft" –
  // dann dreht sich der Knopf ebenso (ohne ✓ am Ende). Der Zustand hängt am Merkmal des Knopfs (Aktion,
  // Kennung, Beschriftung) und übersteht das Neuzeichnen der Karte; die Drehung läuft dabei ohne Sprung weiter. Eigene
  // Texte: data-pebs-ak-text="Wird eingelesen …|Eingelesen|Nicht eingelesen" am Knopf oder optionen beim Drücken.
  // Einbinden: PebsAktualisieren.anbinden(shadowRoot) – auch für Fenster mit eigener Wurzel; mehrfaches Anbinden schadet nicht.
  // Drücken: PebsAktualisieren.anbinden(wurzel).aktualisieren(knopf, arbeit, optionen). arbeit() meldet: false = nicht
  // aktualisiert, Text = nicht aktualisiert mit Grund, Fehler werfen = nicht aktualisiert mit Fehlertext, null = abgebrochen
  // (keine Anzeige), alles andere = aktualisiert. optionen: { laeuft, ok, fehler } ersetzt die Texte; warten (ms, Standard
  // 15 s): so lange weiterdrehen, wie die Karte den Knopf danach noch als laufend zeigt.
  class PebsAktualisieren {
    static anbinden(wurzel) {
      if (!wurzel) return null;
      let a = PebsAktualisieren.gebunden.get(wurzel);
      if (!a) {
        a = new PebsAktualisieren(wurzel);
        PebsAktualisieren.gebunden.set(wurzel, a);
      }
      return a;
    }

    constructor(wurzel) {
      this.wurzel = wurzel;
      this.staende = new Map(); // Merkmal → { phase, beginn, texte, grund }
      this.extern = new Map(); // Merkmal → Beginn einer Aktualisierung, die die Karte als laufend zeigt
      this.geaendert = new Set();
      try {
        const blatt = new CSSStyleSheet();
        blatt.replaceSync(PebsAktualisieren.STIL);
        wurzel.adoptedStyleSheets = [...wurzel.adoptedStyleSheets, blatt];
      } catch (e) {
        /* ohne eigenen Stil: nur Symbol und Text wechseln */
      }
      this.beobachter = typeof MutationObserver === "undefined" ? null : new MutationObserver(() => this.anwenden());
      this.anwenden();
    }

    static merkmal(knopf) {
      if (knopf._pebsAk) return knopf._pebsAk.merkmal;
      const attr = (el) => [...el.attributes]
        .filter((a) => /^(data-|id$|name$|value$|type$)/.test(a.name) && !a.name.startsWith("data-pebs-"))
        .map((a) => `${a.name}=${a.value}`).join(",");
      const teile = [`${knopf.tagName}[${attr(knopf)}]`];
      for (let el = knopf.parentElement; el; el = el.parentElement) {
        const d = el.dataset || {};
        if (d.id || d.key || d.uid) {
          teile.push(`${el.tagName}[${d.id || ""},${d.key || ""},${d.uid || ""}]`);
          break;
        }
      }
      teile.push((knopf.textContent || "").trim());
      return teile.join("|");
    }

    static texte(knopf, s) {
      const [laeuft, ok, fehler] = String(knopf.getAttribute("data-pebs-ak-text") || "").split("|");
      const eigen = Object.fromEntries(Object.entries({ laeuft, ok, fehler }).filter(([, t]) => t));
      return { ...PebsAktualisieren.TEXTE, ...eigen, ...(s ? s.texte : {}) };
    }

    // Zeigt die Karte den Knopf (nach dem Neuzeichnen) als laufend?
    laeuftExtern(merkmal) {
      if (typeof this.wurzel.querySelectorAll !== "function") return false;
      return [...this.wurzel.querySelectorAll('[data-pebs-ak="laeuft"]')].some((k) => PebsAktualisieren.merkmal(k) === merkmal);
    }

    // arbeit ausführen und den Stand am Knopf zeigen
    async aktualisieren(knopf, arbeit, optionen = {}) {
      if (!knopf || !knopf.isConnected) return arbeit();
      if (!knopf.hasAttribute("data-pebs-ak")) knopf.setAttribute("data-pebs-ak", "");
      const merkmal = PebsAktualisieren.merkmal(knopf);
      const alt = this.staende.get(merkmal);
      if (alt && alt.phase === "laeuft") return undefined; // läuft schon
      clearTimeout(alt?.uhr);
      const { warten = 15000, ...texte } = optionen || {};
      const s = { merkmal, phase: "laeuft", beginn: this.extern.get(merkmal) ?? Date.now(), grund: "", texte };
      this.staende.set(merkmal, s);
      this.anwenden();
      const start = Date.now();
      let ergebnis;
      let grund = "";
      try {
        ergebnis = await arbeit();
      } catch (e) {
        ergebnis = false;
        grund = String(e?.message || e || "");
      }
      if (ergebnis === null && !grund) {
        if (this.staende.get(merkmal) === s) this.loesen(merkmal);
        return null;
      }
      if (typeof ergebnis === "string") grund = ergebnis;
      const ok = ergebnis !== false && typeof ergebnis !== "string" && !grund;
      const rest = 1000 - (Date.now() - start); // mindestens eine Umdrehung – man sieht, dass der Druck ankam
      if (rest > 0) await new Promise((fertig) => setTimeout(fertig, rest));
      // Zeigt die Karte noch „läuft“ (Arbeit im Hintergrund), weiterdrehen, bis sie fertig meldet
      const bis = Date.now() + warten;
      while (ok && this.staende.get(merkmal) === s && Date.now() < bis && this.laeuftExtern(merkmal)) {
        await new Promise((fertig) => setTimeout(fertig, 250));
      }
      if (this.staende.get(merkmal) !== s) return ergebnis;
      this.extern.delete(merkmal); // das ✓ kommt von hier, nicht noch einmal vom Ende im Hintergrund
      s.phase = ok ? "ok" : "fehler";
      s.grund = ok ? "" : grund;
      this.anwenden();
      s.uhr = setTimeout(() => {
        if (this.staende.get(merkmal) === s) this.loesen(merkmal);
      }, ok ? 2200 : 6000);
      return ergebnis;
    }

    loesen(merkmal) {
      clearTimeout(this.staende.get(merkmal)?.uhr);
      this.staende.delete(merkmal);
      this.anwenden();
    }

    anwenden() {
      if (!this.wurzel || typeof this.wurzel.querySelectorAll !== "function") return;
      this.beobachter?.disconnect();
      try {
        const jetzt = Date.now();
        const knoepfe = [...this.wurzel.querySelectorAll("[data-pebs-ak]")];
        const gesehen = new Map(); // Merkmal → läuft laut Karte
        for (const k of knoepfe) {
          const m = PebsAktualisieren.merkmal(k);
          gesehen.set(m, gesehen.get(m) || k.getAttribute("data-pebs-ak") === "laeuft");
        }
        // Lauf im Hintergrund zu Ende (oder Knopf nicht mehr zu sehen): einfach wieder normal – das ✓ gibt es nur nach dem Drücken
        for (const m of this.extern.keys()) {
          if (!gesehen.get(m)) this.extern.delete(m);
        }
        for (const [m, laeuft] of gesehen) {
          if (laeuft && !this.extern.has(m)) this.extern.set(m, this.staende.get(m)?.beginn ?? jetzt);
        }
        for (const k of this.geaendert) {
          if (!k.isConnected) {
            k._pebsAkGrund?.remove();
            this.geaendert.delete(k);
          }
        }
        for (const k of knoepfe) {
          const m = PebsAktualisieren.merkmal(k);
          const s = this.staende.get(m);
          const phase = s ? s.phase : this.extern.has(m) ? "laeuft" : "";
          this.zeigen(k, phase, s, s?.beginn ?? this.extern.get(m) ?? jetzt);
        }
      } finally {
        this.beobachter?.observe(this.wurzel, { childList: true, subtree: true, attributes: true, attributeFilter: ["data-pebs-ak"] });
      }
    }

    zeigen(k, phase, s, beginn) {
      if (!phase) {
        if (k._pebsAk) this.zuruecksetzen(k);
        return;
      }
      const grund = phase === "fehler" && s ? s.grund : "";
      if (!k._pebsAk) {
        k._pebsAk = {
          merkmal: PebsAktualisieren.merkmal(k), html: k.innerHTML, phase: "", grund: "",
          titel: k.getAttribute("title"), aria: k.getAttribute("aria-label"),
        };
        this.geaendert.add(k);
      }
      if (k._pebsAk.phase === phase && k._pebsAk.grund === grund) return;
      if (phase === "laeuft" && k._pebsAk.phase !== "laeuft") {
        k.style.setProperty("--pebs-ak-phase", `-${(Date.now() - beginn) % 1000}ms`); // Drehung ohne Sprung fortsetzen
      }
      k._pebsAk.phase = phase;
      k._pebsAk.grund = grund;
      const texte = PebsAktualisieren.texte(k, s);
      const vorlage = document.createElement("template");
      vorlage.innerHTML = k._pebsAk.html;
      const inhalt = vorlage.content;
      const symbol = { laeuft: "mdi:refresh", ok: "mdi:check", fehler: "mdi:alert-circle-outline" }[phase];
      let ikon = inhalt.querySelector("ha-icon");
      if (!ikon) {
        ikon = document.createElement("ha-icon");
        const anderes = inhalt.querySelector("ha-svg-icon, svg");
        if (anderes) anderes.replaceWith(ikon);
        else inhalt.prepend(ikon);
      }
      ikon.setAttribute("icon", symbol);
      ikon.classList.add("pebs-ak-ikon");
      // Beschriftung: der erste Text außerhalb des Symbols bekommt den neuen Text (Leerzeichen davor und danach bleiben),
      // weitere Texte werden leer
      let beschriftet = false;
      const gang = document.createTreeWalker(inhalt, NodeFilter.SHOW_TEXT);
      for (let t = gang.nextNode(); t; t = gang.nextNode()) {
        if (ikon.contains(t) || !t.nodeValue.trim()) continue;
        const [, vor, , nach] = t.nodeValue.match(/^(\s*)([\s\S]*?)(\s*)$/);
        t.nodeValue = beschriftet ? "" : vor + texte[phase] + nach;
        beschriftet = true;
      }
      k.replaceChildren(inhalt);
      k.classList.remove("pebs-ak-laeuft", "pebs-ak-ok", "pebs-ak-fehler");
      k.classList.add(`pebs-ak-${phase}`);
      k.classList.toggle("pebs-ak-rund", !beschriftet);
      if (phase === "laeuft") k.setAttribute("aria-busy", "true");
      else k.removeAttribute("aria-busy");
      const titel = grund ? `${texte[phase]}: ${grund}` : texte[phase];
      k.setAttribute("title", titel);
      if (!beschriftet) k.setAttribute("aria-label", titel);
      k._pebsAkGrund?.remove();
      k._pebsAkGrund = null;
      if (grund && beschriftet) {
        const g = document.createElement("span");
        g.className = "pebs-ak-grund";
        g.setAttribute("role", "alert");
        g.textContent = grund;
        if (k.parentElement) k.parentElement.appendChild(g); // unter die Knopfreihe, nicht zwischen die Knöpfe
        else k.insertAdjacentElement("afterend", g);
        k._pebsAkGrund = g;
      }
    }

    zuruecksetzen(k) {
      const a = k._pebsAk;
      k._pebsAkGrund?.remove();
      k.innerHTML = a.html;
      k.classList.remove("pebs-ak-laeuft", "pebs-ak-ok", "pebs-ak-fehler", "pebs-ak-rund");
      k.removeAttribute("aria-busy");
      k.style.removeProperty("--pebs-ak-phase");
      if (a.titel === null) k.removeAttribute("title");
      else k.setAttribute("title", a.titel);
      if (a.aria === null) k.removeAttribute("aria-label");
      else k.setAttribute("aria-label", a.aria);
      delete k._pebsAk;
      delete k._pebsAkGrund;
      this.geaendert.delete(k);
    }
  }
  PebsAktualisieren.gebunden = new WeakMap();
  PebsAktualisieren.TEXTE = { laeuft: "Wird aktualisiert …", ok: "Aktualisiert", fehler: "Nicht aktualisiert" };
  PebsAktualisieren.STIL = `
    [data-pebs-ak] { transition:transform .12s ease, background-color .25s ease, border-color .25s ease, color .25s ease; }
    [data-pebs-ak]:active { transform:scale(.94); }
    [data-pebs-ak] ha-icon { display:inline-flex; transition:transform .45s ease; }
    @media (hover: hover) {
      [data-pebs-ak]:not(.pebs-ak-laeuft, .pebs-ak-ok, .pebs-ak-fehler, :disabled):hover ha-icon { transform:rotate(180deg); }
    }
    .pebs-ak-laeuft, .pebs-ak-ok, .pebs-ak-fehler { position:relative; overflow:hidden; opacity:1 !important; }
    .pebs-ak-laeuft { pointer-events:none; cursor:progress; }
    .pebs-ak-laeuft .pebs-ak-ikon { animation:pebs-ak-drehen 1s linear infinite; animation-delay:var(--pebs-ak-phase, 0ms); }
    .pebs-ak-laeuft:not(.pebs-ak-rund)::after {
      content:""; position:absolute; inset:0; border-radius:inherit; pointer-events:none;
      background:linear-gradient(105deg, transparent 30%, rgba(255,255,255,.5) 50%, transparent 70%) no-repeat;
      background:linear-gradient(105deg, transparent 30%, color-mix(in srgb, currentColor 40%, transparent) 50%, transparent 70%) no-repeat;
      background-size:250% 100%; animation:pebs-ak-streifen 1.4s ease-in-out infinite;
    }
    .pebs-ak-laeuft.pebs-ak-rund { color:var(--primary-color, #03a9f4) !important; animation:pebs-ak-puls 1.2s ease-out infinite; }
    .pebs-ak-ok { background:var(--success-color, #43a047) !important; border-color:var(--success-color, #43a047) !important; color:#fff !important; }
    .pebs-ak-fehler { background:var(--error-color, #db4437) !important; border-color:var(--error-color, #db4437) !important; color:#fff !important;
      animation:pebs-ak-wackeln .45s ease-in-out; }
    .pebs-ak-ok .pebs-ak-ikon { animation:pebs-ak-hupf .5s cubic-bezier(.3, 1.6, .5, 1) both; }
    .pebs-ak-grund { display:block; flex-basis:100%; margin-top:4px; color:var(--error-color, #db4437); font-size:.8rem; line-height:1.3; }
    @keyframes pebs-ak-drehen { to { transform:rotate(360deg); } }
    @keyframes pebs-ak-streifen { from { background-position:130% 0; } to { background-position:-30% 0; } }
    @keyframes pebs-ak-puls {
      from { box-shadow:0 0 0 0 rgba(3, 169, 244, .45); box-shadow:0 0 0 0 color-mix(in srgb, var(--primary-color, #03a9f4) 45%, transparent); }
      to { box-shadow:0 0 0 10px rgba(3, 169, 244, 0); box-shadow:0 0 0 10px color-mix(in srgb, var(--primary-color, #03a9f4) 0%, transparent); }
    }
    @keyframes pebs-ak-hupf { from { transform:scale(.2) rotate(-120deg); opacity:0; } to { transform:none; opacity:1; } }
    @keyframes pebs-ak-wackeln { 20%, 60% { transform:translateX(-3px); } 40%, 80% { transform:translateX(3px); } }
    @media (prefers-reduced-motion: reduce) {
      .pebs-ak-laeuft .pebs-ak-ikon { animation-duration:2.5s; }
      .pebs-ak-laeuft::after, .pebs-ak-laeuft.pebs-ak-rund, .pebs-ak-ok .pebs-ak-ikon, .pebs-ak-fehler { animation:none; }
    }
  `;

  // ------------------------------------------------------------------ Zeile „Zuletzt aktualisiert“ (gleich in allen peBs-Karten)
  // Steht neben jedem Aktualisieren-Knopf: immer mit Datum und Uhrzeit, z. B. „Zuletzt aktualisiert: 27.12.2026, 17:13 Uhr“.
  // zeit: ISO-Text, Millisekunden oder leer (dann „noch nie“). Reiner Text ohne HTML.
  const pebsStand = (zeit) => {
    const d = new Date(typeof zeit === "string" ? zeit.trim().replace(/^(\d{4}-\d{2}-\d{2}) (?=\d)/, "$1T") : zeit || NaN);
    if (Number.isNaN(d.getTime())) return "Zuletzt aktualisiert: noch nie";
    const z = (n) => String(n).padStart(2, "0");
    return `Zuletzt aktualisiert: ${z(d.getDate())}.${z(d.getMonth() + 1)}.${d.getFullYear()}, ${z(d.getHours())}:${z(d.getMinutes())} Uhr`;
  };
  // ------------------------------------------------------------------ Ende „Animierter Aktualisieren-Knopf“

  // ------------------------------------------------------------------ Auf- und Zuklappen (gleich in allen peBs-Karten)
  // Jeder aufklappbare Bereich (<details>) zeigt rechts in seiner Überschrift einen Doppelpfeil als Markierung: nach unten =
  // lässt sich aufklappen, nach oben = ist offen. Die ganze Zeile der Überschrift reagiert auf Tipp und Klick, ein Tipp auf
  // eine offene Überschrift klappt den Bereich wieder zu. Ist ein Bereich offen, steht an seinem Ende die Zeile „Zuklappen“
  // mit Doppelpfeil nach oben – auch sie reagiert auf ganzer Breite. Danach rollt die Überschrift wieder ins Bild, falls sie
  // nach oben hinausgeschoben war. Am Aufbau der Karte ändert sich nichts: Pfeil und Zeile unten sind reine Gestaltung
  // (::after), der Tipp auf die Zeile unten wird an der Wurzel abgefangen; die Karte erfährt das Zuklappen wie gewohnt über
  // „toggle“. Ausnehmen: <details data-pebs-klapp="aus"> (z. B. Menüs, die nur wie ein Aufklapp-Bereich gebaut sind).
  // Bereiche mit eigenem Verfahren (die Karte merkt sich selbst, was offen ist, und zeichnet neu; ab 02.01.2027): In die Zeile
  // oben kommt ${PebsKlappen.kopf(offen)} – Doppelpfeil rechts, mit kopf(offen, true) steht davor „aufklappen“ bzw.
  // „zuklappen“, mit kopf(offen, false, true) sitzt der Pfeil oben (der aufgeklappte Inhalt steckt in derselben Zeile). Ans
  // Ende des offenen Bereichs kommt ${PebsKlappen.fuss(`data-aktion="…"`)} mit genau den data-Angaben der Zeile oben: eine
  // Zeile über die ganze Breite, die dasselbe auslöst; danach rollt die Zeile oben wieder ins Bild. Ein kleiner Knopf oder Link,
  // der darunter etwas aufklappt, bekommt ${PebsKlappen.kopfKlein(offen)}: kleiner Doppelpfeil hinter dem Text.
  // Einbinden: PebsKlappen.anbinden(shadowRoot) – auch für Fenster mit eigener Wurzel; mehrfaches Anbinden schadet nicht.
  class PebsKlappen {
    static anbinden(wurzel) {
      if (!wurzel) return null;
      let k = PebsKlappen.gebunden.get(wurzel);
      if (!k) {
        k = new PebsKlappen(wurzel);
        PebsKlappen.gebunden.set(wurzel, k);
      }
      return k;
    }

    constructor(wurzel) {
      this.wurzel = wurzel;
      try {
        const blatt = new CSSStyleSheet();
        blatt.replaceSync(PebsKlappen.stil());
        wurzel.adoptedStyleSheets = [...(wurzel.adoptedStyleSheets || []), blatt];
      } catch (e) {
        return; // ältere Browser oder Tests ohne echtes DOM: ohne Pfeil und ohne Zeile unten
      }
      if (typeof wurzel.addEventListener !== "function") return;
      wurzel.addEventListener("click", (e) => this.klick(e));
      wurzel.addEventListener("click", (e) => this.fussKlick(e), true);
      wurzel.addEventListener("keydown", (e) => {
        if (e.defaultPrevented || (e.key !== "Enter" && e.key !== " ") || !e.target?.classList?.contains("pebs-klapp-fuss")) return;
        e.preventDefault();
        e.target.click();
      });
    }

    // Angaben für die Zeile oben eines Bereichs mit eigenem Verfahren
    static kopf(auf, wort = false, innen = false) {
      return ` data-pebs-kopf="${auf ? "auf" : "zu"}"${wort ? " data-pebs-wort" : ""}${innen ? " data-pebs-innen" : ""}`;
    }

    // kleiner Doppelpfeil hinter einem Knopf oder Link, der darunter etwas aufklappt
    static kopfKlein(auf) {
      return ` data-pebs-auf="${auf ? "auf" : "zu"}"`;
    }

    // Zeile „Zuklappen“ unten; angaben = dieselben data-Angaben wie in der Zeile oben
    static fuss(angaben, text = "Zuklappen") {
      return `<div class="pebs-klapp-fuss" role="button" tabindex="0" ${angaben}>${text}</div>`;
    }

    // Tipp auf „Zuklappen“ unten: Die Karte klappt selbst zu (gleiche data-Angaben) – hier rollt nur die Zeile oben ins Bild
    fussKlick(e) {
      const f = e.target?.closest?.(".pebs-klapp-fuss");
      if (!f || typeof requestAnimationFrame !== "function") return;
      const daten = [...f.attributes].filter((a) => a.name.startsWith("data-") && !/^data-pebs-(kopf|auf|wort|innen|weiter)$/.test(a.name));
      if (!daten.length) return;
      const passt = (el) => daten.every((a) => el.getAttribute(a.name) === a.value);
      const wahl = daten.map((a) => `[${a.name}]`).join("");
      const zeigen = (rest) => {
        const kopf = [...this.wurzel.querySelectorAll(`[data-pebs-kopf]${wahl}, [data-pebs-auf]${wahl}`)].find(passt);
        if (kopf && (kopf.getAttribute("data-pebs-kopf") || kopf.getAttribute("data-pebs-auf")) === "zu") {
          if (typeof PebsPosition !== "undefined" && PebsPosition.zeigen) return PebsPosition.zeigen(kopf);
          const r = kopf.getBoundingClientRect();
          const hoehe = window.innerHeight || document.documentElement.clientHeight;
          if (r.top < 64 || r.top > hoehe - 40) kopf.scrollIntoView({ block: "center", behavior: "auto" });
        } else if (rest) setTimeout(() => zeigen(rest - 1), 120);
      };
      requestAnimationFrame(() => requestAnimationFrame(() => zeigen(5)));
    }

    // Ein Klick, der den Bereich selbst trifft (nicht seinen Inhalt), und zwar in der Zeile ganz unten
    klick(e) {
      const d = e.target;
      if (!d || d.localName !== "details" || !d.open || d.getAttribute("data-pebs-klapp") === "aus") return;
      if (!PebsKlappen.inZeileUnten(d, e.clientY)) return;
      e.preventDefault();
      d.open = false;
      const kopf = d.querySelector(":scope > summary") || d;
      const zeigen = () => {
        const r = kopf.getBoundingClientRect();
        const hoehe = window.innerHeight || document.documentElement.clientHeight;
        if (r.top < 64 || r.bottom > hoehe) kopf.scrollIntoView({ block: "center", behavior: "auto" });
      };
      if (typeof requestAnimationFrame === "function") requestAnimationFrame(zeigen);
      else zeigen();
    }

    static inZeileUnten(d, y) {
      const r = d.getBoundingClientRect();
      let hoehe = 40, rand = 0;
      try {
        const zeile = getComputedStyle(d, "::after"), eigen = getComputedStyle(d);
        const px = (v) => parseFloat(v) || 0;
        hoehe = (px(zeile.height) || 20) + px(zeile.paddingTop) + px(zeile.paddingBottom) + px(zeile.borderTopWidth);
        rand = px(eigen.paddingBottom) + px(eigen.borderBottomWidth);
      } catch (e) {
        /* dann mit den üblichen Maßen */
      }
      return y >= r.bottom - rand - hoehe - 1 && y <= r.bottom;
    }

    static pfeil(pfad) {
      const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path fill="#8a8a8a" d="${pfad}"/></svg>`;
      return `url("data:image/svg+xml,${encodeURIComponent(svg)}")`;
    }

    static stil() {
      const K = `details:not([data-pebs-klapp="aus"])`;
      const runter = PebsKlappen.pfeil("M16.59,5.59L18,7L12,13L6,7L7.41,5.59L12,10.17L16.59,5.59M16.59,11.59L18,13L12,19L6,13L7.41,11.59L12,16.17L16.59,11.59Z");
      const hoch = PebsKlappen.pfeil("M7.41,18.41L6,17L12,11L18,17L16.59,18.41L12,13.83L7.41,18.41M7.41,12.41L6,11L12,5L18,11L16.59,12.41L12,7.83L7.41,12.41Z");
      return `
        ${K} > summary { cursor: pointer; list-style: none; position: relative; box-sizing: border-box; padding-right: 30px;
          min-height: 28px; -webkit-tap-highlight-color: transparent; }
        ${K} > summary::-webkit-details-marker { display: none; }
        ${K} > summary::marker { content: ""; }
        ${K} > summary::after { content: ""; position: absolute; right: 4px; top: 50%; width: 22px; height: 22px;
          margin: -11px 0 0; padding: 0; border: 0; transform: none; background: ${runter} center / 22px 22px no-repeat; }
        ${K}[open] > summary::after { background-image: ${hoch}; }
        ${K}[open]::after { content: "Zuklappen"; display: block; box-sizing: content-box; height: 20px; line-height: 20px;
          margin: 8px 0 0; padding: 10px 30px 10px 4px; border-top: 1px solid var(--divider-color, rgba(127, 127, 127, 0.3));
          color: var(--secondary-text-color, #727272); font-size: 13px; font-weight: 400; text-align: left; cursor: pointer;
          background: ${hoch} right 4px center / 22px 22px no-repeat; -webkit-tap-highlight-color: transparent; }
        [data-pebs-kopf] { position: relative; box-sizing: border-box; cursor: pointer; padding-right: 34px !important;
          -webkit-tap-highlight-color: transparent; }
        [data-pebs-kopf][data-pebs-innen] { padding-right: 0 !important; }
        [data-pebs-kopf]::after { content: ""; position: absolute; right: 6px; top: 50%; width: 22px; height: 22px; margin: -11px 0 0;
          padding: 0; border: 0; transform: none; background: #8a8a8a; pointer-events: none;
          -webkit-mask: ${runter} center / 22px 22px no-repeat; mask: ${runter} center / 22px 22px no-repeat; }
        [data-pebs-kopf="auf"]::after { -webkit-mask-image: ${hoch}; mask-image: ${hoch}; }
        [data-pebs-kopf][data-pebs-innen]::after { top: 10px; margin: 0; }
        [data-pebs-kopf][data-pebs-wort] { padding-right: 112px !important; }
        [data-pebs-kopf][data-pebs-wort]::before { content: "aufklappen"; position: absolute; right: 31px; top: 50%; height: 20px;
          margin: -10px 0 0; line-height: 20px; font-size: 12px; font-weight: 600; color: var(--primary-color, #03a9f4);
          white-space: nowrap; pointer-events: none; }
        [data-pebs-kopf="auf"][data-pebs-wort]::before { content: "zuklappen"; }
        [data-pebs-kopf][data-pebs-wort]::after { background: var(--primary-color, #03a9f4); }
        [data-pebs-auf]::after { content: ""; display: inline-block; flex: none; width: 16px; height: 16px; margin: 0 -2px 0 4px; padding: 0;
          border: 0; vertical-align: -3px; background: currentColor; -webkit-mask: ${runter} center / 16px 16px no-repeat;
          mask: ${runter} center / 16px 16px no-repeat; }
        [data-pebs-auf="auf"]::after { -webkit-mask-image: ${hoch}; mask-image: ${hoch}; }
        :is(.kpi, .kachel)[data-pebs-auf] { position: relative; }
        :is(.kpi, .kachel)[data-pebs-auf]::after { position: absolute; top: 7px; right: 8px; margin: 0; background: #8a8a8a; }
        .pebs-klapp-fuss { display: block; box-sizing: border-box; width: 100%; margin: 8px 0 2px; padding: 8px 34px 8px 10px;
          min-height: 36px; line-height: 20px; border: 0; border-radius: 8px; font-size: 13px; font-weight: 600; text-align: left;
          color: var(--secondary-text-color, #727272); cursor: pointer; user-select: none; -webkit-user-select: none;
          background: ${hoch} right 6px center / 22px 22px no-repeat rgba(127, 127, 127, 0.14);
          -webkit-tap-highlight-color: transparent; }
        @media (max-width: 480px) {
          [data-pebs-kopf][data-pebs-wort] { padding-right: 34px !important; }
          [data-pebs-kopf][data-pebs-wort]::before { display: none; }
        }
      `;
    }
  }
  PebsKlappen.gebunden = new WeakMap();
  // ------------------------------------------------------------------ Ende „Auf- und Zuklappen“

  // ------------------------------------------------------------------ An Ort und Stelle aufklappen (gleich in allen peBs-Karten)
  // Was früher in einen anderen Reiter oder eine andere Karte sprang, öffnet sich direkt unter der angetippten Stelle (Regel vom
  // 02.01.2027: „so wenig wie möglich rumspringen“, springen darf nur der Weg in den Persönlichen Berater). Ein zweiter Tipp oder
  // „Zuklappen“ unten schließt wieder. Karte:
  // - PebsEinblenden.fuer(this) gibt die Instanz der Karte; im Konstruktor einmal .orte = "…" setzen (Selektoren, hinter deren
  //   nächstem Vorfahren des Auslösers der Bereich stehen soll) und .aktionen = (el) => true/false (wer bekommt den Doppelpfeil).
  // - Beim Antippen: .umschalten(el, () => html, laden) – html wird bei jedem Zeichnen neu geholt; laden (freiwillig, async) läuft
  //   einmal beim Öffnen, danach wird gezeichnet.
  // - Nach jedem Zeichnen der Karte, vor dem Anbinden der Klicks: .zeichnen(). Beim Wechsel des Reiters: .leeren().
  // Der Auslöser wird an seinen data-Angaben und seiner Nummer unter gleichen wiedererkannt, in Bereichen mit dem äußeren.
  class PebsEinblenden {
    static fuer(karte) {
      let e = PebsEinblenden.alle.get(karte);
      if (!e) {
        e = new PebsEinblenden(karte);
        PebsEinblenden.alle.set(karte, e);
      }
      return e;
    }

    constructor(karte) {
      this.karte = karte;
      this.offen = new Map();
      this.nr = 0;
      this.orte = ".knoepfe, .links, .chips, li, .klein, p";
      this.aktionen = null;
      try {
        const blatt = new CSSStyleSheet();
        blatt.replaceSync(`.pebs-ein { margin: 6px 0 10px; padding: 8px 10px; border: 2px solid var(--primary-color, #03a9f4); border-radius: 10px;
            background: var(--card-background-color, #fff); color: var(--primary-text-color, #212121); cursor: default; grid-column: 1 / -1; min-width: 0;
            box-sizing: border-box; text-align: left; }
          .pebs-ein .pebs-ein { border-width: 1px; } tr.pebs-ein-zeile > td { padding: 0 !important; }`);
        const w = karte.shadowRoot;
        w.adoptedStyleSheets = [...(w.adoptedStyleSheets || []), blatt];
      } catch (e) {
        /* ohne eigenen Stil (Tests ohne echtes DOM) */
      }
    }

    static daten(el) {
      return [...el.attributes].filter((a) => a.name.startsWith("data-") && !a.name.startsWith("data-pebs")).map((a) => [a.name, a.value]);
    }

    static merkmal(el) {
      return PebsEinblenden.daten(el).map((x) => x.join("=")).join("\n");
    }

    gleiche(innen, merkmal) {
      const w = innen || this.karte.shadowRoot;
      return [...w.querySelectorAll("[data-aktion], [data-a]")].filter((x) => !x.classList.contains("pebs-klapp-fuss") && (x.closest(".pebs-ein") || null) === (innen || null) && PebsEinblenden.merkmal(x) === merkmal);
    }

    neuZeichnen() {
      const k = this.karte;
      const f = k._darstellen || k._render || k._zeichnen;
      if (f) f.call(k);
    }

    zu(nr) {
      const weg = new Set([nr]);
      for (const [k, e] of this.offen) if (weg.has(e.innen)) weg.add(k);
      weg.forEach((k) => this.offen.delete(k));
    }

    leeren() {
      this.offen.clear();
    }

    umschalten(el, inhalt, laden = null) {
      const innen = el.closest(".pebs-ein");
      const in_ = innen ? Number(innen.getAttribute("data-pebs-ein")) : 0;
      if (innen && el.classList.contains("pebs-klapp-fuss")) {
        this.zu(in_);
        this.neuZeichnen();
        return;
      }
      const merkmal = PebsEinblenden.merkmal(el);
      const n = Math.max(0, this.gleiche(innen, merkmal).indexOf(el));
      const da = [...this.offen].find(([, e]) => e.innen === in_ && e.merkmal === merkmal && e.n === n);
      if (da) {
        this.zu(da[0]);
        this.neuZeichnen();
        return;
      }
      this.nr += 1;
      const nr = this.nr;
      this.offen.set(nr, { innen: in_, merkmal, n, inhalt, daten: PebsEinblenden.daten(el) });
      this.neuZeichnen();
      if (typeof PebsPosition !== "undefined") PebsPosition.zeigen(this.karte.shadowRoot.querySelector(`.pebs-ein[data-pebs-ein="${nr}"]`));
      if (laden) Promise.resolve(laden()).then(() => { if (this.offen.has(nr)) this.neuZeichnen(); });
    }

    zeichnen() {
      const w = this.karte.shadowRoot;
      if (!w || typeof w.querySelectorAll !== "function") return;
      w.querySelectorAll(".pebs-ein, tr.pebs-ein-zeile").forEach((x) => x.remove());
      this.marken(w);
      for (const [nr, e] of this.offen) {
        const innen = e.innen ? w.querySelector(`.pebs-ein[data-pebs-ein="${e.innen}"]`) : null;
        if (e.innen && !innen) continue;
        const el = this.gleiche(innen, e.merkmal)[e.n];
        if (!el) continue;
        for (const a of ["data-pebs-kopf", "data-pebs-auf"]) if (el.hasAttribute(a)) el.setAttribute(a, "auf");
        el.setAttribute("aria-expanded", "true");
        let html = "";
        try {
          html = e.inhalt();
        } catch (x) {
          html = `<div>Nicht darstellbar: ${String(x.message || x).replace(/[<&]/g, "")}</div>`;
        }
        const angaben = e.daten.map(([a, v]) => `${a}="${String(v).replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;")}"`).join(" ");
        const ruhig = e.daten.some(([a]) => a === "data-a") ? "data-a" : "data-aktion"; // Tipp auf den Inhalt löst außen nichts aus
        const kasten = `<div class="pebs-ein" data-pebs-ein="${nr}" ${ruhig}="nichts">${html}${PebsKlappen.fuss(angaben)}</div>`;
        const zeile = el.closest("tr");
        if (zeile) zeile.insertAdjacentHTML("afterend", `<tr class="pebs-ein-zeile"><td colspan="${zeile.children.length}">${kasten}</td></tr>`);
        else (el.hasAttribute("data-pebs-kopf") ? el : el.closest(this.orte) || el).insertAdjacentHTML("afterend", kasten);
        this.marken(w.querySelector(`.pebs-ein[data-pebs-ein="${nr}"]`));
      }
    }

    marken(ort) {
      if (!this.aktionen || !ort) return;
      for (const el of ort.querySelectorAll("[data-aktion], [data-a]")) {
        if (el.classList.contains("pebs-klapp-fuss") || el.hasAttribute("data-pebs-kopf") || el.hasAttribute("data-pebs-auf") || !this.aktionen(el)) continue;
        el.setAttribute("data-pebs-auf", "zu");
        el.setAttribute("aria-expanded", "false");
      }
    }
  }
  PebsEinblenden.alle = new WeakMap();
  // ------------------------------------------------------------------ Ende „An Ort und Stelle aufklappen“

  // ------------------------------------------------------------------ Fragezeichen und Zahnrad (gleich in allen peBs-Karten)
  // Über der Karte steht rechts außen eine schmale Zeile mit zwei Zeichen: Fragezeichen = Erklärungen (grün umrandet),
  // Zahnrad = Einstellungen (blau umrandet). Nur die Zeichen öffnen (nicht die Zeile, kein Pfeil nach unten); der Bereich
  // geht direkt darunter auf und schiebt die Karte nach unten. Oben und unten hat er je eine Zeile in der Rahmenfarbe mit
  // Pfeil nach oben, die auf ganzer Breite schließt. Die Erklärungen sind nach Abschnitten gegliedert (Balken über die
  // ganze Breite): „Zu den Einstellungen“ (nur solange sie offen sind), „Zum Reiter …“ (nur der gerade offene), „Allgemein“.
  // Muster: peBs FRITZ!Box-Infos 1.14.0 (Wünsche des Nutzers vom 30.12.2026); Stand des Bausteins: 30.12.2026.
  //
  // Einbinden (Karten, die alles neu zeichnen – shadowRoot.innerHTML = …):
  //   direkt nach dem Zeichnen, vor dem Anbinden der Klicks:
  //     PebsLeiste.zeichnen(this, { hilfe: () => [[titel, html], …], einst: () => html, geaendert: bool, neu: () => this._render() });
  //   hilfe  – Abschnitte der Erklärungen; leere fallen weg. Fehlt hilfe, gibt es kein Fragezeichen.
  //   einst  – eigene Einstellungen der Karte als HTML (wird in den blauen Bereich gesetzt). Fehlt einst, zeigt die Karte
  //            das Zahnrad nur, wenn „peBs Menü-Zahlen“ Schalter für sie hat (es fragt dann pebsEinstellungenPlatz() ab).
  //   einstHilfe – Erklärung zu den Einstellungen (HTML), steht bei offenen Einstellungen als erster Abschnitt.
  //   geaendert – oranger Punkt am Zahnrad (nicht gespeicherte Änderungen).
  //   schonen – true: Erklärungen und Einstellungen nur bei Änderung neu setzen, die Einstellungen nie, während darin
  //            getippt wird (für Karten, die nur Teile neu zeichnen und ihre Klicks an der Wurzel abfangen).
  //   neu    – zeichnet die Karte neu, wenn ein Bereich auf- oder zugeht. Fehlt neu (Karten, die ihr Gerüst nur einmal bauen),
  //            zeichnet nur der Baustein seine Zeile und Bereiche neu.
  //   In der Karte außerdem: pebsEinstellungenPlatz() { return PebsLeiste.platz(this); }
  // Der Baustein hält seine Zeile und die beiden Bereiche in einem eigenen Knoten und setzt ihn nach jedem Zeichnen wieder
  // an den Anfang – so überleben die Schalter von „peBs Menü-Zahlen“ das Neuzeichnen. Offen/zu merkt er sich selbst:
  // PebsLeiste.offen(karte, "einst" | "hilfe") und PebsLeiste.oeffnen(karte, name, auf = true, zeichnen = true).
  class PebsLeiste {
    static stand(karte) {
      return (karte._pl ||= { hilfe: false, einst: false, mz: 0, knoten: null, opt: {}, gebunden: false });
    }

    static offen(karte, name) { return !!PebsLeiste.stand(karte)[name === "hilfe" ? "hilfe" : "einst"]; }

    static oeffnen(karte, name, auf = true, zeichnen = true) {
      const p = PebsLeiste.stand(karte), n = name === "hilfe" ? "hilfe" : "einst";
      if (p[n] === !!auf) return;
      p[n] = !!auf;
      if (!zeichnen) return;
      if (typeof p.opt.neu === "function") p.opt.neu(); else PebsLeiste.zeichnen(karte, p.opt); // ohne „neu“ zeichnet nur der Baustein neu
    }

    // Für „peBs Menü-Zahlen“ (ab 2.14.0): Platz für seine Schalter, solange die Einstellungen offen sind
    static platz(karte) {
      const p = PebsLeiste.stand(karte), neu = !PebsLeiste.mzDa(p);
      p.mz = Date.now();
      if (neu && p.knoten) PebsLeiste.leiste(karte); // jetzt ist bekannt, dass es Schalter gibt: Zahnrad zeigen
      return p.einst && p.knoten ? p.knoten.querySelector("#pl-mz") : null;
    }

    static mzDa(p) { return Date.now() - p.mz < 20000; }

    static esc(s) { return String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c])); }

    static bauen(karte) {
      const p = PebsLeiste.stand(karte);
      if (p.knoten) return p.knoten;
      const k = p.knoten = document.createElement("div");
      k.id = "pl";
      const zu = (name, icon, text) => `<div id="pl-${name}" class="pl pl-${name}" hidden><button type="button" class="pl-zu" data-pl="${name}-zu" title="${text} schließen"><ha-icon icon="${icon}"></ha-icon><span>${text}</span><i class="pl-version"></i><b>▴</b></button><div id="pl-${name}-inhalt" class="pl-inhalt"></div>${name === "einst" ? `<div id="pl-mz" class="pl-inhalt pl-mz"></div>` : ""}<button type="button" class="pl-zu unten" data-pl="${name}-zu" data-unten="1" title="${text} schließen"><b>▴</b>${text} schließen</button></div>`;
      k.innerHTML = `<style>${PebsLeiste.stil()}</style><div id="pl-leiste"></div>${zu("hilfe", "mdi:help-circle-outline", "Erklärungen")}${zu("einst", "mdi:cog-outline", "Einstellungen")}`;
      return k;
    }

    static binden(karte) {
      const p = PebsLeiste.stand(karte), w = karte.shadowRoot;
      if (p.gebunden || !w || typeof w.addEventListener !== "function") return;
      p.gebunden = true;
      w.addEventListener("click", (ev) => {
        const el = (ev.composedPath?.() || []).find((x) => x?.dataset?.pl);
        if (!el || !p.knoten?.contains(el)) return;
        ev.stopPropagation();
        const a = el.dataset.pl;
        if (a === "hilfe") PebsLeiste.oeffnen(karte, "hilfe", !p.hilfe);
        else if (a === "einst") PebsLeiste.oeffnen(karte, "einst", !p.einst);
        else if (a === "hilfe-zu" || a === "einst-zu") {
          PebsLeiste.oeffnen(karte, a.startsWith("hilfe") ? "hilfe" : "einst", false);
          // unten geschlossen: die Zeile mit den Zeichen wieder ins Bild holen (nur so weit wie nötig)
          if (el.dataset.unten) {
            const z = p.knoten.querySelector("#pl-leiste");
            if (typeof PebsPosition !== "undefined" && PebsPosition.zeigen) PebsPosition.zeigen(z);
          }
        }
      }, true);
    }

    static leiste(karte) {
      const p = PebsLeiste.stand(karte), o = p.opt, ziel = p.knoten.querySelector("#pl-leiste");
      const mitHilfe = typeof o.hilfe === "function", mitEinst = typeof o.einst === "function" || PebsLeiste.mzDa(p);
      if (!mitEinst && p.einst) p.einst = false;
      const html = !mitHilfe && !mitEinst ? "" : `<div class="pl-leiste">${mitHilfe ? `<button type="button" class="pl-knopf pl-k-hilfe${p.hilfe ? " an" : ""}" data-pl="hilfe" aria-expanded="${p.hilfe}" aria-label="Erklärungen" title="Erklärungen zu dem, was gerade offen ist"><ha-icon icon="mdi:help-circle-outline"></ha-icon></button>` : ""}${mitEinst ? `<button type="button" class="pl-knopf pl-k-einst${p.einst ? " an" : ""}" data-pl="einst" aria-expanded="${p.einst}" aria-label="Einstellungen" title="Einstellungen${o.geaendert ? " – nicht gespeicherte Änderungen" : ""}"><ha-icon icon="mdi:cog-outline"></ha-icon>${o.geaendert ? `<span class="pl-punkt">•</span>` : ""}</button>` : ""}</div>`;
      if (p.leisteHtml !== html) { ziel.innerHTML = html; p.leisteHtml = html; }
    }

    static zeichnen(karte, opt = {}) {
      const w = karte.shadowRoot;
      if (!w || typeof document === "undefined" || typeof w.insertBefore !== "function") return; // Tests ohne echtes DOM: ohne Zeile
      const p = PebsLeiste.stand(karte);
      p.opt = opt;
      const k = PebsLeiste.bauen(karte);
      PebsLeiste.binden(karte);
      if (w.firstChild !== k) w.insertBefore(k, w.firstChild);
      // Versionsnummer der Karte rechts in der Kopfzeile beider Bereiche (opt.version), statt unten in den Erklärungen
      k.querySelectorAll(".pl-version").forEach((v) => { const nr = opt.version || karte.pebsVersion; const s = nr ? `Version ${nr}` : ""; if (v.textContent !== s) v.textContent = s; });
      PebsLeiste.leiste(karte);
      const teil = (titel, html) => (html ? `<div class="pl-teil"><div class="pl-titel">${titel}</div>${html}</div>` : "");
      const hilfe = k.querySelector("#pl-hilfe"), einst = k.querySelector("#pl-einst");
      // zuerst die Einstellungen: Ihre Erklärung („Zu den Einstellungen“) kann dabei erst entstehen
      einst.hidden = !p.einst;
      const eigen = p.einst && typeof opt.einst === "function" ? opt.einst() || "" : "";
      const ziel = k.querySelector("#pl-einst-inhalt");
      // schonen: Bereich nur bei Änderung neu setzen und nie, während darin getippt wird (Karten, die nur Teile neu zeichnen)
      const aktiv = w.activeElement, tippt = opt.schonen && aktiv && ziel.contains(aktiv) && /^(INPUT|TEXTAREA|SELECT)$/.test(aktiv.tagName);
      if (!(opt.schonen && (tippt || p.einstHtml === eigen))) { ziel.innerHTML = eigen; p.einstHtml = eigen; }
      ziel.hidden = !eigen;
      const hilfeAuf = p.hilfe && typeof opt.hilfe === "function";
      hilfe.hidden = !hilfeAuf;
      const hilfeHtml = hilfeAuf
        ? (p.einst && opt.einstHilfe ? teil("Zu den Einstellungen", typeof opt.einstHilfe === "function" ? opt.einstHilfe() : opt.einstHilfe) : "")
          + (opt.hilfe() || []).filter(Boolean).map(([t, h]) => teil(t, h)).join("")
        : "";
      // schonen: Aufgeklapptes bleibt offen, solange sich der Text nicht ändert
      if (!(opt.schonen && p.hilfeHtml === hilfeHtml)) { k.querySelector("#pl-hilfe-inhalt").innerHTML = hilfeHtml; p.hilfeHtml = hilfeHtml; }
    }

    static stil() {
      const grund = "var(--card-background-color, var(--ha-card-background, #fff))";
      return `
        #pl { display: block; color: var(--primary-text-color); font-size: 14px; }
        .pl-leiste { display: flex; justify-content: flex-end; align-items: center; gap: 2px; min-height: 32px; padding: 0 8px; }
        .pl-knopf { position: relative; flex: none; display: flex; align-items: center; justify-content: center; width: 40px; height: 32px; padding: 0; border: 0; border-radius: 8px; background: none; color: var(--secondary-text-color); cursor: pointer; --mdc-icon-size: 20px; }
        .pl-knopf:hover, .pl-knopf:focus-visible { color: var(--primary-color); background: color-mix(in srgb, var(--primary-color) 10%, transparent); outline: none; }
        .pl-knopf.pl-k-einst.an { color: #1976d2; } .pl-knopf.pl-k-hilfe.an { color: var(--success-color, #43a047); }
        .pl-punkt { position: absolute; top: -2px; right: 4px; font-size: 20px; line-height: 1; color: var(--accent-color, #ff9800); }
        .pl { --pl-farbe: #1976d2; --pl-grund: color-mix(in srgb, var(--primary-text-color) 7%, ${grund}); --pl-kopf: color-mix(in srgb, var(--primary-text-color) 28%, ${grund});
          margin: 0 8px 8px; border: 2px solid var(--pl-farbe); border-radius: 12px; overflow: hidden; background: var(--pl-grund); color: var(--primary-text-color); }
        .pl[hidden], .pl-inhalt[hidden] { display: none; }
        .pl-hilfe { --pl-farbe: var(--success-color, #43a047); --pl-grund: color-mix(in srgb, var(--success-color, #43a047) 9%, ${grund}); --pl-kopf: color-mix(in srgb, var(--success-color, #43a047) 46%, ${grund}); }
        .pl-zu { display: flex; align-items: center; gap: 8px; width: 100%; min-height: 26px; margin: 0; padding: 2px 12px; border: 0; border-radius: 0; background: var(--pl-farbe); font: inherit; font-size: 13px; font-weight: 600; color: #fff; cursor: pointer; text-align: left; --mdc-icon-size: 16px; }
        .pl-zu span { flex: 1; min-width: 0; } .pl-zu .pl-version { flex: none; font-style: normal; font-weight: 400; font-size: 12px; opacity: .9; } .pl-zu b { flex: none; font-size: 13px; padding: 0 6px; }
        .pl-zu.unten { justify-content: center; font-weight: 500; } .pl-zu.unten b { padding: 0 6px 0 0; }
        .pl-inhalt { padding: 6px 12px 8px; } .pl-mz:empty { display: none; } .pl-inhalt:not([hidden]) + .pl-mz { border-top: 1px solid var(--divider-color); }
        .pl-titel { margin: 10px -12px 4px; padding: 6px 12px; background: var(--pl-kopf); font-size: 12px; font-weight: 700; text-transform: uppercase; letter-spacing: .04em; color: var(--primary-text-color); }
        .pl-hilfe .pl-inhalt { padding-top: 0; } .pl-hilfe .pl-teil:first-child > .pl-titel { margin-top: 0; }
        .pl-einst #pl-einst-inhalt h3, .pl-einst #pl-einst-inhalt h4 { margin: 14px -12px 8px; padding: 6px 12px; background: var(--pl-kopf); font-size: 13.5px; font-weight: 700; display: flex; align-items: center; gap: 6px; }
        .pl-einst #pl-einst-inhalt > :first-child > h4:first-child, .pl-einst #pl-einst-inhalt > h4:first-child { margin-top: -6px; }
        /* Einstellungen, die die Karte bisher als eigenen Kasten (.einst) in sich zeigte: ohne dessen Rahmen */
        #pl .pl-einst .einst { border: 0; border-radius: 0; padding: 0; margin: 0; background: none; }
        /* Einstellungen, die die Karte bisher als Fenster (.dialog) zeigte: hier ohne Kasten, Schatten und feste Breite */
        #pl .pl-einst .dialog { position: static; width: auto; max-width: none; max-height: none; margin: 0; padding: 0; border: 0; border-radius: 0; box-shadow: none; background: none; overflow: visible; transform: none; animation: none; }
        /* … oder als Kasten in der Kopfzeile (.panel.settings mit eigener Überschrift .p-title) */
        #pl .pl-einst .panel { max-width: none; margin: 0; padding: 0; border: 0; border-radius: 0; box-shadow: none; background: none; }
        #pl .pl-einst .panel > .p-title:first-child { display: none; }
        /* Erklärungen als Zeilen – gleich, wie die Karte ihre zugeklappten Erklärungen baut (details.pebs-hilfe, .hilfe, .erkl …) */
        #pl .pl-hilfe details { margin: 0; padding: 0; border: 0; border-radius: 0; background: none; box-shadow: none; }
        #pl .pl-hilfe details + details { border-top: 1px solid color-mix(in srgb, var(--pl-farbe) 18%, transparent); }
        #pl .pl-hilfe details > summary { display: flex; align-items: center; gap: 6px; margin: 0; padding: 8px 0; font-size: 14px; font-weight: 400; color: var(--primary-text-color); cursor: pointer; list-style: none; }
        #pl .pl-hilfe details > summary::-webkit-details-marker { display: none; }
        #pl .pl-hilfe details > summary ha-icon { --mdc-icon-size: 18px; flex: none; color: var(--secondary-text-color); transform: none; }
        #pl .pl-hilfe details > summary .pebs-hilfe-pfeil, #pl .pl-hilfe details > summary .pfeil, #pl .pl-hilfe details > summary ha-icon[icon^="mdi:chevron"] { display: none; }
        #pl .pl-hilfe details > :not(summary) { font-size: 13.5px; line-height: 1.45; color: var(--primary-text-color); }
        #pl .pl-hilfe details ul { margin: 0; padding-left: 18px; display: flex; flex-direction: column; gap: 5px; }
        #pl .pl-hilfe details p { margin: 6px 0 0; }
        /* Aufklappbare Zeilen hinterlegt: zugeklappt grau, aufgeklappt oben und unten in der Farbe des Bereichs (hellgrün bzw. hellblau) */
        .pl { --pl-zeile: color-mix(in srgb, var(--primary-text-color) 9%, var(--pl-grund)); --pl-zeile-offen: color-mix(in srgb, var(--pl-farbe) 26%, var(--pl-grund)); }
        #pl .pl details > summary { background-color: var(--pl-zeile); }
        #pl .pl details[open] > summary, #pl .pl details[open]::after { background-color: var(--pl-zeile-offen); }
        #pl .pl details[open]::after { border-top: 0; color: var(--primary-text-color); }
        #pl .pl-hilfe details > summary { margin: 0 -12px; padding: 4px 42px 4px 12px; min-height: 0; }
        #pl .pl-hilfe details > summary::after { right: 12px; }
        #pl .pl-hilfe details[open]::after { margin: 10px -12px 0; padding: 2px 42px 2px 12px; background-position: right 12px center; }
        #pl .pl-einst details[open]::after { padding-top: 2px; padding-bottom: 2px; }
        /* Keine feinen Trennlinien zwischen den Abschnitten der Einstellungen: Die Überschriften-Balken trennen schon */
        #pl .pl-einst #pl-einst-inhalt section { border-top: 0; border-bottom: 0; margin: 0; padding: 0; }
        /* Kein Leerraum vor den Überschriften-Balken: oben direkt unter der Kopfzeile, dazwischen nur 6 px Luft zum Inhalt davor */
        #pl .pl-einst .pl-inhalt { padding-top: 0; }
        #pl .pl-einst #pl-einst-inhalt h3, #pl .pl-einst #pl-einst-inhalt h4 { margin-top: 6px; }
        #pl .pl-einst #pl-einst-inhalt > :first-child > h3:first-child, #pl .pl-einst #pl-einst-inhalt > :first-child > h4:first-child, #pl .pl-einst #pl-einst-inhalt > h3:first-child, #pl .pl-einst #pl-einst-inhalt > h4:first-child { margin-top: 0; }
        #pl .pl-einst #pl-einst-inhalt section > :last-child { margin-bottom: 0; }
        #pl .pl-einst #pl-einst-inhalt hr { display: none; }
        #pl .pl-hilfe details > :not(summary) { margin-top: 8px; }
        @media print { #pl { display: none; } }
      `;
    }
  }
  // ------------------------------------------------------------------ Ende „Fragezeichen und Zahnrad“

  // ─── Auswahl als helles Feld mit Liste (gemeinsamer Baustein „PebsAuswahl“, Fassung 2 vom 1.1.2027) ───────────────────────────
  // Wunsch des Nutzers (1.1.2027): Auswahlfelder sollen überall aussehen wie „Gerätekategorie“ in peBs Geräteverwaltung –
  // helles Feld mit dem jetzigen Wert und Pfeil, antippen klappt darunter die Liste auf (ab 9 Einträgen mit Suchfeld).
  // Gleich in allen peBs-Karten; Änderungen in allen Karten mitziehen.
  // Einbinden: PebsAuswahl.anbinden(shadowRoot, "select.st-wahl") – das <select> bleibt im HTML der Karte (und in den
  // Tests) unverändert; der Baustein blendet es aus, setzt beim Antippen einer Zeile seinen Wert und löst „change“ aus,
  // die Karte merkt also nichts. Nach dem Neuzeichnen der Karte wird eine offene Liste wieder geöffnet.
  // Fassung 2: (a) auch für <input list="…"> (Feld mit Vorschlägen): die Vorschläge stehen als Liste da, ein neuer Text
  // wird über das Suchfeld angelegt („… neu anlegen“), der Baustein setzt den Wert und löst „input“ und „change“ aus
  // (data-pebs-aw-neu="aus": nur Vorhandenes). (b) <select data-pebs-aw-neu>: Neues über das Suchfeld – der Baustein hängt
  // eine <option> mit dem Text an und wählt sie; der Wert des Attributs nennt eine Option, die dann nicht gezeigt wird
  // (z. B. „Neuer Grund …“). (c) Felder ohne st-wahl füllen die Zeile (pebs-aw-feld); data-pebs-aw-schmal: nur so breit
  // wie der Text.
  class PebsAuswahl {
    static anbinden(wurzel, auswahl = "select[data-pebs-auswahl]") {
      if (!wurzel || typeof wurzel.querySelectorAll !== "function" || typeof document === "undefined") return null;
      if (!wurzel.__pebsAuswahl) wurzel.__pebsAuswahl = new PebsAuswahl(wurzel, auswahl);
      return wurzel.__pebsAuswahl;
    }

    constructor(wurzel, auswahl) {
      this.wurzel = wurzel;
      this.auswahl = auswahl;
      this.offen = null; // { key, text, rollen }
      this.geplant = false;
      const an = (art, f) => { if (typeof wurzel.addEventListener === "function") wurzel.addEventListener(art, f, true); };
      an("click", (e) => this.klick(e));
      an("input", (e) => this.tippen(e));
      an("keydown", (e) => this.taste(e));
      if (typeof MutationObserver === "function") new MutationObserver(() => this.planen()).observe(wurzel, { childList: true, subtree: true });
      this.planen();
    }

    planen() {
      if (this.geplant) return;
      this.geplant = true;
      Promise.resolve().then(() => { this.geplant = false; try { this.pruefen(); } catch (e) { /* die Karte bleibt bedienbar */ } });
    }

    stil() {
      const w = this.wurzel;
      if (w.querySelector && w.querySelector("style[data-pebs-auswahl]")) return;
      const s = document.createElement("style");
      s.setAttribute("data-pebs-auswahl", "");
      s.textContent = PebsAuswahl.CSS;
      w.appendChild(s);
    }

    schluessel(sel, nr) {
      const teile = [...sel.attributes].filter((a) => a.name.startsWith("data-") && !["data-vorher", "data-spaeter", "data-pebs-aw", "data-pebs-x"].includes(a.name)).map((a) => `${a.name}=${a.value}`);
      return `${teile.join("|") || sel.name || sel.className.replace(/\s*pebs-aw-quelle/, "").replace(/\bst-(?!wahl)\S+/g, "").trim()}#${nr}`;
    }

    istFeld(sel) { return sel.tagName === "INPUT"; }

    // Einträge der Quelle: [{ gruppe }] und [{ wert, text, an, aus }]
    eintraege(sel) {
      if (this.istFeld(sel)) {
        const id = sel.getAttribute("list");
        const dl = id ? [...this.wurzel.querySelectorAll("datalist")].find((d) => d.id === id) : null;
        const werte = dl ? [...dl.querySelectorAll("option")].map((o) => o.value).filter(Boolean) : [];
        if (sel.value && !werte.some((w) => w.toLowerCase() === sel.value.toLowerCase())) werte.push(sel.value);
        const leer = sel.value && !sel.required ? [{ wert: "", text: (sel.getAttribute("placeholder") || "").trim() || "– kein Eintrag –", an: false }] : [];
        return [...leer, ...[...new Set(werte)].map((w) => ({ wert: w, text: w, an: w === sel.value }))];
      }
      const weg = sel.hasAttribute("data-pebs-aw-neu") ? sel.getAttribute("data-pebs-aw-neu") : null;
      const aus = [];
      const eine = (o) => { if (!o.hidden && !(weg && o.value === weg)) aus.push({ wert: o.value, text: o.textContent, an: o.selected, aus: o.disabled }); };
      for (const kind of sel.children) {
        if (kind.tagName === "OPTGROUP") { aus.push({ gruppe: kind.label }); [...kind.children].forEach(eine); } else if (kind.tagName === "OPTION") eine(kind);
      }
      return aus;
    }

    neuErlaubt(sel) { return this.istFeld(sel) ? sel.getAttribute("data-pebs-aw-neu") !== "aus" && !sel.readOnly : sel.hasAttribute("data-pebs-aw-neu"); }

    text(sel) {
      if (this.istFeld(sel)) return sel.value;
      const o = sel.options && sel.options[sel.selectedIndex];
      return o ? o.textContent : "";
    }

    pruefen() {
      const w = this.wurzel;
      const alle = [...w.querySelectorAll(this.auswahl)];
      if (!alle.length) { this.offen = null; return; }
      this.stil();
      const zahl = new Map();
      for (const sel of alle) {
        const roh = this.schluessel(sel, 0);
        const nr = zahl.get(roh) || 0;
        zahl.set(roh, nr + 1);
        const key = this.schluessel(sel, nr);
        let k = sel.nextElementSibling;
        if (!k || !k.classList || !k.classList.contains("pebs-aw-knopf")) {
          k = document.createElement("button");
          k.type = "button";
          k.innerHTML = `<span></span><ha-icon icon="mdi:chevron-down"></ha-icon>`;
          sel.classList.add("pebs-aw-quelle");
          sel.after(k);
        }
        const feld = !sel.classList.contains("st-wahl");
        const klassen = `pebs-aw-knopf ${feld ? (sel.hasAttribute("data-pebs-aw-schmal") ? "pebs-aw-schmal" : "pebs-aw-feld") : ""} ${[...sel.classList].filter((c) => /^st-/.test(c) && c !== "st-wahl").join(" ")}`.replace(/\s+/g, " ").trim();
        if (k.className !== klassen) k.className = klassen;
        if (k.dataset.pebsAw !== key) k.dataset.pebsAw = key;
        if (sel.dataset.pebsAw !== key) sel.dataset.pebsAw = key;
        const t = this.text(sel);
        const zeigen = t || (this.istFeld(sel) ? (sel.getAttribute("placeholder") || "").trim() || "Auswählen …" : "");
        if (k.firstElementChild.textContent !== zeigen) k.firstElementChild.textContent = zeigen;
        if (k.firstElementChild.classList.contains("pebs-aw-leer") !== !t) k.firstElementChild.classList.toggle("pebs-aw-leer", !t);
        const titel = sel.getAttribute("aria-label") || sel.title || "Auswahl";
        if (k.title !== (sel.title || "")) k.title = sel.title || "";
        if (k.getAttribute("aria-label") !== `${titel}: ${t}`) k.setAttribute("aria-label", `${titel}: ${t}`);
        if (k.disabled !== !!sel.disabled) k.disabled = !!sel.disabled;
        const auf = !!this.offen && this.offen.key === key;
        if (k.getAttribute("aria-expanded") !== String(auf)) {
          k.setAttribute("aria-expanded", String(auf));
          k.lastElementChild.setAttribute("icon", `mdi:chevron-${auf ? "up" : "down"}`);
        }
        const box = k.nextElementSibling && k.nextElementSibling.classList && k.nextElementSibling.classList.contains("pebs-aw-box") ? k.nextElementSibling : null;
        if (auf && !box) this.kasten(sel, k);
        if (!auf && box) box.remove();
      }
      if (this.offen && !alle.some((s) => s.dataset.pebsAw === this.offen.key)) this.offen = null;
    }

    zeilen(sel, text) {
      const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
      const klein = String(text || "").trim().toLowerCase();
      const alle = this.eintraege(sel);
      let html = "";
      let kopf = "";
      for (const o of alle) {
        if (o.gruppe !== undefined) { kopf = `<div class="pebs-aw-gruppe">${esc(o.gruppe)}</div>`; continue; }
        if (klein && !o.text.toLowerCase().includes(klein)) continue;
        html += `${kopf}<button type="button" class="pebs-aw-zeile${o.an ? " an" : ""}" data-wert="${esc(o.wert)}"${o.aus ? " disabled" : ""}>${esc(o.text)}</button>`;
        kopf = "";
      }
      const neu = String(text || "").trim().replace(/\s+/g, " ");
      if (neu && this.neuErlaubt(sel) && !alle.some((o) => o.gruppe === undefined && o.wert !== "" && o.text.trim().toLowerCase() === klein)) html += `<button type="button" class="pebs-aw-zeile pebs-aw-neu" data-wert="${esc(neu)}" data-neu="1">„${esc(neu)}“ neu anlegen</button>`;
      if (!html && this.istFeld(sel) && !klein) return `<div class="pebs-aw-gruppe">noch nichts vorhanden – oben eintippen</div>`;
      return html || `<div class="pebs-aw-gruppe">nichts gefunden</div>`;
    }

    kasten(sel, k) {
      const o = this.offen;
      const box = document.createElement("div");
      box.className = "pebs-aw-box";
      box.dataset.pebsAwBox = o.key;
      const neu = this.neuErlaubt(sel);
      const viele = neu || this.eintraege(sel).length > 8;
      box.innerHTML = `${viele ? `<input type="search" class="pebs-aw-suche" maxlength="${Number(sel.getAttribute("maxlength")) || 80}" placeholder="${neu ? "Suchen oder neu …" : "Suchen …"}" aria-label="${neu ? "In der Liste suchen oder neu eingeben" : "In der Liste suchen"}" autocomplete="off">` : ""}<div class="pebs-aw-liste"></div>`;
      const liste = box.lastElementChild;
      if (viele) box.firstElementChild.value = o.text || "";
      liste.innerHTML = this.zeilen(sel, o.text);
      k.after(box);
      if (o.rollen) liste.scrollTop = o.rollen;
      liste.addEventListener("scroll", () => { if (this.offen) this.offen.rollen = liste.scrollTop; }, { passive: true });
      if (o.fokus && viele) { try { box.firstElementChild.focus({ preventScroll: true }); } catch (e) { /* ohne Fokus weiter */ } }
    }

    quelle(el) {
      const key = el && el.dataset && (el.dataset.pebsAw || (el.closest(".pebs-aw-box") || {}).dataset?.pebsAwBox);
      return key ? [...this.wurzel.querySelectorAll(this.auswahl)].find((s) => s.dataset.pebsAw === key) : null;
    }

    ziel(e) {
      const weg = typeof e.composedPath === "function" ? e.composedPath() : [e.target];
      for (const el of weg) {
        if (el === this.wurzel) break;
        if (el && el.classList && (el.classList.contains("pebs-aw-knopf") || el.classList.contains("pebs-aw-zeile") || el.classList.contains("pebs-aw-box"))) return el;
      }
      return null;
    }

    klick(e) {
      const el = this.ziel(e);
      if (!el) return;
      e.stopPropagation();
      if (el.classList.contains("pebs-aw-box")) return; // Suchfeld und Zwischenraum: nichts weiter
      e.preventDefault();
      if (el.classList.contains("pebs-aw-knopf")) {
        if (el.disabled) return;
        const key = el.dataset.pebsAw;
        this.offen = this.offen && this.offen.key === key ? null : { key, text: "", rollen: 0 };
        this.pruefen();
        const box = this.offen && el.nextElementSibling;
        if (box && typeof PebsPosition !== "undefined" && typeof PebsPosition.zeigen === "function") { try { PebsPosition.zeigen(box, { ganz: true }); } catch (x) { /* bleibt, wo es ist */ } }
        return;
      }
      const sel = this.quelle(el);
      if (!sel || el.disabled) return;
      this.waehlen(sel, el.dataset.wert);
    }

    waehlen(sel, wert) {
      const anders = sel.value !== wert;
      this.offen = null;
      if (!this.istFeld(sel) && ![...sel.options].some((o) => o.value === wert)) { // neu angelegt
        const o = document.createElement("option");
        o.value = wert;
        o.textContent = wert;
        o.setAttribute("data-pebs-aw-eigen", ""); // die Karte erkennt daran: eben neu angelegt
        sel.appendChild(o);
      }
      sel.value = wert;
      this.pruefen();
      if (anders && this.istFeld(sel)) sel.dispatchEvent(new Event("input", { bubbles: true }));
      if (anders) sel.dispatchEvent(new Event("change", { bubbles: true }));
      this.planen();
    }

    tippen(e) {
      const feld = e.target && e.target.classList && e.target.classList.contains("pebs-aw-suche") ? e.target : (typeof e.composedPath === "function" ? e.composedPath()[0] : null);
      if (!feld || !feld.classList || !feld.classList.contains("pebs-aw-suche") || !this.offen) return;
      e.stopPropagation();
      const sel = this.quelle(feld);
      if (!sel) return;
      this.offen.text = feld.value;
      this.offen.fokus = true;
      this.offen.rollen = 0;
      feld.nextElementSibling.innerHTML = this.zeilen(sel, feld.value);
    }

    taste(e) {
      const feld = typeof e.composedPath === "function" ? e.composedPath()[0] : e.target;
      if (!feld || !feld.classList || !feld.classList.contains("pebs-aw-suche") || !this.offen) return;
      if (e.key === "Escape") { e.stopPropagation(); this.offen = null; this.pruefen(); return; }
      if (e.key !== "Enter") return;
      e.preventDefault();
      e.stopPropagation();
      const z = feld.nextElementSibling.querySelectorAll("button.pebs-aw-zeile:not([disabled])");
      const sel = this.quelle(feld);
      if (z.length === 1 && sel) this.waehlen(sel, z[0].dataset.wert);
    }
  }
  PebsAuswahl.CSS = `
    select.pebs-aw-quelle, input.pebs-aw-quelle { display:none !important; }
    button.pebs-aw-knopf.pebs-aw-feld { display:flex; width:100%; justify-content:space-between; min-height:36px; font-size:inherit; }
    button.pebs-aw-knopf.pebs-aw-schmal { font-size:inherit; min-height:36px; }
    button.pebs-aw-knopf > span.pebs-aw-leer { color:var(--secondary-text-color, #727272); }
    button.pebs-aw-zeile.pebs-aw-neu { color:var(--primary-color, #257de0); font-weight:600; }
    button.pebs-aw-knopf { display:inline-flex; align-items:center; gap:6px; max-width:100%; min-height:30px; box-sizing:border-box; margin:0; font:inherit; font-size:.86rem; line-height:1.2; font-weight:400; text-align:left; padding:5px 8px 5px 10px; border-radius:10px; border:1px solid var(--divider-color, rgba(127,127,127,.35)); background:var(--card-background-color, #fff); color:var(--primary-text-color, #212121); cursor:pointer; }
    button.pebs-aw-knopf > span { min-width:0; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
    button.pebs-aw-knopf ha-icon { --mdc-icon-size:18px; flex:none; color:var(--secondary-text-color, #727272); }
    button.pebs-aw-knopf[disabled] { opacity:.55; cursor:default; }
    button.pebs-aw-knopf:focus-visible, button.pebs-aw-zeile:focus-visible { outline:2px solid var(--primary-color, #257de0); outline-offset:1px; }
    button.pebs-aw-knopf.st-zu_pruefen > span { color: color-mix(in srgb, var(--warning-color, #ffa600) 70%, var(--primary-text-color, #212121)); font-weight:600; }
    button.pebs-aw-knopf.st-zu_klaeren > span { color: color-mix(in srgb, #e65100 75%, var(--primary-text-color, #212121)); font-weight:600; }
    button.pebs-aw-knopf.st-wartet > span, button.pebs-aw-knopf.st-spaeter > span { color: var(--primary-color, #257de0); font-weight:600; }
    button.pebs-aw-knopf.st-erledigt > span { color: var(--success-color, #43a047); }
    .pebs-aw-box { flex:1 1 100%; width:100%; box-sizing:border-box; border:1px solid var(--divider-color, rgba(127,127,127,.35)); border-radius:12px; padding:8px 10px; margin:6px 0; background:var(--secondary-background-color, rgba(127,127,127,.04)); color:var(--primary-text-color, #212121); font-size:.86rem; font-weight:400; font-style:normal; text-align:left; white-space:normal; cursor:default; }
    input.pebs-aw-suche { display:block; width:100%; box-sizing:border-box; font:inherit; font-size:.88rem; padding:7px 9px; margin:0 0 6px; border-radius:10px; border:1px solid var(--divider-color, rgba(127,127,127,.35)); background:var(--card-background-color, #fff); color:var(--primary-text-color, #212121); }
    .pebs-aw-liste { max-height:min(70vh, 560px); overflow-y:auto; overscroll-behavior:contain; }
    button.pebs-aw-zeile { display:block; width:100%; box-sizing:border-box; margin:0; text-align:left; font:inherit; color:inherit; background:none; border:0; border-top:1px solid var(--divider-color, rgba(127,127,127,.35)); border-radius:0; padding:9px 8px; cursor:pointer; overflow-wrap:anywhere; }
    button.pebs-aw-zeile:first-child, .pebs-aw-gruppe + button.pebs-aw-zeile { border-top:0; }
    button.pebs-aw-zeile.an { background:rgba(37,125,224,.12); }
    button.pebs-aw-zeile:hover { background:rgba(127,127,127,.12); }
    button.pebs-aw-zeile[disabled] { opacity:.5; cursor:default; }
    .pebs-aw-gruppe { font-size:.72rem; letter-spacing:.04em; text-transform:uppercase; color:var(--secondary-text-color, #727272); padding:8px 8px 3px; }
  `;

  // ------------------------------------------------------------------ „Für dich“ (gleich in allen peBs-Karten)
  // Kasten unter jedem Abschnitt, der nur etwas auflistet: Was heißt das für mich? Drei Arten: „nichts“ = nichts zu tun
  // (grün), „kann“ = freiwillig (blau), „frage“ = wartet auf eine Antwort (orange, immer mit dem Weg dorthin). Davor steht
  // im Abschnitt ein Satz, was die Liste zeigt und woher sie kommt.
  // Einbinden: PebsFuerDich.anbinden(shadowRoot); im HTML: PebsFuerDich.html("nichts", "Nichts zu tun. …") – der Text ist
  // fertiges HTML, Namen aus Daten vorher mit esc() sichern.
  class PebsFuerDich {
    static html(art, text) {
      const a = PebsFuerDich.ARTEN[art] ? art : "nichts";
      return `<div class="pebs-fd ${a}"><ha-icon icon="${PebsFuerDich.ARTEN[a]}"></ha-icon><div><b>Für dich:</b> ${text}</div></div>`;
    }

    static anbinden(wurzel) {
      if (!wurzel || PebsFuerDich.gebunden.has(wurzel)) return;
      PebsFuerDich.gebunden.add(wurzel);
      try {
        const blatt = new CSSStyleSheet();
        blatt.replaceSync(PebsFuerDich.stil());
        wurzel.adoptedStyleSheets = [...(wurzel.adoptedStyleSheets || []), blatt];
      } catch (e) {
        // ältere Browser oder Tests ohne echtes DOM: der Text steht da, nur ohne Farbe
      }
    }

    static stil() {
      return `
        .pebs-fd { display: flex; gap: 7px; align-items: flex-start; margin: 8px 0; padding: 6px 9px; border-radius: 8px; font-size: 13px; line-height: 1.45; color: var(--primary-text-color); background: rgba(67, 160, 71, .12); }
        .pebs-fd > ha-icon { --mdc-icon-size: 17px; flex: none; margin-top: 1px; color: #43a047; }
        .pebs-fd > div { min-width: 0; overflow-wrap: anywhere; }
        .pebs-fd.kann { background: rgba(30, 136, 229, .12); }
        .pebs-fd.kann > ha-icon { color: #1e88e5; }
        .pebs-fd.frage { background: rgba(251, 140, 0, .15); }
        .pebs-fd.frage > ha-icon { color: #fb8c00; }
      `;
    }
  }
  PebsFuerDich.ARTEN = { nichts: "mdi:check-circle-outline", kann: "mdi:pencil-outline", frage: "mdi:help-circle-outline" };
  PebsFuerDich.gebunden = new WeakSet();
  // ------------------------------------------------------------------ Ende „Für dich“

  // ------------------------------------------------------------------ ✕ zum Leeren (gleich in allen peBs-Karten)
  // Jedes Eingabe- und Suchfeld (Text, Zahl, Suche, E-Mail, Telefon, Passwort, mehrzeilig) zeigt rechts ein ✕, sobald etwas
  // drinsteht: in Suchfeldern immer, in den anderen Feldern, solange man darin schreibt (am Rechner auch beim Darüberfahren).
  // Ein Tipp aufs ✕ leert das Feld und meldet das der Karte wie getippt: „input“ sofort, „change“ beim Verlassen des Felds –
  // oder sofort, wenn das Feld nicht ausgewählt war. Ein Suchfeld, das nicht ausgewählt war, wird dabei nicht ausgewählt
  // (am Handy geht keine Tastatur auf). Strg+Z direkt danach holt den Text zurück. Am Aufbau der Karte ändert sich nichts:
  // Das ✕ ist ein Hintergrundbild im Feld, ein Tipp in seinen Bereich wird abgefangen. Ohne ✕ bleiben Datum und Uhrzeit,
  // schreibgeschützte Felder und Felder mit data-pebs-x="aus" (z. B. mit eigenem Knopf zum Leeren).
  // Einbinden: PebsLeeren.anbinden(shadowRoot) – auch für Fenster mit eigener Wurzel; mehrfaches Anbinden schadet nicht.
  class PebsLeeren {
    static anbinden(wurzel) {
      if (!wurzel) return null;
      let l = PebsLeeren.gebunden.get(wurzel);
      if (!l) {
        l = new PebsLeeren(wurzel);
        PebsLeeren.gebunden.set(wurzel, l);
      }
      return l;
    }

    constructor(wurzel) {
      this.wurzel = wurzel;
      this.treffer = null;
      this.ueber = null;
      try {
        const blatt = new CSSStyleSheet();
        blatt.replaceSync(PebsLeeren.stil());
        wurzel.adoptedStyleSheets = [...(wurzel.adoptedStyleSheets || []), blatt];
      } catch (e) {
        return; // ältere Browser oder Tests ohne echtes DOM: ohne ✕
      }
      if (typeof wurzel.addEventListener !== "function") return;
      this.markieren(wurzel);
      if (typeof MutationObserver !== "undefined") {
        new MutationObserver((liste) => {
          for (const m of liste) for (const n of m.addedNodes) if (n.nodeType === 1) this.markieren(n);
        }).observe(wurzel, { childList: true, subtree: true });
      }
      const an = (art, f) => wurzel.addEventListener(art, f, true);
      an("pointerdown", (e) => this.runter(e));
      an("mousedown", (e) => {
        // Ohne frisches pointerdown hier prüfen: Am Handy schluckt der Griff zum Vergrößern niedriger Textfelder (unten rechts,
        // für Finger größer) die Berührung, nur mousedown und click kommen an (seit 28.12.2026).
        const t = this.treffer;
        if (!t || t.el !== e.target || Date.now() - t.zeit > 2500) this.runter(e);
        if (this.treffer && this.treffer.el === e.target) e.preventDefault(); // Fokus und Einfügemarke bleiben, wo sie sind
      });
      an("click", (e) => this.klick(e));
      an("pointerover", (e) => {
        if (e.pointerType === "mouse") this.breite(e.target);
      });
      an("pointermove", (e) => this.zeiger(e));
      an("pointerout", (e) => {
        if (e.target === this.ueber) this.zeiger(null);
      });
      an("focusin", (e) => this.breite(e.target));
      an("focusout", (e) => this.verlassen(e.target));
      an("input", (e) => {
        if (e.isTrusted && e.target) delete e.target._pebsLeerAlt; // danach selbst getippt: Strg+Z wie gewohnt
        if (e.target && e.target.localName === "textarea") this.breite(e.target); // Rollbalken kann dazukommen
      });
      an("change", (e) => {
        if (e.target) delete e.target._pebsLeerOffen;
      });
      an("keydown", (e) => this.taste(e));
    }

    static feld(el) {
      if (!el || el.nodeType !== 1) return false;
      if (el.localName === "textarea") return true;
      return el.localName === "input" && PebsLeeren.TYPEN.includes(el.type);
    }

    static suche(el) {
      if (el.type === "search" || el.getAttribute("role") === "searchbox") return true;
      const d = el.dataset ? Object.values(el.dataset) : [];
      const text = [el.name, el.getAttribute("class"), el.getAttribute("aria-label"), el.getAttribute("placeholder"), ...d].join(" ");
      return /such|search|filter/i.test(text);
    }

    // Felder kennzeichnen; ohne Platzhalter bekommen sie einen leeren, damit :placeholder-shown „leer“ anzeigt
    markieren(knoten) {
      const liste = PebsLeeren.feld(knoten) ? [knoten] : knoten.querySelectorAll ? knoten.querySelectorAll("input, textarea") : [];
      for (const el of liste) {
        if (!PebsLeeren.feld(el) || el.hasAttribute("data-pebs-x")) continue;
        const suche = PebsLeeren.suche(el);
        el.setAttribute("data-pebs-x", suche ? "suche" : "");
        if (!(el.getAttribute("placeholder") || "").trim()) el.setAttribute("placeholder", " ");
        if (suche && el.isConnected) this.breite(el);
      }
    }

    aktiv(el) {
      const a = el && el.getAttribute("data-pebs-x");
      return a !== null && a !== undefined && a !== "aus";
    }

    // Schmale Felder bekommen ein kleineres ✕; in mehrzeiligen Feldern rückt es links neben den Rollbalken
    breite(el) {
      if (!PebsLeeren.feld(el) || !this.aktiv(el)) return;
      if (el.localName === "textarea") {
        const st = getComputedStyle(el);
        const rb = el.offsetWidth - el.clientWidth - (parseFloat(st.borderLeftWidth) || 0) - (parseFloat(st.borderRightWidth) || 0);
        const neu = rb > 0 ? `${rb}px` : "";
        if (el.style.getPropertyValue("--pebs-x-rb") !== neu) {
          if (neu) el.style.setProperty("--pebs-x-rb", neu);
          else el.style.removeProperty("--pebs-x-rb");
        }
        return;
      }
      const w = el.offsetWidth;
      if (w) el.toggleAttribute("data-pebs-x-eng", w < 110);
    }

    leer(el) {
      try {
        return el.matches(":placeholder-shown");
      } catch (e) {
        return !el.value;
      }
    }

    // Ist das ✕ gerade zu sehen?
    sichtbar(el, e) {
      if (!this.aktiv(el) || el.readOnly || el.disabled || this.leer(el)) return false;
      if (el.getAttribute("data-pebs-x") === "suche" || this.wurzel.activeElement === el) return true;
      if (!e || e.pointerType !== "mouse") return false;
      try {
        return matchMedia("(any-hover: hover)").matches;
      } catch (x) {
        return true;
      }
    }

    // Liegt der Zeiger auf dem ✕? Rechts im Feld, bei mehrzeiligen Feldern oben rechts
    imX(el, e) {
      const r = el.getBoundingClientRect();
      if (!r.width) return false;
      const st = getComputedStyle(el);
      const rechts = el.localName === "textarea" // mehrzeilig: links vom Rollbalken
        ? r.left + (parseFloat(st.borderLeftWidth) || 0) + el.clientWidth
        : r.right - (parseFloat(st.borderRightWidth) || 0);
      const breite = el.hasAttribute("data-pebs-x-eng") ? 26 : 34;
      if (e.clientX < rechts - breite || e.clientX > rechts + 1) return false;
      if (el.localName === "textarea") return e.clientY <= r.top + (parseFloat(st.borderTopWidth) || 0) + 34;
      return true;
    }

    runter(e) {
      this.treffer = null;
      const el = e.target;
      if (e.button || !PebsLeeren.feld(el) || !this.sichtbar(el, e) || !this.imX(el, e)) return;
      this.treffer = { el, fokus: this.wurzel.activeElement === el, zeit: Date.now() };
    }

    klick(e) {
      const t = this.treffer;
      this.treffer = null;
      if (!t || t.el !== e.target || e.button || Date.now() - t.zeit > 2500 || !this.imX(t.el, e)) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      this.leeren(t.el, t.fokus);
    }

    leeren(el, fokus) {
      el._pebsLeerAlt = el.value;
      el.value = "";
      this.melden(el, fokus);
      if (fokus && !el.isConnected) this.wiederfinden(el); // die Karte hat das Feld neu gezeichnet: dort weiterschreiben
    }

    // input sofort; change beim Verlassen des Felds wie beim Tippen – oder sofort, wenn es nicht ausgewählt ist
    melden(el, fokus) {
      let ereignis;
      try {
        ereignis = new InputEvent("input", { bubbles: true, composed: true, inputType: "deleteContentBackward" });
      } catch (x) {
        ereignis = new Event("input", { bubbles: true, composed: true });
      }
      el.dispatchEvent(ereignis);
      if (fokus && el.isConnected && this.wurzel.activeElement === el) el._pebsLeerOffen = true;
      else el.dispatchEvent(new Event("change", { bubbles: true }));
    }

    verlassen(el) {
      if (!el || !el._pebsLeerOffen) return;
      delete el._pebsLeerOffen;
      el.dispatchEvent(new Event("change", { bubbles: true }));
    }

    wiederfinden(alt) {
      const merkmal = (el) => [el.localName, el.type, el.name, el.getAttribute("class"),
        ...[...el.attributes].filter((a) => a.name.startsWith("data-") && !a.name.startsWith("data-pebs-x")).map((a) => `${a.name}=${a.value}`)].join("|");
      const m = merkmal(alt);
      const gleich = [...this.wurzel.querySelectorAll("input, textarea")].filter((el) => merkmal(el) === m);
      if (gleich.length === 1) {
        try {
          gleich[0].focus({ preventScroll: true });
        } catch (x) {
          /* nichts */
        }
      }
    }

    // Strg+Z gleich nach dem Leeren holt den Text zurück
    taste(e) {
      const el = e.target;
      if (!el || el._pebsLeerAlt === undefined || el.value !== "") return;
      if (!(e.ctrlKey || e.metaKey) || e.shiftKey || e.altKey || String(e.key).toLowerCase() !== "z") return;
      e.preventDefault();
      const alt = el._pebsLeerAlt;
      delete el._pebsLeerAlt;
      el.value = alt;
      const offen = el._pebsLeerOffen;
      delete el._pebsLeerOffen;
      el.dispatchEvent(new Event("input", { bubbles: true, composed: true }));
      if (!offen) el.dispatchEvent(new Event("change", { bubbles: true })); // war das Leeren schon gemeldet, auch das Zurückholen
    }

    // Maus über dem ✕: Hand als Zeiger, ✕ dunkler
    zeiger(e) {
      const el = e && e.pointerType === "mouse" && PebsLeeren.feld(e.target) && this.sichtbar(e.target, e) && this.imX(e.target, e)
        ? e.target : null;
      if (el === this.ueber) return;
      if (this.ueber) this.ueber.removeAttribute("data-pebs-x-ueber");
      this.ueber = el;
      if (el) el.setAttribute("data-pebs-x-ueber", "");
    }

    static stil() {
      const bild = (deckung) => `url("data:image/svg+xml,${encodeURIComponent(
        `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24'><circle cx='12' cy='12' r='10' fill='#7a7a7a' fill-opacity='${deckung}'/>`
        + "<path d='M8.2 8.2l7.6 7.6M15.8 8.2l-7.6 7.6' stroke='#fff' stroke-width='2.2' stroke-linecap='round'/></svg>")}")`;
      const v = '[data-pebs-x]:not([data-pebs-x="aus"]):not(:placeholder-shown):read-write';
      const zu = (z) => [`${v}:is(:focus, [data-pebs-x="suche"])${z}`];
      const ueber = (z) => [`${v}:hover${z}`];
      const regel = (sel, inhalt) => `${sel.join(", ")} { ${inhalt} }`;
      const an = `padding-right:30px !important; background-image:${bild(0.6)} !important; background-repeat:no-repeat !important;
        background-size:18px 18px !important; background-position:right 7px center !important; background-origin:padding-box !important;`;
      const eng = "padding-right:24px !important; background-size:15px 15px !important; background-position:right 5px center !important;";
      const oben = "background-position:right calc(7px + var(--pebs-x-rb, 0px)) top 7px !important;";
      const ohneDreher = "-webkit-appearance:none; appearance:none; margin:0;";
      return `
        ${regel(zu(""), an)}
        ${regel(zu("[data-pebs-x-eng]"), eng)}
        ${regel(zu("").map((s) => `textarea${s}`), oben)}
        ${regel(zu("[data-pebs-x-eng]").map((s) => `input[type="number"]${s}::-webkit-inner-spin-button`), ohneDreher)}
        @media (any-hover: hover) {
          ${regel(ueber(""), an)}
          ${regel(ueber("[data-pebs-x-eng]"), eng)}
          ${regel(ueber("").map((s) => `textarea${s}`), oben)}
          ${regel(ueber("[data-pebs-x-eng]").map((s) => `input[type="number"]${s}::-webkit-inner-spin-button`), ohneDreher)}
          ${v}[data-pebs-x-ueber] { cursor:pointer !important; background-image:${bild(0.9)} !important; }
        }
        textarea[data-pebs-x]:not([data-pebs-x="aus"]):read-write { padding-right:30px !important; }
        input[type="search"][data-pebs-x]:not([data-pebs-x="aus"])::-webkit-search-cancel-button { -webkit-appearance:none; appearance:none; display:none; }
      `;
    }
  }
  PebsLeeren.TYPEN = ["text", "search", "number", "email", "url", "tel", "password"];
  PebsLeeren.gebunden = new WeakMap();
  // ------------------------------------------------------------------ Ende „✕ zum Leeren“

  // ------------------------------------------------------------------ Markieren und kopieren (gleich in allen peBs-Karten)
  // Home Assistant sperrt im Dashboard das Markieren (hui-root: user-select:none). Der Baustein macht Texte und Zahlen der
  // Karte wieder markierbar (am Handy lange drücken, am Rechner ziehen oder doppelklicken); Knöpfe, Reiter und Schalter
  // bleiben ausgenommen. Solange etwas markiert oder ein Zettel offen ist, hält halten() das Neuzeichnen an und holt es
  // danach nach. Der Klick am Ende einer Markierung löst nichts aus. In Diagrammen öffnet ein Tipp auf einen Teil mit
  // data-tip (HTML) oder SVG-<title> einen Zettel mit den Werten: Er bleibt stehen, bis woanders getippt wird, lässt sich
  // markieren und kopiert mit „Kopieren“ alles. zeigen(html|{text}, ereignis, element[, behaelter]) öffnet ihn auch für eigene Tooltips.
  // Optionen: nurIn = nur diese Teile markierbar, tips = eigene Tooltips der Karte (bei offenem Zettel ausgeblendet),
  // aktionen = weitere Teile, die selbst etwas tun (dort kein Zettel), titel = auch der Hinweistext (title) von HTML-Teilen.
  class PebsMarkieren {
    constructor(wurzel, optionen = {}) {
      this.wurzel = wurzel;
      this.opt = optionen;
      this.wartet = new Map(); // aufgeschobenes Neuzeichnen, je Aufruf nur das letzte
      this.zettelEl = null;
      this.tippsBlatt = null;
      try {
        const blatt = new CSSStyleSheet();
        blatt.replaceSync(PebsMarkieren.stil(optionen));
        const neu = [blatt];
        if (optionen.tips) {
          this.tippsBlatt = new CSSStyleSheet();
          this.tippsBlatt.replaceSync(`${optionen.tips} { visibility:hidden !important; }`);
          this.tippsBlatt.disabled = true;
          neu.push(this.tippsBlatt);
        }
        wurzel.adoptedStyleSheets = [...(wurzel.adoptedStyleSheets || []), ...neu];
      } catch (e) {
        /* ältere Browser: ohne eigenen Stil */
      }
      if (!wurzel || typeof wurzel.addEventListener !== "function") return; // ohne echtes DOM (Tests)
      wurzel.addEventListener("pointerdown", (e) => this._runter(e), true);
      wurzel.addEventListener("click", (e) => this._klickVorher(e), true);
      wurzel.addEventListener("click", (e) => this._klickNachher(e));
      PebsMarkieren.global();
    }

    static stil(o) {
      return `${o.nurIn || ":host"} { -webkit-user-select:text; user-select:text; -webkit-touch-callout:default; }
      ${PebsMarkieren.NICHT_MARKIERBAR} { -webkit-user-select:none; user-select:none; }
      input, textarea, [contenteditable]:not([contenteditable="false"]) { -webkit-user-select:text; user-select:text; }
      .pebs-mk-zettel { position:absolute; z-index:30; box-sizing:border-box; min-width:130px; max-width:min(300px, calc(100% - 8px));
        padding:8px 10px 6px; border-radius:10px; border:1px solid var(--divider-color, #ddd); text-align:left; white-space:normal;
        background:var(--card-background-color, var(--ha-card-background, #fff)); color:var(--primary-text-color, #212121);
        box-shadow:0 4px 14px rgba(0,0,0,.22); font-size:.82rem; line-height:1.4; font-weight:normal; letter-spacing:normal;
        -webkit-user-select:text; user-select:text; pointer-events:auto; cursor:auto; }
      .pebs-mk-inhalt { overflow-wrap:anywhere; }
      .pebs-mk-inhalt.pebs-mk-text { white-space:pre-line; }
      .pebs-mk-leiste { display:flex; justify-content:flex-end; gap:6px; margin-top:6px; }
      .pebs-mk-zettel button { all:unset; display:inline-flex; align-items:center; box-sizing:border-box; padding:3px 10px; min-height:26px;
        border-radius:13px; border:1px solid var(--divider-color, #ddd); font:inherit; font-size:.78rem; line-height:1.2;
        color:var(--primary-color, #03a9f4); background:transparent; cursor:pointer; -webkit-user-select:none; user-select:none; }
      .pebs-mk-zettel button:focus-visible { outline:2px solid var(--primary-color, #03a9f4); outline-offset:1px; }
      .pebs-mk-zettel button.pebs-mk-zu { color:var(--secondary-text-color, #727272); }`;
    }

    // Markierter Text in dieser Karte?
    markiert() {
      let s = null;
      try {
        s = this.wurzel.getSelection ? this.wurzel.getSelection() : document.getSelection();
      } catch (e) {
        s = null;
      }
      if (!s || s.isCollapsed || !s.rangeCount || !String(s).trim()) return false;
      const drin = (n) => !!n && (n === this.wurzel.host || this.wurzel.contains(n));
      if (drin(s.anchorNode) || drin(s.focusNode)) return true;
      try {
        const r = s.getComposedRanges ? s.getComposedRanges({ shadowRoots: [this.wurzel] })[0] : null;
        return !!r && (drin(r.startContainer) || drin(r.endContainer));
      } catch (e) {
        return false;
      }
    }

    belegt() {
      if (this.zettelEl && !this.zettelEl.isConnected) this.zettelZu(false);
      return !!this.zettelEl || this.markiert();
    }

    // Am Anfang des Neuzeichnens: if (this._mk.halten(() => this._render())) return; – später kommt jeder Aufruf einmal dran
    halten(weiter) {
      if (!this.belegt()) return false;
      const k = String(weiter);
      this.wartet.delete(k);
      this.wartet.set(k, weiter);
      PebsMarkieren.wartende.add(this);
      return true;
    }

    nachholen() {
      if (PebsMarkieren.unten || this.belegt()) return;
      PebsMarkieren.wartende.delete(this);
      const alle = [...this.wartet.values()];
      this.wartet.clear();
      alle.forEach((f) => {
        try {
          f();
        } catch (e) {
          console.error(e);
        }
      });
    }

    // Knopf antippen beendet die Markierung, damit er wirkt; in Text tippen erledigt der Browser selbst
    _runter(e) {
      if (e.button || !this.markiert()) return;
      let weg = !!this.opt.nurIn;
      for (const el of e.composedPath()) {
        if (el === this.wurzel) break;
        if (!el || el.nodeType !== 1) continue;
        if (el.matches(PebsMarkieren.STEUERUNG)) {
          weg = true;
          break;
        }
        const st = getComputedStyle(el);
        const us = st.userSelect || st.webkitUserSelect;
        if (us && us !== "auto") {
          weg = us === "none";
          break;
        }
      }
      if (weg) {
        try {
          document.getSelection().removeAllRanges();
        } catch (e2) {
          /* nichts */
        }
      }
    }

    // Ende einer Markierung (ziehen, doppelt oder dreifach klicken): nicht auf- und zuklappen oder auswählen
    _klickVorher(e) {
      if (e.button || !this.markiert()) return;
      let zusammenfassung = false;
      for (const el of e.composedPath()) {
        if (el === this.wurzel) break;
        if (!el || el.nodeType !== 1) continue;
        if (el.matches(PebsMarkieren.STEUERUNG)) return;
        if (el.localName === "summary") zusammenfassung = true;
      }
      e.stopImmediatePropagation();
      e.stopPropagation();
      if (zusammenfassung) e.preventDefault();
    }

    _klickNachher(e) {
      if (e.button || this.markiert()) return;
      let quelle = null;
      for (const el of e.composedPath()) {
        if (el === this.wurzel) break;
        if (!el || el.nodeType !== 1) continue;
        if (el.classList.contains("pebs-mk-zettel") || el.matches(PebsMarkieren.AKTION)) return;
        if (this.opt.aktionen && el.matches(this.opt.aktionen)) return;
        if (!quelle) quelle = PebsMarkieren.quelle(el, this.opt.titel);
      }
      if (!quelle) return;
      // erst nach den Klick-Handlern der Karte: zeichnet sie dabei neu, war es eine Aktion – dann kein Zettel
      const pfad = e.composedPath();
      const ort = { clientX: e.clientX, clientY: e.clientY, composedPath: () => pfad };
      setTimeout(() => {
        if (quelle.el.isConnected && !this.markiert()) {
          this.zeigen(quelle.html != null ? quelle.html : { text: quelle.text }, ort, quelle.el);
        }
      }, 0);
    }

    static quelle(el, mitTitel) {
      const tip = el.getAttribute("data-tip");
      if (tip && tip.trim()) return { el, html: tip };
      if (typeof SVGElement !== "undefined" && el instanceof SVGElement) {
        const t = [...el.children].find((k) => k.localName === "title");
        const text = t ? t.textContent.trim() : "";
        if (text) return { el, text };
      }
      const titel = mitTitel ? (el.getAttribute("title") || "").trim() : "";
      return titel ? { el, text: titel } : null;
    }

    // Zettel mit den Werten (html: Text mit HTML der Karte, sonst { text }); behaelter: wohin (auch die Wurzel selbst)
    zeigen(inhaltWert, ereignis, el, behaelter) {
      this.zettelZu(false);
      const pfad = ereignis && ereignis.composedPath ? ereignis.composedPath() : [];
      // Kind ohne eigenes Schatten-DOM (dort würde der Zettel nicht gezeigt), sonst die Wurzel selbst
      const ohne = (x) => x && x.nodeType === 1 && !x.shadowRoot && !/^(style|link|script|template)$/.test(x.localName);
      behaelter = behaelter
        || pfad.find((x) => x && x.localName === "ha-card" && this.wurzel.contains(x))
        || (el && el.closest && el.closest("ha-card"))
        || this.wurzel.querySelector("ha-card")
        || [...this.wurzel.children].find(ohne)
        || this.wurzel;
      const mass = behaelter.host || behaelter; // an der Wurzel selbst: an der Karte messen
      const z = document.createElement("div");
      z.className = "pebs-mk-zettel";
      z.setAttribute("role", "dialog");
      z.setAttribute("aria-label", "Werte");
      z.innerHTML = '<div class="pebs-mk-inhalt"></div><div class="pebs-mk-leiste">'
        + '<button type="button" class="pebs-mk-kopieren">Kopieren</button>'
        + '<button type="button" class="pebs-mk-zu" title="Schließen" aria-label="Schließen">✕</button></div>';
      const inhalt = z.firstElementChild;
      if (typeof inhaltWert === "string") inhalt.innerHTML = inhaltWert;
      else {
        inhalt.textContent = (inhaltWert && inhaltWert.text) || "";
        inhalt.classList.add("pebs-mk-text");
      }
      z.querySelector(".pebs-mk-kopieren").addEventListener("click", async (ev) => {
        ev.stopPropagation();
        const k = ev.currentTarget;
        const ok = await PebsMarkieren.kopieren(inhalt.innerText.trim());
        k.textContent = ok ? "✓ Kopiert" : "✗ Nicht kopiert";
        clearTimeout(k._uhr);
        k._uhr = setTimeout(() => { k.textContent = "Kopieren"; }, 1800);
      });
      z.querySelector(".pebs-mk-zu").addEventListener("click", (ev) => {
        ev.stopPropagation();
        this.zettelZu();
      });
      if (getComputedStyle(mass).position === "static") mass.style.position = "relative";
      behaelter.appendChild(z);
      this.zettelEl = z;
      PebsMarkieren.offen.add(this);
      if (this.tippsBlatt) this.tippsBlatt.disabled = false;
      this._legen(z, mass, ereignis, el);
    }

    _legen(z, b, e, el) {
      const er = el && el.getBoundingClientRect ? el.getBoundingClientRect() : b.getBoundingClientRect();
      const x = e && e.clientX ? e.clientX : er.left + er.width / 2;
      const y = e && e.clientY ? e.clientY : er.top + er.height / 2;
      const br = b.getBoundingClientRect();
      const ox = br.left + b.clientLeft;
      const oy = br.top + b.clientTop;
      const zb = z.offsetWidth;
      const zh = z.offsetHeight;
      const bb = b.clientWidth;
      const bh = b.clientHeight;
      const links = Math.max(4, Math.min(x - ox - zb / 2, bb - zb - 4));
      let oben = y - oy + 16;
      if (oben + zh > bh - 4 && y - oy - zh - 16 >= 4) oben = y - oy - zh - 16;
      const st = getComputedStyle(b);
      const schneidet = st.overflowX !== "visible" || st.overflowY !== "visible";
      if (schneidet && (oben + zh > bh - 2 || oben < 2 || zb > bb - 8)) {
        // Karte zu klein und schneidet ab: über allem am Bildschirm festmachen
        z.style.position = "fixed";
        const fl = Math.max(4, Math.min(x - zb / 2, window.innerWidth - zb - 4));
        const fo = y + 16 + zh > window.innerHeight - 4 ? Math.max(4, y - zh - 16) : y + 16;
        z.style.left = `${fl}px`;
        z.style.top = `${fo}px`;
        const ist = z.getBoundingClientRect(); // ein Vorfahr mit transform verschiebt „fixed“ – ausgleichen
        z.style.left = `${2 * fl - ist.left}px`;
        z.style.top = `${2 * fo - ist.top}px`;
        return;
      }
      z.style.left = `${links}px`;
      z.style.top = `${oben}px`;
    }

    zettelZu(nachholen = true) {
      if (this.zettelEl) this.zettelEl.remove();
      this.zettelEl = null;
      PebsMarkieren.offen.delete(this);
      if (this.tippsBlatt) this.tippsBlatt.disabled = true;
      if (nachholen) PebsMarkieren.spaeter();
    }

    static async kopieren(text) {
      try {
        if (navigator.clipboard && window.isSecureContext) {
          await navigator.clipboard.writeText(text);
          return true;
        }
      } catch (e) {
        /* weiter mit dem alten Weg */
      }
      const feld = document.createElement("textarea");
      feld.value = text;
      feld.setAttribute("readonly", "");
      feld.style.cssText = "position:fixed;top:0;left:0;width:1px;height:1px;opacity:0;";
      document.body.appendChild(feld);
      feld.select();
      let ok = false;
      try {
        ok = document.execCommand("copy");
      } catch (e) {
        ok = false;
      }
      feld.remove();
      return ok;
    }

    static spaeter(ms = 150) {
      clearTimeout(PebsMarkieren.uhr);
      PebsMarkieren.uhr = setTimeout(() => [...PebsMarkieren.wartende].forEach((m) => m.nachholen()), ms);
    }

    static global() {
      if (PebsMarkieren.bereit || typeof document === "undefined" || typeof document.addEventListener !== "function") return;
      PebsMarkieren.bereit = true;
      document.addEventListener("selectionchange", () => PebsMarkieren.spaeter());
      window.addEventListener("pointerdown", (e) => {
        PebsMarkieren.unten = true;
        const pfad = e.composedPath();
        [...PebsMarkieren.offen].forEach((m) => {
          if (!pfad.includes(m.zettelEl)) m.zettelZu();
        });
        // Tipp außerhalb einer wartenden Karte beendet deren Markierung – wo nichts markierbar ist, hebt der Browser
        // sie sonst nicht auf und die Karte bliebe angehalten
        if (!e.button) {
          [...PebsMarkieren.wartende].forEach((m) => {
            if (!pfad.includes(m.wurzel.host) && m.markiert()) {
              try {
                document.getSelection().removeAllRanges();
              } catch (e2) {
                /* nichts */
              }
            }
          });
        }
      }, true);
      const hoch = () => {
        PebsMarkieren.unten = false;
        PebsMarkieren.spaeter(300);
      };
      window.addEventListener("pointerup", hoch, true);
      window.addEventListener("pointercancel", hoch, true);
      window.addEventListener("keydown", (e) => {
        if (e.key === "Escape") [...PebsMarkieren.offen].forEach((m) => m.zettelZu());
      }, true);
    }
  }
  PebsMarkieren.wartende = new Set();
  PebsMarkieren.offen = new Set();
  PebsMarkieren.unten = false;
  PebsMarkieren.LEER = { halten: () => false, zeigen() {}, zettelZu() {}, markiert: () => false };
  PebsMarkieren.STEUERUNG = "button, a[href], input, select, textarea, label, option, [role=tab], [role=link], [role=menuitem], "
    + "[role=option], [role=checkbox], [role=switch], [role=slider], [contenteditable]:not([contenteditable=false]), ha-icon-button, "
    + "ha-button, mwc-button, ha-switch, ha-checkbox, ha-radio, ha-select, ha-textfield, ha-slider, ha-formfield";
  PebsMarkieren.AKTION = `${PebsMarkieren.STEUERUNG}, summary, [role=button], [data-aktion], [data-action], [data-a], [data-tab], [data-pick], [onclick]`;
  PebsMarkieren.NICHT_MARKIERBAR = "button, label, select, option, [role=tab], [role=switch], [role=checkbox], [draggable=true], "
    + "ha-icon, ha-svg-icon, ha-state-icon, ha-icon-button, ha-button, mwc-button, ha-switch, ha-checkbox, ha-radio, ha-slider, ha-select";
  // ------------------------------------------------------------------ Ende „Markieren und kopieren“

  // ------------------------------------------------------------------ Weitergeben (gleich in allen peBs-Karten)
  // Unter jeder Einschätzung und jedem Eintrag – Befunden, Hinweisen, Empfehlungen, Fristen, Buchungen, Antworten von
  // Claude … – stehen vier Knöpfe: „Kopieren“ legt Titel und Text in die Zwischenablage (auch ohne HTTPS). „Teilen“ schickt
  // sie an eine App: in der Android-App von Home Assistant über die Android-Auswahl „Teilen mit …“ (ein intent:-Link, den
  // die App an Android weiterreicht), im Browser mit HTTPS über die Teilen-Funktion des Systems, sonst wird kopiert.
  // „Als Aufgabe“ öffnet das Formular „Neue Aufgabe“ von peBs Familienaufgaben vorausgefüllt über der Seite (ohne
  // Familienaufgaben fehlt der Knopf). „Claude fragen“ schickt eine Frage samt Text des Eintrags an den peBs Assistenten
  // (Dienst frage); dieselbe Claude-Aufgabe, die dort die Dokumente auswertet, beantwortet sie. Frage, Stand und Antwort
  // stehen danach unter dem Eintrag (Websocket pebs_assistent/fragen) – die Antwort wieder mit Kopieren, Teilen, Als
  // Aufgabe. Unter der letzten Antwort steht „Antworten“: Das Feld öffnet sich genau dort, die Antwort geht mit
  // antwort_auf als weitere Frage zum selben Eintrag (Assistent ab 1.68.0). Mit erledigen = { domain, ziel, was } – nur
  // bei Einträgen, die sich abhaken lassen, z. B. offenen Hinweisen – darf Claude den Eintrag abhaken, wenn die Frage
  // sagt, dass er erledigt ist: Der Assistent ruft dann <domain>.eintrag_erledigt auf (ziel, auftrag, grund, antwort →
  // ok, text, ziele); das Ergebnis steht unter der Antwort, mit „Rückgängig“ (Dienst auftrag, aktion erledigt_zurueck).
  // Angelegte Aufgaben merkt sich peBs Familienaufgaben (ab 1.13.0, Feld „verweis“ = Schlüssel des Eintrags,
  // Dienst verweise): Unter dem Eintrag steht dann auf jedem Gerät „Als Aufgabe angelegt: …“ mit Link, erledigte mit
  // „erledigt“, gelöschte nicht mehr (bei älteren Fassungen nur auf dem Gerät, das sie angelegt hat).
  // Karte: PebsWeitergeben.knoepfe(this, { id, titel, text, quelle, tags, aufgabe, notiz, kopieren, betreff, frist,
  // geplant, fragen, dom }[, { klasse, kompakt }]) gibt die Leiste als HTML zurück – id = fester Schlüssel des Eintrags
  // (sonst der Titel), quelle = Name der Integration, aufgabe = Titel der Aufgabe (sonst titel), notiz = Notiz der Aufgabe
  // (sonst Titel, Text und Herkunft), kopieren = nur dieser Text beim Kopieren, frist bzw. geplant = Frist bzw. Termin der
  // Aufgabe (JJJJ-MM-TT; vergangene Daten bleiben leer), fragen: false = ohne „Claude fragen“ (z. B. wo die Karte eigene
  // Rückfragen hat), dom: true bzw. ein CSS-Selektor = den Text erst beim Tippen aus dem umgebenden Bereich lesen (was
  // dort zu sehen ist, ohne Knöpfe und Eingabefelder) – für Abschnitte, deren Text sich schwer zusammensetzen lässt.
  // Klicks und Eingaben fängt der Baustein selbst an this.shadowRoot ab, in der Erfassungsphase – so klappt ein
  // umgebender Klick-Bereich nichts auf oder zu. PebsWeitergeben.text(...teile) setzt Zeilen ohne leere Teile zusammen.
  class PebsWeitergeben {
    static knoepfe(karte, e, opt = {}) {
      if (!karte || !e || !(e.titel || e.text)) return "";
      const k = PebsWeitergeben.schluessel(e);
      PebsWeitergeben.ablegen(karte, k, e);
      PebsWeitergeben.binden(karte);
      if (!PebsWeitergeben.karten) PebsWeitergeben.karten = new Set();
      PebsWeitergeben.karten.add(karte);
      PebsWeitergeben.verweiseLaden(karte);
      const esc = PebsWeitergeben.esc;
      const knopf = (art, icon, text, hinweis) => `<button type="button" class="pebs-wg-knopf" data-pebs-wg="${art}" data-pebs-wg-k="${k}" title="${esc(hinweis)}"><ha-icon icon="${icon}"></ha-icon><span>${text}</span></button>`;
      const fragen = PebsWeitergeben.fragenDa(karte, e);
      if (fragen) PebsWeitergeben.fragenLaden(karte, e.quelle);
      const klassen = ["pebs-wg", opt.klasse || "", opt.kompakt ? "pebs-wg-kompakt" : ""].filter(Boolean).join(" ");
      return `<div class="${esc(klassen)}" data-pebs-wg-leiste="${k}">`
        + knopf("kopieren", "mdi:content-copy", "Kopieren", "Text in die Zwischenablage kopieren")
        + knopf("teilen", "mdi:share-variant", "Teilen", "An eine App senden, z. B. WhatsApp oder E-Mail")
        + (PebsWeitergeben.aufgabenDa(karte) ? knopf("aufgabe", "mdi:clipboard-plus-outline", "Als Aufgabe", "Als Aufgabe in peBs Familienaufgaben anlegen – das Formular öffnet sich vorausgefüllt") : "")
        + (fragen ? knopf("fragen", "mdi:chat-question-outline", "Claude fragen", "Frage zu diesem Eintrag an Claude – die Antwort erscheint hier") : "")
        + `<div class="pebs-wg-unten" data-pebs-wg-unten="${k}">${PebsWeitergeben.untenHtml(karte, k, e)}</div></div>`;
    }

    // Zeilen zusammensetzen: leere Teile fallen weg, Listen werden aufgelöst
    static text(...teile) {
      return teile.flat(3).map((t) => (t === null || t === undefined || t === false ? "" : String(t).trim())).filter(Boolean).join("\n");
    }

    static schluessel(e) {
      const s = `${e.quelle || ""}|${e.id || e.titel || e.text || ""}`;
      let h = 0x811c9dc5;
      for (let i = 0; i < s.length; i += 1) {
        h ^= s.charCodeAt(i);
        h = Math.imul(h, 0x01000193) >>> 0;
      }
      return `w${h.toString(36)}`;
    }

    static ablegen(karte, k, e) {
      if (!karte.__pebsWg) karte.__pebsWg = new Map();
      const m = karte.__pebsWg;
      m.delete(k);
      m.set(k, e);
      if (m.size > 800) [...m.keys()].slice(0, 400).forEach((alt) => m.delete(alt));
    }

    static binden(karte) {
      const w = karte.shadowRoot;
      if (!w || typeof w.addEventListener !== "function") return;
      if (!w.__pebsWgBlatt) {
        try {
          w.__pebsWgBlatt = new CSSStyleSheet();
          w.__pebsWgBlatt.replaceSync(PebsWeitergeben.STIL);
        } catch (x) {
          w.__pebsWgBlatt = "ohne"; // ältere Browser: ohne eigenen Stil
        }
      }
      // Setzt eine Karte ihre Stile später neu, den eigenen wieder dazunehmen
      if (w.__pebsWgBlatt !== "ohne" && Array.isArray(w.adoptedStyleSheets) && !w.adoptedStyleSheets.includes(w.__pebsWgBlatt)) {
        try {
          w.adoptedStyleSheets = [...w.adoptedStyleSheets, w.__pebsWgBlatt];
        } catch (x) {
          /* ohne eigenen Stil */
        }
      }
      if (w.__pebsWgAn) return;
      w.__pebsWgAn = true;
      w.addEventListener("click", (ev) => {
        const el = ev.target && ev.target.closest ? ev.target.closest("[data-pebs-wg]") : null;
        if (el) {
          ev.preventDefault();
          ev.stopPropagation();
          PebsWeitergeben.klick(karte, el);
        } else if (ev.target && ev.target.closest && ev.target.closest(".pebs-wg-form")) {
          ev.stopPropagation(); // Tipp ins Frage-Feld: nichts auf- oder zuklappen
        }
      }, true);
      // Eingaben im Frage-Feld merken (übersteht das Neuzeichnen der Karte) und nicht an die Karte weitergeben
      const eingabe = (ev) => {
        const el = ev.target;
        if (!el || !el.dataset || !el.dataset.pebsWgFeld) return;
        ev.stopPropagation();
        const f = karte.__pebsWgFrage;
        if (f) f[el.dataset.pebsWgFeld] = el.value;
        PebsWeitergeben.schreibmarke(karte, el);
      };
      w.addEventListener("input", eingabe, true);
      w.addEventListener("change", eingabe, true);
      w.addEventListener("keydown", (ev) => {
        if (ev.target && ev.target.dataset && ev.target.dataset.pebsWgFeld) ev.stopPropagation();
      }, true);
      ["focusin", "keyup", "pointerup"].forEach((art) => w.addEventListener(art, (ev) => PebsWeitergeben.schreibmarke(karte, ev.target), true));
      // Verlässt man das Frage-Feld selbst (es ist danach noch da), bleibt es beim Neuzeichnen unausgewählt
      w.addEventListener("focusout", (ev) => {
        const el = ev.target;
        if (!el || !el.dataset || el.dataset.pebsWgFeld !== "text") return;
        setTimeout(() => {
          const f = karte.__pebsWgFrage;
          if (f && el.isConnected && w.activeElement !== el) f.tippt = 0;
        }, 0);
      }, true);
      // Zeichnet die Karte neu, während im Frage-Feld getippt wird: Feld wieder auswählen, Schreibmarke an dieselbe Stelle
      if (!w.__pebsWgBeobachter && typeof MutationObserver === "function") {
        w.__pebsWgBeobachter = new MutationObserver(() => {
          const f = karte.__pebsWgFrage;
          if (!f || !f.tippt || Date.now() - f.tippt > 300000) return;
          const feld = w.querySelector(`[data-pebs-wg-unten="${f.k}"] textarea`);
          if (!feld || w.activeElement === feld || (w.activeElement && w.activeElement !== feld)) return;
          const pos = Math.min(typeof f.pos === "number" ? f.pos : feld.value.length, feld.value.length);
          try {
            feld.focus({ preventScroll: true }); // löst „focusin“ aus und würde die Stelle überschreiben – daher vorher gemerkt
            feld.setSelectionRange(pos, pos);
            f.pos = pos;
          } catch (x) {
            /* Feld nicht auswählbar */
          }
        });
        w.__pebsWgBeobachter.observe(w, { childList: true, subtree: true });
      }
    }

    // Merkt, dass im Frage-Feld getippt wird, und wo die Schreibmarke steht
    static schreibmarke(karte, el) {
      if (!el || !el.dataset || el.dataset.pebsWgFeld !== "text") return;
      const f = karte.__pebsWgFrage;
      if (!f) return;
      f.tippt = Date.now();
      if (typeof el.selectionStart === "number") f.pos = el.selectionStart;
    }

    static async klick(karte, el) {
      const art = el.dataset.pebsWg;
      if (art === "oeffnen") {
        PebsWeitergeben.navigieren(el.getAttribute("href"));
        return;
      }
      if (el.disabled) return;
      const k = el.dataset.pebsWgK;
      const e = karte.__pebsWg && karte.__pebsWg.get(k);
      if (art === "frage-weg") {
        await PebsWeitergeben.frageWeg(karte, el);
        return;
      }
      if (art === "erledigt-zurueck") {
        await PebsWeitergeben.erledigtZurueck(karte, el);
        return;
      }
      if (!e) return;
      if (e.dom) {
        e.text = PebsWeitergeben.bereichText(el, e);
        if (e.text.startsWith(`${e.titel}\n`)) e.text = e.text.slice(e.titel.length + 1);
      }
      if (art === "kopieren") {
        const ok = await PebsWeitergeben.kopieren(PebsWeitergeben.kopierText(e));
        PebsWeitergeben.meldung(karte, el, ok ? "Kopiert" : "Kopieren ging nicht", ok);
      } else if (art === "teilen") {
        await PebsWeitergeben.teilen(karte, el, e);
      } else if (art === "aufgabe") {
        await PebsWeitergeben.alsAufgabe(karte, el, e, k);
      } else if (art === "fragen") {
        PebsWeitergeben.fragenFormular(karte, k);
      } else if (art === "antworten") {
        PebsWeitergeben.fragenFormular(karte, k, el.dataset.pebsWgQ || "");
      } else if (art === "fragen-zu") {
        karte.__pebsWgFrage = null;
        PebsWeitergeben.aktualisieren(karte, k);
      } else if (art === "senden") {
        await PebsWeitergeben.fragenSenden(karte, el, e, k);
      }
    }

    // Sichtbarer Text des Bereichs um die Leiste (ohne Knöpfe, Felder, Symbole und Erklärungen)
    static bereichText(el, e) {
      const leiste = el && el.closest ? el.closest("[data-pebs-wg-leiste]") : null;
      if (!leiste) return e.text || "";
      const wurzel = (typeof e.dom === "string" && leiste.closest(e.dom)) || leiste.parentElement;
      return PebsWeitergeben.domText(wurzel);
    }

    static domText(wurzel) {
      if (!wurzel) return "";
      const BLOCK = /^(DIV|P|LI|TR|H[1-6]|SECTION|TABLE|THEAD|TBODY|UL|OL|DL|DT|DD|DETAILS|SUMMARY|FIGURE|ARTICLE|HEADER|FOOTER|BLOCKQUOTE|PRE|HA-CARD)$/;
      const WEG = /^(BUTTON|SELECT|OPTION|INPUT|TEXTAREA|SCRIPT|STYLE|SVG|HA-ICON|DATALIST|TEMPLATE|CANVAS|IMG)$/;
      // Anzeigeart laut Stil: Ausgeblendetes fällt weg; Kästchen in der Zeile (Chips, Marken) bekommen Abstand
      const anzeige = (n) => {
        try {
          return typeof getComputedStyle === "function" && n.isConnected ? getComputedStyle(n).display || "" : "";
        } catch (_) {
          return "";
        }
      };
      let aus = "";
      const gehe = (n) => {
        if (n.nodeType === 3) {
          aus += n.nodeValue.replace(/\s+/g, " ");
          return;
        }
        if (n.nodeType !== 1) return;
        const t = String(n.tagName).toUpperCase();
        const kl = n.classList;
        if (WEG.test(t) || (kl && (kl.contains("pebs-wg") || kl.contains("pebs-hilfe") || kl.contains("pebs-mk-zettel")))) return;
        if (t === "BR") {
          aus += "\n";
          return;
        }
        const d = n === wurzel ? "" : anzeige(n);
        if (d === "none") return;
        const block = BLOCK.test(t);
        const kaestchen = !block && d !== "" && d !== "inline" && d !== "contents" && !/^table-/.test(d);
        if (block) aus += "\n";
        else if (kaestchen) aus += " ";
        if (t === "DETAILS" && !n.open) {
          const kopf = [...n.children].find((c) => String(c.tagName).toUpperCase() === "SUMMARY");
          if (kopf) gehe(kopf);
          aus += "\n";
          return;
        }
        n.childNodes.forEach(gehe);
        if (t === "TH") aus += ": ";
        else if (t === "TD") aus += "  ";
        if (block) aus += "\n";
        else if (kaestchen) aus += " ";
      };
      gehe(wurzel);
      return aus.split("\n").map((z) => z.replace(/[ \t]+/g, " ").trim()).filter(Boolean).join("\n");
    }

    static kopierText(e) {
      if (e.kopieren !== undefined && e.kopieren !== null) return String(e.kopieren);
      return [e.titel, e.text].map((x) => String(x || "").trim()).filter(Boolean).join("\n\n");
    }

    static teilText(e) {
      const teile = [e.titel, e.text].map((x) => String(x || "").trim()).filter(Boolean);
      if (e.quelle) teile.push(`– aus ${e.quelle} (Home Assistant)`);
      return teile.join("\n\n");
    }

    static kuerzen(t, n) {
      const x = String(t || "").trim();
      return x.length <= n ? x : `${x.slice(0, n - 1).trimEnd()}…`;
    }

    // Zwischenablage – ohne HTTPS (lokale Adresse, VPN) gibt es navigator.clipboard nicht, dann über ein Textfeld
    static async kopieren(text) {
      try {
        if (navigator.clipboard && window.isSecureContext) {
          await navigator.clipboard.writeText(text);
          return true;
        }
      } catch (x) {
        /* weiter mit dem alten Weg */
      }
      const feld = document.createElement("textarea");
      feld.value = text;
      feld.setAttribute("readonly", "");
      feld.style.cssText = "position:fixed;top:0;left:0;width:1px;height:1px;opacity:0;";
      document.body.appendChild(feld);
      feld.select();
      try {
        feld.setSelectionRange(0, text.length);
      } catch (x) {
        /* nicht überall nötig */
      }
      let ok = false;
      try {
        ok = document.execCommand("copy");
      } catch (x) {
        ok = false;
      }
      feld.remove();
      return ok;
    }

    // Android-App von Home Assistant (WebView mit der Schnittstelle „externalApp“)
    static androidApp() {
      const ua = (typeof navigator !== "undefined" && navigator.userAgent) || "";
      return !!window.externalApp || (/Android/i.test(ua) && /Home ?Assistant\//i.test(ua));
    }

    // Die WebView der Android-App kennt navigator.share nicht – dort öffnet ein intent:-Link die Auswahl „Teilen mit …“
    static async teilen(karte, el, e) {
      const titel = e.betreff || e.titel || "";
      const text = PebsWeitergeben.teilText(e);
      if (PebsWeitergeben.androidApp()) {
        const k = encodeURIComponent;
        window.location.href = `intent:#Intent;action=android.intent.action.SEND;type=text/plain;S.android.intent.extra.SUBJECT=${k(titel)};S.android.intent.extra.TEXT=${k(text)};end`;
        return;
      }
      if (navigator.share) {
        try {
          await navigator.share({ title: titel, text });
          return;
        } catch (err) {
          if (err && err.name === "AbortError") return; // Auswahl geschlossen
        }
      }
      const ok = await PebsWeitergeben.kopieren(text);
      PebsWeitergeben.meldung(karte, el, ok ? "Kopiert – in der App einfügen" : "Teilen geht hier nicht", ok);
    }

    static aufgabenDa(karte) {
      const h = karte && karte._hass;
      return !!((h && h.services && h.services.familienaufgaben)
        || (typeof customElements !== "undefined" && customElements.get(PebsWeitergeben.FA_KARTE)));
    }

    // Sprunglink zur Aufgabe auf der Seite mit der Karte von peBs Familienaufgaben (Option „Link“ der Integration)
    static faLink(hass, id) {
      const st = (hass && hass.states) || {};
      let s = st["sensor.familienaufgaben"];
      if (!s) {
        const n = Object.keys(st).find((x) => x.startsWith("sensor.familienaufgaben") && "in_planung" in ((st[x] && st[x].attributes) || {}));
        s = n ? st[n] : null;
      }
      const basis = (s && s.attributes && s.attributes.link) || "/familienaufgaben";
      return `${basis}${basis.includes("?") ? "&" : "?"}aufgabe=${encodeURIComponent(id)}`;
    }

    // Formular von peBs Familienaufgaben vorausgefüllt über dieser Seite (ab Familienaufgaben 1.10.0); ältere Fassungen
    // legen nach Rückfrage direkt an. Abbrechen, Schließen oder die Zurück-Taste legen nichts an.
    static async alsAufgabe(karte, el, e, k) {
      const hass = karte._hass;
      const vorlage = {
        titel: PebsWeitergeben.kuerzen(String(e.aufgabe || e.titel || e.text || "").replace(/\s+/g, " "), 120),
        notiz: PebsWeitergeben.kuerzen(e.notiz || PebsWeitergeben.teilText(e), 5000),
        tags: Array.isArray(e.tags) ? e.tags : e.tags ? [e.tags] : [],
        quelle: e.quelle || "",
        verweis: k,
      };
      const tag = (x) => (/^\d{4}-\d{2}-\d{2}$/.test(String(x || "")) ? String(x) : "");
      if (tag(e.frist)) vorlage.frist = tag(e.frist);
      if (tag(e.geplant)) vorlage.geplant = tag(e.geplant);
      const K = typeof customElements !== "undefined" ? customElements.get(PebsWeitergeben.FA_KARTE) : null;
      let r = null;
      el.disabled = true;
      try {
        if (K && typeof K.neueAufgabe === "function") {
          r = await K.neueAufgabe(hass, vorlage); // null = abgebrochen
        } else if (hass && hass.services && hass.services.familienaufgaben && hass.services.familienaufgaben.speichern) {
          // eslint-disable-next-line no-alert
          if (!confirm(`Aufgabe „${vorlage.titel}“ in peBs Familienaufgaben anlegen?`)) return;
          const aufgabe = { titel: vorlage.titel, notiz: vorlage.notiz, tags: vorlage.tags, verweis: k };
          if (vorlage.frist && vorlage.frist >= PebsWeitergeben.heute()) aufgabe.frist = vorlage.frist;
          if (vorlage.geplant && vorlage.geplant >= PebsWeitergeben.heute()) aufgabe.geplant = vorlage.geplant;
          const w = await hass.callWS({ type: "call_service", domain: "familienaufgaben", service: "speichern", service_data: { aufgabe }, return_response: true });
          const a = (w && w.response) || {};
          if (!a.ok || !a.aufgabe) throw new Error(a.fehler || "Speichern ging nicht.");
          r = { id: a.aufgabe.id, titel: a.aufgabe.titel };
          PebsWeitergeben.meldung(karte, el, "Aufgabe angelegt", true);
        } else {
          PebsWeitergeben.meldung(karte, el, "peBs Familienaufgaben fehlt", false);
        }
      } catch (err) {
        PebsWeitergeben.meldung(karte, el, `Ging nicht: ${(err && err.message) || err}`, false);
      } finally {
        el.disabled = false;
      }
      if (r && r.id) {
        const mitVerweis = !!(hass && hass.services && hass.services.familienaufgaben && hass.services.familienaufgaben.verweise);
        PebsWeitergeben.merken(k, { id: r.id, titel: r.titel || vorlage.titel, link: r.link || PebsWeitergeben.faLink(hass, r.id), verweis: mitVerweis });
        PebsWeitergeben.aktualisieren(karte, k);
        PebsWeitergeben.verweiseLaden(karte, true);
      }
    }

    static heute() {
      const d = new Date();
      return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
    }

    // Angelegte Aufgaben aus peBs Familienaufgaben (ab 1.13.0): Verweis → { id, titel, status, link } – für alle Karten
    // der Seite zusammen, höchstens einmal je Minute (sofort = nach dem Anlegen); ohne den Dienst bleibt es beim Gerät
    static async verweiseLaden(karte, sofort = false) {
      const hass = karte && karte._hass;
      if (!hass || !hass.services || !hass.services.familienaufgaben || !hass.services.familienaufgaben.verweise) return;
      if (typeof hass.callWS !== "function") return;
      const s = PebsWeitergeben.server || (PebsWeitergeben.server = { zeit: 0, laeuft: null, liste: null });
      if (s.laeuft) {
        if (!sofort) return;
        await s.laeuft;
      }
      if (!sofort && Date.now() - s.zeit < 60000) return;
      const start = Date.now();
      s.zeit = start;
      s.laeuft = (async () => {
        try {
          const w = await hass.callWS({ type: "call_service", domain: "familienaufgaben", service: "verweise", service_data: {}, return_response: true });
          const v = w && w.response && w.response.verweise;
          if (v && typeof v === "object") {
            s.liste = v;
            s.stand = start;
          }
        } catch (x) {
          /* ohne Liste: nur, was dieses Gerät sich gemerkt hat */
        }
      })();
      await s.laeuft;
      s.laeuft = null;
      for (const kk of [...(PebsWeitergeben.karten || [])]) {
        if (!kk.isConnected) PebsWeitergeben.karten.delete(kk);
        else if (kk.shadowRoot && typeof kk.shadowRoot.querySelectorAll === "function") {
          kk.shadowRoot.querySelectorAll("[data-pebs-wg-unten]").forEach((u) => PebsWeitergeben.angelegtZeigen(kk, u.dataset.pebsWgUnten));
        }
      }
    }

    // Aufgabe zu einem Eintrag: aus peBs Familienaufgaben (jedes Gerät), sonst was sich dieses Gerät gemerkt hat
    static angelegt(k) {
      const liste = PebsWeitergeben.server && PebsWeitergeben.server.liste;
      const a = liste && liste[k];
      if (a && a.id) return { id: a.id, titel: a.titel, link: a.link, erledigt: a.status === "erledigt" };
      const g = PebsWeitergeben.gemerkt()[k] || null;
      // mit Verweis angelegt, laut der Liste (geholt nach dem Anlegen) aber nicht mehr da: inzwischen gelöscht
      if (g && (g.verweis || g.server) && liste && (PebsWeitergeben.server.stand || 0) > (g.zeit || 0)) return null;
      return g;
    }

    static angelegtHtml(k) {
      const a = PebsWeitergeben.angelegt(k);
      if (!a || !a.link) return "";
      const esc = PebsWeitergeben.esc;
      return `<span class="pebs-wg-angelegt"><ha-icon icon="mdi:clipboard-check-outline"></ha-icon><span>Als Aufgabe angelegt: <a href="${esc(a.link)}" data-pebs-wg="oeffnen" title="In peBs Familienaufgaben öffnen">${esc(a.titel || "öffnen")}</a>${a.erledigt ? " · erledigt" : ""}</span></span>`;
    }

    // Nur den Hinweis „Als Aufgabe angelegt“ unter einer Leiste erneuern (das Frage-Feld bleibt, wie es ist)
    static angelegtZeigen(karte, k) {
      const w = karte.shadowRoot;
      if (!w || typeof w.querySelectorAll !== "function") return;
      const neu = PebsWeitergeben.angelegtHtml(k);
      w.querySelectorAll(`[data-pebs-wg-unten="${k}"]`).forEach((u) => {
        const alt = u.querySelector(".pebs-wg-angelegt");
        if ((alt ? alt.outerHTML : "") === neu) return;
        if (alt) alt.remove();
        if (neu) u.insertAdjacentHTML("afterbegin", neu);
      });
    }

    // Angelegte Aufgaben je Eintrag auf diesem Gerät (Browser bzw. App) – peBs Familienaufgaben gleicht den Speicher ab,
    // daher nach 20 Sekunden neu lesen
    static gemerkt() {
      if (!PebsWeitergeben.liste || Date.now() - (PebsWeitergeben.listeZeit || 0) > 20000) {
        PebsWeitergeben.listeZeit = Date.now();
        let d = {};
        try {
          d = JSON.parse(window.localStorage.getItem(PebsWeitergeben.SPEICHER) || "{}") || {};
        } catch (x) {
          d = {};
        }
        PebsWeitergeben.liste = d && typeof d === "object" ? d : {};
      }
      return PebsWeitergeben.liste;
    }

    static merken(k, a) {
      PebsWeitergeben.liste = null; // andere Karten haben vielleicht inzwischen etwas gemerkt
      const d = PebsWeitergeben.gemerkt();
      d[k] = { ...a, zeit: Date.now() };
      const alle = Object.entries(d);
      if (alle.length > 300) alle.sort((x, y) => (x[1].zeit || 0) - (y[1].zeit || 0)).slice(0, alle.length - 300).forEach(([n]) => delete d[n]);
      try {
        window.localStorage.setItem(PebsWeitergeben.SPEICHER, JSON.stringify(d));
      } catch (x) {
        /* ohne Speicher nur bis zum Neuladen */
      }
    }

    // Unter den Knöpfen: angelegte Aufgabe, Hinweis nach dem Senden, Frage-Feld, Fragen mit Antworten
    static untenHtml(karte, k, e) {
      const esc = PebsWeitergeben.esc;
      let html = PebsWeitergeben.angelegtHtml(k);
      if (!e || e.fragen === false) return html;
      const h = PebsWeitergeben.hinweise.get(k);
      if (h && Date.now() - h.zeit < 120000) html += `<div class="pebs-wg-klein">${esc(h.text)}</div>`;
      const f = karte.__pebsWgFrage;
      if (f && f.k === k && !f.auf) html += PebsWeitergeben.formularHtml(f, k, e); // „Antworten“: unter der Antwort
      return html + PebsWeitergeben.fragenHtml(karte, k, e);
    }

    // Nach einer Änderung nur die Teile unter den Knöpfen neu zeichnen (die Karte selbst bleibt, wie sie ist)
    static aktualisieren(karte, k) {
      const w = karte.shadowRoot;
      if (!w || typeof w.querySelectorAll !== "function") return;
      const e = karte.__pebsWg && karte.__pebsWg.get(k);
      w.querySelectorAll(`[data-pebs-wg-unten="${k}"]`).forEach((u) => {
        u.innerHTML = PebsWeitergeben.untenHtml(karte, k, e);
      });
    }

    // ---- Claude fragen (über den peBs Assistenten)

    static fragenDa(karte, e) {
      if (!e || e.fragen === false || !e.quelle) return false;
      const h = karte && karte._hass;
      if (!(h && h.services && h.services.pebs_assistent && h.services.pebs_assistent.frage)) return false;
      const c = PebsWeitergeben.fragenCache.get(e.quelle);
      return !(c && c.darf === false);
    }

    static fragenLaden(karte, herkunft, jetzt = false) {
      const hass = karte && karte._hass;
      if (!hass || typeof hass.callWS !== "function") return Promise.resolve();
      let c = PebsWeitergeben.fragenCache.get(herkunft);
      if (!c) {
        c = { zeit: 0, liste: [], darf: true, laedt: null, karten: new Set() };
        PebsWeitergeben.fragenCache.set(herkunft, c);
      }
      c.karten.add(karte);
      if (c.laedt) return c.laedt;
      if (!jetzt && Date.now() - c.zeit < 120000) return Promise.resolve();
      c.laedt = hass.callWS({ type: "pebs_assistent/fragen", herkunft }).then((r) => {
        c.liste = (r && r.fragen) || [];
        c.sofort = !!(r && r.sofort);
        c.naechster = (r && r.naechster_lauf) || "";
        c.darf = true;
      }).catch((err) => {
        if (err && (err.code === "unauthorized" || /unauthori/i.test(String(err.message || err.code || "")))) c.darf = false;
      }).finally(() => {
        c.zeit = Date.now();
        c.laedt = null;
        [...c.karten].forEach((kt) => {
          if (kt.isConnected === false) {
            c.karten.delete(kt);
            return;
          }
          (kt.__pebsWg ? [...kt.__pebsWg.entries()] : []).forEach(([k, e]) => {
            if (e.quelle === herkunft) PebsWeitergeben.aktualisieren(kt, k);
          });
        });
        // Offene Fragen: in einer Minute wieder nachsehen
        clearTimeout(c.uhr);
        if (c.karten.size && c.liste.some((f) => (f.auftraege || []).some((x) => PebsWeitergeben.OFFEN.includes(x.status)))) {
          c.uhr = setTimeout(() => {
            const kt = [...c.karten].find((x) => x.isConnected !== false);
            if (kt) PebsWeitergeben.fragenLaden(kt, herkunft, true);
          }, 60000);
        }
      });
      return c.laedt;
    }

    // auf = Kennung der Antwort von Claude, auf die man antwortet („Antworten“) – das Feld steht dann unter ihr
    static fragenFormular(karte, k, auf = "") {
      const alt = karte.__pebsWgFrage;
      karte.__pebsWgFrage = alt && alt.k === k && (alt.auf || "") === auf ? null : { k, text: "", wann: "sofort", auf };
      if (alt && alt.k !== k) PebsWeitergeben.aktualisieren(karte, alt.k);
      PebsWeitergeben.aktualisieren(karte, k);
      if (karte.__pebsWgFrage) {
        const feld = karte.shadowRoot && karte.shadowRoot.querySelector(`[data-pebs-wg-unten="${k}"] textarea`);
        if (feld) feld.focus();
      }
    }

    static formularHtml(f, k, e) {
      const esc = PebsWeitergeben.esc;
      const c = PebsWeitergeben.fragenCache.get(e.quelle) || {};
      const optionen = [["sofort", c.sofort === false ? "Sofort (ohne Token: beim nächsten Lauf)" : "Sofort"], ["stunden:1", "In 1 Stunde"],
        ["stunden:3", "In 3 Stunden"], ["morgen", "Morgen früh"], ["lauf", "Mit dem nächsten Lauf"]];
      const platz = f.auf ? "Deine Antwort – z. B. „Passt so, ist für mich in Ordnung“"
        : "Frage an Claude zu diesem Eintrag – z. B. „Was ist das?“ oder „Was soll ich tun?“";
      const abhaken = e.erledigen ? " Schreibst du, dass die Sache für dich erledigt oder in Ordnung ist, hakt Claude den Eintrag selbst ab – mit „Rückgängig“ darunter." : "";
      return `<div class="pebs-wg-form${f.auf ? " pebs-wg-antwort" : ""}"><textarea data-pebs-wg-feld="text" rows="2" placeholder="${esc(platz)}">${esc(f.text || "")}</textarea>`
        + `<div class="pebs-wg-zeile"><select data-pebs-wg-feld="wann">${optionen.map(([w, t]) => `<option value="${w}"${w === f.wann ? " selected" : ""}>${esc(t)}</option>`).join("")}</select>`
        + `<button type="button" class="pebs-wg-knopf" data-pebs-wg="senden" data-pebs-wg-k="${k}"><ha-icon icon="mdi:send"></ha-icon><span>Senden</span></button>`
        + `<button type="button" class="pebs-wg-knopf pebs-wg-leise" data-pebs-wg="fragen-zu" data-pebs-wg-k="${k}"><span>Abbrechen</span></button></div>`
        + `<div class="pebs-wg-klein">${f.auf ? "Claude sieht dazu seine Antwort darüber und den Text dieses Eintrags." : "Claude bekommt dazu den Text dieses Eintrags (wie bei „Kopieren“) und kann in peBs Kontoauszüge und Paperless nachsehen – nur lesend."}${abhaken} Beantwortet wird über die Claude-Aufgabe des peBs Assistenten.</div></div>`;
    }

    static async fragenSenden(karte, el, e, k) {
      const f = karte.__pebsWgFrage || {};
      const feld = karte.shadowRoot && karte.shadowRoot.querySelector(`[data-pebs-wg-unten="${k}"] textarea`);
      const text = String((feld && feld.value) || f.text || "").trim();
      if (!text) {
        PebsWeitergeben.meldung(karte, el, "Bitte eine Frage eingeben", false);
        return;
      }
      const [wann, stunden] = String(f.wann || "sofort").split(":");
      if (e.dom) e.text = PebsWeitergeben.bereichText(el, e);
      el.disabled = true;
      try {
        const r = await karte._hass.callWS({
          type: "call_service", domain: "pebs_assistent", service: "frage", return_response: true,
          service_data: {
            herkunft: e.quelle, schluessel: k, titel: PebsWeitergeben.kuerzen(e.titel || "", 160),
            kontext: PebsWeitergeben.kuerzen([e.titel, e.text].filter(Boolean).join("\n\n"), 4000), text, wann,
            ...(stunden ? { stunden: Number(stunden) } : {}), pfad: `${window.location.pathname}${window.location.search}`.slice(0, 300),
            ...(f.auf ? { antwort_auf: f.auf } : {}), ...(e.erledigen ? { erledigen: e.erledigen } : {}),
            ...(PebsWeitergeben.reiterVon(karte) ? { reiter: PebsWeitergeben.reiterVon(karte) } : {}),
          },
        });
        const a = (r && r.response) || {};
        if (!a.ok) throw new Error(a.fehler || "Senden ging nicht.");
        karte.__pebsWgFrage = null;
        PebsWeitergeben.hinweise.set(k, { text: a.hinweis || "Gesendet.", zeit: Date.now() });
        PebsWeitergeben.aktualisieren(karte, k);
        await PebsWeitergeben.fragenLaden(karte, e.quelle, true);
      } catch (err) {
        PebsWeitergeben.meldung(karte, el, `Ging nicht: ${(err && err.message) || err}`, false);
      } finally {
        el.disabled = false;
      }
    }

    // ---- Fragen an Claude zählen (orange Zahl am Eintrag, am Bereich und am Reiter)

    static reiterVon(karte) {
      try {
        const r = karte && typeof karte.pebsReiter === "function" ? karte.pebsReiter() : "";
        const t = String(r || "").trim();
        return /^[^\s<>"'`\\/?#&]{1,40}$/.test(t) ? t : "";
      } catch (x) {
        return "";
      }
    }

    static claudeWerte(karte) {
      const h = karte && karte._hass;
      const st = h && h.states && h.states[PebsWeitergeben.CLAUDE_SENSOR];
      return (st && st.attributes) || {};
    }

    static claudeOffen(karte, ...eintraege) {
      const s = PebsWeitergeben.claudeWerte(karte).claude_schluessel;
      if (!s || typeof s !== "object") return 0;
      return eintraege.flat(4).filter(Boolean).reduce((n, e) => {
        const k = typeof e === "string" ? e : PebsWeitergeben.schluessel(e);
        return n + (Number(s[k]) || 0);
      }, 0);
    }

    static claudeAnzahl(karte, quelle, ...ids) {
      return PebsWeitergeben.claudeOffen(karte, ids.flat(4).filter((id) => id !== undefined && id !== null && id !== "").map((id) => ({ id: String(id), quelle })));
    }

    static claudeJeReiter(karte, quelle, reiter = [], rest = reiter[0]) {
      const r = PebsWeitergeben.claudeWerte(karte).claude_reiter;
      const q = r && typeof r === "object" && r[quelle] && typeof r[quelle] === "object" ? r[quelle] : {};
      const aus = {};
      reiter.forEach((x) => { aus[x] = 0; });
      Object.entries(q).forEach(([x, n]) => {
        const ziel = Object.prototype.hasOwnProperty.call(aus, x) ? x : rest;
        if (ziel !== undefined) aus[ziel] = (aus[ziel] || 0) + (Number(n) || 0);
      });
      return aus;
    }

    static claudeReiter(karte, quelle, reiter) {
      const r = PebsWeitergeben.claudeWerte(karte).claude_reiter;
      const q = r && typeof r === "object" ? r[quelle] : null;
      if (!q || typeof q !== "object") return 0;
      if (reiter === undefined || reiter === null) return Object.values(q).reduce((n, x) => n + (Number(x) || 0), 0);
      return Number(q[String(reiter)]) || 0;
    }

    static claudeZahl(karte, n, opt = {}) {
      const z = Number(n) || 0;
      if (z <= 0) return "";
      if (karte) PebsWeitergeben.binden(karte);
      const titel = opt.titel || `${z === 1 ? "1 Frage" : `${z} Fragen`} an Claude – offen oder die Antwort noch nicht gesehen`;
      return `<span class="pebs-claude-zahl" title="${PebsWeitergeben.esc(titel)}"><ha-icon icon="mdi:chat-question-outline"></ha-icon>${z > 99 ? "99+" : z}</span>`;
    }

    static claudeNeu(karte, hass) {
      const st = hass && hass.states && hass.states[PebsWeitergeben.CLAUDE_SENSOR];
      if (!karte || karte.__pebsClaudeObj === st) return false;
      karte.__pebsClaudeObj = st;
      const a = (st && st.attributes) || {};
      const stand = JSON.stringify([a.claude_schluessel || null, a.claude_reiter || null]);
      const erst = karte.__pebsClaudeStand === undefined;
      if (karte.__pebsClaudeStand === stand) return false;
      karte.__pebsClaudeStand = stand;
      return !erst;
    }

    static zeitText(iso) {
      if (!iso) return "";
      const d = new Date(iso);
      if (Number.isNaN(d.getTime())) return "";
      const heute = new Date();
      const uhr = d.toLocaleTimeString("de-DE", { hour: "2-digit", minute: "2-digit" });
      if (d.toDateString() === heute.toDateString()) return `heute ${uhr}`;
      const morgen = new Date(heute.getTime() + 86400000);
      if (d.toDateString() === morgen.toDateString()) return `morgen ${uhr}`;
      return `${d.toLocaleDateString("de-DE", { day: "2-digit", month: "2-digit" })} ${uhr}`;
    }

    static fragenHtml(karte, k, e) {
      const c = PebsWeitergeben.fragenCache.get(e.quelle);
      const f = c && (c.liste || []).find((x) => x.schluessel === k);
      if (!f || !(f.auftraege || []).length) return "";
      const esc = PebsWeitergeben.esc;
      const zt = PebsWeitergeben.zeitText;
      const lauf = `beim nächsten Lauf${c.naechster ? ` (${zt(c.naechster)})` : ""}`;
      const liste = f.auftraege.slice(-5);
      const offenesFeld = karte.__pebsWgFrage && karte.__pebsWgFrage.k === k ? karte.__pebsWgFrage : null;
      return liste.map((x, i) => {
        const stand = {
          geplant: `geplant für ${zt(x.faellig)}`,
          faellig: x.wann === "lauf" || !c.sofort ? `kommt ${lauf} dran` : "Claude wird gestartet …",
          laeuft: `Claude arbeitet daran${x.gestartet ? ` (seit ${zt(x.gestartet)})` : ""}`,
          beantwortet: `beantwortet ${zt(x.beantwortet)}`,
          abgebrochen: "abgebrochen",
          fehler: x.fehler || "nicht beantwortet",
        }[x.status] || x.status;
        const neu = x.status === "beantwortet" && (!x.gelesen || PebsWeitergeben.neuGezeigt.has(x.id));
        if (x.status === "beantwortet" && !x.gelesen && !PebsWeitergeben.neuGezeigt.has(x.id)) {
          PebsWeitergeben.neuGezeigt.add(x.id);
          karte._hass.callWS({ type: "call_service", domain: "pebs_assistent", service: "auftrag", service_data: { aktion: "gelesen", auftrag: x.id } }).catch(() => {});
        }
        const offen = PebsWeitergeben.OFFEN.includes(x.status);
        let html = `<div class="pebs-wg-auftrag${neu ? " pebs-wg-neu" : ""}"><div class="pebs-wg-q"><ha-icon icon="mdi:account-question-outline"></ha-icon><div><div class="pebs-wg-text">${esc(x.text)}</div><div class="pebs-wg-klein">${esc(stand)}${neu ? " · <b>neu</b>" : ""}</div></div></div>`;
        if (x.antwort) {
          const quellen = (x.quellen || []).map((q) => q.titel || (q.paperless_id ? `Paperless #${q.paperless_id}` : "")).filter(Boolean);
          const wg = PebsWeitergeben.knoepfe(karte, {
            id: `antwort:${x.id}`, titel: `Antwort von Claude: ${e.titel || ""}`, fragen: false, quelle: e.quelle, tags: e.tags,
            aufgabe: `${e.titel || ""}: ${String(x.text || "").split("\n")[0]}`, kopieren: x.antwort,
            text: [`Frage (${zt(x.erstellt)}):\n${x.text}`, `Antwort von Claude (${zt(x.beantwortet)}):\n${x.antwort}`, x.erledigt && x.erledigt.ok && !x.erledigt.zurueck ? `Von Claude abgehakt: ${x.erledigt.text}` : "", quellen.length ? `Quellen:\n${quellen.map((q) => `• ${q}`).join("\n")}` : "", `Zum Eintrag:\n${e.text || ""}`].filter(Boolean).join("\n\n"),
          }, { kompakt: true });
          html += `<div class="pebs-wg-a"><ha-icon icon="mdi:robot-outline"></ha-icon><div><div class="pebs-wg-text">${esc(x.antwort)}</div>${quellen.length ? `<div class="pebs-wg-klein">Quellen: ${esc(quellen.join(" · "))}</div>` : ""}${PebsWeitergeben.erledigtHtml(k, x)}${wg}</div></div>`;
        }
        // „Antworten“ nur unter der letzten Antwort – das Feld öffnet sich direkt darunter
        const antworten = i === liste.length - 1 && x.status === "beantwortet" ? `<button type="button" class="pebs-wg-knopf" data-pebs-wg="antworten" data-pebs-wg-k="${k}" data-pebs-wg-q="${esc(x.id)}" title="Claude auf diese Antwort antworten – direkt hier"><ha-icon icon="mdi:reply-outline"></ha-icon><span>Antworten</span></button>` : "";
        html += `<div class="pebs-wg-zeile">${antworten}<button type="button" class="pebs-wg-knopf pebs-wg-leise" data-pebs-wg="frage-weg" data-pebs-wg-k="${k}" data-pebs-wg-q="${esc(x.id)}" data-pebs-wg-aktion="${offen ? "abbrechen" : "entfernen"}"><span>${offen ? "Abbrechen" : "Entfernen"}</span></button></div>`;
        if (offenesFeld && offenesFeld.auf === x.id) html += PebsWeitergeben.formularHtml(offenesFeld, k, e);
        return `${html}</div>`;
      }).join("");
    }

    static async frageWeg(karte, el) {
      const k = el.dataset.pebsWgK;
      const e = karte.__pebsWg && karte.__pebsWg.get(k);
      el.disabled = true;
      try {
        await karte._hass.callWS({ type: "call_service", domain: "pebs_assistent", service: "auftrag", return_response: true, service_data: { aktion: el.dataset.pebsWgAktion, auftrag: el.dataset.pebsWgQ } });
      } catch (err) {
        PebsWeitergeben.meldung(karte, el, `Ging nicht: ${(err && err.message) || err}`, false);
      }
      if (e) await PebsWeitergeben.fragenLaden(karte, e.quelle, true);
    }

    // Ab Assistent 1.68.0: Claude hat den Eintrag abgehakt (bzw. es ging nicht, bzw. es ist zurückgenommen)
    static erledigtHtml(k, x) {
      const r = x && x.erledigt;
      if (!r || !r.text) return "";
      const esc = PebsWeitergeben.esc;
      const zt = PebsWeitergeben.zeitText;
      if (r.zurueck) return `<div class="pebs-wg-erl pebs-wg-erl-zurueck"><ha-icon icon="mdi:undo-variant"></ha-icon><span>${esc(r.zurueck_text || "Abhaken zurückgenommen")} · ${esc(zt(r.zurueck))}</span></div>`;
      if (!r.ok) return `<div class="pebs-wg-erl pebs-wg-erl-fehler"><ha-icon icon="mdi:alert-circle-outline"></ha-icon><span>Nicht abgehakt: ${esc(r.text)}</span></div>`;
      return `<div class="pebs-wg-erl"><ha-icon icon="mdi:check-circle-outline"></ha-icon><span>${esc(String(r.text).replace(/\.\s*$/, ""))} – von Claude${r.zeit ? `, ${esc(zt(r.zeit))}` : ""}</span>`
        + `<button type="button" class="pebs-wg-knopf pebs-wg-leise" data-pebs-wg="erledigt-zurueck" data-pebs-wg-k="${k}" data-pebs-wg-q="${esc(x.id)}" title="Den Eintrag wieder öffnen"><ha-icon icon="mdi:undo-variant"></ha-icon><span>Rückgängig</span></button></div>`;
    }

    static async erledigtZurueck(karte, el) {
      const k = el.dataset.pebsWgK;
      const e = karte.__pebsWg && karte.__pebsWg.get(k);
      el.disabled = true;
      try {
        const r = await karte._hass.callWS({ type: "call_service", domain: "pebs_assistent", service: "auftrag", return_response: true, service_data: { aktion: "erledigt_zurueck", auftrag: el.dataset.pebsWgQ } });
        const a = (r && r.response) || {};
        if (!a.ok) throw new Error(a.fehler || "Zurücknehmen ging nicht.");
        PebsWeitergeben.hinweise.set(k, { text: a.text || "Zurückgenommen.", zeit: Date.now() });
      } catch (err) {
        PebsWeitergeben.meldung(karte, el, `Ging nicht: ${(err && err.message) || err}`, false);
      } finally {
        el.disabled = false;
      }
      if (e) await PebsWeitergeben.fragenLaden(karte, e.quelle, true);
    }

    // Kurze Rückmeldung am Knopf (ist er inzwischen neu gezeichnet, am neuen)
    static meldung(karte, el, text, ok = true) {
      const w = karte.shadowRoot;
      if (el && !el.isConnected && w && typeof w.querySelector === "function") {
        el = w.querySelector(`[data-pebs-wg="${el.dataset.pebsWg}"][data-pebs-wg-k="${el.dataset.pebsWgK}"]`) || el;
      }
      if (!el || !el.isConnected) return;
      if (el.__pebsWgVorher === undefined) el.__pebsWgVorher = el.innerHTML;
      el.innerHTML = `<ha-icon icon="${ok ? "mdi:check" : "mdi:alert-circle-outline"}"></ha-icon><span>${PebsWeitergeben.esc(text)}</span>`;
      el.classList.toggle("pebs-wg-ok", !!ok);
      el.classList.toggle("pebs-wg-fehler", !ok);
      clearTimeout(el.__pebsWgUhr);
      el.__pebsWgUhr = setTimeout(() => {
        el.innerHTML = el.__pebsWgVorher;
        el.__pebsWgVorher = undefined;
        el.classList.remove("pebs-wg-ok", "pebs-wg-fehler");
      }, 2500);
    }

    static navigieren(pfad) {
      if (!pfad) return;
      if (/^https?:/i.test(pfad)) {
        window.open(pfad, "_blank", "noopener");
        return;
      }
      window.history.pushState(null, "", pfad);
      window.dispatchEvent(new CustomEvent("location-changed", { detail: { replace: false } }));
    }

    static esc(s) {
      return String(s === null || s === undefined ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
    }
  }
  PebsWeitergeben.FA_KARTE = "familienaufgaben-karte";
  PebsWeitergeben.SPEICHER = "pebs-weitergeben-aufgaben";
  PebsWeitergeben.OFFEN = ["geplant", "faellig", "laeuft"];
  PebsWeitergeben.liste = null;
  PebsWeitergeben.fragenCache = new Map(); // Herkunft → { zeit, liste, darf, sofort, naechster, laedt, karten, uhr }
  PebsWeitergeben.hinweise = new Map(); // Schlüssel → Hinweis nach dem Senden
  PebsWeitergeben.neuGezeigt = new Set(); // Antworten, die beim Zeigen neu waren (bleiben bis zum Neuladen markiert)
  PebsWeitergeben.CLAUDE_SENSOR = "sensor.pebs_assistent_in_arbeit"; // Zahlen der Fragen an Claude (Assistent ab 1.97.0)
  PebsWeitergeben.STIL = `.pebs-claude-zahl { display:inline-flex; align-items:center; justify-content:center; gap:2px; box-sizing:border-box;
      min-width:20px; height:20px; padding:0 6px 0 4px; margin-inline-start:6px; border-radius:10px; font-size:12px; font-weight:600; line-height:1;
      letter-spacing:0; vertical-align:middle; flex:none; white-space:nowrap; background:var(--accent-color, #ff9800); color:var(--text-accent-color, #fff); }
    .pebs-claude-zahl ha-icon { --mdc-icon-size:13px; width:13px; height:13px; display:inline-flex; flex:none; margin:0; color:inherit; }
    .pebs-wg { display:flex; flex-wrap:wrap; align-items:center; gap:6px; margin:8px 0 2px; }
    .pebs-wg .pebs-wg-knopf.pebs-wg-knopf { all:unset; box-sizing:border-box; display:inline-flex; align-items:center; gap:5px; min-height:30px;
      padding:4px 12px; margin:0; border-radius:16px; border:1px solid var(--divider-color, #ddd); font:inherit; font-size:.85rem; line-height:1.2;
      white-space:nowrap; color:var(--primary-color, #03a9f4); background:transparent; cursor:pointer; -webkit-user-select:none; user-select:none; }
    .pebs-wg .pebs-wg-knopf.pebs-wg-knopf ha-icon { --mdc-icon-size:18px; width:18px; height:18px; display:inline-flex; flex:none; margin:0; color:inherit; }
    .pebs-wg .pebs-wg-knopf.pebs-wg-knopf:hover { background:rgba(var(--rgb-primary-color, 3, 169, 244), .08); }
    .pebs-wg .pebs-wg-knopf.pebs-wg-knopf:focus-visible { outline:2px solid var(--primary-color, #03a9f4); outline-offset:1px; }
    .pebs-wg .pebs-wg-knopf.pebs-wg-knopf[disabled] { opacity:.55; cursor:progress; }
    .pebs-wg .pebs-wg-knopf.pebs-wg-knopf.pebs-wg-ok { color:var(--success-color, #43a047); border-color:currentColor; }
    .pebs-wg .pebs-wg-knopf.pebs-wg-knopf.pebs-wg-fehler { color:var(--error-color, #db4437); border-color:currentColor; white-space:normal; }
    .pebs-wg .pebs-wg-knopf.pebs-wg-knopf.pebs-wg-leise { color:var(--secondary-text-color, #727272); }
    .pebs-wg.pebs-wg-kompakt { margin:6px 0 0; gap:4px; }
    .pebs-wg.pebs-wg-kompakt .pebs-wg-knopf.pebs-wg-knopf { min-height:26px; padding:2px 9px; font-size:.78rem; }
    .pebs-wg.pebs-wg-kompakt .pebs-wg-knopf.pebs-wg-knopf ha-icon { --mdc-icon-size:16px; width:16px; height:16px; }
    .pebs-wg .pebs-wg-unten { flex-basis:100%; min-width:0; display:flex; flex-direction:column; gap:6px; }
    .pebs-wg .pebs-wg-unten:empty { display:none; }
    .pebs-wg .pebs-wg-angelegt { display:flex; align-items:center; gap:6px; font-size:.82rem; color:var(--secondary-text-color, #727272); }
    .pebs-wg .pebs-wg-angelegt ha-icon { --mdc-icon-size:16px; width:16px; height:16px; display:inline-flex; flex:none; margin:0; color:var(--success-color, #43a047); }
    .pebs-wg .pebs-wg-angelegt a { color:var(--primary-color, #03a9f4); cursor:pointer; text-decoration:none; }
    .pebs-wg .pebs-wg-klein { font-size:.78rem; line-height:1.35; color:var(--secondary-text-color, #727272); }
    .pebs-wg .pebs-wg-form { display:flex; flex-direction:column; gap:6px; padding:8px; border:1px solid var(--divider-color, #ddd); border-radius:10px; }
    .pebs-wg .pebs-wg-form textarea { box-sizing:border-box; width:100%; min-height:54px; resize:vertical; margin:0; font:inherit; font-size:.9rem;
      padding:6px 8px; border-radius:8px; border:1px solid var(--divider-color, #ddd); background:var(--card-background-color, #fff); color:var(--primary-text-color, #212121); }
    .pebs-wg .pebs-wg-form select { box-sizing:border-box; max-width:100%; margin:0; font:inherit; font-size:.85rem; padding:4px 6px; border-radius:8px;
      border:1px solid var(--divider-color, #ddd); background:var(--card-background-color, #fff); color:var(--primary-text-color, #212121); }
    .pebs-wg .pebs-wg-zeile { display:flex; flex-wrap:wrap; align-items:center; gap:6px; }
    .pebs-wg .pebs-wg-auftrag { border:1px solid var(--divider-color, #ddd); border-radius:10px; padding:6px 10px; font-size:.88rem; line-height:1.4; }
    .pebs-wg .pebs-wg-auftrag.pebs-wg-neu { border-color:var(--success-color, #43a047); }
    .pebs-wg .pebs-wg-q, .pebs-wg .pebs-wg-a { display:flex; align-items:flex-start; gap:8px; }
    .pebs-wg .pebs-wg-q > div, .pebs-wg .pebs-wg-a > div { min-width:0; flex:1; }
    .pebs-wg .pebs-wg-a { margin-top:6px; padding-top:6px; border-top:1px dashed var(--divider-color, #ddd); }
    .pebs-wg .pebs-wg-q > ha-icon, .pebs-wg .pebs-wg-a > ha-icon { --mdc-icon-size:18px; width:18px; height:18px; display:inline-flex; flex:none; margin:1px 0 0; color:var(--secondary-text-color, #727272); }
    .pebs-wg .pebs-wg-a > ha-icon { color:var(--primary-color, #03a9f4); }
    .pebs-wg .pebs-wg-text { white-space:pre-line; overflow-wrap:anywhere; }
    .pebs-wg .pebs-wg-auftrag .pebs-wg-zeile { margin-top:4px; }
    .pebs-wg .pebs-wg-auftrag .pebs-wg-form.pebs-wg-antwort { margin-top:6px; }
    .pebs-wg .pebs-wg-erl { display:flex; flex-wrap:wrap; align-items:center; gap:6px; margin-top:6px; padding:4px 8px; border-radius:8px;
      font-size:.85rem; line-height:1.35; background:rgba(67, 160, 71, .1); }
    .pebs-wg .pebs-wg-erl > span { flex:1; min-width:160px; overflow-wrap:anywhere; }
    .pebs-wg .pebs-wg-erl > ha-icon { --mdc-icon-size:18px; width:18px; height:18px; display:inline-flex; flex:none; margin:0; color:var(--success-color, #43a047); }
    .pebs-wg .pebs-wg-erl.pebs-wg-erl-fehler { background:rgba(219, 68, 55, .08); }
    .pebs-wg .pebs-wg-erl.pebs-wg-erl-fehler > ha-icon { color:var(--error-color, #db4437); }
    .pebs-wg .pebs-wg-erl.pebs-wg-erl-zurueck { background:transparent; padding-left:0; color:var(--secondary-text-color, #727272); }
    .pebs-wg .pebs-wg-erl.pebs-wg-erl-zurueck > ha-icon { color:inherit; }
    @media print { .pebs-wg { display:none !important; } }`;
  // ------------------------------------------------------------------ Ende „Weitergeben“

  // ------------------------------------------------------------------ Verbund (gleich in allen peBs-Karten)
  // peBs-Verbund: Unter jedem Eintrag (Meldung, Hinweis, Aufgabe, Frage …) steht eingeklappt eine Kurzzeile „Dazu in
  // anderen Integrationen: …“ – was die Zentrale im peBs Assistenten (Dienst zusammenhang, ab Assistent 1.69.0) zu
  // diesem Eintrag in den anderen peBs-Integrationen findet: dieselbe Sache dort (mit Stand), Buchungen, Bestellungen,
  // Dokumente, Mails, Claude-Fragen und Aufgaben. Antippen klappt alles auf, „Öffnen“ springt zum Eintrag. Wurde
  // dieselbe Sache woanders erledigt, steht darunter „Erledigt in … am …“. Ohne die Zentrale fehlt die Zeile; findet
  // sie nichts, auch.
  // Karte: PebsVerbund.html(karte, { herkunft, id, schluessel, bezuege }) gibt die Zeile als HTML zurück – herkunft =
  // Domain der Integration, id = Kennung des Eintrags dort, schluessel = Schlüssel aus „Weitergeben“
  // (PebsWeitergeben.schluessel, daran hängen Claude-Fragen und Aufgaben), bezuege = Liste „art:wert“ (buchung:…,
  // vertrag:…, bestellnr:…, vertragsnr:…, paperless:…, mail:…; Beschreibung in docs/verbund.md im Repo
  // peBs-ha-assistent). Die Kurzzeilen aller gezeigten Einträge holt der Baustein gesammelt mit einem Aufruf kurz nach
  // dem Zeichnen (gemerkt PebsVerbund.MERKEN_MS), das Aufgeklappte beim Antippen. Er zeichnet nur seine eigene Zeile
  // neu – die Karte muss dafür nichts tun. Klicks fängt er an this.shadowRoot ab (Erfassungsphase).
  // Buchungen an Ort und Stelle (ab 02.01.2027, statt Sprung in die Kontoauszüge): PebsVerbund.buchungen(karte, id, filter,
  // text) gibt eine Zeile „Buchungen: <text>“ zurück, die beim Antippen die Buchungen aus peBs Kontoauszüge darunter zeigt –
  // filter wie im Dienst „buchungen“ (suche, ids, vertraege …). Fehlt peBs Kontoauszüge, fehlt die Zeile.
  class PebsVerbund {
    static html(karte, e) {
      if (!karte || !e || !e.herkunft || !e.id || !PebsVerbund.da(karte)) return "";
      const k = PebsVerbund.schluessel(e);
      PebsVerbund.eintraege.set(k, {
        herkunft: String(e.herkunft), id: String(e.id), schluessel: e.schluessel ? String(e.schluessel) : "",
        bezuege: (Array.isArray(e.bezuege) ? e.bezuege : []).map(String).slice(0, 80),
      });
      PebsVerbund.binden(karte);
      PebsVerbund.planen(karte, k);
      return `<div class="pebs-vb" data-pebs-vb="${k}">${PebsVerbund.zeile(k)}</div>`;
    }

    static da(karte) {
      const s = karte && karte._hass && karte._hass.services;
      return !!(s && s.pebs_assistent && s.pebs_assistent.zusammenhang);
    }

    static schluessel(e) {
      const s = `${e.herkunft}|${e.id}`;
      let h = 0x811c9dc5;
      for (let i = 0; i < s.length; i += 1) {
        h ^= s.charCodeAt(i);
        h = Math.imul(h, 0x01000193) >>> 0;
      }
      return `v${h.toString(36)}`;
    }

    // Kurzzeile (zugeklappt) bzw. alles (aufgeklappt)
    static zeile(k) {
      const esc = PebsVerbund.esc;
      const r = PebsVerbund.cache.get(k);
      if (!r || !r.daten) return "";
      const d = r.daten;
      const erledigt = d.erledigt && d.erledigt.text
        ? `<div class="pebs-vb-erledigt"><ha-icon icon="mdi:check-circle-outline"></ha-icon><span>${esc(d.erledigt.text)}</span></div>` : "";
      if (!d.anzahl) return erledigt;
      const auf = PebsVerbund.offen.has(k);
      const kopf = `<div class="pebs-vb-kopf" data-pebs-vb-auf="${k}"${PebsKlappen.kopf(auf, true)} role="button" tabindex="0" title="${auf ? "Zuklappen" : "Alles zeigen, was die anderen peBs-Integrationen dazu wissen"}">`
        + `<ha-icon icon="mdi:link-variant"></ha-icon><span><b>Dazu in anderen Integrationen:</b> ${esc(d.kurz || `${d.anzahl} Treffer`)}</span></div>`;
      return kopf + erledigt + (auf ? `<div class="pebs-vb-inhalt">${PebsVerbund.voll(k)}</div>${PebsKlappen.fuss(`data-pebs-vb-auf="${k}"`)}` : "");
    }

    // Zeile „Buchungen“, die sich an Ort und Stelle öffnet
    static buchungen(karte, id, filter, text = "") {
      if (!karte?._hass?.services?.pebs_kontoauszuege?.buchungen || !filter) return "";
      const k = `b${PebsVerbund.schluessel({ herkunft: "buchungen", id: `${id}|${JSON.stringify(filter)}` })}`;
      const alt = PebsVerbund.listen.get(k) || {};
      PebsVerbund.listen.set(k, { ...alt, filter, text, zeigen: alt.zeigen || 25 });
      PebsVerbund.binden(karte);
      return `<div class="pebs-vb pebs-vb-b" data-pebs-vb="${k}">${PebsVerbund.buchZeile(k)}</div>`;
    }

    static buchZeile(k) {
      const esc = PebsVerbund.esc;
      const e = PebsVerbund.listen.get(k);
      if (!e) return "";
      const auf = PebsVerbund.offen.has(k);
      const kopf = `<div class="pebs-vb-kopf" data-pebs-vb-auf="${k}"${PebsKlappen.kopf(auf, true)} role="button" tabindex="0" aria-expanded="${auf}"><ha-icon icon="mdi:bank-outline"></ha-icon><span><b>Buchungen:</b> ${esc(e.text || "aus den Kontoauszügen")}</span></div>`;
      if (!auf) return kopf;
      const r = e.r;
      const eur = (v) => `${Number(v || 0).toLocaleString("de-DE", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} €`;
      const tag = (s) => String(s || "").slice(0, 10).split("-").reverse().join(".");
      const liste = (r && r.buchungen) || [];
      const innen = e.fehler ? `<div class="pebs-vb-klein">${esc(e.fehler)}</div>` : !r ? `<div class="pebs-vb-klein">Buchungen werden geladen …</div>`
        : liste.map((b) => {
          const fund = b.zweck_fund || {};
          return `<div class="pebs-vb-buchung"><div class="pebs-vb-btitel"><b>${esc(b.name_eigen || b.gegenpartei || "Buchung")}</b><b class="${b.betrag < 0 ? "minus" : "plus"}">${eur(b.betrag)}</b></div>`
            + `<div class="pebs-vb-klein">${tag(b.datum)} · ${esc(b.konto || "")} · ${esc(b.kategorie || "")}${b.umbuchung ? " · Umbuchung, zählt nicht mit" : ""}</div>`
            + `<div>${b.betrag > 0 ? "Absender" : "Empfänger"}: <b>${esc(b.empfaenger || b.gegenpartei || "nicht angegeben")}</b></div>`
            + (fund.text ? `<div class="pebs-vb-zweck">${esc(fund.text)}</div>` : "")
            + (b.zweck ? `<div class="${fund.text ? "pebs-vb-klein" : "pebs-vb-zweck"}">${esc(b.zweck)}</div>` : fund.text ? "" : `<div class="minus">Kein Verwendungszweck angegeben</div>`)
            + (b.notiz ? `<div class="pebs-vb-klein">Notiz: ${esc(b.notiz)}</div>` : "") + "</div>";
        }).join("") || `<div class="pebs-vb-klein">Keine passende Buchung in den Kontoauszügen gefunden.</div>`;
      const rest = r ? r.anzahl - liste.length : 0;
      return `${kopf}<div class="pebs-vb-inhalt">${innen}${rest > 0 ? `<div><button type="button" class="pebs-vb-mehr" data-pebs-vb-mehr="${k}" data-pebs-weiter>Weitere ${Math.min(50, rest)} von ${rest} zeigen</button></div>` : ""}</div>${PebsKlappen.fuss(`data-pebs-vb-auf="${k}"`)}`;
    }

    static async buchLaden(karte, k) {
      const e = PebsVerbund.listen.get(k);
      if (!e || !karte?._hass) return;
      try {
        const w = await karte._hass.callWS({ type: "call_service", domain: "pebs_kontoauszuege", service: "buchungen", service_data: { sortierung: "datum_ab", ...e.filter, pro_seite: e.zeigen }, return_response: true });
        PebsVerbund.listen.set(k, { ...PebsVerbund.listen.get(k), r: (w && w.response) || { buchungen: [], anzahl: 0 }, fehler: "" });
      } catch (x) {
        PebsVerbund.listen.set(k, { ...PebsVerbund.listen.get(k), fehler: `Buchungen nicht geladen: ${x.message || x}` });
      }
      PebsVerbund.zeichnen(k);
    }

    // Treffer aus den Kontoauszügen: statt „Öffnen“ die Buchung bzw. die Zahlungen des Vertrags gleich dort
    static buchTreffer(t) {
      const q = new URLSearchParams(String(t.link?.pfad || "").split("?")[1] || "");
      const suche = q.get("pebs_suche"), vertrag = q.get("pebs_vertrag");
      const karte = PebsVerbund.karteZuletzt || [...PebsVerbund.karten][0];
      if ((!suche && !vertrag) || !/kontoausz/i.test(t.domain || "") && !vertrag) return "";
      return PebsVerbund.buchungen(karte, `treffer:${suche || vertrag}`, suche ? { suche } : { vertraege: [vertrag] }, suche ? "diese Buchung ganz" : "alle Zahlungen dieses Vertrags");
    }

    static voll(k) {
      const esc = PebsVerbund.esc;
      const r = PebsVerbund.cache.get(k);
      const v = r && r.voll;
      if (!v) return `<div class="pebs-vb-klein">${r && r.vollFehler ? esc(r.vollFehler) : "Wird geladen …"}</div>`;
      const gruppen = v.gruppen || [];
      if (!gruppen.length) return `<div class="pebs-vb-klein">Nichts mehr gefunden.</div>`;
      return gruppen.map((g) => `<div class="pebs-vb-gruppe"><div class="pebs-vb-gname">${g.icon ? `<ha-icon icon="${esc(g.icon)}"></ha-icon>` : ""}${esc(g.name || g.domain || "")}</div>`
        + (g.treffer || []).map((t) => {
          const stand = t.status_text ? `<span class="pebs-vb-stand${t.status && t.status !== "offen" ? " zu" : ""}">${esc(t.status_text)}</span>` : "";
          const buch = PebsVerbund.buchTreffer({ ...t, domain: g.domain || t.domain || "" });
          const link = !buch && t.link && t.link.pfad ? `<a href="#" data-pebs-vb-link="${esc(t.link.pfad)}" title="Dort öffnen">Öffnen</a>` : "";
          return `<div class="pebs-vb-treffer"><div class="pebs-vb-titel">${esc(t.titel || "")}${stand}${link}</div>${t.text ? `<div class="pebs-vb-text">${esc(t.text)}</div>` : ""}${buch}</div>`;
        }).join("") + "</div>").join("");
    }

    // Kurzzeilen gesammelt holen: alle Einträge der Karte ohne frische Antwort mit einem Aufruf
    static planen(karte, k) {
      const r = PebsVerbund.cache.get(k);
      if (r && (r.laedt || Date.now() - r.zeit < PebsVerbund.MERKEN_MS)) return;
      PebsVerbund.wartend.add(k);
      PebsVerbund.karteZuletzt = karte;
      clearTimeout(PebsVerbund.uhr);
      PebsVerbund.uhr = setTimeout(() => PebsVerbund.laden(), 80);
    }

    static async laden() {
      const karte = PebsVerbund.karteZuletzt;
      const hass = karte && karte._hass;
      const keys = [...PebsVerbund.wartend].slice(0, 120);
      PebsVerbund.wartend.clear();
      if (!hass || typeof hass.callWS !== "function" || !keys.length) return;
      const liste = keys.map((k) => ({ ref: k, ...PebsVerbund.eintraege.get(k) })).filter((e) => e.herkunft);
      keys.forEach((k) => PebsVerbund.cache.set(k, { ...(PebsVerbund.cache.get(k) || {}), laedt: true, zeit: Date.now() }));
      let antwort = null;
      try {
        const w = await hass.callWS({ type: "call_service", domain: "pebs_assistent", service: "zusammenhang", service_data: { eintraege: liste }, return_response: true });
        antwort = (w && w.response && w.response.eintraege) || {};
      } catch (x) {
        antwort = {};
      }
      keys.forEach((k) => {
        const alt = PebsVerbund.cache.get(k) || {};
        PebsVerbund.cache.set(k, { ...alt, laedt: false, zeit: Date.now(), daten: antwort[k] || { anzahl: 0 }, voll: alt.voll && antwort[k] ? alt.voll : null });
        PebsVerbund.zeichnen(k);
      });
    }

    static async vollLaden(karte, k) {
      const hass = karte && karte._hass;
      const e = PebsVerbund.eintraege.get(k);
      if (!hass || !e) return;
      try {
        const w = await hass.callWS({ type: "call_service", domain: "pebs_assistent", service: "zusammenhang", service_data: { eintraege: [{ ref: k, ...e }], voll: true }, return_response: true });
        const d = w && w.response && w.response.eintraege && w.response.eintraege[k];
        const alt = PebsVerbund.cache.get(k) || {};
        PebsVerbund.cache.set(k, { ...alt, daten: d || alt.daten, voll: d || { gruppen: [] }, vollFehler: "", zeit: Date.now() });
      } catch (x) {
        const alt = PebsVerbund.cache.get(k) || {};
        PebsVerbund.cache.set(k, { ...alt, vollFehler: `Nicht geladen: ${x.message || x}` });
      }
      PebsVerbund.zeichnen(k);
    }

    // nur die eigene Zeile neu zeichnen – in allen Karten, die sie zeigen
    static zeichnen(k) {
      for (const karte of PebsVerbund.karten) {
        const w = karte.shadowRoot;
        if (!w || typeof w.querySelectorAll !== "function") continue;
        w.querySelectorAll(`[data-pebs-vb="${k}"]`).forEach((el) => { el.innerHTML = PebsVerbund.listen.has(k) ? PebsVerbund.buchZeile(k) : PebsVerbund.zeile(k); });
      }
    }

    static binden(karte) {
      PebsVerbund.karten.add(karte);
      const w = karte.shadowRoot;
      if (!w || typeof w.addEventListener !== "function") return;
      if (!w.__pebsVbBlatt) {
        try {
          w.__pebsVbBlatt = new CSSStyleSheet();
          w.__pebsVbBlatt.replaceSync(PebsVerbund.STIL);
        } catch (x) {
          w.__pebsVbBlatt = "ohne";
        }
      }
      if (w.__pebsVbBlatt !== "ohne" && Array.isArray(w.adoptedStyleSheets) && !w.adoptedStyleSheets.includes(w.__pebsVbBlatt)) {
        try {
          w.adoptedStyleSheets = [...w.adoptedStyleSheets, w.__pebsVbBlatt];
        } catch (x) {
          /* ohne eigenen Stil */
        }
      }
      if (w.__pebsVbAn) return;
      w.__pebsVbAn = true;
      const handeln = (ev) => {
        const t = ev.target && ev.target.closest ? ev.target : null;
        if (!t) return;
        const link = t.closest("[data-pebs-vb-link]");
        const mehr = t.closest("[data-pebs-vb-mehr]");
        const auf = link || mehr ? null : t.closest("[data-pebs-vb-auf]");
        if (!link && !auf && !mehr) return;
        if (ev.type === "keydown" && ev.key !== "Enter" && ev.key !== " ") return;
        ev.preventDefault();
        ev.stopPropagation();
        if (link) {
          PebsVerbund.navigieren(link.dataset.pebsVbLink);
          return;
        }
        if (mehr) {
          const e = PebsVerbund.listen.get(mehr.dataset.pebsVbMehr);
          if (e) e.zeigen += 50;
          PebsVerbund.buchLaden(karte, mehr.dataset.pebsVbMehr);
          return;
        }
        const k = auf.dataset.pebsVbAuf;
        if (PebsVerbund.offen.has(k)) PebsVerbund.offen.delete(k);
        else {
          PebsVerbund.offen.add(k);
          const r = PebsVerbund.cache.get(k);
          if (PebsVerbund.listen.has(k)) PebsVerbund.buchLaden(karte, k);
          else if (!r || !r.voll) PebsVerbund.vollLaden(karte, k);
        }
        PebsVerbund.zeichnen(k);
      };
      w.addEventListener("click", handeln, true);
      w.addEventListener("keydown", handeln, true);
    }

    static navigieren(pfad) {
      if (!pfad) return;
      window.history.pushState(null, "", pfad);
      window.dispatchEvent(new CustomEvent("location-changed", { detail: { replace: false } }));
    }

    // nach einer eigenen Antwort (Erledigt, Ignorieren …): Kurzzeilen neu holen
    static vergessen() {
      PebsVerbund.cache.clear();
    }

    static esc(s) {
      return String(s === null || s === undefined ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
    }
  }
  PebsVerbund.MERKEN_MS = 120000;
  PebsVerbund.eintraege = new Map(); // Schlüssel → { herkunft, id, schluessel, bezuege }
  PebsVerbund.cache = new Map(); // Schlüssel → { zeit, laedt, daten, voll, vollFehler }
  PebsVerbund.listen = new Map(); // Buchungen an Ort und Stelle: Schlüssel → { filter, text, zeigen, r, fehler }
  PebsVerbund.offen = new Set();
  PebsVerbund.wartend = new Set();
  PebsVerbund.karten = new Set();
  PebsVerbund.karteZuletzt = null;
  PebsVerbund.uhr = null;
  PebsVerbund.STIL = `.pebs-vb { margin:6px 0 0; font-size:.85rem; line-height:1.35; }
    .pebs-vb:empty { display:none; }
    .pebs-vb .pebs-vb-kopf { min-height:34px; box-sizing:border-box; }
    .pebs-vb .pebs-vb-buchung { padding:5px 0; border-bottom:1px solid var(--divider-color, #ddd); overflow-wrap:anywhere; color:var(--primary-text-color, #212121); }
    .pebs-vb .pebs-vb-btitel { display:flex; justify-content:space-between; gap:10px; }
    .pebs-vb .pebs-vb-btitel .minus, .pebs-vb .minus { color:var(--error-color, #db4437); } .pebs-vb .plus { color:var(--success-color, #43a047); }
    .pebs-vb .pebs-vb-zweck { color:var(--info-color, #039be5); font-weight:500; }
    .pebs-vb .pebs-vb-mehr { font:inherit; font-size:.8rem; border:1px solid var(--divider-color, #ddd); border-radius:14px; padding:4px 10px; cursor:pointer;
      background:var(--card-background-color, #fff); color:var(--primary-text-color, #212121); }
    .pebs-vb .pebs-vb-kopf { display:flex; align-items:center; gap:6px; padding:5px 8px; border-radius:8px; cursor:pointer;
      border:1px dashed var(--divider-color, #ddd); color:var(--secondary-text-color, #727272); -webkit-user-select:none; user-select:none; }
    .pebs-vb .pebs-vb-kopf:hover { background:rgba(var(--rgb-primary-color, 3, 169, 244), .06); }
    .pebs-vb .pebs-vb-kopf:focus-visible { outline:2px solid var(--primary-color, #03a9f4); outline-offset:1px; }
    .pebs-vb .pebs-vb-kopf b { color:var(--primary-text-color, #212121); font-weight:600; }
    .pebs-vb .pebs-vb-kopf > span { flex:1; min-width:0; overflow-wrap:anywhere; }
    .pebs-vb ha-icon { --mdc-icon-size:16px; width:16px; height:16px; display:inline-flex; flex:none; margin:1px 0 0; }
    .pebs-vb .pebs-vb-kopf > ha-icon:first-child { color:var(--primary-color, #03a9f4); }
    .pebs-vb .pebs-vb-erledigt { display:flex; align-items:center; gap:6px; margin:4px 2px 0; color:var(--success-color, #43a047); font-size:.82rem; }
    .pebs-vb .pebs-vb-inhalt { margin:4px 0 0 10px; padding-left:10px; border-left:2px solid var(--divider-color, #ddd); display:flex; flex-direction:column; gap:8px; }
    .pebs-vb .pebs-vb-gname { display:flex; align-items:center; gap:5px; font-weight:600; font-size:.8rem; color:var(--secondary-text-color, #727272);
      text-transform:none; margin-bottom:2px; }
    .pebs-vb .pebs-vb-treffer { padding:3px 0; }
    .pebs-vb .pebs-vb-titel { display:flex; flex-wrap:wrap; align-items:baseline; gap:6px; color:var(--primary-text-color, #212121); overflow-wrap:anywhere; }
    .pebs-vb .pebs-vb-titel a { color:var(--primary-color, #03a9f4); text-decoration:none; font-size:.8rem; cursor:pointer; }
    .pebs-vb .pebs-vb-text { font-size:.8rem; color:var(--secondary-text-color, #727272); white-space:pre-line; overflow-wrap:anywhere; }
    .pebs-vb .pebs-vb-stand { font-size:.72rem; padding:0 6px; border-radius:8px; border:1px solid var(--warning-color, #ffa600); color:var(--warning-color, #ffa600); }
    .pebs-vb .pebs-vb-stand.zu { border-color:var(--success-color, #43a047); color:var(--success-color, #43a047); }
    .pebs-vb .pebs-vb-klein { font-size:.8rem; color:var(--secondary-text-color, #727272); }
    @media print { .pebs-vb { display:none !important; } }`;
  // ------------------------------------------------------------------ Ende „Verbund“

  // ------------------------------------------------------------------ Karte
  class GooglePlayKarte extends HTMLElement {
    constructor() {
      super();
      this.attachShadow({ mode: "open" });
      PebsPosition.anbinden(this.shadowRoot);
      PebsEinblenden.fuer(this).aktionen = (el) => /^(zuabo|zukaeufe|zuabokaeufe|halle)\b/.test(el.dataset.aktion || "");
      PebsEinblenden.fuer(this).orte = ".knoepfe, .hbz, li, .klein, .googlelinks, .zeile";
      this._mk = new PebsMarkieren(this.shadowRoot, { tips: ".tip" });
      PebsLeeren.anbinden(this.shadowRoot); // ✕ zum Leeren in allen Eingabe- und Suchfeldern
      PebsFuerDich.anbinden(this.shadowRoot); // Kasten „Für dich“ unter Abschnitten, die nur etwas auflisten
      PebsAuswahl.anbinden(this.shadowRoot, "select.st-wahl"); // Zustand als helles Feld mit Liste
      PebsAktualisieren.anbinden(this.shadowRoot); // animierte Aktualisieren-Knöpfe
      this._tab = "uebersicht";
      this._offen = new Set();
      this._aboFilter = "laufend";
      this._aboSuche = "";
      this._kf = { suche: "", jahr: "", art: "", schluessel: "", abo: "" };
      this._kaufZahl = 50;
      this.shadowRoot.addEventListener("click", (e) => this._klick(e));
      this.shadowRoot.addEventListener("change", (e) => this._aenderung(e));
      this.shadowRoot.addEventListener("input", (e) => this._eingabe(e));
      this.shadowRoot.addEventListener("pointermove", (e) => this._tipZeigen(e));
      this.shadowRoot.addEventListener("pointerleave", () => this._tipWeg(), true);
    }

    // Rückmeldung beim Speichern (Knopf blinkt, dann ✓ oder ✗)
    get _sp() {
      if (!this.__sp) this.__sp = new PebsSpeichern(this.shadowRoot);
      return this.__sp;
    }

    setConfig(c) {
      this._c = { titel: "Google Play", ...(c || {}) };
      if (this._c.tab && TABS.some((t) => t[0] === this._c.tab)) this._tab = this._c.tab;
      this._darstellen();
    }

    static getStubConfig() {
      return { titel: "Google Play" };
    }

    getCardSize() {
      return 10;
    }

    getGridOptions() {
      return { columns: "full", rows: "auto", min_columns: 6 };
    }

    // ab 1.8.0: Reiter für die Fragen an Claude (Baustein „Weitergeben“ schickt ihn mit) und die orange Zahl je Eintrag
    pebsReiter() {
      return this._tab;
    }

    _cz(...ids) {
      return PebsWeitergeben.claudeZahl(this, PebsWeitergeben.claudeAnzahl(this, HERKUNFT, ...ids));
    }

    set hass(h) {
      const erst = !this._hass;
      this._hass = h;
      if (PebsWeitergeben.claudeNeu(this, h) && !erst && this._d) this._darstellen();
      const s = (id) => h.states[id];
      const schluessel = [
        s("sensor.pebs_google_play_abos_aktiv")?.last_updated,
        s("sensor.pebs_google_play_hinweise")?.last_updated,
        s("sensor.pebs_google_play_letzter_abruf")?.state,
      ].join("|");
      if (erst || schluessel !== this._schluessel) {
        this._schluessel = schluessel;
        clearTimeout(this._ladeTimer);
        this._ladeTimer = setTimeout(() => this._laden(!erst), erst ? 0 : 1500);
      }
    }

    connectedCallback() {
      // ab 1.4.0 (peBs-Verbund): Link aus einer anderen peBs-Karte – Abo aufgeklappt bzw. Kauf in der Liste
      if (!this._ortHoerer) this._ortHoerer = () => setTimeout(() => this._sprungLesen(), 0);
      window.addEventListener("location-changed", this._ortHoerer);
      window.addEventListener("popstate", this._ortHoerer);
      this._sprungLesen();
      if (!this._ro && typeof ResizeObserver !== "undefined") {
        this._ro = new ResizeObserver(() => {
          const b = this.clientWidth;
          if (Math.abs(b - (this._breite || 0)) > 20) {
            this._breite = b;
            clearTimeout(this._roTimer);
            this._roTimer = setTimeout(() => this._darstellen(), 150);
          }
        });
        this._ro.observe(this);
      }
    }

    _sprungLesen() {
      const q = new URLSearchParams(location.search);
      const abo = q.get("pebs_abo");
      const kauf = q.get("pebs_kauf");
      const k = abo || kauf ? location.pathname + location.search : "";
      if (!k || k === this._sprungZuletzt) return;
      this._sprungZuletzt = k;
      this._sprung = abo ? { abo } : { kauf };
      this._sprungAusfuehren();
    }

    _sprungAusfuehren() {
      const sp = this._sprung;
      if (!sp || !this._d) return;
      this._sprung = null;
      if (sp.abo) return this._a_zuabo(sp.abo);
      const k = (this._d.kaeufe || []).find((x) => x.id === sp.kauf);
      this._tab = "kaeufe";
      this._kf = { suche: k?.nr ? String(k.nr).split("..")[0] : "", jahr: "", art: "", schluessel: "", abo: "" };
      this._kaufZahl = 50;
      this._darstellen();
    }

    disconnectedCallback() {
      if (this._ortHoerer) {
        window.removeEventListener("location-changed", this._ortHoerer);
        window.removeEventListener("popstate", this._ortHoerer);
      }
      clearTimeout(this._abrufTimer);
      if (this._ro) {
        this._ro.disconnect();
        this._ro = null;
      }
    }

    async _dienst(dienst, daten = {}) {
      const r = await this._hass.callWS({ type: "call_service", domain: DOMAIN, service: dienst, service_data: daten, return_response: true });
      return r && r.response;
    }

    // hintergrund: neue Daten von Home Assistant, nicht vom Antippen – dann Markierung und Eingaben nicht zerstören
    async _laden(hintergrund = false) {
      if (!this._hass) return;
      if (!this._hass.services?.[DOMAIN]?.daten) {
        this._fehler = "Die Integration „peBs Google Play“ ist nicht eingerichtet.";
        this._darstellen();
        return;
      }
      try {
        this._d = await this._dienst("daten");
        this._fehler = null;
        clearTimeout(this._abrufTimer);
        if (this._d?.abruf?.laeuft) this._abrufTimer = setTimeout(() => this._laden(true), 15000);
      } catch (e) {
        this._fehler = `Daten nicht lesbar: ${e.message || e}`;
      }
      if (hintergrund && this._d && this._beschaeftigt()) {
        this._nachholen(true);
        return;
      }
      this._darstellen();
      if (this._sprung) this._sprungAusfuehren();  // ab 1.4.0: Link wartete auf die Daten
    }

    _nachholen(start = false) {
      if (start) this._wartet = true;
      clearTimeout(this._nachholTimer);
      if (!this._wartet) return;
      if (this._beschaeftigt()) {
        this._nachholTimer = setTimeout(() => this._nachholen(), 2000);
        return;
      }
      this._wartet = false;
      this._darstellen();
    }

    _auswahl() {
      const s = this.shadowRoot.getSelection ? this.shadowRoot.getSelection() : document.getSelection();
      if (!s || s.type !== "Range" || !String(s).trim()) return null;
      const n = s.anchorNode;
      return !n || this.shadowRoot.contains(n) || n === this || n.contains?.(this) ? s : null;
    }

    _beschaeftigt() {
      if (this._auswahl() || this._mk.belegt()) return true;
      const el = this.shadowRoot.activeElement;
      return !!el && el.matches("textarea, input:not([type=checkbox]):not([type=radio]), select");
    }

    // ---------- Ereignisse

    _klick(e) {
      const link = e.target.closest('a[href="#"]');
      if (link) e.preventDefault();
      const tab = e.target.closest("[data-tab]");
      if (tab) {
        this._tab = tab.dataset.tab;
        PebsEinblenden.fuer(this).leeren();
        this._darstellen();
        return;
      }
      const a = e.target.closest("[data-aktion]");
      if (!a) {
        this._tipWeg();
        return;
      }
      // Wer Text markiert (ziehen, doppelt oder dreifach klicken), will kopieren – Zeilen dann nicht auf- und zuklappen
      if (!a.matches("button, a, input, select, label") && (e.detail > 1 || this._auswahl())) return;
      const [art, wert, extra] = a.dataset.aktion.split("|");
      if (art !== "nichts") e.stopPropagation();
      this[`_a_${art}`]?.(wert, extra, a);
    }

    _aenderung(e) {
      const el = e.target;
      if (el.matches?.("select.st-wahl[data-hinweis]")) {
        this._hStatusWahl(el);
        return;
      }
      if (el.name === "h-spaeter-datum") {
        if (this._hSpaeter) this._hSpaeter.tag = el.value;
        return;
      }
      if (el.dataset.kf) {
        this._kf[el.dataset.kf] = el.value;
        this._kaufZahl = 50;
        this._darstellen();
      }
    }

    _eingabe(e) {
      const el = e.target;
      if (el.dataset.suche) {
        if (el.dataset.suche === "abos") this._aboSuche = el.value;
        else this._kf.suche = el.value;
        this._kaufZahl = 50;
        clearTimeout(this._sucheTimer);
        this._sucheTimer = setTimeout(() => this._listeNeu(el.dataset.suche), 300);
      }
    }

    // Nur die Liste neu zeichnen – das Suchfeld behält Fokus und Einfügemarke
    _listeNeu(welche) {
      const el = this.shadowRoot.querySelector(`.liste[data-liste="${welche}"]`);
      if (el) el.innerHTML = welche === "abos" ? this._aboListe() : this._kaufListe();
    }

    _tipZeigen(e) {
      const el = e.target.closest?.("[data-tip]");
      const tip = this.shadowRoot.querySelector(".tip");
      if (!tip) return;
      if (!el || !el.dataset.tip) {
        tip.style.display = "none";
        return;
      }
      const karte = this.shadowRoot.querySelector("ha-card").getBoundingClientRect();
      tip.innerHTML = el.dataset.tip;
      tip.style.display = "block";
      const w = tip.offsetWidth;
      let x = e.clientX - karte.left + 12;
      if (x + w > karte.width - 6) x = e.clientX - karte.left - w - 12;
      tip.style.left = `${Math.max(4, x)}px`;
      tip.style.top = `${e.clientY - karte.top + 12}px`;
    }

    _tipWeg() {
      const tip = this.shadowRoot.querySelector(".tip");
      if (tip) tip.style.display = "none";
    }

    /* Meldung über dem Inhalt; mit aktion = { aktion, text } ein Knopf darin (z. B. „Rückgängig“, ab 1.6.0) – dann
       bleibt sie länger stehen. Sie übersteht das Neuzeichnen und bleibt beim Rollen oben im Bild. */
    _meldung(text, aktion = null) {
      this._hinweisText = text;
      this._meldungAktion = aktion;
      this._meldungZeigen();
      clearTimeout(this._meldungTimer);
      this._meldungTimer = setTimeout(() => {
        this._hinweisText = "";
        this._meldungAktion = null;
        this._meldungZeigen();
      }, aktion ? 15000 : 6000);
    }

    _meldungInhalt() {
      const a = this._meldungAktion;
      return `${esc(this._hinweisText || "")}${a && this._hinweisText ? ` <button class="link meldung-knopf" data-aktion="${esc(a.aktion)}"><ha-icon icon="mdi:undo-variant"></ha-icon>${esc(a.text)}</button>` : ""}`;
    }

    _meldungZeigen() {
      const el = this.shadowRoot.querySelector(".meldung");
      if (!el) return;
      el.innerHTML = this._meldungInhalt();
      el.style.display = this._hinweisText ? "block" : "none";
    }

    async _inZwischenablage(text) {
      try {
        if (navigator.clipboard && window.isSecureContext) {
          await navigator.clipboard.writeText(text);
          return true;
        }
      } catch (e) {
        /* weiter mit dem Ersatzweg */
      }
      const feld = document.createElement("textarea");
      feld.value = text;
      feld.setAttribute("readonly", "");
      feld.style.cssText = "position:fixed;top:0;left:0;width:2em;height:2em;padding:0;border:0;opacity:0;";
      this.shadowRoot.appendChild(feld);
      let kopiert = false;
      try {
        feld.focus({ preventScroll: true });
        feld.select();
        feld.setSelectionRange(0, text.length);
        kopiert = document.execCommand("copy");
      } catch (e) {
        kopiert = false;
      }
      feld.remove();
      return kopiert;
    }

    // ---------- Aktionen (data-aktion="name|wert|extra")

    _a_umschalten(id) {
      if (this._offen.has(id)) this._offen.delete(id);
      else this._offen.add(id);
      this._darstellen();
    }

    _a_abofilter(f) {
      this._aboFilter = f;
      this._darstellen();
    }

    _a_mehr() {
      this._kaufZahl += 100;
      this._darstellen();
    }

    /* Abo, Käufe einer App, Zahlungen eines Abos: öffnen sich an Ort und Stelle (ab 1.16.0, PebsEinblenden) statt im anderen
       Reiter. Ohne Auslöser (Sprung aus einer anderen Karte) wie bisher im Reiter „Abos“. */
    _a_zuabo(id, _x, el) {
      if (el) {
        PebsEinblenden.fuer(this).umschalten(el, () => {
          const a = (this._d.abos || []).find((x) => x.id === id);
          return a ? this._aboZeile(a, true) : `<div class="leer">Abo nicht gefunden</div>`;
        });
        return;
      }
      this._tab = "abos";
      this._aboFilter = "alle";
      this._aboSuche = "";
      this._offen.add(`a:${id}`);
      this._darstellen();
      requestAnimationFrame(() => PebsPosition.zeigen(this.shadowRoot.querySelector(`[data-abo="${CSS.escape(id)}"]`)));
    }

    _kaeufeHtml(passt) {
      const liste = (this._d.kaeufe || []).filter(passt);
      return `<div class="klein summe">${zahlungen(liste.length)} · zusammen ${eur(liste.reduce((s, k) => s + preisVon(k), 0))}</div>${liste.map((k) => this._kaufZeile(k)).join("") || `<div class="leer">Keine Zahlungen</div>`}`;
    }

    _a_zukaeufe(schluessel, _x, el) {
      PebsEinblenden.fuer(this).umschalten(el, () => this._kaeufeHtml((k) => k.schluessel === schluessel));
    }

    _a_zuabokaeufe(id, _x, el) {
      PebsEinblenden.fuer(this).umschalten(el, () => this._kaeufeHtml((k) => k.abo_id === id));
    }

    // „alle …“ an „Wichtig“: die übrigen offenen Hinweise gleich dort
    _a_halle(_x, _y, el) {
      PebsEinblenden.fuer(this).umschalten(el, () => (this._d.hinweise || []).filter((h) => h.offen).slice(3).map((h) => this._hinweisHtml(h)).join(""));
    }

    _a_filterweg() {
      this._kf.schluessel = "";
      this._kf.abo = "";
      this._darstellen();
    }

    async _a_kopieren(text, _x, knopf) {
      const t = decodeURIComponent(text || "");
      if (!t || !(await this._inZwischenablage(t))) {
        this._meldung("Kopieren ging hier nicht – den Text lange antippen bzw. mit der Maus markieren und kopieren.");
        return;
      }
      const vorher = knopf.innerHTML;
      knopf.innerHTML = `<ha-icon icon="mdi:check"></ha-icon>`;
      knopf.classList.add("kopiert");
      setTimeout(() => {
        if (!knopf.isConnected) return;
        knopf.innerHTML = vorher;
        knopf.classList.remove("kopiert");
      }, 1500);
    }

    // ---------- Hinweise abhaken (ab 1.6.0) – wie „Zu tun“ im peBs Assistenten

    async _hAntwort(id, status, spaeter = "", zurueck = null) {
      let r;
      try {
        r = await this._dienst("antwort", { hinweis_id: id, antwort: status, ...(spaeter ? { spaeter } : {}) });
      } catch (e) {
        this._meldung(`Speichern fehlgeschlagen: ${e.message || e}`);
        return;
      }
      if (r?.ok === false) {
        this._meldung(r.fehler || "Nicht gespeichert.");
        return;
      }
      this._hSpaeter = null;
      PebsVerbund.vergessen(); // die Zentrale erledigt dasselbe in den anderen Integrationen
      await this._laden();
      const v = zurueck || r?.vorher || { status: "offen", spaeter: "" };
      const z = { id, status: v.status === "spaeter" && v.spaeter ? "spaeter" : v.status || "offen", spaeter: v.status === "spaeter" ? v.spaeter || "" : "" };
      z.text = z.status === "spaeter" ? `Wieder zurückgestellt – kommt ${tagText(z.spaeter)} wieder.` : `Wieder „${STATUS_NAME[z.status] || z.status}“.`;
      this._hZurueck = z;
      this._meldung(r?.text || "Gespeichert.", { aktion: "hzurueck", text: "Rückgängig" });
    }

    // Auswahl am Hinweis geändert; „später …“ fragt erst nach dem Tag
    async _hStatusWahl(el) {
      const id = el.dataset.hinweis;
      const vorher = el.dataset.vorher || "offen";
      const wahl = el.selectedOptions && el.selectedOptions[0];
      const neu = wahl && wahl.hasAttribute("data-pebs-aw-eigen") ? `eigen:${el.value.trim()}` : el.value; // neu eingetippt = eigene Antwort
      el.blur();
      const zurueck = { status: vorher, spaeter: el.dataset.spaeter || "" };
      if (neu === "spaeter") {
        el.value = vorher;
        this._hSpaeter = { id, tag: "", vorher: zurueck };
        this._darstellen();
        PebsPosition.zeigen(this.shadowRoot.querySelector(`[data-anker="h-spaeter:${CSS.escape(id)}"]`), { ganz: true });
        return;
      }
      if (neu === vorher) return;
      await this._hAntwort(id, neu, "", zurueck);
    }

    _a_hhaken(id, wert, el) {
      return this._hAntwort(id, wert, "", { status: el.dataset.vorher || "offen", spaeter: el.dataset.spaeter || "" });
    }

    _a_hzurueckholen(id, _w, el) {
      return this._hAntwort(id, "offen", "", { status: "spaeter", spaeter: el.dataset.spaeter || "" });
    }

    _a_hspaeter(id, tag) {
      return this._hAntwort(id, "spaeter", tag, this._hSpaeter?.vorher);
    }

    _a_hspaeterdatum(id) {
      const tag = this.shadowRoot.querySelector('input[name="h-spaeter-datum"]')?.value || this._hSpaeter?.tag || "";
      if (!tag || tag < tagPlus(1)) {
        this._meldung("Bitte einen Tag ab morgen wählen.");
        return null;
      }
      return this._hAntwort(id, "spaeter", tag, this._hSpaeter?.vorher);
    }

    _a_hspaeterweg() {
      this._hSpaeter = null;
      this._darstellen();
    }

    async _a_hzurueck() {
      const z = this._hZurueck;
      if (!z) return;
      this._hZurueck = null;
      try {
        const r = await this._dienst("antwort", { hinweis_id: z.id, antwort: z.status, ...(z.status === "spaeter" ? { spaeter: z.spaeter } : {}) });
        PebsVerbund.vergessen();
        await this._laden();
        this._meldung(r?.ok === false ? r.fehler || "Nicht zurückgesetzt." : z.text);
      } catch (e) {
        this._meldung(`Zurücksetzen fehlgeschlagen: ${e.message || e}`);
      }
    }

    _a_hbereich(key) {
      this._hBereich = this._hBereich || new Set();
      if (this._hBereich.has(key)) this._hBereich.delete(key); else this._hBereich.add(key);
      this._darstellen();
      PebsPosition.zeigen(this.shadowRoot.querySelector(`[data-anker="h-bereich:${CSS.escape(key)}"]`));
    }

    // Zugeklappter Bereich als Balken – offen mit „… zuklappen“ auch am Ende (wie im peBs Assistenten); die Zahl ist
    // grau, sie zählt nicht mit (nur offene Hinweise zählen bis ins Menü)
    _hBereichHtml(key, titel, liste, icon) {
      if (!liste.length) return "";
      const auf = !!this._hBereich?.has(key);
      const oben = `<button class="aufklapp bereich" data-aktion="hbereich|${key}" data-anker="h-bereich:${key}"${PebsKlappen.kopf(auf, true)} aria-expanded="${auf}"><ha-icon icon="${icon}"></ha-icon><span class="ek-text">${titel} <span class="g-zahl grau">${liste.length}</span>${this._cz(liste.map((h) => `hinweis:${h.id}`))}</span></button>`;
      if (!auf) return oben;
      return `${oben}${liste.map((h) => this._hinweisHtml(h)).join("")}${PebsKlappen.fuss(`data-aktion="hbereich|${key}"`, `„${titel}“ zuklappen`)}`;
    }

    /* Wann soll der Hinweis wiederkommen? Ein Tipp auf einen Tag stellt ihn zurück, ein eigener Tag mit „Übernehmen“. */
    _hSpaeterHtml(hid) {
      const knopf = ([text, tag]) => { const t = tag(); return `<button data-aktion="hspaeter|${esc(hid)}|${t}">${text} <small>${esc(tagText(t))}</small></button>`; };
      return `<div class="spaeter-form" data-anker="h-spaeter:${esc(hid)}">
        <div class="klein"><ha-icon icon="mdi:alarm-snooze"></ha-icon>Wann soll der Hinweis wiederkommen? Bis dahin steht er zugeklappt unter „Zurückgestellt“, ab dem Tag wieder oben – mit „wieder da“.</div>
        <div class="knoepfe">${SPAETER_WAHL.map(knopf).join("")}</div>
        <div class="sf-zeile"><input type="date" name="h-spaeter-datum" min="${tagPlus(1)}" max="${tagPlus(730)}" value="${esc(this._hSpaeter?.tag || "")}" aria-label="Eigener Tag">
          <span class="knoepfe" style="margin:0"><button data-aktion="hspaeterdatum|${esc(hid)}">Übernehmen</button><button data-aktion="hspaeterweg">Abbrechen</button></span></div>
      </div>`;
    }


    async _a_abospeichern(id, _x, knopf) {
      const box = knopf.closest(".det");
      const status = box.querySelector('[name="status"]')?.value ?? "";
      const notiz = box.querySelector('[name="notiz"]')?.value ?? "";
      await this._sp.speichern(knopf, async () => {
        try {
          await this._dienst("abo", { id, status, notiz });
          this._meldung("Gespeichert.");
          await this._laden();
        } catch (e) {
          this._meldung(`Speichern fehlgeschlagen: ${e.message || e}`);
          throw e;
        }
      });
    }

    // Mails jetzt holen bzw. alle neu lesen: ⟳ dreht sich, bis der Abruf fertig ist (oder im Hintergrund weiterläuft)
    async _a_holen(neu, _x, knopf) {
      return PebsAktualisieren.anbinden(this.shadowRoot).aktualisieren(knopf, async () => {
        this._meldung(neu ? "Alle Mails werden neu gelesen – das dauert ein paar Minuten …" : "Neue Mails werden geholt …");
        try {
          const r = await this._dienst("aktualisieren", { warten: true, neu: !!neu });
          if (r && r.ok === false) throw new Error(r.fehler || "nicht geholt");
          this._meldung(r?.im_hintergrund ? "Der Abruf läuft im Hintergrund weiter – die Karte zeigt das Ergebnis, sobald er fertig ist." : `${zahlF(r?.gelesen_jetzt || 0)} Mails gelesen, ${zahlF(r?.neu || 0)} neu.`);
          await this._laden();
          return true;
        } catch (e) {
          this._meldung(`Abruf fehlgeschlagen: ${e.message || e}`);
          return String(e.message || e);
        }
      });
    }

    // ---------- Darstellen

    _darstellen() {
      if (this._mk.halten(() => this._darstellen())) return;
      const root = this.shadowRoot;
      if (!this._c) return;
      const alt = root.querySelector(".inhalt");
      const scroll = alt ? alt.scrollTop : 0;
      if (this._fehler && !this._d) {
        root.innerHTML = `<style>${STIL}</style><ha-card><div class="fehler">${esc(this._fehler)}</div></ha-card>`;
        return;
      }
      if (!this._d) {
        root.innerHTML = `<style>${STIL}</style><ha-card><div class="lade">Google Play wird geladen …</div></ha-card>`;
        return;
      }
      const d = this._d;
      const kz = d.kennzahlen || {};
      const ab = d.abruf || {};
      const offen = (d.hinweise || []).filter((h) => h.offen).length;
      // ab 1.8.0: Fragen an Claude am Reiter, an dem gefragt wurde (ältere ohne Reiter beim ersten Reiter)
      const cz = PebsWeitergeben.claudeJeReiter(this, HERKUNFT, TABS.map((t) => t[0]));
      const tabs = TABS.map(([id, name, icon]) => `<button data-tab="${id}" class="${this._tab === id ? "an" : ""}"><ha-icon icon="${icon}"></ha-icon>${name}${id === "hinweise" && offen ? ` <span class="zahl">${offen}</span>` : ""}${PebsWeitergeben.claudeZahl(this, cz[id])}</button>`).join("");
      let inhalt = "";
      try {
        inhalt = this[`_tab_${this._tab}`]();
      } catch (e) {
        inhalt = `<div class="fehler">Darstellung fehlgeschlagen: ${esc(e.message)}</div>`;
      }
      const stand = ab.laeuft ? "Abruf läuft …" : ab.zeit ? `geholt ${zeit(ab.zeit)}` : "noch nicht geholt";
      root.innerHTML = `<style>${STIL}</style><ha-card>
        <div class="kopf"><ha-icon icon="mdi:google-play"></ha-icon><div class="t">${esc(this._c.titel)}</div>
          <div class="stand">${esc(stand)}<br>${kz.kaeufe ? `${zahlungen(kz.kaeufe)} · ${zahlF((d.abos || []).length)} Abos` : ""}</div></div>
        <div class="tabs">${tabs}</div>
        <div class="meldung box" style="display:${this._hinweisText ? "block" : "none"}">${this._meldungInhalt()}</div>
        <div class="inhalt">${inhalt}</div>
        <div class="tip"></div>
      </ha-card>`;
      PebsKlappen.anbinden(root);
      PebsEinblenden.fuer(this).zeichnen(); // Aufgeklapptes an Ort und Stelle, vor dem Anbinden der Klicks
      PebsLeiste.zeichnen(this, { // ab 1.9.0: Erklärungen hinter dem Fragezeichen über der Karte
        hilfe: () => [[`Zum Reiter „${esc((TABS.find((x) => x[0] === this._tab) || TABS[0])[1])}“`, this._hilfeTab(this._tab)], ["Allgemein", this._hilfeAllgemein()]],
        neu: () => this._darstellen(),
      });
      const neu = root.querySelector(".inhalt");
      if (neu) neu.scrollTop = scroll;
      requestAnimationFrame(() => this._zeichnen());
    }

    _breiteVon(sel) {
      const el = this.shadowRoot.querySelector(sel);
      return el ? Math.max(260, el.clientWidth || this.clientWidth - 40) : 300;
    }

    _setze(name, html) {
      const el = this.shadowRoot.querySelector(`.chart[data-chart="${name}"]`);
      if (el) el.innerHTML = html;
    }

    _zeichnen() {
      const d = this._d;
      if (!d) return;
      const monate = (d.ausgaben?.monate || []).slice(-24);
      if (this.shadowRoot.querySelector('.chart[data-chart="monate"]') && monate.length) {
        this._setze("monate", saeulen({
          breite: this._breiteVon('.chart[data-chart="monate"]'), hoehe: 200, labels: monate.map((m) => monatK(m.monat)),
          tipLabel: (i) => monatL(monate[i].monat), gestapelt: true,
          gruppen: [
            { name: "Abos", farbe: "#34a853", werte: monate.map((m) => m.abos) },
            { name: "Einzelne Käufe", farbe: BLAU, werte: monate.map((m) => m.kaeufe) },
          ],
        }));
      }
    }

    _kpi(icon, label, wert, unter = "", klasse = "") {
      return `<div class="kpi"><div class="l"><ha-icon icon="${icon}"></ha-icon>${esc(label)}</div><div class="w ${klasse}">${wert}</div><div class="s">${unter || "&nbsp;"}</div></div>`;
    }

    // ---------- Tab Übersicht

    _tab_uebersicht() {
      const d = this._d;
      const kz = d.kennzahlen || {};
      const n = kz.naechste;
      const p = kz.probe_ende;
      const kpis = [
        this._kpi("mdi:autorenew", "Laufende Abos", zahlF(kz.abos_aktiv || 0), [kz.abos_probe ? `${kz.abos_probe} im Probeabo` : "", kz.abos_gekuendigt ? `${kz.abos_gekuendigt} gekündigt, laufen noch` : ""].filter(Boolean).join(" · ")),
        this._kpi("mdi:cash-sync", "Abokosten im Monat", eur(kz.kosten_monat), `${eur(kz.kosten_jahr, 0)} im Jahr`),
        this._kpi("mdi:calendar-arrow-right", "Nächste Abbuchung", n && ok(n.betrag) ? eur(n.betrag) : "–", n ? `${datumK(n.datum)} ${esc(n.name)}` : ""),
        this._kpi("mdi:timer-sand", "Probeabo endet", p ? datumK(p.datum) : "–", p ? `${esc(p.name)}${ok(p.betrag) ? ` · danach ${eur(p.betrag)}` : ""}` : "kein Probeabo", p ? "minus" : ""),
        this._kpi("mdi:google-play", `Ausgaben ${(kz.heute || "").slice(0, 4)}`, eur(kz.ausgaben_jahr, 0), `Vorjahr ${eur(kz.ausgaben_vorjahr, 0)} · 12 Monate ${eur(kz.ausgaben_12m, 0)}`),
        this._kpi("mdi:alert-circle-outline", "Offene Hinweise", String(kz.hinweise_offen ?? 0), kz.hinweise_hoch ? `${kz.hinweise_hoch} wichtig` : "", kz.hinweise_hoch ? "minus" : ""),
      ].join("");
      const hinweise = (d.hinweise || []).filter((h) => h.offen).slice(0, 3);
      const termine = (d.termine || []).slice(0, 8);
      const apps = (d.ausgaben?.apps || []).slice(0, 10);
      const groesste = Math.max(1, ...apps.map((a) => a.summe || 0));
      return `
        <div class="kpis">${kpis}</div>
        ${hinweise.length ? `<h3><ha-icon icon="mdi:lightbulb-on-outline"></ha-icon>Wichtig</h3>${hinweise.map((h) => this._hinweisHtml(h)).join("")}${(kz.hinweise_offen || 0) > 3 ? `<div class="knoepfe"><button data-aktion="halle">${zahlF(kz.hinweise_offen - 3)} weitere</button></div>` : ""}` : ""}
        <h3><ha-icon icon="mdi:calendar-clock"></ha-icon>Nächste Termine</h3>
        ${termine.length ? termine.map((t) => this._terminZeile(t)).join("") : `<div class="leer">Keine anstehenden Zahlungen</div>`}
        <h3><ha-icon icon="mdi:chart-bar"></ha-icon>Ausgaben je Monat</h3>
        <div class="leg"><span><i style="background:#34a853"></i>Abos</span><span><i style="background:${BLAU}"></i>Einzelne Käufe</span></div>
        <div class="chart" data-chart="monate"></div>
        <h3><ha-icon icon="mdi:trophy-outline"></ha-icon>Wofür am meisten<span class="r">seit ${datum(kz.erster_kauf)}</span></h3>
        ${apps.length ? `<div class="hb">${apps.map((a) => `<div class="hbz klickbar" data-aktion="zukaeufe|${esc(a.schluessel || "")}"${PebsKlappen.kopf(false)} data-tip="${esc(`<b>${esc(a.produkt)}</b><br>${eur(a.summe)} in ${zahlungen(a.anzahl)}${a.artikel > 1 ? ` · ${a.artikel} verschiedene Artikel` : ""}<br>zuletzt ${datum(a.letzte)}`)}"><div class="hbl">${esc(a.produkt)}</div><div class="hbb"><div style="width:${Math.max(2, (100 * Math.max(0, a.summe || 0)) / groesste)}%;background:#34a853"></div></div><div class="hbw">${eur(a.summe, 0)}</div></div>`).join("")}</div>` : `<div class="leer">Noch keine Käufe</div>`}`;
    }

    // ---------- Tab Abos

    _abosGefiltert() {
      const f = this._aboFilter;
      const s = this._aboSuche.trim().toLowerCase();
      return (this._d.abos || []).filter((a) => {
        if (f === "laufend" && !["aktiv", "probe"].includes(a.status)) return false;
        if (f === "gekuendigt" && a.status !== "gekuendigt") return false;
        if (f === "beendet" && !["beendet", "unklar"].includes(a.status)) return false;
        return !s || `${a.name} ${a.app} ${a.artikel} ${a.entwickler} ${a.nr} ${a.notiz}`.toLowerCase().includes(s);
      });
    }

    // Eine Zeile „Nächste Termine“. Eine Preisänderung ist keine Abbuchung: bei der ersten Zahlung zum neuen Preis
    // steht „neuer Preis, bisher …“; eine eigene Zeile (art „preis“) bekommt rechts keinen Betrag.
    _terminZeile(t) {
      const preisZeile = t.art === "preis";
      const neu = t.preis_neu ?? t.betrag;
      const b = preisZeile || !ok(t.betrag) ? "" : eur(t.betrag);
      // Ab 1.11.0: Besonderes steht als farbige Marke hinter dem Datum, damit es sofort auffällt.
      const teile = [];
      if (t.art === "ende") teile.push(tMarke("rot", "mdi:close-circle-outline", "gekündigt – endet"));
      else if (t.art === "probe_ende") teile.push(tMarke("orange", "mdi:alert-outline", "Probeabo endet – danach kostenpflichtig"));
      else if (preisZeile) teile.push(preisMarke(neu, t.preis_alt, `neuer Preis${ok(neu) ? ` ${eur(neu)}` : ""}${ok(t.preis_alt) ? ` statt ${eur(t.preis_alt)}` : ""}`), `<span>keine Abbuchung</span>`);
      else {
        teile.push(`<span>${esc(TERMIN_ART[t.art] || "")}</span>`);
        if (t.neuer_preis && ok(t.preis_alt)) teile.push(preisMarke(t.betrag, t.preis_alt, `neuer Preis, bisher ${eur(t.preis_alt)}`));
      }
      return `<div class="zeile klickbar" data-aktion="zuabo|${esc(t.abo)}"${PebsKlappen.kopf(false)}><div><div class="n">${esc(t.name)}</div><div class="u tz"><span>${datum(t.datum)}</span>${teile.join("")}</div></div><div class="b ${t.art === "probe_ende" ? "minus" : ""}">${b}</div></div>`;
    }

    _tab_abos() {
      const alle = this._d.abos || [];
      const zahl = (st) => alle.filter((a) => st.includes(a.status)).length;
      const chips = [["laufend", `Laufend ${zahl(["aktiv", "probe"])}`], ["gekuendigt", `Gekündigt ${zahl(["gekuendigt"])}`], ["beendet", `Beendet ${zahl(["beendet", "unklar"])}`], ["alle", `Alle ${alle.length}`]]
        .map(([k, n]) => `<button class="${this._aboFilter === k ? "an" : ""}" data-aktion="abofilter|${k}">${n}</button>`).join("");
      return `<div class="chips">${chips}</div>
        <div class="filter"><input class="suche" type="search" data-suche="abos" placeholder="Abo suchen: App, Artikel, Bestellnummer …" value="${esc(this._aboSuche)}"></div>
        <div class="liste" data-liste="abos">${this._aboListe()}</div>
        <div class="klein googlelinks">Abos verwalten und kündigen: ${linkListe([["Google Play: Abos", LINKS.abos], ["YouTube: Käufe und Mitgliedschaften", LINKS.youtube], ["Google-Zahlungscenter", LINKS.zahlungen]])}</div>`;
    }

    _aboListe() {
      const liste = this._abosGefiltert();
      if (!liste.length) return `<div class="leer">Keine Abos${this._aboSuche ? " zur Suche" : ""}</div>`;
      return liste.map((a) => this._aboZeile(a)).join("");
    }

    _aboZeile(a, immer = false) { // immer: an Ort und Stelle eingeblendet, ganz offen
      const id = `a:${a.id}`;
      const auf = immer || this._offen.has(id);
      const zeile2 = a.status === "probe" ? `Probeabo bis ${datum(a.probe_ende)}` : a.status === "aktiv" ? (a.naechste ? `nächste Zahlung ${datum(a.naechste)}` : "läuft") : a.status === "gekuendigt" ? `gekündigt – läuft bis ${datum(a.ende)}` : a.status === "unklar" ? `keine Zahlung seit ${datum(a.letzte)}` : a.ende ? `${a.status_text === "ersetzt" ? "ersetzt am" : "beendet am"} ${datum(a.ende)}` : "beendet";
      const preis = ok(a.preis) ? `${eur(a.preis)}${ZYKLUS_KURZ[a.zyklus] || (a.zyklus ? ` / ${a.zyklus}` : "")}` : "–";
      return `<div class="zeile${immer ? "" : " klickbar"}" ${immer ? "" : `data-abo="${esc(a.id)}" data-aktion="umschalten|${esc(id)}"${PebsKlappen.kopf(auf, false, true)}`}>
        <div><div class="n"><ha-icon class="symbol" icon="${aboSymbol(a)}"></ha-icon>${esc(a.name)}${this._cz(`abo:${a.id}`)} <span class="marke ${STATUS_FARBE[a.status] || ""}">${esc(a.status_text)}</span>${a.eigen ? ` <span class="marke grau" title="Status selbst festgelegt">eigen</span>` : ""}</div>
          <div class="u tz">${a.status === "gekuendigt" ? tMarke("rot", "mdi:close-circle-outline", zeile2) : a.status === "probe" ? tMarke("orange", "mdi:alert-outline", zeile2) : `<span>${esc(zeile2)}</span>`}${a.preis_neu ? preisMarke(a.preis_neu, a.preis, `neuer Preis ab ${datumK(a.preis_ab)}: ${eur(a.preis_neu)}`) : ""}${a.kaeufer ? `<span>${esc(a.kaeufer)}</span>` : ""}</div></div>
        <div><div class="b">${preis}</div><div class="bu">${ok(a.preis_monat) && a.zyklus !== "Monat" ? `${eur(a.preis_monat)} im Monat` : a.zahlungen ? `${a.zahlungen}× · ${eur(a.summe, 0)}` : ""}</div></div>
        ${auf ? this._aboDetails(a, immer ? "" : id) : ""}
      </div>`;
    }

    _aboDetails(a, id = "") {
      const zeilen = [
        a.app ? `App „${esc(a.app)}“${a.entwickler ? ` von ${esc(a.entwickler)}` : ""}` : "",
        a.artikel && a.artikel !== a.name ? `Artikel „${esc(a.artikel)}“` : "",
        a.quelle === "paypal" ? "Abgerechnet von Google direkt (über PayPal) – kein Beleg von Google Play" : "",
        a.beginn ? `Seit ${datum(a.beginn)} · ${a.zahlungen ? `${zahlungen(a.zahlungen)}, zusammen ${eur(a.summe)}` : "noch keine Zahlung"}` : "",
        ok(a.preis) ? `Preis ${eur(a.preis)} ${esc(RHYTHMUS[a.zyklus] || a.zyklus || "")}${ok(a.preis_monat) && a.zyklus !== "Monat" ? ` (${eur(a.preis_monat)} im Monat)` : ""}` : "",
        a.preis_neu ? `Neuer Preis ab ${datum(a.preis_ab)}: ${eur(a.preis_neu)}` : "",
        a.zahlung ? `Zahlung mit ${esc(a.zahlung)}` : "",
        a.gekuendigt_am ? `Gekündigt am ${datum(a.gekuendigt_am)}${a.ende ? ` – endet am ${datum(a.ende)}` : ""}` : "",
        a.ersetzt_durch ? `Ersetzt durch ein anderes Abo derselben App <a href="#" data-aktion="zuabo|${esc(a.ersetzt_durch)}">ansehen</a>` : "",
        a.nr ? `Bestellnummer ${esc(a.nr)}${kopierKnopf(a.nr, "Bestellnummer kopieren")}` : "",
      ].filter(Boolean).map((z) => `<li>${z}</li>`).join("");
      const verlauf = (a.verlauf || []).slice().reverse().map((v) => `<tr><td>${datum(v.datum)}</td><td>${esc(verlaufText(v))}</td><td class="z">${ok(v.betrag) && !["probe_start"].includes(v.art) ? eur(v.betrag) : ""}</td></tr>`).join("");
      const statusOpt = [["", "wie erkannt"], ["aktiv", "läuft"], ["probe", "Probeabo"], ["gekuendigt", "gekündigt"], ["beendet", "beendet"]]
        .map(([k, n]) => `<option value="${k}" ${a.eigen && a.status === k ? "selected" : ""}>${n}</option>`).join("");
      const links = [[a.quelle === "paypal" && /youtube/i.test(a.name) ? "YouTube: Mitgliedschaften" : "Google Play: Abos", a.quelle === "paypal" && /youtube/i.test(a.name) ? LINKS.youtube : LINKS.abos], ["Google Play: Bestellverlauf", LINKS.verlauf], ["Google-Zahlungscenter", LINKS.zahlungen]];
      if (a.nr) links.push(["Mails dazu (Gmail)", gmail(a.nr)]);
      return `<div class="det" data-aktion="nichts">
        <ul class="klein">${zeilen}</ul>
        ${verlauf ? `<h4>Verlauf</h4><table class="verlauf">${verlauf}</table>` : ""}
        <div class="klein googlelinks">Selbst nachsehen: ${linkListe(links)} · <a href="#" data-aktion="zuabokaeufe|${esc(a.id)}">Zahlungen</a></div>
        <div class="feld"><div><label>Status selbst festlegen</label><select name="status">${statusOpt}</select></div>
          <div><label>Notiz</label><input name="notiz" value="${esc(a.notiz || "")}" placeholder="z. B. über die Website gekündigt"></div></div>
        <div class="knoepfe"><button class="k haupt" data-aktion="abospeichern|${esc(a.id)}">Speichern</button></div>
        ${PebsWeitergeben.knoepfe(this, { id: `abo:${a.id}`, titel: `Abo: ${a.name} (${a.status_text})`, aufgabe: a.status === "probe" ? `Probeabo ${a.name} kündigen oder behalten` : `Abo ${a.name} prüfen`, frist: a.status === "probe" ? a.probe_ende : a.naechste, text: aboText(a), quelle: HERKUNFT, tags: ["Finanzen"] })}
        ${PebsVerbund.html(this, { herkunft: DOMAIN, id: `abo:${a.id}`, schluessel: PebsWeitergeben.schluessel({ quelle: HERKUNFT, id: `abo:${a.id}` }), bezuege: this._aboBezuege(a) })}
        ${id ? PebsKlappen.fuss(`data-aktion="umschalten|${esc(id)}"`) : ""}
      </div>`;
    }

    // ---------- Tab Käufe

    _kaeufeGefiltert() {
      const f = this._kf;
      const s = f.suche.trim().toLowerCase();
      return (this._d.kaeufe || []).filter((k) => {
        if (f.schluessel && k.schluessel !== f.schluessel) return false;
        if (f.abo && k.abo_id !== f.abo) return false;
        if (f.jahr && k.datum.slice(0, 4) !== f.jahr) return false;
        if (f.art === "abo" && !k.abo_id) return false;
        if (f.art === "einzeln" && (k.abo_id || k.richtung === "ein")) return false;
        if (f.art === "familie" && k.art !== "familie") return false;
        if (f.art === "erstattung" && k.richtung !== "ein" && !k.erstattung) return false;
        return !s || `${k.produkt} ${k.app} ${k.artikel} ${k.entwickler} ${k.nr} ${k.code} ${k.zahlung} ${k.kaeufer} ${zahlF(k.betrag, 2)} ${zahlF(k.gesamt, 2)}`.toLowerCase().includes(s);
      });
    }

    _tab_kaeufe() {
      const f = this._kf;
      const jahre = [...new Set((this._d.kaeufe || []).map((k) => k.datum.slice(0, 4)))].sort().reverse();
      const nur = f.abo ? (this._d.abos || []).find((a) => a.id === f.abo)?.name || "ein Abo" : f.schluessel ? (this._d.kaeufe || []).find((k) => k.schluessel === f.schluessel)?.produkt || "eine App" : "";
      return `${nur ? `<div class="chips"><button class="an" data-aktion="filterweg" title="Alle Käufe zeigen">Nur ${esc(nur)} ✕</button></div>` : ""}<div class="filter">
          <input class="suche" type="search" data-suche="kaeufe" placeholder="Suchen: App, Artikel, Bestellnummer, Betrag …" value="${esc(f.suche)}">
          <select data-kf="jahr"><option value="">Alle Jahre</option>${jahre.map((j) => `<option value="${j}" ${f.jahr === j ? "selected" : ""}>${j}</option>`).join("")}</select>
          <select data-kf="art">${[["", "Alle Zahlungen"], ["abo", "nur Abos"], ["einzeln", "nur einzelne Käufe"], ["familie", "Käufe der Familie"], ["erstattung", "Erstattungen"]].map(([k, n]) => `<option value="${k}" ${f.art === k ? "selected" : ""}>${n}</option>`).join("")}</select>
        </div>
        <div class="liste" data-liste="kaeufe">${this._kaufListe()}</div>`;
    }

    _kaufListe() {
      const liste = this._kaeufeGefiltert();
      const summe = liste.reduce((s, k) => s + preisVon(k), 0);
      const kopf = `<div class="klein summe">${zahlungen(liste.length)} · zusammen ${eur(summe)}</div>`;
      if (!liste.length) return `${kopf}<div class="leer">Keine Zahlungen${this._kf.suche ? " zur Suche" : ""}</div>`;
      const zeilen = liste.slice(0, this._kaufZahl).map((k) => this._kaufZeile(k)).join("");
      const mehr = liste.length > this._kaufZahl ? `<div class="knoepfe"><button data-aktion="mehr" data-pebs-weiter>Weitere ${zahlF(Math.min(100, liste.length - this._kaufZahl))} zeigen</button></div>` : "";
      return kopf + zeilen + mehr;
    }

    _kaufZeile(k) {
      const id = `k:${k.id}`;
      const auf = this._offen.has(id);
      const ein = k.richtung === "ein";
      const marken = [
        k.abo_id ? `<span class="marke">Abo</span>` : "",
        k.art === "familie" ? `<span class="marke orange">${esc(k.kaeufer || "Familie")}</span>` : "",
        k.erstattung ? `<span class="marke ${k.erstattung.status === "erstattet" ? "gruen" : k.erstattung.status === "abgelehnt" ? "rot" : "grau"}">${esc(ERSTATTUNG[k.erstattung.status] || "Erstattung")}</span>` : "",
      ].join("");
      return `<div class="zeile klickbar" data-aktion="umschalten|${esc(id)}"${PebsKlappen.kopf(auf, false, true)}>
        <div><div class="n"><ha-icon class="symbol" icon="${kaufSymbol(k)}"></ha-icon>${esc(k.produkt)}${marken}${this._cz(`kauf:${k.id}`)}</div><div class="u">${datum(k.datum)} · ${esc(k.art_text || k.art)}${k.zahlung ? ` · ${esc(k.zahlung)}` : ""}</div></div>
        <div><div class="b ${ein ? "plus" : ""}">${ein ? "+" : "−"}${eur(Math.abs(preisVon(k)))}</div><div class="bu">${ok(k.guthaben) && k.guthaben > 0 ? (k.betrag > 0 ? `davon ${eur(k.guthaben)} Guthaben` : "mit Play-Guthaben") : ""}</div></div>
        ${auf ? this._kaufDetails(k, id) : ""}
      </div>`;
    }

    _kaufDetails(k, id) {
      const zeilen = [
        k.app ? `App „${esc(k.app)}“${k.entwickler ? ` von ${esc(k.entwickler)}` : ""}` : k.entwickler ? `von ${esc(k.entwickler)}` : "",
        k.artikel && k.artikel !== k.produkt ? `Artikel „${esc(k.artikel)}“` : "",
        ok(k.gesamt) && k.gesamt > 0 && !(k.betrag > 0) ? `Ganz mit Play-Guthaben bezahlt (${eur(k.gesamt)}) – keine Abbuchung vom Konto` : ok(k.gesamt) && k.gesamt !== k.betrag ? `Preis ${eur(k.gesamt)} – davon ${eur(k.guthaben)} mit Play-Guthaben, ${eur(k.betrag)} vom Konto` : "",
        k.kaeufer ? `Gekauft von ${esc(k.kaeufer)} mit der Familienzahlungsmethode` : "",
        k.hinweis ? `Hinweis: ${esc(k.hinweis)}` : "",
        k.erstattung ? `${esc(ERSTATTUNG[k.erstattung.status] || "Erstattung")} (Stand ${datum(k.erstattung.datum)})${ok(k.erstattung.betrag) ? `: ${eur(k.erstattung.betrag)}` : ""}` : "",
        k.abo_id ? `Teil eines Abos <a href="#" data-aktion="zuabo|${esc(k.abo_id)}">ansehen</a>` : "",
        k.nr ? `Bestellnummer ${esc(k.nr)}${kopierKnopf(k.nr, "Bestellnummer kopieren")}` : "",
        k.code ? `PayPal-Transaktionscode ${esc(k.code)}${kopierKnopf(k.code, "Transaktionscode kopieren")}` : "",
        `Beleg: ${k.quelle === "play" ? "Google Play" : `PayPal${k.haendler ? ` (Zahlung an ${esc(k.haendler)})` : ""}`}`,
      ].filter(Boolean).map((z) => `<li>${z}</li>`).join("");
      const links = [["Google Play: Bestellverlauf", LINKS.verlauf], ["Google-Zahlungscenter", LINKS.zahlungen]];
      if (k.code) links.push(["PayPal: Aktivitäten", LINKS.paypal]);
      if (k.nr || k.code) links.push(["Beleg im Postfach (Gmail)", gmail(k.nr || k.code)]);
      return `<div class="det" data-aktion="nichts"><ul class="klein">${zeilen}</ul>
        <div class="klein googlelinks">Selbst nachsehen: ${linkListe(links)}</div>
        ${PebsWeitergeben.knoepfe(this, { id: `kauf:${k.id}`, titel: `Google Play: ${k.produkt} ${eur(Math.abs(preisVon(k)))} (${datum(k.datum)})`, text: kaufText(k), quelle: HERKUNFT, tags: ["Finanzen"] })}
        ${PebsKlappen.fuss(`data-aktion="umschalten|${esc(id)}"`)}
      </div>`;
    }

    // ---------- Tab Hinweise

    /* Ein Hinweis (ab 1.6.0 wie „Zu tun“ im peBs Assistenten): Kreis zum Abhaken vor dem Titel, darunter der Stand
       („wieder da“, „kommt … wieder“, „erledigt am …“, „… in … am …“ aus einer anderen peBs-Integration) und die
       Auswahl mit allen Zuständen – „später …“ fragt nach dem Tag. */
    // ab 1.10.0: Hinweise werden im peBs Assistenten („Persönlicher Assistent“) unter „Zu entscheiden“ beantwortet –
    // hier bleibt je Hinweis eine Zeile mit Sprung direkt zum Eintrag. Ohne Assistent (nicht eingerichtet oder älter
    // als 1.114) bleibt die bisherige Bedienung mit Kreis und Auswahl.
    _imBerater() {
      const pa = window.pebsAssistent;
      return !!(pa?.oeffnen && pa.da?.(this._hass) && this._hass?.services?.[DOMAIN]?.assistent_entscheiden);
    }

    async _a_berater(id) {
      const ok = await window.pebsAssistent?.oeffnen?.(this._hass, { ansicht: "entscheiden", ziel: DOMAIN, gruppe: "hinweise", eintrag: id,
        zurueck: location.pathname + location.search, zurueckText: "Zurück zu Google Play", herkunft: HERKUNFT });
      if (!ok) this._meldung("Der peBs Assistent ist gerade nicht erreichbar.");
    }

    _hinweisHtml(h) {
      const s = h.antwort || {};
      const st = s.status || "offen";
      const zu = !!s.zu;
      if (this._imBerater()) { // ab 1.10.0: nur noch die Zeile – entschieden wird im Berater
        const stand = st === "spaeter" ? `kommt ${tagText(s.spaeter)} wieder` : st !== "offen" ? STATUS_NAME[st] || st : "";
        const offenB = !zu && st !== "spaeter";
        return `<div class="hinweis im-berater ${h.schwere} ${zu ? "zu" : ""} ${st === "spaeter" ? "zurueck" : ""}"><div class="ht"><span class="htt">${esc(h.titel)}${this._cz(`hinweis:${h.id}`)}</span></div>
        ${stand ? `<div class="chips h-chips"><span class="chip ${st === "erledigt" ? "gut" : ""}">${esc(stand)}</span></div>` : ""}
        ${wissenHtml(h)}<div class="knoepfe"><button class="${offenB ? "haupt" : ""}" data-aktion="berater|${esc(h.id)}"><ha-icon icon="mdi:account-tie-voice-outline"></ha-icon>${offenB ? "Im Berater entscheiden" : "Im Berater ansehen"}</button>${h.abo ? `<button data-aktion="zuabo|${esc(h.abo)}">Abo ansehen</button>` : ""}</div></div>`;
      }
      const ohneTun = zu ? STATUS_OHNE_TUN[st] || "" : "";
      const vb = h.verbund;  // ab 1.4.0: in einer anderen Integration erledigt
      const antwortText = st === "spaeter" ? `später – ab ${datum(s.spaeter)}` : st !== "offen" ? STATUS_NAME[st] || st : "";
      // ab 1.7.0: nicht abgeschlossene Hinweise darf Claude abhaken (Dienst eintrag_erledigt, peBs Assistent ab 1.68.0)
      const erledigen = !zu ? { domain: DOMAIN, ziel: `hinweis:${h.id}`, was: `Hinweis „${h.titel}“` } : null;
      const wg = PebsWeitergeben.knoepfe(this, { id: `hinweis:${h.id}`, titel: `${{ hoch: "Wichtig", mittel: "Prüfen" }[h.schwere] || "Hinweis"}: ${h.titel}`, aufgabe: h.titel, frist: h.art === "probe" || h.art === "verlaengerung" ? h.datum : "", text: [h.text, h.wissen?.satz, antwortText ? `Deine Antwort: ${antwortText}` : ""].filter(Boolean).join("\n\n"), quelle: HERKUNFT, tags: ["Finanzen"] , erledigen });
      const marke = !zu ? "" : vb?.von_name ? `${STATUS_NAME[st] || st} in ${vb.von_name}${vb.zeit ? ` am ${datum(String(vb.zeit).slice(0, 10))}` : ""}` : `${STATUS_NAME[st] || st}${s.zeit ? ` am ${datum(String(s.zeit).slice(0, 10))}` : ""}${s.von === "claude" ? " · von Claude" : ""}`;
      const haken = `<button class="haken ${zu ? "an" : ""} ${ohneTun ? "ohne-tun" : ""}" data-aktion="hhaken|${esc(h.id)}|${zu ? "offen" : "erledigt"}" data-vorher="${esc(st)}" data-spaeter="${esc(s.spaeter || "")}" title="${zu ? `wieder öffnen (${esc(STATUS_NAME[st] || st)})` : "erledigt"}"><ha-icon icon="${zu ? ohneTun || "mdi:checkbox-marked-circle" : "mdi:checkbox-blank-circle-outline"}"></ha-icon></button>`;
      const chips = `<div class="chips h-chips">${[
        s.wieder ? `<span class="chip wieder"><ha-icon icon="mdi:alarm"></ha-icon>wieder da</span>` : "",
        st === "spaeter" ? `<span class="chip spaeter"><ha-icon icon="mdi:alarm-snooze"></ha-icon>kommt ${esc(tagText(s.spaeter))} wieder</span><button class="link klein-link" data-aktion="hzurueckholen|${esc(h.id)}" data-spaeter="${esc(s.spaeter)}">jetzt zurückholen</button>` : "",
        marke ? `<span class="chip ${st === "erledigt" ? "gut" : ""}"${s.notiz ? ` title="${esc(s.notiz)}"` : ""}>${esc(marke)}</span>` : "",
        `<select class="st-wahl st-${esc(st)}" data-pebs-aw-neu data-hinweis="${esc(h.id)}" data-vorher="${esc(st)}" data-spaeter="${esc(s.spaeter || "")}" title="Zustand ändern" aria-label="Zustand von „${esc(h.titel)}“">${statusWahl(st, s.spaeter, s.eigen)}</select>`,
      ].join("")}</div>`;
      return `<div class="hinweis ${h.schwere} ${zu ? "zu" : ""} ${ohneTun ? "ohne-tun" : ""} ${st === "spaeter" ? "zurueck" : ""}"><div class="ht">${haken}<span class="htt">${esc(h.titel)}${this._cz(`hinweis:${h.id}`)}</span></div>
        <div class="hx">${esc(h.text)}</div>${wissenHtml(h)}
        ${chips}
        ${this._hSpaeter?.id === h.id ? this._hSpaeterHtml(h.id) : ""}
        ${wg}
        ${PebsVerbund.html(this, { herkunft: DOMAIN, id: h.id, schluessel: PebsWeitergeben.schluessel({ quelle: HERKUNFT, id: `hinweis:${h.id}` }), bezuege: this._verbundBezuege(h) })}
        <div class="knoepfe">${h.abo ? `<button data-aktion="zuabo|${esc(h.abo)}">Abo ansehen</button>` : ""}${h.art === "probe" || h.art === "verlaengerung" ? `<a class="knopf" href="${LINKS.abos}" target="_blank" rel="noopener noreferrer">Abos bei Google Play</a>` : ""}</div></div>`;
    }

    // peBs-Verbund (ab 1.4.0): Bestellnummer ohne „..N“ – wie verbund.py (und peBs Kontoauszüge an Google-Buchungen)
    _nrBezug(nr) {
      const n = String(nr || "").split("..")[0].replace(/\s+/g, "").toUpperCase();
      return n.replace(/[^A-Z0-9]/g, "").length >= 5 ? `bestellnr:${n}` : "";
    }

    _aboBezuege(a) {
      return [...new Set([this._nrBezug(a?.nr), ...(a?.verlauf || []).map((v) => this._nrBezug(v.nr))].filter(Boolean))].slice(0, 20);
    }

    _verbundBezuege(h) {
      if (h.abo) return this._aboBezuege((this._d.abos || []).find((a) => a.id === h.abo));
      const k = (this._d.kaeufe || []).find((x) => x.id === h.kauf);
      return [this._nrBezug(k?.nr)].filter(Boolean);
    }

    _tab_hinweise() {
      const h = this._d.hinweise || [];
      const offen = h.filter((x) => x.offen);
      // ab 1.6.0: zurückgestellte und abgeschlossene zugeklappt darunter (wie „Zu tun“ im peBs Assistenten)
      const spaeter = h.filter((x) => !x.offen && x.antwort?.status === "spaeter");
      const zu = h.filter((x) => !x.offen && x.antwort?.status !== "spaeter");
      return `${offen.map((x) => this._hinweisHtml(x)).join("") || `<div class="leer">Alles in Ordnung 👍</div>`}
        ${this._hBereichHtml("spaeter", "Zurückgestellt", spaeter, "mdi:alarm-snooze")}
        ${this._hBereichHtml("erledigt", "Erledigt", zu, "mdi:check-all")}`;
    }

    // Nicht erkannte Mails: nur wichtig, wenn sie neu sind – alte ändern an den heutigen Abos nichts
    _fuerDichUnbekannt(liste) {
      // Fehlt der Tag an der Mail, gilt ein Datum aus dem Betreff; steht auch dort keins, bleibt das Alter offen
      const tage = liste.map((u) => String(u.datum || "").slice(0, 10) || (/(\d{2})\.(\d{2})\.(\d{4})/.exec(u.betreff || "") || []).slice(1).reverse().join("-"));
      const neueste = tage.every(Boolean) ? tage.slice().sort().pop() || "" : "";
      const grenze = new Date(Date.now() - 365 * 864e5).toISOString().slice(0, 10);
      if (neueste && neueste < grenze) return PebsFuerDich.html("nichts", `Nichts zu tun. Die neueste ist vom ${datum(neueste)} und damit zu alt, um an deinen heutigen Abos etwas zu ändern.`);
      return PebsFuerDich.html("kann", "Nur wenn dir bei „Abos“ oder „Käufe“ etwas fehlt: Eine dieser Mails kann der Grund sein. Nachsehen kannst du ganz unten über „Google Play: Bestellverlauf“.");
    }

    // ---------- Tab Abruf & Hilfe

    _tab_abruf() {
      const d = this._d;
      const a = d.abruf || {};
      const kz = d.kennzahlen || {};
      const unbekannt = d.unbekannt || [];
      const ereignisse = (d.ereignisse || []).slice(0, 15);
      return `
        ${a.verfuegbar ? "" : `<div class="box fehler">Der peBs Assistent mit E-Mail-Postfach ist nicht eingerichtet – nur über ihn kommen neue Mails. Es gelten die bisher gelesenen.</div>`}
        ${a.fehler ? `<div class="box fehler">Letzter Abruf fehlgeschlagen: ${esc(a.fehler)}</div>` : ""}
        <div class="klein">${pebsStand(a.zeit)}</div>
        <div class="knoepfe"><button class="k haupt" data-aktion="holen" data-pebs-ak data-pebs-ak-text="Wird geholt …|Geholt|Nicht geholt" ${a.verfuegbar ? "" : "disabled"}><ha-icon icon="mdi:refresh"></ha-icon> Jetzt abrufen</button><button data-aktion="holen|neu" data-pebs-ak data-pebs-ak-text="Wird gelesen …|Gelesen|Nicht gelesen" ${a.verfuegbar ? "" : "disabled"}><ha-icon icon="mdi:refresh"></ha-icon> Alle Mails neu lesen</button></div>
        <h3><ha-icon icon="mdi:information-outline"></ha-icon>Stand</h3>
        <table>
          <tr><td>Abruf</td><td>${a.laeuft ? "läuft gerade …" : a.zeit ? `zuletzt ${zeit(a.zeit)}${a.neu_zuletzt ? ` (${zahlF(a.neu_zuletzt)} neu)` : ""}` : "noch nicht"} · alle ${a.intervall_h || 3} Stunden</td></tr>
          <tr><td>Gelesen</td><td>${zahlF(a.gelesen || 0)} Mails seit ${datum(a.ab)} – daraus ${zahlF(a.belege || 0)} Belege und ${zahlF(a.ereignisse || 0)} Abo-Mails (Kündigung, Probeabo, Erinnerung, Preisänderung, Erstattung)</td></tr>
          <tr><td>Käufe</td><td>${zahlungen(kz.kaeufe || 0)} ${kz.erster_kauf ? `vom ${datum(kz.erster_kauf)} bis ${datum(kz.letzter_kauf)}` : ""}</td></tr>
          <tr><td>Abos</td><td>${zahlF(kz.abos_aktiv || 0)} laufen, ${zahlF(kz.abos_probe || 0)} im Probeabo, ${zahlF(kz.abos_gekuendigt || 0)} gekündigt, ${zahlF((kz.abos_beendet || 0) + (kz.abos_unklar || 0))} beendet</td></tr>
        </table>
        ${unbekannt.length ? `<h3><ha-icon icon="mdi:help-rhombus-outline"></ha-icon>Nicht erkannte Mails<span class="r">${zahlF(a.unbekannt || unbekannt.length)}</span></h3><div class="klein">Mails von Google Play zu einem Kauf oder Abo, deren Aufbau die Integration (noch) nicht kennt – sie zählen nicht mit.</div>${this._fuerDichUnbekannt(unbekannt)}${unbekannt.slice(0, 20).map((u) => `<div class="zeile"><div><div class="n">${esc(u.betreff)}</div><div class="u">${datum(u.datum)}</div></div></div>`).join("")}` : ""}
        ${ereignisse.length ? `<h3><ha-icon icon="mdi:email-outline"></ha-icon>Zuletzt gelesene Abo-Mails</h3><div class="klein">Was Google Play dir zuletzt zu deinen Abos geschrieben hat: Kündigung, Probeabo, Erinnerung, neuer Preis, Erstattung.</div>${PebsFuerDich.html("nichts", "Nichts zu tun. Die Liste zeigt nur, was gelesen wurde – in „Abos“ ist es schon eingerechnet. Gibt es etwas zu entscheiden, steht es im Reiter „Hinweise“.")}${ereignisse.map((e) => `<div class="zeile"><div><div class="n">${esc(e.app || e.artikel || "Google Play")}</div><div class="u">${datum(e.datum)} · ${esc(verlaufText(e))}</div></div><div class="b">${ok(e.preis) ? eur(e.preis) : ok(e.betrag) ? eur(e.betrag) : ""}</div></div>`).join("")}` : ""}
        <h3><ha-icon icon="mdi:open-in-new"></ha-icon>Selbst nachsehen</h3>
        <div class="klein googlelinks">${linkListe([["Google Play: Bestellverlauf", LINKS.verlauf], ["Google Play: Abos", LINKS.abos], ["Google-Zahlungscenter", LINKS.zahlungen], ["YouTube: Käufe und Mitgliedschaften", LINKS.youtube], ["PayPal: Aktivitäten", LINKS.paypal]])}</div>
        <div class="klein" style="margin-top:10px">peBs Google Play ${VERSION} · Gelesen wird nur über den peBs Assistenten, gespeichert nur in Home Assistant.</div>`;
    }

    // ------------------------------------------------------------------ Erklärungen

    /* Zugeklappte Erklärung; ob offen oder zu, bleibt beim Neuzeichnen erhalten. Leere Punkte (false, "") fallen weg. */
    _hilfe(key, titel, punkte, nachsatz = "") {
      if (!this._hilfeOffen) {
        this._hilfeOffen = new Set();
        const wurzel = this.shadowRoot || this;
        wurzel.addEventListener("click", (ev) => {
          const el = ev.target.closest?.("summary")?.parentElement;
          if (el?.dataset?.hilfe) { if (el.open) this._hilfeOffen.delete(el.dataset.hilfe); else this._hilfeOffen.add(el.dataset.hilfe); }
        }, true);
        wurzel.addEventListener("toggle", (ev) => {
          const el = ev.target;
          if (el?.dataset?.hilfe) { if (el.open) this._hilfeOffen.add(el.dataset.hilfe); else this._hilfeOffen.delete(el.dataset.hilfe); }
        }, true);
      }
      return `<details class="pebs-hilfe" data-hilfe="${key}"${this._hilfeOffen.has(key) ? " open" : ""}><summary><ha-icon icon="mdi:help-circle-outline"></ha-icon><span>${titel}</span><ha-icon class="pebs-hilfe-pfeil" icon="mdi:chevron-down"></ha-icon></summary><div class="pebs-hilfe-text"><ul>${punkte.filter(Boolean).map((p) => `<li>${p}</li>`).join("")}</ul>${nachsatz ? `<p>${nachsatz}</p>` : ""}</div></details>`;
    }

    pebsEinstellungenPlatz() { return PebsLeiste.platz(this); }
    get pebsVersion() { return VERSION; } // steht rechts in der Kopfzeile des grünen und des blauen Bereichs

    _hilfeAllgemein() {
      return this._hilfe("allgemein", "Wichtig zu wissen", [
      "<b>Kasten „Für dich“ (neu in 1.17):</b> Unter Abschnitten, die nur etwas auflisten, steht jetzt, was das für dich heißt. <b>Grün</b>: nichts zu tun. <b>Blau</b>: freiwillig, wenn du magst. <b>Orange</b>: Hier wartet eine Antwort von dir – mit dem Weg dorthin.",
"<b>Entscheiden im Persönlichen Assistenten (neu in 1.10):</b> Hinweise (Probeabo endet, Abo verlängert sich, Preisänderung, keine Zahlung mehr) beantwortest du nicht mehr hier, sondern im peBs Assistenten unter „Zu tun“ › „Zu entscheiden“ („Google Play: Hinweise“). Hier steht je Hinweis nur noch eine Zeile mit <b>Im Berater entscheiden</b> – der Tipp springt direkt zu genau diesem Eintrag, dort stehen der ganze Text und die Antworten (Erledigt, Nichts zu tun, Anders beantworten … mit zu prüfen, zu klären, wartet auf Antwort, später, nein – mache ich nicht, ignoriert). Was du dort abhakst, verschwindet auch hier; „Zurück zu Google Play“ führt wieder hierher. „Status selbst festlegen“ am Abo bleibt hier – das ist eine Korrektur, keine Frage. Ohne den Assistenten (oder mit einer Fassung vor 1.114) bleibt alles wie bisher in dieser Karte.",
        "<b>Sprung in den Berater – und genau dorthin zurück (neu mit peBs Assistent 1.126):</b> „Im Berater entscheiden“ und „Im Berater ansehen“ landen genau beim betroffenen Eintrag – auch wenn er dort schon zurückgestellt oder erledigt ist. Er ist umrandet und steht oben im Bild. „Zurück zu Google Play“ und die Zurück-Geste führen in denselben Reiter an dieselbe Stelle – mit allem, was dort aufgeklappt, gefiltert oder gesucht war. Ist der Eintrag im Berater inzwischen erledigt oder zurückgestellt, geht es hier beim nächsten weiter. Gemerkt wird das nur auf diesem Gerät.",
        "<b>Fragezeichen und Zahnrad (neu in 1.9):</b> Alle Erklärungen stehen jetzt hinter dem <b>Fragezeichen</b> rechts über der Karte – immer nur die zu dem, was gerade offen ist, und darunter „Allgemein“. Das <b>Zahnrad</b> daneben öffnet die Einstellungen; bei dieser Karte sind das die Schalter „Im Menü mitzählen“. Der Reiter „Abruf &amp; Hilfe“ heißt jetzt nur noch „Abruf“. Nur die beiden Zeichen öffnen. Der Bereich geht direkt darunter auf (Erklärungen grün, Einstellungen blau umrandet) und lässt sich oben und unten über die Zeile mit dem Pfeil schließen.",
        "<b>Auf- und Zuklappen (neu in 1.9):</b> Jede aufklappbare Zeile zeigt rechts einen Doppelpfeil und reagiert auf ganzer Breite. Ist sie offen, steht an ihrem Ende die Zeile „Zuklappen“; ein Tipp auf die offene Überschrift schließt sie ebenfalls. Neu in 1.9.1: Aufklappbare Zeilen sind hinterlegt (zugeklappt grau, offen hellgrün bzw. in den Einstellungen hellblau) und schmaler, in den Einstellungen gibt es keine Trennlinien und Leerräume mehr vor den Überschriften, und die Versionsnummer steht rechts in der Kopfzeile neben dem Pfeil. Neu in 1.16: Termine, Balken, Zahlungen und „Teil eines Abos“ öffnen Abo bzw. Käufe gleich darunter – ohne Sprung in einen anderen Reiter.",
        "<b>Volle Breite:</b> Die Karte nutzt immer die ganze Breite des Fensters – am Handy, am Tablet und am Rechner.",
        "<b>Nach einem Neustart (neu in 1.8.1):</b> Neu geholt wird erst, wenn Home Assistant fertig gestartet ist – ein paar Minuten danach ist alles aktuell. So hält das Einlesen den Start nicht auf.",
        "<b>Hinweise abhaken wie „Zu tun“ (neu in 1.6):</b> Hinweise hakst du ab wie Aufgaben im peBs Assistenten: Kreis vor dem Titel oder Auswahl darunter – offen, zu prüfen, zu klären, wartet auf Antwort, später … (bis zu einem Tag), erledigt, nichts zu tun, nein – mache ich nicht, ignoriert – mit „Rückgängig“. Zurückgestellte und erledigte stehen zugeklappt unter den offenen. Genauer im Tab „Hinweise“ unter „So funktioniert's“.",
        "<b>Dazu in anderen Integrationen (neu in 1.4):</b> Unter jedem Hinweis und in jedem aufgeklappten Abo steht zugeklappt „Dazu in anderen Integrationen: …“, wenn die Zentrale im peBs Assistenten (ab 1.69) etwas dazu findet – über die Bestellnummer: die Abbuchungen und Hinweise in peBs Kontoauszüge (ab 1.36), Claude-Fragen und Aufgaben. Antippen zeigt alles, „Öffnen“ springt hin. „Erledigt“ oder „Ignorieren“ hier gilt über die Zentrale auch dort, wo dieselbe Sache steht – etwa die Preiserhöhung eines Abos und „Teurer: …“ in peBs Kontoauszüge, oder „keine Zahlung mehr“ und „Abbuchung ausgeblieben“; umgekehrt steht hier dann „erledigt in …“. „Wieder zeigen“ öffnet es überall wieder.",
        "<b>Woher die Daten kommen:</b> Google Play schickt zu jedem Kauf, jeder Verlängerung und jedem Probeabo eine Mail – dazu Kündigungen, Erinnerungen („Testzeitraum endet“, „wird verlängert“, „Vorteile enden bald“), Preisänderungen und Antworten auf Erstattungsanträge. Diese Integration liest sie über den peBs Assistenten (dessen E-Mail-Postfach) – nur lesend und nur Mails von Google Play sowie PayPal-Belege zu Zahlungen an Google. Eine Schnittstelle, über die Google die Käufe direkt herausgibt, gibt es nicht.",
        "<b>Immer aktuell:</b> Neue Mails holt sie alle paar Stunden (einstellbar) und auf Knopfdruck im Tab „Abruf“. Jede Mail wird nur einmal gelesen; gespeichert wird nur in Home Assistant.",
        "<b>Abos:</b> Ein Abo erkennt die Integration an der Bestellnummer, die jede Verlängerung weiterführt (…..0, …..1). Daraus ergeben sich Status (Probeabo, läuft, gekündigt – läuft noch, beendet), Preis, nächste Zahlung und die Kosten im Monat. Abos, die Google direkt abrechnet (z. B. YouTube Premium im Browser), kennt nur PayPal – sie entstehen aus der Reihe der PayPal-Belege.",
        "<b>„keine Zahlung mehr“:</b> Eine Zahlung war fällig, aber es kam kein Beleg – vielleicht gekündigt, ohne dass eine Mail kam, oder der Beleg fehlt im Postfach. Nach 90 Tagen ohne Zahlung gilt das Abo als „beendet – keine Zahlung mehr“ (neu in 1.1.0). In der aufgeklappten Zeile lässt sich der Status selbst festlegen.",
        "<b>Auch ältere Mails (neu in 1.1.0):</b> Belege bis 2012 zurück (auch Google Play Musik und die alten Bestellnummern von Google Wallet), Stornierungen und ganz mit Play-Guthaben bezahlte Käufe. Kostenlose „Käufe“ (0,00 €) zählen nicht.",
        "<b>Kontoauszüge:</b> peBs Kontoauszüge holt die Belege von hier (Dienst <code>kaeufe</code>) und zeigt an jeder Abbuchung von Google, was gekauft wurde.",
        "<b>Speichern:</b> Der gedrückte Knopf blinkt „Wird gespeichert …“ und zeigt danach „✓ Gespeichert“ – klappt es nicht, steht dort rot „✗ Nicht gespeichert“ mit dem Grund darunter.",
        "<b>Markieren und kopieren:</b> Texte und Zahlen lange antippen (Handy, Tablet) oder mit der Maus ziehen bzw. doppelt klicken – dann wie gewohnt kopieren. Bestellnummer und PayPal-Code haben ein eigenes Kopier-Symbol. Solange etwas markiert ist, aktualisiert sich die Karte nicht.",
        "<b>Lernt aus deinen Antworten (neu in 1.14):</b> Jede Antwort mit „stimmt nicht“, mit Notiz oder mit eigenem Text wird gemerkt. Kommt dieselbe Sache wieder, steht an jedem Hinweis im blauen Kasten, was du damals geantwortet hast. Hast du dieselbe Sache zweimal mit „stimmt nicht“ beantwortet, steht sie danach nur noch als Info da; Wichtiges bleibt immer wichtig. Bei „Claude fragen“ geht das mit. Gespeichert bleiben die letzten 300 Antworten; nimmst du eine zurück, ist sie auch hier weg.<br><b>Unklare Antworten:</b> Versteht die Karte eine eigene Antwort nicht, steht der Eintrag auf „zu klären“, und der Persönliche Assistent fragt unter „Zu entscheiden“ einmal, was sie bedeutet. Das gilt danach in allen peBs-Karten.",
        "<b>„Stimmt nicht“ und eigene Antworten (neu in 1.13):</b> In der Auswahl „Zustand“ gibt es unter „abschließen“ jetzt <b>stimmt nicht</b> – für Hinweise, die falsch sind. Der Hinweis ist damit abgeschlossen, ohne dass etwas zu tun war; schreib in die Notiz, was wirklich war. Über das Suchfeld der Liste („Suchen oder neu …“) kannst du auch eine <b>eigene Antwort</b> eintippen, z. B. „ist längst bezahlt“: Die Integration liest daraus den passenden Zustand (erledigt, stimmt nicht, später …); erkennt sie nichts, steht der Hinweis auf „zu klären“ und zeigt deinen Text. Eigene Antworten stehen danach unter „eigene Antworten“ in der Liste, solange ein Hinweis sie trägt. Im Persönlichen Assistenten steht dafür unter „Anders beantworten …“ der Zustand „stimmt nicht“ und das Feld „Eigene Antwort“. Gespeichert bleibt eine Antwort so lange wie der Hinweis selbst.",
        "<b>Zustand als helles Feld mit Liste (neu in 1.12):</b> Der Zustand eines Eintrags ist kein Auswahlfeld des Geräts mehr, sondern ein helles Feld mit dem jetzigen Zustand und einem Pfeil – so wie „Gerätekategorie“ in der Geräteverwaltung und „Stand“ in der Hausanalyse. Antippen klappt direkt darunter die Liste auf: der jetzige Zustand ist blau hinterlegt, oben grenzt ein Suchfeld die Liste ein (die Tastatur geht erst auf, wenn du hineintippst). Eine Zeile antippen speichert sofort wie bisher; noch einmal aufs Feld tippen klappt die Liste ohne Änderung zu.",
        "<b>✕ zum Leeren:</b> Steht in einem Suchfeld etwas, zeigt es rechts ein ✕ – ein Tipp darauf leert es, ohne dass die Tastatur aufgeht.",
        "<b>Weitergeben und fragen:</b> Unter jedem aufgeklappten Abo, Kauf und Hinweis stehen <b>Kopieren</b>, <b>Teilen</b>, <b>Als Aufgabe</b> (z. B. „Probeabo kündigen“ mit Frist) und <b>Claude fragen</b> (über den peBs Assistenten). Unter der letzten Antwort von Claude steht <b>Antworten</b> (neu in 1.3): Das Feld öffnet sich genau dort, und Claude sieht beim Antworten seine Antwort davor.",
        "<b>Claude hakt mit ab (neu in 1.7):</b> Fragst du Claude zu einem Hinweis, der noch nicht abgeschlossen ist, und schreibst, dass er für dich erledigt oder in Ordnung ist, hakt Claude ihn selbst ab – unter der Antwort steht, was abgehakt wurde, mit „Rückgängig“ (dann steht der Hinweis wieder wie davor, auch mit „zu prüfen“ oder „später“); am Hinweis steht „erledigt · von Claude“. Über die Zentrale gilt das auch dort, wo dieselbe Sache steht, etwa in peBs Kontoauszüge.",
        "<b>Ansicht bleibt stehen (neu in 1.2):</b> Was du antippst, bleibt an seiner Stelle auf dem Bildschirm – auch wenn die Karte neu zeichnet oder kurz lädt. Verschwindet es (etwa weil es erledigt ist), rückt das Nächste an seinen Platz. Aufgeklapptes rollt nur so weit ins Bild, dass sein Anfang zu sehen ist – nie mehr von selbst ganz nach oben. Sobald du selbst rollst, hält die Karte nichts mehr fest.",
      ]);
    }

    _hilfeTab(tab) {
      const texte = {
        uebersicht: [
          "Kacheln: laufende Abos, Abokosten im Monat und Jahr (Jahresabos anteilig), nächste Abbuchung, nächstes Ende eines Probeabos, Ausgaben in diesem Jahr und offene Hinweise.",
          "„Nächste Termine“: erwartete Abbuchungen, Ende von Probeabos und gekündigten Abos, Preisänderungen – ein Tipp öffnet das Abo. Dieselben Termine stehen im Kalender „peBs Google Play Abos“.",
          "<b>Farbige Marken (neu in 1.11):</b> Besonderes steht als farbige Marke hinter dem Datum, damit es sofort auffällt. <b>Rot</b>: „gekündigt – endet“ (das Abo läuft an diesem Tag aus) und „neuer Preis … · teurer“. <b>Grün</b>: „neuer Preis … · günstiger“. <b>Orange</b>: „Probeabo endet – danach kostenpflichtig“ und ein neuer Preis, bei dem der bisherige nicht bekannt ist. Eine normale Abbuchung bleibt ohne Marke.",
          "<b>Preisänderung:</b> Kündigt Google einen neuen Preis an, ist das keine eigene Abbuchung. Er steht bei der ersten Abbuchung zum neuen Preis – mit „neuer Preis, bisher …“ darunter. Nur wenn bis dahin (13 Monate) keine Abbuchung mehr ansteht, kommt eine eigene Zeile „neuer Preis … statt … – keine Abbuchung“, ohne Betrag rechts. Bis zum Stichtag gilt der alte Preis; so zeigt ihn auch Google selbst.",
          "„Ausgaben je Monat“: Abos und einzelne Käufe getrennt, abzüglich Erstattungen; ein Tipp auf eine Säule zeigt die Werte. „Wofür am meisten“: alle Zahlungen je App seit dem ersten Kauf – ein Tipp zeigt die Zahlungen.",
        ],
        abos: [
          "Oben die Auswahl: laufende Abos (mit Probeabos), gekündigte, die noch laufen, beendete und alle. Die Suche findet App, Artikel, Entwickler, Bestellnummer und Notiz.",
          "<b>Farbige Marken (neu in 1.11):</b> Wie in „Nächste Termine“ – rot „gekündigt – läuft bis …“ und ein teurerer neuer Preis, grün ein günstigerer neuer Preis, orange „Probeabo bis …“.",
          "Jede Zeile: Name, Status, nächste Zahlung bzw. Ende, Preis; Jahresabos auch, was das im Monat ist. Aufgeklappt: App und Entwickler, seit wann, Zahlungen und Summe, Zahlungsart, Kündigung, Preisänderung, Bestellnummer zum Kopieren und der ganze Verlauf (Probeabo, Zahlungen, Erinnerungen, Kündigung).",
          "<b>Status selbst festlegen:</b> Stimmt der erkannte Status nicht (z. B. über die Website des Anbieters gekündigt), wähle ihn aus und tippe „Speichern“ – „wie erkannt“ nimmt das wieder weg. Eine Notiz bleibt am Abo.",
          "Kündigen geht nur bei Google Play selbst: „Google Play: Abos“ öffnet die Liste deiner Abos (YouTube Premium aus dem Browser: „YouTube: Mitgliedschaften“).",
        ],
        kaeufe: [
          "Alle Zahlungen an Google – Abos, einzelne Käufe, In-App-Käufe, Käufe der Familie, auch ganz mit Play-Guthaben bezahlte (neu in 1.1.0; ohne Abbuchung vom Konto, Betrag = Preis) – und Erstattungen. Filter nach Jahr und Art, Suche nach App, Artikel, Bestellnummer, PayPal-Code oder Betrag; oben Anzahl und Summe der Auswahl.",
          "Aufgeklappt: App, Entwickler, Artikel, Preis (auch der Teil mit Play-Guthaben), Käufer, Stand einer Erstattung, Bestellnummer und PayPal-Transaktionscode zum Kopieren und Links zum Bestellverlauf, Zahlungscenter, PayPal und zur Mail in Gmail.",
        ],
        hinweise: [
          "<b>Probeabo endet</b> (ab 14 Tage vorher, die letzten 3 Tage rot), <b>Jahresabo verlängert sich</b> (ab 30 Tage vorher), <b>Preiserhöhung/-senkung</b>, <b>keine Zahlung mehr</b>, <b>Kauf eines Familienmitglieds</b> (30 Tage) und <b>Erstattung</b> (beantragt, abgelehnt, erstattet).",
          "<b>Abhaken wie „Zu tun“ (neu in 1.6):</b> Vor jedem Hinweis steht ein Kreis – antippen hakt ihn als erledigt ab, noch einmal antippen öffnet ihn wieder. Darunter die Auswahl wie im peBs Assistenten: <i>offen</i>, <i>zu prüfen</i>, <i>zu klären</i>, <i>wartet auf Antwort</i> und <i>später …</i> (morgen, in 3 Tagen, 1 Woche, 2 Wochen, 1 Monat oder ein eigener Tag), zum Abschließen <i>erledigt</i>, <i>nichts zu tun</i>, <i>nein – mache ich nicht</i> und <i>ignoriert</i>. Nach jeder Änderung steht oben <b>Rückgängig</b>. Zurückgestellte stehen zugeklappt unter „Zurückgestellt“ und kommen am gewählten Tag mit „wieder da“ zurück, Abgeschlossenes zugeklappt unter „Erledigt“. Nur offene Hinweise zählen (auch „zu prüfen“, „zu klären“, „wartet auf Antwort“). Frühere Antworten gelten weiter. Darunter Kopieren, Teilen, Als Aufgabe (mit Frist) und Claude fragen.",
        ],
        abruf: [
          "<b>Fragen an Claude als orange Zahl (neu in 1.8):</b> Hast du über „Claude fragen“ etwas gefragt, steht eine orange Zahl mit Sprechblase am Abo, Kauf oder Hinweis, an den Bereichen der Hinweise und am Reiter, an dem du gefragt hast – genauso links im Menü und oben am Tab. Sie zählt vom Absenden, bis du die Antwort gesehen hast. Grau ist sie, wenn „Fragen an Claude“ im Balken über der Karte nicht mitzählt.",
          "<b>Zuletzt aktualisiert (neu in 1.5):</b> Beim ⟳ steht immer mit Datum und Uhrzeit, wann die Daten zuletzt geholt wurden. Drückst du darauf, dreht es sich, bis es fertig ist – danach steht dort die neue Zeit.",
          "„Jetzt abrufen“ liest nur neue Mails, „Alle Mails neu lesen“ alles noch einmal (dauert ein paar Minuten und läuft notfalls im Hintergrund weiter – die Karte zeigt das Ergebnis, sobald es fertig ist); solange dreht sich das ⟳ am Knopf, danach steht dort kurz ✓ oder rot der Grund.",
          "„Nicht erkannte Mails“: Mails von Google Play zu Käufen oder Abos, deren Aufbau (noch) unbekannt ist – Betreff und Datum, damit sich die Erkennung erweitern lässt. Mails ohne Bezug zu Käufen (Play Points, Einstellungen, Nutzungsbedingungen) zählen nicht.",
          "Wie oft geholt wird und ab welchem Datum Mails gelesen werden, stellst du in den Einstellungen der Integration ein (Geräte &amp; Dienste → peBs Google Play → Konfigurieren).",
        ],
      };
      return texte[tab] ? this._hilfe(`tab:${tab}`, "So funktioniert's", texte[tab]) : "";
    }
  }

  customElements.define(TAG, GooglePlayKarte);
  window.customCards = window.customCards || [];
  if (!window.customCards.some((c) => c.type === TAG)) {
    window.customCards.push({ type: TAG, name: "peBs Google Play", description: "Alle Käufe und Abos aus Google Play – automatisch aus dem Postfach", preview: false, documentationURL: "https://github.com/bryce2071/peBs-ha-google-play-importer" });
  }
  console.info(`%c PEBS-GOOGLE-PLAY %c ${VERSION} `, "background:#34a853;color:#fff;font-weight:700", "background:#ddd;color:#000");
})();
