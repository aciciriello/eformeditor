// Compilazione guidata dell'esito di un lotto: crea in un colpo solo i blocchi collegati
// (risultato del lotto, offerta, parte offerente, appalto, statistiche) che altrimenti andrebbero inseriti e collegati a mano.
const C = (nd, i) => new Map([[nd, i]]);

/** Lotti dell'avviso con il loro identificativo e un titolo leggibile. */
export function lotti(n) { return n.entities(["Lot"]); }

/** Esito gia' presente per il lotto (se c'e') riletto come dati del modulo. */
export function esitoDi(n, lotId) {
  const res = n.instances("ND-LotResult").find((r) => (r.c["ND-LotResultLotReference"]?.[0]?.v["BT-13713-LotResult"] ?? r.v["BT-13713-LotResult"]) === lotId);
  return res || null;
}

const sub = (n, parent, nd, v = {}) => { const i = n.makeInst(nd); Object.assign(i.v, v); (parent.c[nd] ||= []).push(i); return i; };

/** Aggiunge (o ricrea) l'esito di un lotto. d: { status, org?, nuovo?, size, offerte, pmi, grandi, extraSee, altriSee, valore, dataContratto, idContratto, dataScelta } */
export function creaEsito(n, lotId, d) {
  // pulizia di un esito precedente dello stesso lotto
  const old = n.instances("ND-LotResult").filter((r) => JSON.stringify(r).includes(`"${lotId}"`) || !Object.keys(r.v).some((k) => k !== "OPT-322-LotResult"));
  old.forEach((r) => n.removeInstance("ND-LotResult", r));
  n.instances("ND-LotTender").filter((t) => JSON.stringify(t).includes(`"${lotId}"`)).forEach((t) => n.removeInstance("ND-LotTender", t));

  const re = n.addInstance("ND-LotResult"), R = C("ND-LotResult", re);
  n.setValue("BT-142-LotResult", d.status, R);
  n.setValue("BT-13713-LotResult", lotId, R);
  // statistiche sulle offerte ricevute (ogni tipo una sola volta)
  const stat = (tipo, num) => { const s = n.makeInst("ND-ReceivedSubmissions"); s.v["BT-760-LotResult"] = tipo; s.v["BT-759-LotResult"] = String(num ?? 0); (re.c["ND-ReceivedSubmissions"] ||= []).push(s); };
  const tot = +d.offerte || 0;
  if (tot > 0 || d.status !== "open-nw") {
    stat("tenders", tot); stat("t-esubm", d.esubm ?? tot); stat("t-sme", d.pmi ?? tot);
    stat("t-large", d.grandi ?? 0); stat("t-no-eea", d.extraSee ?? 0); stat("t-oth-eea", d.altriSee ?? 0);
  }
  if (d.status !== "selec-w") return { re };

  // organizzazione vincitrice
  let orgId = d.org;
  if (!orgId && d.nuovo) {
    const o = n.addInstance("ND-Organization"), co = o.c["ND-Company"][0], x = d.nuovo, lang = n.languages[0] || "ITA";
    co.v["BT-500-Organization-Company"] = { [lang]: x.nome };
    sub(n, co, "ND-CompanyAddress", { "BT-513-Organization-Company": x.citta, "BT-514-Organization-Company": "ITA", ...(x.cap ? { "BT-512-Organization-Company": x.cap } : {}), ...(x.nuts ? { "BT-507-Organization-Company": x.nuts } : {}) });
    if (x.cf) sub(n, co, "ND-CompanyLegalEntity", { "BT-501-Organization-Company": x.cf });
    if (x.pec) sub(n, co, "ND-CompanyContact", { "BT-506-Organization-Company": x.pec });
    orgId = co.v["OPT-200-Organization-Company"];
  }
  // dimensione dell'operatore (obbligatoria per l'aggiudicatario)
  const orgInst = (function find(inst) { for (const arr of Object.values(inst.c)) for (const i of arr) { const c = i.c?.["ND-Company"]?.[0]; if (c?.v["OPT-200-Organization-Company"] === orgId) return c; const r = find(i); if (r) return r; } return null; })(n.root);
  if (orgInst && d.size) orgInst.v["BT-165-Organization-Company"] = d.size;

  const tp = n.addInstance("ND-TenderingParty"), te = n.addInstance("ND-LotTender"), co = n.addInstance("ND-SettledContract");
  const tpId = tp.v["OPT-210-Tenderer"], teId = te.v["OPT-321-Tender"], coId = co.v["OPT-316-Contract"];
  n.setValue("OPT-300-Tenderer", orgId, C("ND-TenderingParty", tp));
  const T = C("ND-LotTender", te);
  n.setValue("BT-3201-Tender", d.idOfferta || `OFF-${teId.split("-")[1]}`, T);
  n.setValue("BT-13714-Tender", lotId, T); n.setValue("BT-13714-Tender-Scheme", "Lot", T);
  n.setValue("OPT-310-Tender", tpId, T);
  if (d.valore) { n.setValue("BT-720-Tender", String(d.valore), T); n.setValue("BT-720-Tender-Currency", "EUR", T); }
  n.setValue("BT-773-Tender", "no", T);
  n.setValue("BT-171-Tender", "1", T);
  const K = C("ND-SettledContract", co);
  n.setValue("BT-150-Contract", d.idContratto || `CTR-${coId.split("-")[1]}`, K);
  if (d.dataContratto) n.setValue("BT-145-Contract", d.dataContratto, K);
  if (d.dataScelta) n.setValue("BT-1451-Contract", d.dataScelta, K);
  n.setValue("BT-3202-Contract", teId, K);
  n.setValue("OPT-320-LotResult", teId, R); n.setValue("OPT-315-LotResult", coId, R);
  // valore complessivo dell'avviso
  if (d.valore) {
    const NR = new Map();
    const tot = n.instances("ND-LotTender").reduce((s, t) => s + (+t.v["BT-720-Tender"] || 0), 0);
    n.setValue("BT-161-NoticeResult", tot.toFixed(2), NR); n.setValue("BT-161-NoticeResult-Currency", "EUR", NR);
  }
  return { re, orgId, tpId, teId, coId };
}

// ---------------------------------------------------------------- dati dal bando
// campi alternativi: se nell'avviso c'e' gia' uno di essi, non si portano gli altri dal bando
const ALT = [["BT-36-Lot", "BT-36-Lot-Unit", "BT-536-Lot", "BT-537-Lot", "BT-538-Lot", "OPA-36-Lot-Number", "OPA-36-Lot-Unit"]];
const META = (it) => !it || it.h || it.ro;

/**
 * Porta nell'avviso corrente i dati di un altro avviso gia' compilato (di solito il bando di gara),
 * senza sovrascrivere ciò che c'e' gia'. Le parti uguali (organizzazioni, lotti, procedura, criteri...) vengono riprese;
 * i campi che l'avviso corrente non prevede vengono ignorati. Restituisce il numero di campi copiati.
 */
export function importaDaAvviso(n, src) {
  let copiati = 0;
  const sameTypeId = (g, a, b) => g?.idf && a && b && n.groupValue(g, a, g.idf) && n.groupValue(g, a, g.idf) === n.groupValue(g, b, g.idf);
  const ok = (fid) => n.allowed.has(fid) && !META(n.items[fid]);
  const copyInto = (nodeId, dst, s, force) => {
    const bloccati = new Set(ALT.filter((set) => set.some((f) => dst.v[f] !== undefined)).flat());
    for (const [fid, val] of Object.entries(s.v)) {
      if (!ok(fid) || (bloccati.has(fid) && !force)) continue;
      if (force || dst.v[fid] === undefined) { dst.v[fid] = JSON.parse(JSON.stringify(val)); copiati++; }
    }
    for (const [cid, arr] of Object.entries(s.c)) {
      const g = n.groups[cid], rep = !!n.store.nodes[cid]?.[2];
      const mine = (dst.c[cid] ||= []);
      for (const si of arr) {
        let di = mine.find((x) => sameTypeId(g, x, si));
        if (!di && !rep && mine.length) di = mine[0];
        if (!di && rep && !g?.idf && mine.length) continue; // elenco ripetibile senza id gia' compilato: non lo tocco
        if (di) copyInto(cid, di, si, false);
        else { const ni = n.makeInst(cid); copyInto(cid, ni, si, true); mine.push(ni); }
      }
    }
  };
  copyInto("ND-Root", n.root, src.root, false);
  n.syncCounters();
  return copiati;
}

/** Cosa manca per un lotto, in parole semplici (legge il modello, non l'XML). */
export function statoEsito(n, lotId) {
  const re = esitoDi(n, lotId);
  const stato = re?.v["BT-142-LotResult"];
  if (!re || !stato) return { stato: null, manca: ["l'esito della gara (c'è un vincitore? quante offerte?)"] };
  if (stato !== "selec-w") return { stato, manca: [] };
  const manca = [];
  const te = n.instances("ND-LotTender").find((t) => JSON.stringify(t).includes(`"${lotId}"`));
  const teId = te?.v["OPT-321-Tender"];
  const tp = te && n.instances("ND-TenderingParty").find((x) => x.v["OPT-210-Tenderer"] === te.v["OPT-310-Tender"]);
  const orgId = tp && JSON.stringify(tp).match(/"OPT-300-Tenderer":"([^"]+)"/)?.[1];
  if (!orgId) manca.push("l'aggiudicatario (chi ha vinto)");
  if (!te?.v["BT-720-Tender"]) manca.push("l'importo di aggiudicazione");
  const co = n.instances("ND-SettledContract").find((c) => teId && JSON.stringify(c).includes(`"${teId}"`));
  if (!co?.v["BT-145-Contract"]) manca.push("la data del contratto");
  return { stato, manca };
}
