// Schede guidate per gli avvisi di aggiudicazione: compilazione dell'esito del lotto e ripresa dei dati dal bando.
import { h } from "./dom.js";
import { notify } from "./modal.js";
import { lotti, creaEsito, importaDaAvviso, statoEsito } from "../core/esito.js";
import { importXml } from "../core/xmlimport.js";

const STATI = [["selec-w", "È stato scelto un vincitore"], ["clos-nw", "Nessun vincitore: gara chiusa (deserta, annullata…)"], ["open-nw", "Vincitore non ancora scelto"]];
const DIM = [["micro", "Microimpresa"], ["small", "Piccola impresa"], ["medium", "Media impresa"], ["large", "Grande impresa"]];

/** Scheda «Parti dal bando»: carica l'XML del bando e ne porta nell'avviso organizzazioni, lotti, procedura e criteri. */
export function cardBando(app) {
  const msg = h("p", { class: "hint", hidden: true });
  const btn = h("button", { type: "button", class: "primary", onclick: () => app.pickFile(".xml,application/xml", async (text) => {
    const src = await importXml(app.store, text, app.env);
    const k = importaDaAvviso(app.notice, src);
    app.index(); app.saveDraft(); app.scheduleLive(); app.showEditor();
    notify(k ? `Ho ripreso ${k} dati dal bando (avviso ${src.id}). Controlla le sezioni e poi compila l'esito.` : "Dal bando non c'era niente di nuovo da riprendere.");
  }) }, "Carica il bando (XML)…");
  return h("div", { class: "panel esito-card" },
    h("h2", {}, "Parti dal bando già compilato"),
    h("p", {}, "Carica l'XML del bando (o di un altro avviso della stessa gara): riprendo organizzazioni, lotti, procedura, criteri e scadenze. Quello che hai già inserito non viene toccato."),
    btn, msg);
}

/** Scheda in testa a «Risultato dell'avviso»: un lotto alla volta, tutto collegato in automatico. */
export function cardEsito(app) {
  const n = app.notice, box = h("div", { class: "panel esito-card" });
  const draw = () => {
    box.replaceChildren(h("h2", {}, "Compila l'esito dei lotti"),
      h("p", {}, "Rispondi a poche domande per ogni lotto: creo io l'offerta, la parte offerente, l'appalto, le statistiche e tutti i collegamenti richiesti dall'UE."));
    const ls = lotti(n);
    if (!ls.length) box.append(h("p", { class: "hint" }, "Prima inserisci almeno un lotto nella sezione «Lotto» (oppure carica il bando)."));
    for (const l of ls) {
      const st = statoEsito(n, l.id), done = st.stato && !st.manca.length;
      box.append(h("div", { class: "esito-row" },
        h("span", {}, h("b", {}, l.id), l.caption ? ` — ${l.caption}` : "", done ? h("span", { class: "pill ok", style: "margin-left:.5rem" }, "esito completo") : h("span", { class: "pill bad", style: "margin-left:.5rem" }, "da completare"),
          !done ? h("small", { style: "display:block;margin-top:.3rem;color:var(--red-ink,#b00020)" }, "Manca: " + st.manca.join(", ") + ".") : null),
        h("button", { type: "button", class: done ? "" : "primary", onclick: () => apri(app, l, draw) }, done ? "Modifica l'esito" : "Compila l'esito")));
    }
  };
  draw();
  return box;
}

function apri(app, lot, after) {
  const n = app.notice;
  const f = (label, el, hint) => h("label", { class: "ef" }, h("span", {}, label), el, hint ? h("small", {}, hint) : null);
  const inp = (type, v = "", extra = {}) => h("input", { type, value: v, ...extra });
  const sel = (opts, v) => h("select", {}, ...opts.map(([c, t]) => h("option", { value: c, selected: c === v }, t)));
  const stato = sel(STATI, "selec-w");
  const orgs = n.entities(["Organisation"]);
  const orgSel = sel([["", "➕ Nuovo operatore…"], ...orgs.map((o) => [o.id, o.caption ? `${o.id} — ${o.caption}` : o.id])], "");
  const nome = inp("text"), cf = inp("text", "", { maxlength: 16 }), citta = inp("text"), cap = inp("text", "", { maxlength: 5 }), pec = inp("email");
  const nutsSel = sel([["", "— provincia —"], ...(window.__nuts || [])], "");
  const dim = sel(DIM, "small");
  const off = inp("number", "1", { min: 0 }), pmi = inp("number", "", { min: 0, placeholder: "come il totale" }), gr = inp("number", "0", { min: 0 }), ex = inp("number", "0", { min: 0 }), alt = inp("number", "0", { min: 0 });
  const val = inp("number", "", { min: 0, step: "0.01", placeholder: "es. 227460.00" });
  const dc = inp("date"), idc = inp("text", "", { placeholder: "facoltativo" });
  const nuovo = h("div", { class: "ef-grp" }, f("Denominazione", nome), f("Codice fiscale / P. IVA", cf), f("Città", citta), f("CAP", cap), f("Provincia", nutsSel), f("PEC (facoltativa)", pec));
  const vinc = h("div", {}, f("Operatore aggiudicatario", orgSel), nuovo, f("Dimensione dell'impresa", dim),
    f("Importo di aggiudicazione (€, IVA esclusa)", val), f("Data di conclusione del contratto", dc, "Se non è ancora stipulato, indica la data dell'aggiudicazione"), f("Numero/identificativo del contratto", idc));
  const stats = h("details", {}, h("summary", {}, "Dettaglio delle offerte ricevute (di solito non serve toccarlo)"),
    f("Offerte da PMI", pmi), f("Offerte da grandi imprese", gr), f("Offerte da imprese di paesi extra SEE", ex), f("Offerte da imprese di altri paesi SEE", alt));
  const upd = () => { vinc.hidden = stato.value !== "selec-w"; nuovo.hidden = !!orgSel.value; };
  stato.addEventListener("change", upd); orgSel.addEventListener("change", upd); upd();
  const err = h("p", { class: "msg", role: "alert", hidden: true });
  const close = () => ov.remove();
  const ok = h("button", { type: "button", class: "primary", onclick: () => {
    const w = stato.value === "selec-w";
    if (w && !orgSel.value && !(nome.value.trim() && cf.value.trim() && citta.value.trim())) { err.hidden = false; err.textContent = "Per il nuovo operatore servono almeno denominazione, codice fiscale e città."; return; }
    if (w && !orgSel.value && (!/^\d{5}$/.test(cap.value.trim()) || !nutsSel.value)) { err.hidden = false; err.textContent = "Per il nuovo operatore indica anche CAP (5 cifre) e provincia."; return; }
    if (w && !dc.value) { err.hidden = false; err.textContent = "Indica la data di conclusione del contratto (o dell'aggiudicazione)."; return; }
    if (w && !val.value) { err.hidden = false; err.textContent = "Indica l'importo di aggiudicazione."; return; }
    const tot = +off.value || 0;
    creaEsito(n, lot.id, { status: stato.value, offerte: tot, pmi: pmi.value === "" ? tot : +pmi.value, grandi: +gr.value || 0, extraSee: +ex.value || 0, altriSee: +alt.value || 0,
      org: orgSel.value || undefined, nuovo: orgSel.value ? undefined : { nome: nome.value.trim(), cf: cf.value.trim(), citta: citta.value.trim(), cap: cap.value.trim(), nuts: nutsSel.value, pec: pec.value.trim() },
      size: dim.value, valore: val.value, dataContratto: dc.value || undefined, idContratto: idc.value.trim() || undefined });
    n.syncCounters(); app.index(); app.saveDraft(); app.scheduleLive(); close(); app.showEditor(); notify(`Esito del lotto ${lot.id} inserito: ora premi «Controlla ora» per verificare.`);
  } }, "Inserisci l'esito");
  const ov = h("div", { class: "overlay", role: "dialog", "aria-modal": "true", onkeydown: (e) => { if (e.key === "Escape") close(); } },
    h("div", { class: "dialog esito-dlg" }, h("h2", {}, `Esito del lotto ${lot.id}`), lot.caption ? h("p", { class: "hint" }, lot.caption) : null,
      f("Com'è finita la gara per questo lotto?", stato), f("Quante offerte sono arrivate?", off), vinc, stats, err,
      h("div", { class: "nav2" }, h("button", { type: "button", onclick: close }, "Annulla"), ok)));
  document.body.append(ov); stato.focus();
  // province italiane (caricate una sola volta)
  if (!window.__nuts) app.store.codelist("nuts-lvl3").then((l) => { window.__nuts = l.filter((e) => e[0].startsWith("IT")).map((e) => [e[0], `${e[1]} (${e[0]})`]); nutsSel.append(...window.__nuts.map(([c, t]) => h("option", { value: c }, t))); });
}
