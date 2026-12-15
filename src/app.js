{
'use strict';
/* ================== Référentiels ================== */
const VERSION = '0.7.5';
const STORE = 'antevorta-audit-v1';
const PST = [ // statuts de pièce
  ['', 'À demander', 'neutral'], ['dem', 'Demandée', 'ask'], ['ok', 'Fournie', 'ok'], ['part', 'Partielle', 'wait'],
  ['abs', 'Absente', 'late'], ['dsn', 'Remplacée par la DSN', 'ok2'], ['na', 'Non concernée', 'na']];
const CRES = [['nt', 'Non testé', 'neutral'], ['c', 'Conforme', 'ok'], ['s', 'À surveiller', 'wait'], ['nc', 'Non conforme', 'late'], ['so', 'Sans objet', 'na']];
const RISQUES = [
  ['Rappel de salaire', 36, 'C. trav., L3245-1 (3 ans)'], ['Exécution du contrat', 24, 'C. trav., L1471-1 (2 ans)'],
  ['Rupture du contrat', 12, 'C. trav., L1471-1 (12 mois)'], ['Discrimination ou harcèlement', 60, 'C. trav., L1134-5 (5 ans)'],
  ['Redressement URSSAF', 36, 'CSS, L244-3 (3 ans + année en cours)'], ['Travail dissimulé', 60, 'CSS, L244-3 (5 ans)'],
  ['Pénal ou administratif', null, 'Amendes : estimation forfaitaire'], ['Financier caché', null, 'Provision ou engagement : estimation forfaitaire']];
const CRIT = [['Critique', 'Immédiat (30 jours au plus)', 30], ['Significatif', '90 jours au plus', 90], ['Modéré', '180 jours au plus', 180], ['Amélioration', 'À planifier', null]];
const CRCOL = {Critique: 'var(--stop)', Significatif: 'var(--todo)', 'Modéré': 'var(--inv)', 'Amélioration': 'var(--muted)'};
const SUIVI = ['À traiter', 'En cours', 'Régularisé'];
const DEST = ['Dirigeant', 'Commissaire aux comptes', 'Repreneur ou investisseur', 'Avocat'];
const TYPES = {
  complet: {l: 'Audit social et paie', d: 'Socle complet : statut collectif, effectifs, contrats, temps de travail, paie, sorties.', mods: {cac: false, dd: false, th: false}, dest: 'Dirigeant'},
  cac: {l: 'Mission CAC', d: 'Socle + provisions sociales, engagements de retraite, rapprochement charges / DSN.', mods: {cac: true, dd: false, th: false}, dest: 'Commissaire aux comptes'},
  dd: {l: 'Due diligence', d: 'Socle + dirigeants, sous-traitance, engagements hors bilan.', mods: {cac: false, dd: true, th: false}, dest: 'Repreneur ou investisseur'},
  th: {l: 'Audit thématique', d: 'Un thème précis : choisissez les blocs et domaines couverts.', mods: {cac: false, dd: false, th: true}, dest: 'Dirigeant'}};
const ETAPES = [
  {k: 'cadrage', l: 'Cadrage', subs: ['Lettre de mission signée', 'Sociétés du périmètre saisies', 'Type de mission et destinataire fixés', 'Réunion de lancement'], opt: [3]},
  {k: 'collecte', l: 'Collecte des pièces', subs: ['Demande de pièces envoyée', 'DSN et historique des effectifs reçus', 'Relance des pièces manquantes', 'Collecte close'], opt: [2]},
  {k: 'controles', l: 'Contrôles', subs: ['Tests DSN exhaustifs (page Lecture DSN)', 'Échantillon de dossiers arrêté', 'Contrôles du socle réalisés', 'Contrôles des modules réalisés'], opt: []},
  {k: 'constats', l: 'Constats et chiffrage', subs: ['Constats rédigés', 'Chiffrage vérifié', 'Constats échangés avec le client'], opt: [2]},
  {k: 'redaction', l: 'Rédaction et revue', subs: ['Projet de rapport rédigé', 'Points de revue levés', "Visa de l'associé"], opt: []},
  {k: 'restitution', l: 'Restitution', subs: ['Rapport envoyé', 'Réunion de restitution', 'Dossier archivé (export JSON)'], opt: [1]}];
/* Sous-étape : facultative par défaut (opt) ou sans objet (modules absents) ; le choix fait dans le dossier (et.off[j]) l'emporte. */
function subMode(d, e, j) {
  const o = ((d.et[e.k] || {}).off || {})[j];
  if (o === 'na' || o === 'opt' || o === 'req') return o;
  if (e.k === 'controles' && j === 3 && !d.meta.mods.cac && !d.meta.mods.dd && !d.meta.mods.th) return 'na';
  return e.opt.includes(j) ? 'opt' : 'req';
}
const BLOCS = [...new Set(KIT.C.map(c => c.bloc))];
const DOMS = [...new Set(KIT.P.map(p => p.dom))];
const REDAC = [
  ['synth', 'Synthèse', 'Reprend automatiquement les priorités (constats critiques et significatifs) et l\'exposition totale.'],
  ['contexte', 'Contexte et objectifs', 'Destinataire, type de mission et période.'],
  ['perim', 'Périmètre', 'Reprend le tableau des sociétés auditées.'],
  ['sources', 'Sources', 'Reprend la liste des pièces exploitées.'],
  ['methode', 'Méthode', 'Tests DSN exhaustifs, sondages, chiffrage.'],
  ['limites', 'Limites', 'Réserves et pièces non reçues.'],
  ['carto', 'Cartographie des risques', 'Reprend le tableau des constats et les totaux par criticité.'],
  ['detail', 'Constats détaillés', 'Reprend chaque constat : constat, fondement, référence, chiffrage, recommandation.'],
  ['conformes', 'Points conformes', 'Reprend les contrôles « Conforme ».'],
  ['manquantes', 'Pièces manquantes et points à confirmer', 'Reprend les pièces non reçues et les contrôles « À surveiller » sans constat.'],
  ['plan', 'Plan d\'action', 'Reprend les recommandations des constats, classées par échéance.'],
  ['conclusion', 'Conclusion', 'Texte libre.']];

/* ================== Outils ================== */
const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
const uid = () => Math.random().toString(36).slice(2, 10);
const pad = n => String(n).padStart(2, '0');
const isoD = d => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
const today = () => isoD(new Date());
const parseD = s => { if (!s) return null; const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
const addDays = (s, n) => { const d = parseD(s); if (!d) return ''; d.setDate(d.getDate() + n); return isoD(d); };
const diffDays = (a, b) => Math.round((parseD(a) - parseD(b)) / 864e5);
const fD = s => { const d = parseD(s); return d ? pad(d.getDate()) + '/' + pad(d.getMonth() + 1) + '/' + d.getFullYear() : ''; };
const fDs = s => { const d = parseD(s); return d ? pad(d.getDate()) + '/' + pad(d.getMonth() + 1) : ''; };
const nowStamp = () => { const d = new Date(); return isoD(d) + ' ' + pad(d.getHours()) + ':' + pad(d.getMinutes()); };
const eur = n => (Math.round(n || 0)).toLocaleString('fr-FR').replace(/[  ]/g, ' ') + ' €';
const num = v => { const n = parseFloat(String(v ?? '').replace(',', '.').replace(/\s/g, '')); return isFinite(n) ? n : 0; };
const pct = (a, b) => b ? Math.round(100 * a / b) : 0;
const plural = (n, s, p) => n + ' ' + (n > 1 ? (p || s + 's') : s);
const IC = {
  chev: '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M9 6l6 6-6 6"/></svg>',
  more: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M6 9l6 6 6-6"/></svg>',
  up: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M6 15l6-6 6 6"/></svg>',
  x: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg>',
  plus: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg>',
  dl: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M12 4v11m-5-5l5 5 5-5M5 20h14"/></svg>',
  ul: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M12 20V9m-5 5l5-5 5 5M5 4h14"/></svg>',
  mail: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3 7l9 6 9-6"/></svg>',
  copy: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15V5a1 1 0 0 1 1-1h9"/></svg>',
  trash: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/></svg>',
  dup: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="8" y="8" width="12" height="12" rx="2"/><path d="M4 16V5a1 1 0 0 1 1-1h11"/></svg>'};

/* ================== État et stockage ================== */
let S = {v: 1, cur: null, dossiers: {}};
let storageOk = true;
const ui = {open: new Set(), fold: new Set(), q: '', pf: 'app', cf: 'app', ent: '', pan: null};
function load() {
  try { const raw = localStorage.getItem(STORE); if (raw) { const o = JSON.parse(raw); if (o && o.dossiers) S = o; } }
  catch (e) { storageOk = false; }
  for (const id in S.dossiers) normalize(S.dossiers[id]);
}
let saveT = null;
function save() {
  clearTimeout(saveT);
  saveT = setTimeout(() => {
    try { localStorage.setItem(STORE, JSON.stringify(S)); storageOk = true; } catch (e) { storageOk = false; }
    const el = $('#sync'); el.className = 'sync' + (storageOk ? '' : ' err');
    el.querySelector('span').textContent = storageOk ? 'Enregistré sur ce poste' : 'Stockage indisponible : exportez en JSON';
  }, 250);
}
function D() { return S.dossiers[S.cur] || null; }
function touch(d) { d.upd = nowStamp(); d.ts = Date.now(); save(); if (typeof cloudQueue === 'function') cloudQueue(d.id); }
function log(d, a) { d.log.unshift({t: nowStamp(), a}); if (d.log.length > 400) d.log.length = 400; }

function newDossier(o = {}) {
  const type = o.type || 'complet';
  const d = {
    id: uid(), cre: nowStamp(), upd: nowStamp(), ver: VERSION,
    meta: {code: o.code || '', libelle: '', type, dest: o.dest || TYPES[type].dest, theme: '', cabinet: '', auditeur: '', associe: '',
      d1: '', d2: '', dEnvoi: '', dLim: '', dRapport: '', taux: 0.42, eff: '', mods: {...TYPES[type].mods}, blocOff: {}, domOff: {}, emailClient: '', contact: ''},
    entites: [], pc: {}, ct: {}, xp: [], xc: [], constats: [], et: {}, redac: {inc: {}}, rv: [], visa: {nom: '', date: ''}, log: []};
  normalize(d);
  log(d, 'Dossier créé (' + TYPES[type].l + ')');
  return d;
}
function normalize(d) {
  d.meta = d.meta || {}; d.meta.mods = d.meta.mods || {}; d.meta.blocOff = d.meta.blocOff || {}; d.meta.domOff = d.meta.domOff || {};
  for (const k of ['entites', 'xp', 'xc', 'constats', 'rv', 'log']) d[k] = d[k] || [];
  for (const k of ['pc', 'ct', 'et']) d[k] = d[k] || {};
  d.redac = d.redac || {}; d.redac.inc = d.redac.inc || {}; d.visa = d.visa || {nom: '', date: ''};
}

/* ================== Calculs ================== */
const effectif = d => { const e = d.entites.map(x => num(x.eff)).filter(x => x > 0); return e.length ? Math.max(...e) : num(d.meta.eff); };
const modOn = (d, m) => m === 'Socle' || (m === 'CAC' && d.meta.mods.cac) || (m === 'Due diligence' && d.meta.mods.dd) || (m === 'Thématique' && d.meta.mods.th);
const allP = d => KIT.P.concat(d.xp);
const allC = d => KIT.C.concat(d.xc);
const pApp = (d, p) => p.x || (modOn(d, p.mod) && effectif(d) >= (p.seuil || 0) && !d.meta.domOff[p.dom]);
const cApp = (d, c) => c.x || (modOn(d, c.mod) && effectif(d) >= (c.seuil || 0) && !d.meta.blocOff[c.bloc]);
const pS = (d, id) => d.pc[id] || (d.pc[id] = {st: ''});
const cS = (d, id) => d.ct[id] || (d.ct[id] = {r: 'nt'});
const pst = k => PST.find(x => x[0] === (k || '')) || PST[0];
const cres = k => CRES.find(x => x[0] === (k || 'nt')) || CRES[0];
const dLim = d => d.meta.dLim || (d.meta.dEnvoi ? addDays(d.meta.dEnvoi, 10) : '');
const riskPresc = r => (RISQUES.find(x => x[0] === r) || [])[1] ?? null;
function calc(d, c) {
  const presc = c.presc !== '' && c.presc != null ? num(c.presc) : riskPresc(c.risque);
  const mois = num(c.mois), ecart = num(c.ecart);
  const moisR = presc ? Math.min(mois, presc) : mois;
  const brut = ecart * moisR, charge = brut * (1 + num(d.meta.taux));
  const forfait = num(c.forfait);
  return {presc, moisR, brut, charge, forfait, total: charge + forfait};
}
// Pièce « assumée » : manquante ou partielle, mais jugée non bloquante (motif tracé)
const pAsm = (d, id) => { const x = pS(d, id); return !!(x.asm && ['', 'dem', 'part', 'abs'].includes(x.st || '')); };
// Bloc de rédaction validé : la validation porte sur le texte tel qu'il était au moment de la coche ; toute modification la lève.
const rOk = (d, k) => { const o = (d.redac.ok || {})[k]; return !!(o && o.t === (d.redac[k] || '')); };
// Contrôle traité : résultat saisi, revu par l'auditeur, ou rattaché à un constat
const cTreated = (d, c) => { const x = cS(d, c.id); return ['c', 's', 'nc'].includes(x.r) || !!x.rev || d.constats.some(k => k.ctl === c.id); };
function stats(d) {
  const P = allP(d).filter(p => pApp(d, p)), C = allC(d).filter(c => cApp(d, c));
  const pc = {}; PST.forEach(s => pc[s[0]] = 0); P.forEach(p => pc[pS(d, p.id).st || '']++);
  const cc = {}; CRES.forEach(s => cc[s[0]] = 0); C.forEach(c => cc[cS(d, c.id).r || 'nt']++);
  const pNeed = P.length - pc.na, pGot = pc.ok + pc.dsn;
  const cNeed = C.length - cc.so, cDone = C.filter(c => cS(d, c.id).r !== 'so' && cTreated(d, c)).length;
  const cRevNt = C.filter(c => (cS(d, c.id).r || 'nt') === 'nt' && cTreated(d, c)).length;
  const byCrit = {}; CRIT.forEach(k => byCrit[k[0]] = {n: 0, t: 0});
  let tot = 0; d.constats.forEach(c => { const t = calc(d, c).total; tot += t; if (byCrit[c.crit]) { byCrit[c.crit].n++; byCrit[c.crit].t += t; } });
  const rb = rdBlocks(d), rFilled = rb.filter(b => b.inc && rOk(d, b.k)).length;
  const relance = P.filter(p => ['dem', 'part'].includes(pS(d, p.id).st) && !pAsm(d, p.id));
  const aDemander = P.filter(p => !pS(d, p.id).st && !pAsm(d, p.id));
  const asm = P.filter(p => pAsm(d, p.id));
  return {P, C, pc, cc, pNeed, pGot, cNeed, cDone, byCrit, tot, rb, rFilled, relance, aDemander, asm, cRevNt, rvOpen: d.rv.filter(r => r.st !== 'l').length};
}
function etapeState(d, e) {
  const s = d.et[e.k] || {}; const subs = s.subs || {};
  const modes = e.subs.map((_, j) => subMode(d, e, j));
  const req = e.subs.map((_, j) => j).filter(j => modes[j] === 'req' || (modes[j] === 'opt' && subs[j]));
  const n = req.filter(j => subs[j]).length;
  const next = e.subs.find((_, j) => modes[j] === 'req' && !subs[j]);
  return {n, tot: req.length, done: !!s.na || n === req.length, na: !!s.na, deb: s.deb || '', ech: s.ech || '', subs, modes, next};
}
function deadlines(d) {
  const L = [], t = today();
  ETAPES.forEach(e => { const st = etapeState(d, e); if (st.ech && !st.done && !st.na) L.push({d: st.ech, l: 'Étape « ' + e.l + ' »', go: 'mission'}); });
  const dl = dLim(d), s = stats(d);
  if (dl && s.relance.length) L.push({d: dl, l: 'Remise des pièces : ' + plural(s.relance.length, 'pièce') + ' en attente', go: 'pieces'});
  s.P.forEach(p => { const x = pS(d, p.id); if (x.drl && ['dem', 'part'].includes(x.st)) L.push({d: x.drl, l: 'Relance prévue : ' + p.lib, go: 'pieces'}); });
  if (d.meta.dRapport && !d.visa.date) L.push({d: d.meta.dRapport, l: 'Remise du rapport', go: 'redaction'});
  d.rv.forEach(r => { if (r.st !== 'l' && r.ech) L.push({d: r.ech, l: 'Point de revue : ' + r.t, go: 'redaction'}); });
  return L.sort((a, b) => a.d < b.d ? -1 : 1).map(x => ({...x, late: x.d < t, soon: x.d >= t && diffDays(x.d, t) <= 7}));
}
function relLbl(dt) {
  if (!dt) return ''; const n = diffDays(dt, today());
  if (n === 0) return 'aujourd\'hui'; if (n === 1) return 'demain'; if (n === -1) return 'hier';
  return n > 0 ? 'dans ' + n + ' j' : 'retard ' + (-n) + ' j';
}

/* ================== Rendu général ================== */
const VIEWS = [['dossiers', 'Dossiers'], ['tableau', 'Tableau de bord'], ['mission', 'Mission'], ['pieces', 'Pièces'], ['controles', 'Contrôles'], ['constats', 'Constats'], ['redaction', 'Rédaction']];
let view = 'dossiers';
function route() {
  let h = location.hash.replace('#', '');
  if (!VIEWS.some(v => v[0] === h)) h = D() ? 'tableau' : 'dossiers';
  if (h !== 'dossiers' && !D()) h = 'dossiers';
  if (h !== view) ui.open.clear();
  view = h; render(true);
}
function go(v) { if (location.hash === '#' + v) route(); else location.hash = v; }
function nav() {
  const d = D(), s = d ? stats(d) : null;
  const cnt = {pieces: s && s.relance.length ? `<span class="count">${s.relance.length}</span>` : '',
    controles: s && s.cNeed ? `<span class="count ${s.cDone === s.cNeed ? 'ok' : ''}">${s.cDone}/${s.cNeed}</span>` : '',
    constats: s && d.constats.length ? `<span class="count ok">${d.constats.length}</span>` : ''};
  $('#nav').innerHTML = VIEWS.map(([k, l]) => `<a href="#${k}" class="${view === k ? 'on' : ''} ${k !== 'dossiers' && !d ? 'dis' : ''}">${l}${cnt[k] || ''}</a>`).join('');
  const p = $('#dpill'); p.hidden = !d; if (d) p.textContent = d.meta.code || 'Dossier sans code';
}
function render(top) {
  const y = window.scrollY;
  nav();
  const f = {dossiers: vDossiers, tableau: vTableau, mission: vMission, pieces: vPieces, controles: vControles, constats: vConstats, redaction: vRedaction}[view];
  $('#main').innerHTML = f();
  if (view === 'redaction') refreshPreview();
  document.querySelectorAll('textarea.autog').forEach(autoGrow);
  window.scrollTo(0, top ? 0 : y);
  if (ui.pan) renderPan();
}
function sec(id, title, inner, right = '', n = '') {
  const f = ui.fold.has(id);
  return `<section class="sec ${f ? 'fold' : ''}" id="s-${esc(id)}"><div class="sh" data-act="fold" data-v="${esc(id)}"><span class="car">${IC.chev}</span>${n !== '' ? `<span class="nbx">${n}</span>` : ''}<h3>${title}</h3><span class="sp"></span>${right}</div><div class="sb">${inner}</div></section>`;
}
const minibar = (a, b) => `<span class="minibar"><i style="width:${pct(a, b)}%"></i></span>`;

/* ================== Vue Dossiers ================== */
function vDossiers() {
  const list = Object.values(S.dossiers).sort((a, b) => (b.upd || '').localeCompare(a.upd || ''));
  const tiles = list.map(d => {
    const s = stats(d);
    return `<div class="tile ${d.id === S.cur ? 'cur' : ''}" data-act="open" data-v="${d.id}" tabindex="0">
      <div class="t1">${esc(d.meta.code || 'Dossier sans code')}<span class="sp"></span></div>
      <div class="t2">${esc(TYPES[d.meta.type]?.l || '')} · ${esc(d.meta.dest)}${d.meta.d1 ? ' · ' + fD(d.meta.d1) + ' → ' + fD(d.meta.d2) : ''}</div>
      <div class="t2">${plural(d.entites.length, 'société')} · modifié le ${esc((d.upd || '').replace(/^(\d+)-(\d+)-(\d+)/, '$3/$2/$1'))}${d.visa.date ? ' · <b style="color:var(--accent)">visé</b>' : ''}</div>
      <div class="pr"><div><span>Pièces</span>${minibar(s.pGot, s.pNeed)}<span class="num">${pct(s.pGot, s.pNeed)} %</span></div>
      <div><span>Contrôles</span>${minibar(s.cDone, s.cNeed)}<span class="num">${pct(s.cDone, s.cNeed)} %</span></div>
      <div><span>Rédaction</span>${minibar(s.rFilled, s.rb.filter(b => b.inc).length)}<span class="num">${pct(s.rFilled, s.rb.filter(b => b.inc).length)} %</span></div></div>
      <div class="t2">${plural(d.constats.length, 'constat')} · exposition ${eur(s.tot)}</div>
      <div class="acts"><button class="btn sm ghost" data-act="exp-json" data-v="${d.id}" title="Exporter en JSON">${IC.dl}JSON</button><button class="btn sm ghost" data-act="dup" data-v="${d.id}">${IC.dup}Dupliquer</button><button class="btn sm ghost danger" data-act="del" data-v="${d.id}">${IC.trash}Supprimer</button></div></div>`;
  }).join('');
  return `<div class="hero"><div><h1>Vos audits sociaux, de la demande de pièces au rapport</h1>
    <p>Chaque dossier suit la trame du kit d'audit v2 : 53 pièces, 84 contrôles sourcés, constats chiffrés selon la prescription, puis un rapport rédigé et exporté. Les données restent dans ce navigateur.</p>
    <div class="acts"><button class="btn primary" data-act="new">${IC.plus}Nouveau dossier</button><button class="btn" data-act="imp-json">${IC.ul}Importer un dossier JSON</button><button class="btn" data-act="imp-xlsx" data-v="new">${IC.ul}Importer un kit Excel</button><button class="btn" data-act="kit-xlsx">${IC.dl}Kit Excel vierge</button></div></div>
    <ol><li>Cadrer la mission et le périmètre</li><li>Demander, recevoir et relancer les pièces</li><li>Réaliser les contrôles et ouvrir les constats</li><li>Chiffrer l'exposition</li><li>Rédiger, faire viser, exporter le rapport</li></ol></div>
    ${!storageOk ? '<div class="info warn" style="margin-bottom:14px">Ce navigateur refuse le stockage local : vos saisies seront perdues à la fermeture. Exportez chaque dossier en JSON.</div>' : ''}
    <div class="head"><h1 class="pg">Dossiers</h1><span class="sp"></span>${list.length ? '' : `<button class="btn" data-act="demo">Ouvrir un dossier d'exemple</button>`}</div>
    ${list.length ? `<div class="tiles">${tiles}</div>` : `<div class="card empty"><b>Aucun dossier pour l'instant</b>Créez un dossier, importez un JSON exporté, ou ouvrez le dossier d'exemple (données fictives).</div>`}
    <p class="small muted" style="margin-top:22px">Version alpha ${VERSION} : les fonctions et le format des dossiers peuvent encore évoluer ; exportez vos dossiers en JSON. Confidentialité : désignez le client par un code et les salariés par leurs initiales. Rien n'est envoyé sur un serveur ; pensez à exporter les dossiers en JSON pour les archiver ou les transmettre.</p>`;
}

/* ================== Vue Tableau de bord ================== */
function vTableau() {
  const d = D(), s = stats(d), m = d.meta;
  const pn = st => s.P.filter(p => (pS(d, p.id).st || '') === st && !pAsm(d, p.id)).length;
  const segs = (parts, tot) => parts.map(([n, c]) => `<i style="width:${tot ? 100 * n / tot : 0}%;background:${c}"></i>`).join('');
  const dl = deadlines(d);
  const steps = ETAPES.map((e, i) => {
    const st = etapeState(d, e); const prev = ETAPES.slice(0, i).every(x => etapeState(d, x).done);
    const cls = st.na ? 'na' : st.done ? 'done' : prev ? 'cur' : '';
    const late = st.ech && !st.done && st.ech < today();
    if (st.na) return `<li class="step na"><span class="sdot">–</span><div><div class="sl">${e.l}</div><div class="ss">non applicable à ce dossier</div></div><div class="sd"></div></li>`;
    return `<li class="step ${cls}"><span class="sdot">${st.done ? '✓' : i + 1}</span><div><div class="sl">${e.l}</div><div class="ss">${st.n}/${st.tot} · ${st.next || 'terminé'}</div></div>
      <div class="sd">${st.ech ? `<span class="${late ? 'late' : ''}" style="${late ? 'color:var(--stop);font-weight:600' : ''}">échéance ${fD(st.ech)}</span>` : '<span class="muted">sans échéance</span>'}</div></li>`;
  }).join('');
  const maxT = Math.max(1, ...CRIT.map(k => s.byCrit[k[0]].t));
  return `<div class="head"><div><h1 class="pg">${esc(m.code || 'Dossier sans code')}</h1><div class="sub">${esc(TYPES[m.type].l)}${m.type === 'th' && m.theme ? ' : ' + esc(m.theme) : ''} · pour ${esc(m.dest)}${m.d1 ? ' · période du ' + fD(m.d1) + ' au ' + fD(m.d2) : ''} · ${plural(d.entites.length, 'société')}, effectif ${effectif(d) || 'non renseigné'}</div></div><span class="sp"></span>
    <button class="btn" data-act="kit-dossier" title="Le dossier au format du kit d'audit (Excel), à jour à l'instant de l'export">${IC.dl}Kit Excel</button><button class="btn" data-act="exp-json" data-v="${d.id}">${IC.dl}Exporter le dossier</button><button class="btn primary" data-act="go" data-v="redaction">Rédiger le rapport</button></div>
    <div class="kpis">
      <a class="card kpi" href="#pieces"><span class="k">Collecte des pièces</span><span class="v">${s.pGot}<small> / ${s.pNeed}</small>${s.asm.length ? `<span class="asm-k">+ ${s.asm.length} assumée${s.asm.length > 1 ? 's' : ''}</span>` : ''}</span>
        <div class="track">${segs([[s.pc.ok + s.pc.dsn, 'var(--accent)'], [s.asm.length, 'repeating-linear-gradient(135deg,var(--vio) 0 3px,var(--vio-soft) 3px 6px)'], [pn('part'), 'var(--todo)'], [pn('dem'), 'var(--inv)'], [pn('abs'), 'var(--stop)']], s.pNeed)}</div>
        <span class="s">${[s.asm.length ? `<b style="color:var(--vio)">${s.asm.length} assumée${s.asm.length > 1 ? 's' : ''}</b>` : '', pn('part') + ' partielle' + (pn('part') > 1 ? 's' : ''), pn('dem') + ' demandée' + (pn('dem') > 1 ? 's' : ''), pn('abs') + ' absente' + (pn('abs') > 1 ? 's' : ''), pn('') + ' à demander'].filter(Boolean).join(' · ')}${s.asm.length ? ' (hors assumées)' : ''}</span></a>
      <a class="card kpi" href="#controles"><span class="k">Contrôles traités</span><span class="v">${s.cDone}<small> / ${s.cNeed}</small></span>
        <div class="track">${segs([[s.cc.c, 'var(--accent)'], [s.cRevNt, 'repeating-linear-gradient(135deg,var(--accent) 0 3px,var(--accent-soft) 3px 6px)'], [s.cc.s, 'var(--todo)'], [s.cc.nc, 'var(--stop)']], s.cNeed)}</div>
        <span class="s">${s.cc.c} conformes · ${s.cc.s} à surveiller · ${s.cc.nc} non conformes${s.cRevNt ? ` · <b style="color:var(--accent)">${s.cRevNt} revus sans test</b>` : ''}${s.cc.so ? ` · <b style="color:var(--muted)">${s.cc.so} écarté${s.cc.so > 1 ? 's' : ''} (sans objet)</b>` : ''}</span></a>
      <a class="card kpi" href="#constats"><span class="k">Exposition estimée</span><span class="v">${eur(s.tot)}</span>
        <div class="track">${segs(CRIT.map(k => [s.byCrit[k[0]].n, CRCOL[k[0]]]), d.constats.length)}</div>
        <span class="s">${plural(d.constats.length, 'constat')}, charges incluses (${Math.round(num(m.taux) * 100)} %)</span></a>
      <a class="card kpi" href="#redaction"><span class="k">Rapport</span><span class="v">${s.rFilled}<small> / ${s.rb.filter(b => b.inc).length} blocs validés</small></span>
        <div class="track"><i style="width:${pct(s.rFilled, s.rb.filter(b => b.inc).length)}%;background:var(--accent)"></i></div>
        <span class="s">${d.visa.date ? 'Visé par ' + esc(d.visa.nom) + ' le ' + fD(d.visa.date) : s.rvOpen ? plural(s.rvOpen, 'point de revue ouvert', 'points de revue ouverts') : 'Projet, non visé'}</span></a>
    </div>
    <div class="dash"><div>
      <h2>Étapes de la mission</h2><div class="card"><ul class="steps">${steps}</ul></div>
      <h2>Exposition par criticité</h2><div class="card bars">${CRIT.map(k => `<div class="bar"><span><span class="crit cr-${k[0]}">${k[0]}</span></span><div class="bt"><i style="width:${100 * s.byCrit[k[0]].t / maxT}%;background:${CRCOL[k[0]]}"></i></div><span class="bv">${s.byCrit[k[0]].n} · ${eur(s.byCrit[k[0]].t)}</span></div>`).join('')}</div>
    </div><div>
      <h2>Échéances</h2><div class="card pad">${dl.length ? dl.slice(0, 12).map(x => `<div class="dl ${x.late ? 'late' : x.soon ? 'soon' : ''}" data-act="go" data-v="${x.go}" style="cursor:pointer"><b>${fD(x.d)}</b><span>${esc(x.l)} <span class="muted small">· ${relLbl(x.d)}</span></span></div>`).join('') : '<div class="muted small">Aucune échéance. Renseignez les dates dans l\'onglet Mission.</div>'}</div>
      <h2>À faire maintenant</h2><div class="card pad" style="display:grid;gap:8px">${todo(d, s)}</div>
    </div></div>`;
}
function todo(d, s) {
  const L = [];
  if (!d.meta.code) L.push(['mission', 'Saisir le code client et la période']);
  if (!d.entites.length) L.push(['mission', 'Ajouter les sociétés du périmètre']);
  if (s.aDemander.length) L.push(['pieces', 'Envoyer la demande de ' + plural(s.aDemander.length, 'pièce')]);
  if (s.relance.length) L.push(['pieces', 'Relancer ' + plural(s.relance.length, 'pièce') + ' en attente']);
  const nt = s.cc.nt; if (nt) L.push(['controles', plural(nt, 'contrôle') + ' à réaliser']);
  const orphans = s.C.filter(c => ['nc'].includes(cS(d, c.id).r) && !d.constats.some(k => k.ctl === c.id));
  if (orphans.length) L.push(['controles', plural(orphans.length, 'contrôle non conforme') + ' sans constat']);
  if (s.rvOpen) L.push(['redaction', 'Lever ' + plural(s.rvOpen, 'point de revue', 'points de revue')]);
  if (!L.length) L.push(['redaction', 'Tout est à jour : relire et exporter le rapport']);
  return L.map(([g, t]) => `<button class="btn" style="justify-content:flex-start;white-space:normal;text-align:left" data-act="go" data-v="${g}">${esc(t)}</button>`).join('');
}

/* ================== Vue Mission ================== */
function vMission() {
  const d = D(), m = d.meta;
  const inp = (path, label, type = 'text', extra = '', cls = '') => `<label class="fld ${cls}"><span>${label}</span><input type="${type}" data-b="${path}" value="${esc(getP(d, path) ?? '')}" ${extra}></label>`;
  const sel = (path, label, opts) => `<label class="fld"><span>${label}</span><select data-b="${path}">${opts.map(o => `<option ${getP(d, path) === o ? 'selected' : ''}>${esc(o)}</option>`).join('')}</select></label>`;
  const ents = d.entites.map((e, i) => {
    const eff = num(e.eff), smp = eff ? Math.min(eff, Math.min(15, Math.max(5, Math.ceil(0.1 * eff)))) : '';
    return `<tr><td><input data-b="entites.${i}.code" value="${esc(e.code)}" placeholder="ABC"></td><td><input data-b="entites.${i}.siren" value="${esc(e.siren)}" inputmode="numeric"></td>
    <td><input data-b="entites.${i}.ape" value="${esc(e.ape)}"></td><td><input data-b="entites.${i}.idcc" value="${esc(e.idcc)}" style="width:70px"></td>
    <td><input data-b="entites.${i}.eff" value="${esc(e.eff)}" inputmode="decimal" style="width:80px"></td>
    <td><div class="seuils">${[11, 20, 50, 250, 300].map(t => `<span class="${eff >= t ? 'on' : ''}">${t}</span>`).join('')}</div></td>
    <td class="n">${smp}</td><td><input data-b="entites.${i}.rem" value="${esc(e.rem)}"></td>
    <td><button class="icon" data-act="ent-del" data-v="${i}" aria-label="Retirer">${IC.x}</button></td></tr>`;
  }).join('');
  const etapes = ETAPES.map((e, i) => {
    const st = etapeState(d, e), late = st.ech && !st.done && st.ech < today();
    const modeBtn = j => { const m = st.modes[j]; return `<button class="mchip m-${m}" data-act="submode" data-v="${e.k}" data-j="${j}" title="Changer : obligatoire, facultative, sans objet">${{req: 'Obligatoire', opt: 'Facultative', na: 'Sans objet'}[m]}</button>`; };
    return `<div class="et ${st.na ? 'et-na' : ''}"><div class="et-h"><span class="sdot" style="${st.done && !st.na ? 'background:var(--accent);color:var(--accent-ink)' : ''}">${st.na ? '–' : st.done ? '✓' : i + 1}</span>
      <div><b>${e.l}</b> ${st.na ? '<span class="chip c-na">non applicable</span>' : `<span class="cnt">${st.n}/${st.tot}</span>`}${late && !st.na ? ' <span class="chip c-late">en retard</span>' : ''}<br><button class="linkish small" data-act="etna" data-v="${e.k}">${st.na ? 'Réactiver cette étape' : 'Rendre l\'étape non applicable'}</button></div>
      ${st.na ? '<span></span>' : `<div class="et-dates"><label>Début<input type="date" data-b="et.${e.k}.deb" value="${esc(st.deb)}"></label><label>Échéance<input type="date" data-b="et.${e.k}.ech" value="${esc(st.ech)}"></label></div>`}</div>
      ${st.na ? '' : `<div class="et-b">${e.subs.map((sb, j) => `<div class="sub-i ${st.subs[j] ? 'done' : ''} ${st.modes[j] === 'na' ? 'skip' : ''}"><label><input type="checkbox" data-act="sub" data-v="${e.k}" data-j="${j}" ${st.subs[j] ? 'checked' : ''} ${st.modes[j] === 'na' ? 'disabled' : ''}><span>${esc(sb)}</span></label>${st.subs[j] ? `<small>${fD(st.subs[j])}</small>` : ''}${modeBtn(j)}</div>`).join('')}</div>`}</div>`;
  }).join('');
  return `<div class="head"><div><h1 class="pg">Mission</h1><div class="sub">Paramètres, périmètre et étapes. Les modules et l'effectif pilotent la liste des pièces et des contrôles.</div></div></div>
  <div class="two"><div>
    <h2>Type de mission</h2><div class="card pad" style="display:grid;gap:12px">
      <div class="opts">${Object.entries(TYPES).map(([k, t]) => `<button class="opt ${m.type === k ? 'on' : ''}" data-act="type" data-v="${k}">${t.l}</button>`).join('')}</div>
      <div class="small muted">${esc(TYPES[m.type].d)}</div>
      <div class="opts"><span class="small muted" style="align-self:center">Modules :</span>${[['cac', 'CAC'], ['dd', 'Due diligence'], ['th', 'Thématique']].map(([k, l]) => `<button class="opt ${m.mods[k] ? 'on' : ''}" data-act="mod" data-v="${k}">${m.mods[k] ? '✓ ' : ''}${l}</button>`).join('')}</div>
      ${m.mods.th ? inp('meta.theme', 'Thème audité', 'text', 'placeholder="ex. avantage en nature repas, congés payés"') : ''}
    </div>
    <h2>Paramètres</h2><div class="card pad"><div class="grid">
      ${inp('meta.code', 'Code client (pas de nom en clair)', 'text', 'placeholder="CLIENT-001"')}
      ${sel('meta.dest', 'Destinataire du rapport', DEST)}
      ${inp('meta.cabinet', 'Cabinet (en-tête du rapport)')}
      ${inp('meta.auditeur', 'Auditeur')}${inp('meta.associe', 'Associé signataire')}
      ${inp('meta.d1', 'Début de la période auditée', 'date')}${inp('meta.d2', 'Fin de la période auditée', 'date')}
      ${inp('meta.dEnvoi', 'Envoi de la demande de pièces', 'date')}
      ${inp('meta.dLim', 'Date limite de remise des pièces', 'date', `placeholder="${esc(dLim(d))}"`)}
      ${inp('meta.dRapport', 'Remise prévue du rapport', 'date')}
      ${inp('meta.taux', 'Taux de charges patronales (chiffrage)', 'text', 'inputmode="decimal"')}
      ${d.entites.length ? '' : inp('meta.eff', 'Effectif moyen (sans sociétés saisies)', 'text', 'inputmode="numeric"')}
      ${inp('meta.contact', 'Interlocuteur client (relances)')}${inp('meta.emailClient', 'Adresse mail du client', 'email')}
    </div><p class="small muted" style="margin:10px 0 0">Sans date limite saisie, elle vaut envoi + 10 jours${dLim(d) ? ' (' + fD(dLim(d)) + ')' : ''}. Taux de charges : 0,42 pour 42 %, à ajuster au profil du client.</p></div>
  </div><div>
    <h2>Étapes et délais</h2>${etapes}
  </div></div>
  <h2>Sociétés du périmètre</h2><div class="card"><div class="scroll"><table class="t2"><thead><tr><th>Code</th><th>SIREN</th><th>APE</th><th>IDCC</th><th>Effectif réf.</th><th>Seuils atteints</th><th class="n">Échantillon</th><th>Remarque</th><th></th></tr></thead><tbody>${ents || '<tr><td colspan="9" class="muted" style="padding:14px">Aucune société. Ajoutez-en une par entité auditée (15 au plus dans le kit Excel, sans limite ici).</td></tr>'}</tbody></table></div>
    <div style="padding:10px 12px;display:flex;gap:8px;flex-wrap:wrap;align-items:center"><button class="btn sm" data-act="ent-add">${IC.plus}Ajouter une société</button><span class="small muted">Effectif de référence N-1. Seuils indicatifs : le gel de 5 ans (CSS, L130-1) se confirme au cadrage. Échantillon contrats : 10 % de l'effectif, 5 au moins, 15 au plus.</span></div></div>
  <h2>Périmètre des travaux</h2><div class="two">
    <div class="card pad"><div class="small muted" style="margin-bottom:8px">Blocs de contrôles couverts</div><div class="opts">${BLOCS.map(b => `<button class="opt ${m.blocOff[b] ? '' : 'on'}" data-act="bloc" data-v="${esc(b)}">${esc(b)}</button>`).join('')}</div></div>
    <div class="card pad"><div class="small muted" style="margin-bottom:8px">Domaines de pièces demandés</div><div class="opts">${DOMS.map(b => `<button class="opt ${m.domOff[b] ? '' : 'on'}" data-act="dom" data-v="${esc(b)}">${esc(b)}</button>`).join('')}</div></div>
  </div>`;
}

/* ================== Vue Pièces ================== */
function vPieces() {
  const d = D(), s = stats(d), q = ui.q.toLowerCase();
  const filt = p => {
    const app = pApp(d, p), st = pS(d, p.id).st || '';
    if (ui.pf === 'app' && !app) return false;
    if (ui.pf === 'wait' && !(app && ['', 'dem', 'part'].includes(st) && !pAsm(d, p.id))) return false;
    if (ui.pf === 'abs' && !(app && st === 'abs')) return false;
    if (ui.ent && !(pS(d, p.id).ent || '').split(/[,;\s]+/).includes(ui.ent)) return false;
    return !q || (p.id + ' ' + p.lib + ' ' + p.prec + ' ' + p.dom).toLowerCase().includes(q);
  };
  const groups = [...new Set(allP(d).map(p => p.dom))];
  const lim = dLim(d);
  ui.pgrp = [];
  const body = groups.map(g => {
    const items = allP(d).filter(p => p.dom === g && filt(p)); if (!items.length) return '';
    const gi = ui.pgrp.push({g, ids: items.filter(p => pApp(d, p)).map(p => p.id)}) - 1;
    const app = items.filter(p => pApp(d, p)), got = app.filter(p => ['ok', 'dsn', 'na'].includes(pS(d, p.id).st) || pAsm(d, p.id)).length;
    return sec('p-' + g, esc(g), items.map(p => pieceRow(d, p, lim)).join(''), `<button class="btn sm ghost" data-act="pbulk" data-v="${gi}" title="Affecter un même état à toutes les pièces du bloc" ${app.length ? '' : 'disabled'}>État du bloc</button><span class="cnt">${got}/${app.length}</span>${minibar(got, app.length)}`);
  }).join('');
  return `<div class="head"><div><h1 class="pg">Pièces</h1><div class="sub">${s.pGot} reçues sur ${s.pNeed} attendues${s.asm.length ? ', ' + s.asm.length + ' assumée' + (s.asm.length > 1 ? 's' : '') : ''}${lim ? ' · date limite ' + fD(lim) + ' (' + relLbl(lim) + ')' : ''}. Cochez une pièce fournie ; ouvrez-la pour le détail.</div></div><span class="sp"></span>
    <button class="btn" data-act="mail" data-v="init">${IC.mail}Demande initiale</button><button class="btn primary" data-act="mail" data-v="rel" ${s.relance.length ? '' : 'disabled'}>${IC.mail}Relancer (${s.relance.length})</button></div>
  <div class="tools"><input type="search" id="q" placeholder="Rechercher une pièce (libellé, n°, domaine)" value="${esc(ui.q)}">
    <div class="seg">${[['app', 'Attendues'], ['wait', 'En attente'], ['abs', 'Absentes'], ['all', 'Toutes']].map(([k, l]) => `<button class="${ui.pf === k ? 'on' : ''}" data-act="pf" data-v="${k}">${l}</button>`).join('')}</div>
    ${d.entites.length > 1 ? `<select id="entf"><option value="">Toutes sociétés</option>${d.entites.map(e => `<option ${ui.ent === e.code ? 'selected' : ''}>${esc(e.code)}</option>`).join('')}</select>` : ''}
    <button class="btn" data-act="bulk-dem" ${s.aDemander.length ? '' : 'disabled'}>Marquer ${s.aDemander.length} pièce(s) comme demandées</button>
    <button class="btn ghost" data-act="xp-add">${IC.plus}Pièce</button></div>
  ${body || '<div class="card empty"><b>Aucune pièce ne correspond</b>Changez le filtre ou la recherche.</div>'}`;
}
function pieceRow(d, p, lim) {
  const x = pS(d, p.id), st = pst(x.st), app = pApp(d, p), open = ui.open.has('p' + p.id);
  const asm = pAsm(d, p.id), waiting = ['dem', 'part'].includes(x.st) && !asm;
  let dts = '';
  if (x.dr && ['ok', 'part', 'dsn'].includes(x.st)) dts = 'reçue le ' + fDs(x.dr);
  else if (waiting) { const ref = x.drl || lim; dts = (x.dd ? 'demandée le ' + fDs(x.dd) : 'demandée') + (ref ? `<br><span class="${ref < today() ? 'late' : diffDays(ref, today()) <= 3 ? 'soon' : ''}">${x.drl ? 'relance' : 'limite'} ${fDs(ref)}</span>` : ''); }
  if (x.n) dts += `<br><span class="muted">${plural(x.n, 'relance')}</span>`;
  if (asm) dts = `<span class="asm-b" title="Assumée le ${fD(x.asm.d)}${x.asm.m ? ' : ' + esc(x.asm.m) : ''}">✓ Assumée</span>` + (dts ? '<br>' + dts : '');
  return `<div class="it ${x.st === 'na' ? 'na' : ''} ${app ? '' : 'off'}">
    <div class="ir"><button class="box ${['ok', 'dsn'].includes(x.st) ? 'on' : ''}" data-act="ptick" data-v="${esc(p.id)}" aria-label="Fournie">${['ok', 'dsn'].includes(x.st) ? '✓' : ''}</button>
      <div data-act="toggle" data-v="p${esc(p.id)}" style="cursor:pointer"><div class="t">${esc(p.lib)}</div><div class="h"><span class="tag">${esc(p.id)}</span> ${p.mod !== 'Socle' ? `<span class="tag mod">${esc(p.mod)}</span> ` : ''}${p.seuil ? `<span class="tag">≥ ${p.seuil} sal.</span> ` : ''}${esc(p.prec)}${x.ent ? ' · <b>' + esc(x.ent) + '</b>' : ''}${x.com ? ' · ' + esc(x.com) : ''}${app ? '' : ' · hors périmètre'}</div></div>
      <button class="chip c-${st[2]}" data-act="toggle" data-v="p${esc(p.id)}">${st[1]}</button>
      <div class="dts">${dts}</div>
      <button class="icon" data-act="toggle" data-v="p${esc(p.id)}" aria-label="Détail" style="${open ? 'transform:rotate(180deg)' : ''}">${IC.more}</button></div>
    ${open ? `<div class="exp"><div class="states">${PST.map(s => `<button class="chip c-${s[2]} ${s[0] === (x.st || '') ? 'on' : ''}" data-act="pset" data-v="${esc(p.id)}" data-s="${s[0]}">${s[1]}</button>`).join('')}</div>
      ${['', 'dem', 'part', 'abs'].includes(x.st || '') ? (asm ? `<div class="info small" style="background:var(--vio-soft);color:var(--vio)"><b>Pièce assumée</b> le ${fD(x.asm.d)} : son absence ou son caractère partiel n'est pas bloquant. Motif : ${esc(x.asm.m || 'non précisé')}. Elle ne figure plus dans les relances. <button class="btn sm ghost" data-act="pasm-del" data-v="${esc(p.id)}">Retirer</button></div>`
        : `<div class="asmrow"><label class="fld w2"><span>Pas bloquant pour la suite ? Motif</span><input id="pasm-${esc(p.id)}" placeholder="ex. information disponible dans les DSN"></label><button class="btn sm" data-act="pasm-set" data-v="${esc(p.id)}">Assumer et poursuivre</button></div>`) : ''}
      <div class="grid"><label class="fld"><span>Demandée le</span><input type="date" data-b="pc.${p.id}.dd" value="${esc(x.dd || '')}"></label>
      <label class="fld"><span>Reçue le</span><input type="date" data-b="pc.${p.id}.dr" value="${esc(x.dr || '')}"></label>
      <label class="fld"><span>Prochaine relance</span><input type="date" data-b="pc.${p.id}.drl" value="${esc(x.drl || '')}"></label>
      <label class="fld"><span>Société(s) concernée(s)</span><input data-b="pc.${p.id}.ent" value="${esc(x.ent || '')}" placeholder="${esc(d.entites.map(e => e.code).filter(Boolean).join(', ') || 'toutes')}"></label>
      <label class="fld w2"><span>Commentaire (repris dans la relance)</span><input data-b="pc.${p.id}.com" value="${esc(x.com || '')}"></label></div>
      <div class="lnk small muted">Contrôles qui s'appuient sur cette pièce : ${allC(d).filter(c => (c.pieces || '').includes(p.id)).map(c => `<button class="tag" style="border:0;cursor:pointer" data-act="goctl" data-v="${esc(c.id)}">${esc(c.id)}</button>`).join(' ') || 'aucun'}
      ${p.x ? `<span class="sp" style="flex:1"></span><button class="btn sm danger" data-act="xp-del" data-v="${esc(p.id)}">Supprimer cette pièce</button>` : ''}</div></div>` : ''}</div>`;
}

/* ================== Vue Contrôles ================== */
function vControles() {
  const d = D(), s = stats(d), q = ui.q.toLowerCase();
  const filt = c => {
    const app = cApp(d, c), r = cS(d, c.id).r || 'nt';
    if (ui.cf === 'app' && !app) return false;
    if (ui.cf === 'todo' && !(app && r === 'nt' && !cTreated(d, c))) return false;
    if (ui.cf === 'ko' && !(app && ['s', 'nc'].includes(r))) return false;
    return !q || (c.id + ' ' + c.theme + ' ' + c.ctl + ' ' + c.att + ' ' + c.src).toLowerCase().includes(q);
  };
  const blocs = [...new Set(allC(d).map(c => c.bloc))]; ui.cgrp = [];
  const body = blocs.map((b, i) => {
    const items = allC(d).filter(c => c.bloc === b && filt(c)); if (!items.length) return '';
    const app = items.filter(c => cApp(d, c)), done = app.filter(c => cS(d, c.id).r !== 'so' && cTreated(d, c)).length;
    const ko = app.filter(c => ['s', 'nc'].includes(cS(d, c.id).r)).length;
    const gi = (ui.cgrp = ui.cgrp || []).push({g: b.replace(/^\d+\.\s*/, ''), ids: app.filter(c => cS(d, c.id).r !== 'so').map(c => c.id)}) - 1;
    return sec('c-' + b, esc(b.replace(/^\d+\.\s*/, '')), items.map(c => ctlRow(d, c)).join(''), `${(() => { const ids = ui.cgrp[gi].ids, nr = ids.filter(id => cS(d, id).rev).length, all = ids.length && nr === ids.length; return `<label class="vbox ${all ? 'on' : ''}" title="Cocher : tous les contrôles affichés du bloc passent en « Revu ». Décocher : la revue est retirée. Annulable." ${ids.length ? '' : 'style="opacity:.5"'}><input type="checkbox" data-act="crev-bloc" data-v="${gi}" ${all ? 'checked' : ''} ${ids.length ? '' : 'disabled'}>Bloc revu${nr && !all ? ' (' + nr + '/' + ids.length + ')' : ''}</label>`; })()}${ko ? `<span class="chip c-wait">${ko} à traiter</span>` : ''}<span class="cnt">${done}/${app.length}</span>${minibar(done, app.length)}`, /^\d/.test(b) ? b[0] : '+');
  }).join('');
  return `<div class="head"><div><h1 class="pg">Contrôles</h1><div class="sub">${s.cDone} traités sur ${s.cNeed} applicables${s.cRevNt ? ' (dont ' + s.cRevNt + ' revus sans test)' : ''} · ${s.cc.nc} non conformes, ${s.cc.s} à surveiller. Un contrôle non conforme ou à surveiller peut ouvrir un constat prérempli.</div></div><span class="sp"></span>
    <button class="btn" data-act="kit-dossier" title="Le dossier au format du kit d'audit (Excel)">${IC.dl}Exporter en kit Excel</button><button class="btn" data-act="imp-xlsx" data-v="cur">${IC.ul}Importer le kit prérempli (DSN)</button></div>
  <div class="tools"><input type="search" id="q" placeholder="Rechercher (thème, règle, article, n°)" value="${esc(ui.q)}">
    <div class="seg">${[['app', 'Applicables'], ['todo', 'À réaliser'], ['ko', 'À traiter'], ['all', 'Tous']].map(([k, l]) => `<button class="${ui.cf === k ? 'on' : ''}" data-act="cf" data-v="${k}">${l}</button>`).join('')}</div>
    <button class="btn ghost" data-act="xc-add">${IC.plus}Contrôle</button></div>
  ${body || '<div class="card empty"><b>Aucun contrôle ne correspond</b>Changez le filtre ou la recherche.</div>'}`;
}
function ctlRow(d, c) {
  const x = cS(d, c.id), r = cres(x.r), app = cApp(d, c), open = ui.open.has('c' + c.id);
  const links = d.constats.filter(k => k.ctl === c.id);
  const nEnt = d.entites.filter(e => num(e.eff) >= (c.seuil || 0)).length;
  const pcs = (c.pieces || '').match(/P\d+|X\d+/g) || [];
  return `<div class="it ${x.r === 'so' ? 'na' : ''} ${app ? '' : 'off'}" id="ctl-${esc(c.id)}">
    <div class="ir"><button class="box ${['c', 's', 'nc'].includes(x.r) ? 'on' : ''}" data-act="ctick" data-v="${esc(c.id)}" aria-label="Conforme" title="Cocher = conforme">${['c', 's', 'nc'].includes(x.r) ? '✓' : ''}</button>
      <div data-act="toggle" data-v="c${esc(c.id)}" style="cursor:pointer"><div class="t">${esc(c.ctl)}</div><div class="h"><span class="tag">${esc(c.id)}</span> ${c.mod !== 'Socle' ? `<span class="tag mod">${esc(c.mod)}</span> ` : ''}${esc(c.theme)}${c.dsn ? ' · <span style="color:var(--vio)">test DSN</span>' : ''}${links.length ? ` · <b style="color:var(--stop)">${plural(links.length, 'constat')}</b>` : ''}${x.com ? ' · ' + esc(x.com) : ''}${app ? '' : ' · hors périmètre'}</div></div>
      <button class="chip c-${r[2]}" data-act="toggle" data-v="c${esc(c.id)}">${r[1]}</button>
      <div class="dts">${x.rev ? `<span class="rev-b" title="Revu par ${esc(x.rev.by || 'l\'auditeur')} le ${fD(x.rev.d)}">✓ Revu</span>` : (x.r || 'nt') === 'nt' && links.length ? '<span class="muted small">traité via constat</span>' : ''}${x.ent ? (x.rev || links.length ? '<br>' : '') + esc(x.ent) : ''}</div>
      <button class="icon" data-act="toggle" data-v="c${esc(c.id)}" aria-label="Détail" style="${open ? 'transform:rotate(180deg)' : ''}">${IC.more}</button></div>
    ${open ? `<div class="exp"><div class="states">${CRES.map(s => `<button class="chip c-${s[2]} ${s[0] === (x.r || 'nt') ? 'on' : ''}" data-act="cset" data-v="${esc(c.id)}" data-s="${s[0]}">${s[1]}</button>`).join('')}
        <label class="vbox ${x.rev ? 'on' : ''}" style="margin-left:auto" title="Revue humaine : le contrôle compte comme traité, même non testé"><input type="checkbox" data-act="crev" data-v="${esc(c.id)}" ${x.rev ? 'checked' : ''}>${x.rev ? 'Revu le ' + fD(x.rev.d) + (x.rev.by ? ' par ' + esc(x.rev.by) : '') : 'Revu par l\'auditeur'}</label></div>
      <dl class="kv"><dt>Attendu</dt><dd>${esc(c.att)}</dd><dt>Source</dt><dd>${esc(c.src)}</dd><dt>Population</dt><dd>${esc(c.pop)}${c.seuil ? ' · sociétés de ' + c.seuil + ' salariés et plus' + (d.entites.length ? ' (' + nEnt + ' sur ' + d.entites.length + ')' : '') : ''}</dd>
      <dt>Risque</dt><dd>${esc(c.risque)}</dd>${c.dsn ? `<dt>Test DSN</dt><dd>${esc(c.dsn)}</dd>` : ''}
      <dt>Pièces</dt><dd class="lnk">${pcs.map(id => { const pp = allP(d).find(p => p.id === id); const st = pst(pS(d, id).st); return pp ? `<span class="chip c-${st[2]}" title="${esc(pp.lib)}">${esc(id)} · ${st[1]}</span>` : esc(id); }).join(' ') || esc(c.pieces)}</dd></dl>
      <div class="grid"><label class="fld"><span>Réf. feuille de travail</span><input data-b="ct.${c.id}.ft" value="${esc(x.ft || '')}"></label>
      <label class="fld"><span>Société(s) concernée(s)</span><input data-b="ct.${c.id}.ent" value="${esc(x.ent || '')}"></label>
      <label class="fld w2"><span>Commentaire</span><input data-b="ct.${c.id}.com" value="${esc(x.com || '')}"></label></div>
      <div class="lnk">${links.map(k => `<button class="btn sm" data-act="gocst" data-v="${k.id}">Constat n° ${d.constats.indexOf(k) + 1} : ${esc(k.titre || 'sans titre')}</button>`).join('')}
      <button class="btn sm ${['s', 'nc'].includes(x.r) && !links.length ? 'primary' : ''}" data-act="cst-from" data-v="${esc(c.id)}">${IC.plus}Ouvrir un constat</button>
      ${c.x ? `<button class="btn sm danger" data-act="xc-del" data-v="${esc(c.id)}">Supprimer ce contrôle</button>` : ''}</div></div>` : ''}</div>`;
}

/* ================== Vue Constats ================== */
function vConstats() {
  const d = D(), s = stats(d);
  const sum = `<div class="card scroll" style="margin-bottom:16px"><table class="t2 sumtbl"><thead><tr><th>Criticité</th><th class="n">Constats</th><th class="n">Exposition</th><th>Échéance du plan d'action</th></tr></thead><tbody>
    ${CRIT.map(k => `<tr><td><span class="crit cr-${k[0]}">${k[0]}</span></td><td class="n">${s.byCrit[k[0]].n}</td><td class="n">${eur(s.byCrit[k[0]].t)}</td><td>${k[1]}</td></tr>`).join('')}
    <tr><td><b>Total</b></td><td class="n"><b>${d.constats.length}</b></td><td class="n"><b>${eur(s.tot)}</b></td><td class="small muted">Charges patronales incluses (${Math.round(num(d.meta.taux) * 100)} %), hors majorations de retard.</td></tr></tbody></table></div>`;
  return `<div class="head"><div><h1 class="pg">Constats</h1><div class="sub">Le chiffrage plafonne les mois à la prescription du risque, applique le taux de charges, puis ajoute l'estimation forfaitaire. Il remonte tel quel dans le rapport.</div></div><span class="sp"></span>
    ${d.constats.some(c => (c.titre || '').length > TITLE_MAX) ? `<button class="btn" data-act="short-all" title="Ramène chaque titre à une phrase courte et reporte le détail dans « Constat » (annulable)">Raccourcir les titres longs (${d.constats.filter(c => (c.titre || '').length > TITLE_MAX).length})</button>` : ''}<button class="btn" data-act="sort-cst">Trier par criticité</button><button class="btn primary" data-act="cst-new">${IC.plus}Nouveau constat</button></div>
    ${sum}${d.constats.map((c, i) => cstCard(d, c, i)).join('') || '<div class="card empty"><b>Aucun constat</b>Ouvrez un constat depuis un contrôle non conforme, ou créez-en un ici.</div>'}`;
}
const TITLE_MAX = 110;
function titleHint(t, id) { const n = (t || '').length; return n > TITLE_MAX ? `<b style="color:var(--todo)">${n} caractères : titre long</b>${id ? ` <button type="button" class="lnkb" data-act="short-one" data-v="${id}">Raccourcir</button>` : ''}` : n ? n + ' / ' + TITLE_MAX + ' caractères conseillés' : ''; }
function autoGrow(el) { el.style.height = 'auto'; el.style.height = el.scrollHeight + 2 + 'px'; }
function cstCard(d, c, i) {
  const k = calc(d, c), open = ui.open.has('k' + c.id), b = 'constats.' + i + '.';
  const ctl = allC(d).find(x => x.id === c.ctl);
  const crit = CRIT.find(x => x[0] === c.crit);
  return `<div class="cs" id="cst-${c.id}"><div class="cs-h" data-act="toggle" data-v="k${c.id}"><span class="n">${i + 1}</span><span class="crit cr-${esc(c.crit)}">${esc(c.crit)}</span><span class="ti" data-ti="${c.id}">${esc(c.titre || 'Constat sans titre')}</span>
    <span class="small muted">${esc(c.ctl || '')}${c.ent ? ' · ' + esc(c.ent) : ''}</span><span class="eur" data-calc="tot-${c.id}">${k.total ? eur(k.total) : 'non chiffré'}</span>
    <span class="chip ${c.suivi === 'Régularisé' ? 'c-ok' : c.suivi === 'En cours' ? 'c-ask' : 'c-neutral'}">${esc(c.suivi || 'À traiter')}</span>
    <button class="icon" aria-label="Détail" style="${open ? 'transform:rotate(180deg)' : ''}">${IC.more}</button></div>
    ${open ? `<div class="cs-b">
      <div class="grid"><label class="fld wfull"><span>Titre du constat <em class="tcount" data-tc="${c.id}">${titleHint(c.titre, c.id)}</em></span><textarea class="autog" rows="1" data-b="${b}titre" data-tid="${c.id}" placeholder="Une phrase qui dit le problème ; le détail va dans « Constat »">${esc(c.titre)}</textarea></label>
        <label class="fld"><span>Contrôle de référence</span><select data-b="${b}ctl"><option value="">—</option>${allC(d).map(x => `<option value="${esc(x.id)}" ${x.id === c.ctl ? 'selected' : ''}>${esc(x.id + ' · ' + x.ctl.slice(0, 60))}</option>`).join('')}</select></label>
        <label class="fld"><span>Criticité</span><select data-b="${b}crit" data-rr="1">${CRIT.map(x => `<option ${x[0] === c.crit ? 'selected' : ''}>${x[0]}</option>`).join('')}</select></label>
        <label class="fld"><span>Nature du risque</span><select data-b="${b}risque" data-rr="1">${RISQUES.map(x => `<option ${x[0] === c.risque ? 'selected' : ''}>${x[0]}</option>`).join('')}</select></label>
        <label class="fld"><span>Société(s)</span><input data-b="${b}ent" value="${esc(c.ent)}"></label>
        <label class="fld"><span>Salarié(s) (initiales)</span><input data-b="${b}sal" value="${esc(c.sal)}"></label></div>
      <label class="fld"><span>Constat</span><textarea data-b="${b}constat" placeholder="Ce qui a été observé, sur quelle population, avec quelles pièces.">${esc(c.constat)}</textarea></label>
      <label class="fld"><span>Fondement</span><textarea data-b="${b}fond" style="min-height:60px">${esc(c.fond)}</textarea></label>
      <div class="grid"><label class="fld"><span>Écart mensuel brut (€)</span><input data-b="${b}ecart" data-cc="${c.id}" value="${esc(c.ecart)}" inputmode="decimal"></label>
        <label class="fld"><span>Mois concernés</span><input data-b="${b}mois" data-cc="${c.id}" value="${esc(c.mois)}" inputmode="numeric"></label>
        <label class="fld"><span>Prescription (mois)</span><input data-b="${b}presc" data-cc="${c.id}" value="${esc(c.presc ?? '')}" placeholder="${riskPresc(c.risque) ?? 'aucune'}" inputmode="numeric"></label>
        <label class="fld"><span>Estimation forfaitaire (€)</span><input data-b="${b}forfait" data-cc="${c.id}" value="${esc(c.forfait)}" inputmode="decimal"></label></div>
      <div class="calc" data-calc="box-${c.id}">${calcBox(d, c)}</div>
      <label class="fld"><span>Recommandation</span><textarea data-b="${b}reco" style="min-height:60px">${esc(c.reco)}</textarea></label>
      <label class="fld"><span>À confirmer</span><input data-b="${b}conf" value="${esc(c.conf || '')}" placeholder="Pièce ou information à obtenir pour confirmer le constat"></label>
      <div class="grid"><label class="fld"><span>Responsable</span><input data-b="${b}resp" value="${esc(c.resp)}" placeholder="Paie client, DRH…"></label>
        <label class="fld"><span>Échéance</span><input data-b="${b}ech" value="${esc(c.ech)}" placeholder="${esc(crit ? crit[1] : '')}"></label>
        <label class="fld"><span>Suivi</span><select data-b="${b}suivi" data-rr="1">${SUIVI.map(x => `<option ${x === c.suivi ? 'selected' : ''}>${x}</option>`).join('')}</select></label></div>
      ${ctl ? `<div class="info small">Référence ${esc(ctl.id)} : ${esc(ctl.ctl)}. Attendu : ${esc(ctl.att)}. Source : ${esc(ctl.src)}.</div>` : ''}
      <div class="lnk"><button class="btn sm" data-act="cst-up" data-v="${i}" ${i ? '' : 'disabled'}>${IC.up}Monter</button>${c.ctl ? `<button class="btn sm" data-act="goctl" data-v="${esc(c.ctl)}">Voir le contrôle</button>` : ''}<span style="flex:1"></span><button class="btn sm danger" data-act="cst-del" data-v="${i}">${IC.trash}Supprimer</button></div>
    </div>` : ''}</div>`;
}
function calcBox(d, c) {
  const k = calc(d, c);
  return `<span>Mois retenus <b>${k.moisR || 0}</b>${k.presc ? ` (prescription ${k.presc})` : ''}</span><span>Rappel brut <b>${eur(k.brut)}</b></span><span>Chargé <b>${eur(k.charge)}</b></span>${k.forfait ? `<span>Forfait <b>${eur(k.forfait)}</b></span>` : ''}<span class="tot">Risque total <b>${eur(k.total)}</b></span>`;
}
// Titre court : une phrase de TITLE_MAX caractères au plus ; ce qui est retiré (parenthèses, suite de la phrase) est renvoyé dans rest
function shortTitle(src, max = TITLE_MAX) {
  let s = String(src || '').replace(/\s+/g, ' ').trim().replace(/[.;:,]+$/, ''); const rest = [];
  if (s.length <= max) return {t: s, rest: ''};
  const par = s.match(/\s*\([^)]*\)/g); if (par) { s = s.replace(/\s*\([^)]*\)/g, '').trim(); par.forEach(p => rest.push(p.trim().replace(/^\(|\)$/g, ''))); }
  if (s.length > max) {
    const seps = [/\. /g, / ; /g, / : /g, / – /g, / — /g, /, /g, / (?=sans |dont |avec |alors |car |soit |pour |au-delà |hors )/g]; let cut = -1;
    for (const re of seps) { let m; re.lastIndex = 0; while ((m = re.exec(s))) { if (m.index <= max && m.index >= 30 && m.index > cut) cut = m.index; } }
    if (cut < 0) { cut = s.lastIndexOf(' ', max - 1); if (cut < 30) cut = max - 1; rest.unshift(s.slice(cut).replace(/^[\s.;:,–—]+/, '')); s = s.slice(0, cut).replace(/[\s.;:,–—]+$/, '') + '…'; }
    else { rest.unshift(s.slice(cut).replace(/^[\s.;:,–—]+/, '')); s = s.slice(0, cut).replace(/[\s.;:,–—]+$/, ''); }
  }
  const cap = x => x ? x.charAt(0).toUpperCase() + x.slice(1) : x;
  return {t: cap(s), rest: rest.filter(Boolean).map(cap).join('. ')};
}
// Raccourcit le titre d'un constat et reporte le détail retiré en tête du texte « Constat » s'il n'y figure pas déjà
function shortenConstat(c) {
  const o = c.titre || '', r = shortTitle(o); if (r.t === o.trim() || !r.t) return false;
  c.titre = r.t;
  if (r.rest && !(c.constat || '').includes(r.rest) && !(c.constat || '').includes(o)) c.constat = r.rest.replace(/\.?$/, '.') + (c.constat ? ' ' + c.constat : '');
  return true;
}
function newConstat(d, ctlId) {
  const c = allC(d).find(x => x.id === ctlId);
  const x = c ? cS(d, c.id) : {};
  const risque = c && RISQUES.some(r => r[0] === c.risque) ? c.risque : 'Rappel de salaire';
  const base = c ? (x.com && x.com.length <= 90 ? c.theme + ' : ' + x.com.charAt(0).toLowerCase() + x.com.slice(1) : c.theme + ' : ' + c.ctl.charAt(0).toLowerCase() + c.ctl.slice(1)) : '';
  return {id: uid(), ctl: ctlId || '', titre: shortTitle(base).t, ent: x.ent || '', sal: '', risque,
    crit: x.r === 'nc' ? 'Significatif' : 'Modéré', ecart: '', mois: '', presc: '', forfait: '', constat: x.com || '', fond: c ? c.att + ' (' + c.src + ').' : '', reco: '', conf: '', resp: '', ech: '', suivi: 'À traiter'};
}

/* ================== Vue Rédaction ================== */
function rdBlocks(d) {
  const inc = k => d.redac.inc[k] !== false;
  return REDAC.map(([k, l, h]) => ({k, l, h, inc: inc(k), auto: ['carto', 'detail', 'plan'].includes(k) ? d.constats.length > 0 : false}));
}
function vRedaction() {
  const d = D(), s = stats(d);
  const blocks = rdBlocks(d).map(b => { const ok = rOk(d, b.k), o = (d.redac.ok || {})[b.k], can = b.auto || (d.redac[b.k] || '').trim();
    return `<div class="blk ${b.inc ? '' : 'off'} ${b.inc && ok ? 'val' : ''}"><div class="blk-h"><input type="checkbox" data-act="rinc" data-v="${b.k}" ${b.inc ? 'checked' : ''} aria-label="Inclure"><h3>${b.l}</h3>
      ${b.inc ? `<label class="vbox ${ok ? 'on' : o ? 'warn' : ''}" title="${ok ? 'Validé le ' + fD(o.d) : o ? 'Texte modifié depuis la validation du ' + fD(o.d) : can ? 'Cocher quand le texte est prêt' : 'Rien à valider : le bloc est vide'}"><input type="checkbox" data-act="rok" data-v="${b.k}" ${ok ? 'checked' : ''} ${can || ok ? '' : 'disabled'}>${ok ? 'Validé' : o ? 'À revalider' : 'Valider'}</label>` : ''}
      ${b.inc ? `<button class="btn sm ghost" data-act="rclr" data-v="${b.k}" title="Vider ce bloc (annulable)">Effacer</button><button class="btn sm ghost" data-act="rprop" data-v="${b.k}">Proposer un texte</button>` : '<span class="small muted">non repris</span>'}</div>
      <div class="blk-b"><textarea data-b="redac.${b.k}" data-pv="1" placeholder="${b.k === 'detail' || b.k === 'carto' ? 'Texte d\'introduction facultatif.' : 'Votre texte. « Proposer un texte » écrit un premier jet à partir du dossier.'}" style="min-height:${['synth', 'methode', 'limites'].includes(b.k) ? 130 : 80}px">${esc(d.redac[b.k] || '')}</textarea>
      <div class="auto">${esc(b.h)}</div></div></div>`; }).join('');
  const rv = d.rv.map(r => `<div class="rv ${r.st === 'l' ? 'l' : ''}"><input type="checkbox" data-act="rv-tg" data-v="${r.id}" ${r.st === 'l' ? 'checked' : ''} aria-label="Levé"><div><span class="rt">${esc(r.t)}</span><small>${esc(r.cible ? r.cible + ' · ' : '')}ouvert le ${fD(r.d)}${r.ech ? ' · échéance ' + fD(r.ech) : ''}${r.dl ? ' · levé le ' + fD(r.dl) : ''}</small></div><button class="icon" data-act="rv-del" data-v="${r.id}" aria-label="Supprimer">${IC.x}</button></div>`).join('');
  return `<div class="head"><div><h1 class="pg">Rédaction</h1><div class="sub"><b>${s.rFilled} / ${s.rb.filter(b => b.inc).length} blocs validés.</b> Seuls les blocs validés font avancer la rédaction ; un texte modifié après validation est à revalider. Les tableaux sont repris automatiquement ; l'aperçu se met à jour pendant la saisie.</div></div><span class="sp"></span>
    <button class="btn" data-act="export" data-v="txt">${IC.dl}Texte</button><button class="btn" data-act="export" data-v="docx">${IC.dl}Word</button><button class="btn" data-act="export" data-v="pptx">${IC.dl}PowerPoint</button><button class="btn primary" data-act="export" data-v="pdf">${IC.dl}PDF</button>${window.self === window.top ? `<button class="btn ghost" data-act="print">Imprimer</button>` : ''}<button class="btn ghost" data-act="rprop-all" title="Remplir les blocs avec les textes proposés (annulable)">Proposer tous les textes</button><button class="btn ghost" data-act="rclr-all" title="Vider tous les blocs (annulable)">Tout effacer</button></div>
  <div class="rd"><div>
    ${blocks}
    <h2>Revue et visa</h2><div class="card pad" style="display:grid;gap:10px">
      <div>${rv || '<div class="small muted">Aucun point de revue.</div>'}</div>
      <div class="grid"><label class="fld w2"><span>Nouveau point de revue</span><input id="rv-t" placeholder="ex. Justifier le taux de charges retenu"></label><label class="fld"><span>Sur</span><input id="rv-c" placeholder="Constat 2, C312…"></label><label class="fld"><span>Échéance</span><input type="date" id="rv-e"></label></div>
      <div><button class="btn sm" data-act="rv-add">${IC.plus}Ajouter le point</button></div>
      <div class="grid" style="border-top:1px solid var(--line);padding-top:10px"><label class="fld"><span>Associé</span><input data-b="visa.nom" value="${esc(d.visa.nom || d.meta.associe)}"></label><label class="fld"><span>Date du visa</span><input type="date" data-b="visa.date" value="${esc(d.visa.date)}" data-rr="1" ${s.rvOpen ? 'disabled' : ''}></label></div>
      <div class="small muted">${s.rvOpen ? 'Le visa se débloque quand tous les points de revue sont levés.' : d.visa.date ? 'Rapport visé : la mention « Projet » disparaît des exports.' : 'Sans visa, les exports portent la mention « Projet ».'}</div>
    </div>
  </div><div class="prev"><div class="doc" id="preview"></div></div></div>`;
}
let pvT = null;
function refreshPreview() { const el = $('#preview'); if (el) el.innerHTML = toHTML(buildReport(D())); }

/* ================== Modèle de rapport ================== */
const paras = t => String(t || '').split(/\n\s*\n/).map(x => x.trim()).filter(Boolean);
const NAVY = '1F4E79';
const RC = {Critique: {c: 'B42318', bg: 'FDE4E1', bar: 'C0392B'}, Significatif: {c: 'B85410', bg: 'FDEBDD', bar: 'D97A2B'}, 'Modéré': {c: '8F6B00', bg: 'FBF1CC', bar: 'C9A227'}, 'Amélioration': {c: '2E7D4F', bg: 'E3F1E7', bar: '2E7D4F'}};
const rc = k => RC[k] || {c: '333333', bg: 'EEF2F6', bar: '888888'};
const firstSentence = t => { const s = String(t || '').trim().replace(/\s+/g, ' '); const m = s.match(/^.{25,}?[.!?](?=\s|$)/); return m ? m[0] : s; };
const lcFirst = s => s ? s.charAt(0).toLowerCase() + s.slice(1) : '';
function buildReport(d) {
  const m = d.meta, s = stats(d), M = [], inc = k => d.redac.inc[k] !== false, txt = k => paras(d.redac[k]).forEach(p => M.push({t: 'p', x: p}));
  const typeL = TYPES[m.type].l + (m.type === 'th' && m.theme ? ' : ' + m.theme : '');
  M.title = 'Rapport d\'audit ' + (m.type === 'th' ? 'thématique' : m.type === 'dd' ? 'social (due diligence)' : 'social et paie');
  M.mission = m.type === 'th' ? 'Audit thématique' : m.type === 'dd' ? 'Due diligence sociale' : 'Audit social et paie';
  const per = m.d1 ? 'Période du ' + fD(m.d1) + ' au ' + fD(m.d2) : '';
  M.sub = [[m.code, m.libelle].filter(Boolean).join(' · ') || 'Client', per].filter(Boolean).join(' · ');
  M.cabinet = m.cabinet; M.code = m.code || '';
  M.visa = d.visa.date ? 'Visé par ' + (d.visa.nom || m.associe || 'l\'associé') + ' le ' + fD(d.visa.date) : '';
  M.date = fD(d.visa.date || today());
  M.footer = [M.code, M.mission, (M.visa ? 'Rapport du ' : 'Projet de rapport du ') + M.date, 'Confidentiel'].filter(Boolean).join(' · ');
  M.stamp = M.visa ? 'Rapport visé' : 'PROJET · document de travail';
  M.conf = 'Document confidentiel. Salariés désignés par leurs initiales.' + (M.visa ? '' : ' Ne pas diffuser en l\'état.');
  M.brand = [m.cabinet, M.mission].filter(Boolean).join(' · ');
  M.info = [['Client', [m.code, m.libelle].filter(Boolean).join(' : ') || '—'], ['Mission', typeL], ['Période', m.d1 ? 'Du ' + fD(m.d1) + ' au ' + fD(m.d2) : '—'], ['Destinataire', m.dest || '—'],
    ['Périmètre', plural(d.entites.length || 1, 'société') + (effectif(d) ? ', effectif de référence ' + effectif(d) : '')],
    ['Statut', M.visa || 'Projet établi à partir des pièces reçues au ' + fD(today()) + '. Les montants sont des estimations d\'exposition.'],
    ['Confidentialité', 'Salariés désignés par leurs initiales ; sociétés désignées par un code.']];
  let n = 0; const H = (l, brk) => M.push({t: 'h2', x: (++n) + '. ' + l, brk: !!brk});
  const sorted = d.constats.map((c, i) => ({c, i, k: calc(d, c)}));
  const critIdx = c => { const i = CRIT.findIndex(k => k[0] === c); return i < 0 ? 9 : i; };
  if (inc('synth')) {
    H('Synthèse', true); txt('synth');
    if (!(d.redac.synth || '').trim()) M.push({t: 'p', x: d.constats.length ? 'L\'audit relève ' + plural(d.constats.length, 'constat') + ', pour une exposition chiffrée d\'environ ' + eur(s.tot) + ', charges patronales incluses.' : 'Aucun constat n\'est relevé à ce stade.'});
    const cs = (s.byCrit.Critique?.n || 0) + (s.byCrit.Significatif?.n || 0);
    M.push({t: 'kpi', items: [['Constats', String(d.constats.length)], ['Critiques et significatifs', String(cs)], ['Exposition chiffrée', eur(s.tot)], ['Contrôles réalisés', s.cDone + ' / ' + s.cNeed]]});
    const pr = sorted.filter(x => ['Critique', 'Significatif'].includes(x.c.crit)).sort((a, b) => critIdx(a.c.crit) - critIdx(b.c.crit) || b.k.total - a.k.total).slice(0, 5);
    if (pr.length) { M.push({t: 'h3', x: pr.length > 1 ? 'Les ' + ['', '', 'deux', 'trois', 'quatre', 'cinq'][pr.length] + ' priorités' : 'La priorité'}); pr.forEach(x => M.push({t: 'li', b: (x.c.titre || 'Constat') + '.', x: firstSentence(x.c.constat) + (x.k.total ? ' Exposition estimée : ' + eur(x.k.total) + '.' : '')})); }
  }
  if (inc('contexte')) { H('Contexte et objectifs'); txt('contexte'); }
  if (inc('perim') || inc('sources') || inc('methode') || inc('limites')) {
    H('Périmètre, sources et méthode', true);
    if (inc('perim')) { M.push({t: 'h3', x: 'Sociétés'}); txt('perim'); if (d.entites.length) M.push({t: 'table', head: ['Code', 'SIREN', 'IDCC', 'Effectif', 'Code APE', 'Données remises'], num: [3], w: [1, 1.5, .8, .9, 1, 3.2], rows: d.entites.map(e => [e.code, e.siren, e.idcc, e.eff, e.ape, e.rem])}); }
    if (inc('sources')) {
      M.push({t: 'h3', x: 'Sources'}); txt('sources');
      const got = s.P.filter(p => ['ok', 'part', 'dsn'].includes(pS(d, p.id).st));
      if (got.length) M.push({t: 'ul', items: got.map(p => p.lib + (pS(d, p.id).st === 'part' ? ' (partielle)' : '') + (pS(d, p.id).ent ? ' : ' + pS(d, p.id).ent : '') + '.')});
    }
    if (inc('methode')) { M.push({t: 'h3', x: 'Méthode'}); txt('methode'); }
    if (inc('limites')) {
      M.push({t: 'h3', x: 'Limites'}); txt('limites');
      if (s.asm.length) { M.push({t: 'p', x: plural(s.asm.length, 'pièce manquante ou partielle a été jugée', 'pièces manquantes ou partielles ont été jugées') + ' non bloquante' + (s.asm.length > 1 ? 's' : '') + ' pour la suite des travaux :'}); s.asm.forEach(p => { const x = pS(d, p.id); M.push({t: 'li', b: p.lib + ' (' + pst(x.st)[1].toLowerCase() + ').', x: x.asm.m ? x.asm.m.replace(/\.?$/, '.') : ''}); }); }
    }
  }
  if (inc('carto')) {
    H('Cartographie des risques', true); txt('carto');
    if (d.constats.length) {
      M.push({t: 'table', head: ['Criticité', 'Constats', 'Exposition chiffrée', 'Échéance recommandée'], num: [1, 2], crit: 0, total: true, w: [1.3, .9, 1.4, 2.6], rows: CRIT.map(k => [k[0], String(s.byCrit[k[0]].n), eur(s.byCrit[k[0]].t), k[1]]).concat([['Total', String(d.constats.length), eur(s.tot), '']])});
      const used = RISQUES.map(r => r[0]).filter(r => d.constats.some(c => c.risque === r));
      M.push({t: 'h3', x: 'Nombre de constats par nature et criticité'});
      M.push({t: 'table', head: ['Nature du risque'].concat(CRIT.map(k => k[0]), ['Exposition']), num: [5], heat: true, w: [2.2, 1, 1, 1, 1, 1.2], rows: used.map(r => [r].concat(CRIT.map(k => { const x = d.constats.filter(c => c.risque === r && c.crit === k[0]).length; return x ? String(x) : ''; }), [eur(sorted.filter(x => x.c.risque === r).reduce((a, x) => a + x.k.total, 0))]))});
      M.push({t: 'h3', x: 'Liste des constats'});
      M.push({t: 'table', head: ['N°', 'Constat', 'Sociétés', 'Criticité', 'Exposition'], num: [4], crit: 3, w: [.45, 3.4, 1.3, 1.1, 1.1], rows: sorted.map(x => [String(x.i + 1), x.c.titre || 'Constat', x.c.ent, x.c.crit, x.k.total ? eur(x.k.total) : 'Non chiffré'])});
    } else M.push({t: 'p', x: 'Aucun constat à ce stade.'});
  }
  if (inc('detail') && d.constats.length) {
    H('Constats détaillés', true); txt('detail');
    sorted.forEach(x => {
      const c = x.c, ctl = allC(d).find(y => y.id === c.ctl), crit = CRIT.find(y => y[0] === c.crit), rows = [];
      rows.push(['Référence', [ctl ? ctl.id : '', c.risque, c.ent].filter(Boolean).join(' · ') || '—']);
      if (c.constat || c.sal) rows.push(['Constat', [c.constat, c.sal ? 'Salariés concernés : ' + c.sal + '.' : ''].filter(Boolean).join(' ')]);
      if (c.fond) rows.push(['Fondement', c.fond]);
      if (x.k.total) rows.push(['Chiffrage', (x.k.brut ? eur(num(c.ecart)) + ' par mois × ' + x.k.moisR + ' mois' + (x.k.presc && num(c.mois) > x.k.presc ? ' (prescription ' + x.k.presc + ' mois)' : '') + ' = ' + eur(x.k.brut) + ' brut, soit ' + eur(x.k.charge) + ' charges incluses' : '') + (x.k.forfait ? (x.k.brut ? ' ; ' : '') + 'estimation forfaitaire ' + eur(x.k.forfait) : '') + '. Exposition retenue : ' + eur(x.k.total) + '.']);
      else rows.push(['Chiffrage', 'Non chiffré.']);
      if (c.reco) rows.push(['Recommandation', c.reco]);
      if (c.conf) rows.push(['À confirmer', c.conf]);
      rows.push(['Plan d\'action', [c.resp, c.ech || (crit ? crit[1] : ''), c.suivi].filter(Boolean).join(' · ')]);
      M.push({t: 'constat', n: x.i + 1, titre: c.titre || 'Constat', crit: c.crit, total: x.k.total, rows});
    });
  }
  if (inc('conformes')) {
    H('Points conformes', true); txt('conformes');
    const ok = s.C.filter(c => cS(d, c.id).r === 'c');
    ok.forEach(c => M.push({t: 'li', b: c.theme + '.', x: c.ctl + (cS(d, c.id).com ? ' : ' + lcFirst(cS(d, c.id).com) : '') + '.'}));
    if (!ok.length) M.push({t: 'p', x: 'Aucun contrôle n\'est encore classé conforme.'});
  }
  if (inc('manquantes')) {
    H('Pièces manquantes et points à confirmer'); txt('manquantes');
    const miss = s.P.filter(p => ['', 'dem', 'part', 'abs'].includes(pS(d, p.id).st || ''));
    if (miss.length) { M.push({t: 'h3', x: 'Pièces à obtenir'}); M.push({t: 'table', head: ['Pièce', 'Statut', 'Société', 'Commentaire'], w: [3.4, 1.1, 1, 2.2], rows: miss.map(p => [p.lib, pst(pS(d, p.id).st)[1] + (pAsm(d, p.id) ? ' (assumée)' : ''), pS(d, p.id).ent || '', [pS(d, p.id).com, pAsm(d, p.id) && pS(d, p.id).asm.m ? 'Non bloquante : ' + pS(d, p.id).asm.m : ''].filter(Boolean).join(' · ')])}); M.push({t: 'small', x: s.pGot + ' pièces exploitées sur ' + s.pNeed + ' attendues.'}); }
    const tbc = s.C.filter(c => cS(d, c.id).r === 's' && !d.constats.some(k => k.ctl === c.id)).map(c => c.ctl + (cS(d, c.id).com ? ' : ' + lcFirst(cS(d, c.id).com) : '') + ' (' + c.id + ').');
    sorted.filter(x => x.c.conf).forEach(x => tbc.push(x.c.conf.replace(/\.?$/, '') + ' (constat ' + (x.i + 1) + ').'));
    if (tbc.length) { M.push({t: 'h3', x: 'Points à confirmer avec le client'}); M.push({t: 'ul', items: tbc}); }
    const nt = s.C.filter(c => (cS(d, c.id).r || 'nt') === 'nt' && !cTreated(d, c)).length;
    if (nt) M.push({t: 'p', x: plural(nt, 'contrôle applicable reste', 'contrôles applicables restent') + ' à réaliser.'});
  }
  if (inc('plan') && d.constats.length) {
    H('Plan d\'action', true); txt('plan');
    M.push({t: 'table', head: ['Échéance', 'Action', 'Constat', 'Responsable'], w: [1.3, 4, .8, 1.3], crit: -1, rows: sorted.slice().sort((a, b) => critIdx(a.c.crit) - critIdx(b.c.crit) || a.i - b.i).map(x => { const k = CRIT.find(y => y[0] === x.c.crit); return [x.c.ech || (k ? k[1] : ''), x.c.reco || x.c.titre, String(x.i + 1), x.c.resp || ''] })});
  }
  if (inc('conclusion') && (d.redac.conclusion || '').trim()) { H('Conclusion'); txt('conclusion'); }
  M.push({t: 'h2', x: 'Annexe. Hypothèses de chiffrage', brk: d.constats.length > 0});
  const hyp = ['Charges patronales : ' + Math.round(num(m.taux) * 100) + ' % du brut, hypothèse moyenne à ajuster selon la réduction générale et le taux AT.'];
  [...new Set(d.constats.map(c => c.risque))].forEach(r => { const R = RISQUES.find(x => x[0] === r); if (R) hyp.push(r + ' : ' + (R[1] ? 'prescription de ' + R[1] + ' mois' : 'pas de prescription retenue') + ' (' + R[2] + ').'); });
  hyp.push('Les montants sont des estimations d\'exposition, hors majorations de retard et pénalités ; ce ne sont pas des calculs de rappel définitifs.', 'Les risques non chiffrés ne sont pas compris dans le total.', 'Les sources citées sont des points d\'entrée, à vérifier dans leur version en vigueur.');
  M.push({t: 'ul', items: hyp});
  M.toc = M.filter(b => b.t === 'h2').map(b => b.x);
  return M;
}
function proposal(d, k) {
  const m = d.meta, s = stats(d), nE = d.entites.length, typeL = TYPES[m.type].l.toLowerCase();
  const per = m.d1 ? ' sur la période du ' + fD(m.d1) + ' au ' + fD(m.d2) : '';
  const obj = {complet: 'identifier les risques sociaux et de paie, les chiffrer et proposer un plan d\'action priorisé', cac: 'apporter au commissaire aux comptes les éléments utiles à l\'audit des comptes : provisions sociales, engagements de retraite, rapprochement des charges de personnel avec les DSN', dd: 'identifier les passifs sociaux susceptibles d\'affecter la valorisation ou d\'être couverts par la garantie de passif', th: 'vérifier la conformité des pratiques sur le thème ' + (m.theme || 'retenu')}[m.type];
  const crit = CRIT.map(c => s.byCrit[c[0]].n ? plural(s.byCrit[c[0]].n, c[0].toLowerCase()) : '').filter(Boolean).join(', ');
  switch (k) {
    case 'synth': return `L'audit porte sur ${nE ? plural(nE, 'société') : 'la société'}${effectif(d) ? ' (effectif de référence ' + effectif(d) + ' salariés)' : ''}${per}. Il repose sur ${s.pGot} pièces reçues sur ${s.pNeed} attendues et sur ${s.cDone} contrôles réalisés.\n\n` + (d.constats.length ? `Nous relevons ${plural(d.constats.length, 'constat')}${crit ? ' (' + crit + ')' : ''}, pour une exposition estimée à ${eur(s.tot)}, charges patronales incluses. Les priorités sont reprises ci-dessous.` : 'Aucun constat n\'est relevé à ce stade.');
    case 'contexte': return `À la demande du destinataire (${m.dest.toLowerCase()}), nous avons réalisé un ${typeL}${m.code ? ' du client ' + m.code : ''}${per}.\n\nL'objectif est d'${obj}.`;
    case 'perim': return nE ? `Le périmètre couvre ${plural(nE, 'société')}${[...new Set(d.entites.map(e => e.idcc).filter(Boolean))].length ? ', relevant ' + ([...new Set(d.entites.map(e => e.idcc).filter(Boolean))].length > 1 ? 'des IDCC ' : 'de l\'IDCC ') + [...new Set(d.entites.map(e => e.idcc).filter(Boolean))].join(', ') : ''}.` : 'Le périmètre couvre une société.';
    case 'sources': return `Les travaux reposent sur les pièces remises par le client au ${fD(today())} : ${s.pGot} pièces exploitées sur ${s.pNeed} attendues${s.pc.part ? ', dont ' + plural(s.pc.part, 'pièce partielle', 'pièces partielles') : ''}.`;
    case 'methode': return 'Les contrôles suivent le référentiel du kit d\'audit social du cabinet (version 2), qui associe à chaque contrôle sa règle, sa source et les pièces requises. Les tests possibles à partir des DSN mensuelles ont porté sur 100 % des salariés : cumul des heures supplémentaires, contrats à durée déterminée, temps partiel, salariés présents dans plusieurs sociétés, taux de cotisations par société et qualité des déclarations.\n\nLes contrôles documentaires ont été menés par sondage sur un échantillon de dossiers (10 % de l\'effectif par société, 5 au moins, 15 au plus), et sur 100 % des salariés protégés, cadres dirigeants et forfaits jours. Le chiffrage multiplie l\'écart mensuel par le nombre de mois concernés, dans la limite de la prescription applicable, puis applique un taux de charges patronales de ' + Math.round(num(m.taux) * 100) + ' %.';
    case 'limites': return 'Nos travaux reposent sur les pièces communiquées, sans vérification de leur exhaustivité. Les sources citées sont des points d\'entrée, à vérifier dans leur version en vigueur. Les montants sont des estimations d\'exposition et non des calculs de rappel définitifs.' + (s.relance.length + s.P.filter(p => pS(d, p.id).st === 'abs' && !pAsm(d, p.id)).length ? '\n\n' + (s.relance.length + s.P.filter(p => pS(d, p.id).st === 'abs' && !pAsm(d, p.id)).length > 1 ? (s.relance.length + s.P.filter(p => pS(d, p.id).st === 'abs' && !pAsm(d, p.id)).length) + ' pièces attendues n\'ont pas été reçues' : 'Une pièce attendue n\'a pas été reçue') + ' : les contrôles correspondants restent à compléter (partie « Pièces manquantes et points à confirmer »).' : '');
    case 'carto': return 'Le tableau ci-dessous classe les constats par criticité et donne pour chacun l\'exposition estimée.';
    case 'detail': return '';
    case 'conformes': return 'Les contrôles suivants n\'appellent pas d\'observation.';
    case 'manquantes': return 'Les éléments ci-dessous restent à obtenir ou à confirmer avant l\'émission du rapport définitif.';
    case 'plan': return 'Le plan d\'action reprend les recommandations par ordre de priorité. Les échéances sont indicatives, à arrêter avec la direction.';
    case 'conclusion': return 'Nous restons à votre disposition pour présenter ces constats et vous accompagner dans la mise en œuvre du plan d\'action.';
  }
  return '';
}

/* ================== Rendus du rapport ================== */
function toHTML(M) {
  const cell = (b, r, x, i) => {
    const cls = (b.num || []).includes(i) ? 'n' : '';
    if (b.crit === i && RC[x]) return `<td class="${cls}" style="white-space:nowrap;overflow-wrap:normal"><b style="color:#${rc(x).c}">${esc(x)}</b></td>`;
    if (b.heat && i >= 1 && i <= 4 && x) return `<td class="${cls}" style="background:#${rc(CRIT[i - 1][0]).bg}">${esc(x)}</td>`;
    return `<td class="${cls}">${esc(x)}</td>`;
  };
  let h = `<div class="rp-cov"><div class="rp-band">${M.brand ? `<div class="rp-brand">${esc(M.brand)}</div>` : ''}<div class="rp-t">${esc(M.title)}</div><div class="rp-s">${esc(M.sub)}</div><span class="rp-stamp ${M.visa ? 'ok' : ''}">${esc(M.visa || M.stamp)}</span></div>
    <table class="rp-info">${M.info.map(r => `<tr><th>${esc(r[0])}</th><td>${esc(r[1])}</td></tr>`).join('')}</table>
    <div class="rp-toc"><b>Sommaire</b><ul>${M.toc.map(x => `<li>${esc(x)}</li>`).join('')}</ul></div></div>`;
  let ul = null;
  for (const b of M) {
    if (b.t !== 'li' && ul) { h += '<ul>' + ul + '</ul>'; ul = null; }
    if (b.t === 'h2') h += `<h2 class="${b.brk ? 'brk' : ''}">${esc(b.x)}</h2>`;
    else if (b.t === 'h3') h += `<h3>${esc(b.x)}</h3>`;
    else if (b.t === 'p') h += `<p>${esc(b.x).replace(/\n/g, '<br>')}</p>`;
    else if (b.t === 'small') h += `<p class="rp-small">${esc(b.x)}</p>`;
    else if (b.t === 'li') ul = (ul || '') + `<li>${b.b ? `<b>${esc(b.b)}</b> ` : ''}${esc(b.x)}</li>`;
    else if (b.t === 'ul') h += '<ul>' + b.items.map(x => `<li>${esc(x)}</li>`).join('') + '</ul>';
    else if (b.t === 'kpi') h += '<div class="rp-kpi">' + b.items.map(k => `<div><span>${esc(k[0])}</span><b>${esc(k[1])}</b></div>`).join('') + '</div>';
    else if (b.t === 'table') h += '<table class="rp-tb"><tr>' + b.head.map((x, i) => `<th class="${(b.num || []).includes(i) ? 'n' : ''}">${esc(x)}</th>`).join('') + '</tr>' + b.rows.map((r, ri) => `<tr class="${b.total && ri === b.rows.length - 1 ? 'tot' : ''}">` + r.map((x, i) => cell(b, r, x || '', i)).join('') + '</tr>').join('') + '</table>';
    else if (b.t === 'constat') { const k = rc(b.crit); h += `<div class="rp-cst" style="border-color:#${k.bar}"><div class="rp-ch" style="background:#${k.bg}"><span>${b.n}. ${esc(b.titre)}</span><em style="color:#${k.c}">${esc(b.crit)}</em></div><table>${b.rows.map(r => `<tr><th>${esc(r[0])}</th><td>${esc(r[1])}</td></tr>`).join('')}</table></div>`; }
  }
  if (ul) h += '<ul>' + ul + '</ul>';
  return h;
}
function toTXT(M) {
  const L = [];
  if (M.brand) L.push(M.brand);
  L.push(M.title.toUpperCase(), M.sub, M.visa || 'PROJET · DOCUMENT DE TRAVAIL', '');
  M.info.forEach(r => L.push(r[0] + ' : ' + r[1]));
  L.push('', 'SOMMAIRE'); M.toc.forEach(x => L.push('  ' + x));
  for (const b of M) {
    if (b.t === 'h2') L.push('', '', b.x.toUpperCase(), '='.repeat(Math.min(b.x.length, 70)));
    else if (b.t === 'h3') L.push('', b.x, '-'.repeat(Math.min(b.x.length, 70)));
    else if (b.t === 'p' || b.t === 'small') L.push(b.x, '');
    else if (b.t === 'li') L.push('  • ' + (b.b ? b.b + ' ' : '') + b.x);
    else if (b.t === 'ul') { b.items.forEach(x => L.push('  • ' + x)); L.push(''); }
    else if (b.t === 'kpi') { L.push(b.items.map(k => k[0] + ' : ' + k[1]).join('   |   '), ''); }
    else if (b.t === 'table') { L.push(b.head.join(' | ')); b.rows.forEach(r => L.push(r.map(x => x || '').join(' | '))); L.push(''); }
    else if (b.t === 'constat') { L.push('', b.n + '. ' + b.titre + ' [' + b.crit + ']'); b.rows.forEach(r => L.push('   ' + r[0] + ' : ' + r[1])); }
  }
  L.push('', '', M.footer);
  return L.join('\r\n');
}
function xmlEsc(s) { return String(s ?? '').replace(/[&<>"]/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;'}[c])).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, ''); }
async function toDOCX(M) {
  const R = (t, o = {}) => `<w:r><w:rPr>${o.b ? '<w:b/>' : ''}${o.c ? `<w:color w:val="${o.c}"/>` : ''}${o.sz ? `<w:sz w:val="${o.sz}"/><w:szCs w:val="${o.sz}"/>` : ''}${o.shd ? `<w:shd w:val="clear" w:color="auto" w:fill="${o.shd}"/>` : ''}</w:rPr>${String(t).split('\n').map((x, i) => (i ? '<w:br/>' : '') + `<w:t xml:space="preserve">${xmlEsc(x)}</w:t>`).join('')}</w:r>`;
  const P = (runs, o = {}) => `<w:p><w:pPr>${o.style ? `<w:pStyle w:val="${o.style}"/>` : ''}${o.brk ? '<w:pageBreakBefore/>' : ''}${o.keep ? '<w:keepNext/>' : ''}${o.num ? '<w:numPr><w:ilvl w:val="0"/><w:numId w:val="1"/></w:numPr>' : ''}<w:spacing w:before="${o.before ?? (o.style ? 0 : 0)}" w:after="${o.after ?? (o.num ? 50 : 110)}"/>${o.tabs ? `<w:tabs><w:tab w:val="right" w:pos="${o.tabs}"/></w:tabs>` : ''}${o.jc ? `<w:jc w:val="${o.jc}"/>` : ''}</w:pPr>${Array.isArray(runs) ? runs.join('') : String(runs).startsWith('<w:r>') ? runs : R(runs, o)}</w:p>`;
  const TC = (inner, o = {}) => `<w:tc><w:tcPr>${o.w ? `<w:tcW w:w="${o.w}" w:type="dxa"/>` : ''}${o.span ? `<w:gridSpan w:val="${o.span}"/>` : ''}${o.lb ? `<w:tcBorders><w:left w:val="single" w:sz="36" w:space="0" w:color="${o.lb}"/></w:tcBorders>` : ''}${o.fill ? `<w:shd w:val="clear" w:color="auto" w:fill="${o.fill}"/>` : ''}${o.mar ? `<w:tcMar><w:top w:w="${o.mar}" w:type="dxa"/><w:left w:w="${o.mar}" w:type="dxa"/><w:bottom w:w="${o.mar}" w:type="dxa"/><w:right w:w="${o.mar}" w:type="dxa"/></w:tcMar>` : ''}<w:vAlign w:val="${o.va || 'top'}"/></w:tcPr>${inner}</w:tc>`;
  const CP = (runs, o = {}) => `<w:p><w:pPr><w:spacing w:before="${o.before ?? 50}" w:after="${o.after ?? 50}" w:line="252" w:lineRule="auto"/>${o.r ? '<w:jc w:val="right"/>' : ''}${o.tabs ? `<w:tabs><w:tab w:val="right" w:pos="${o.tabs}"/></w:tabs>` : ''}</w:pPr>${Array.isArray(runs) ? runs.join('') : String(runs).startsWith('<w:r>') ? runs : R(runs, {sz: o.sz || 17, b: o.b, c: o.c})}</w:p>`;
  const TBL = (widths, rows, style = 'Lignes') => `<w:tbl><w:tblPr><w:tblStyle w:val="${style}"/><w:tblW w:w="${widths.reduce((a, b) => a + b, 0)}" w:type="dxa"/><w:tblLayout w:type="fixed"/></w:tblPr><w:tblGrid>${widths.map(w => `<w:gridCol w:w="${w}"/>`).join('')}</w:tblGrid>${rows}</w:tbl>`;
  const TW = 9500, ws = (w, n) => { const r = w || Array(n).fill(1), t = r.reduce((a, b) => a + b, 0); return r.map(x => Math.round(x / t * TW)); };
  const gap = '<w:p><w:pPr><w:spacing w:before="0" w:after="60"/></w:pPr></w:p>';
  let body = '';
  // Page de garde
  body += TBL([TW + 1300], `<w:tr><w:trPr><w:trHeight w:val="4300" w:hRule="atLeast"/></w:trPr>${TC(
    (M.brand ? CP(R(M.brand, {c: 'FFFFFF', sz: 18}), {before: 500, after: 260}) : CP('', {before: 500})) + CP(R(M.title, {c: 'FFFFFF', sz: 48, b: 1}), {after: 120}) + CP(R(M.sub, {c: 'DCE6F0', sz: 23}), {after: 340}) +
    CP(R('  ' + (M.visa || M.stamp) + '  ', {c: 'FFFFFF', sz: 18, b: 1, shd: M.visa ? '2E7D4F' : 'C0392B'}), {after: 300}), {fill: NAVY, mar: 640, va: 'center'})}</w:tr>`, 'Aucune');
  body += P('', {after: 360});
  body += TBL(ws([1.3, 5]), M.info.map(r => `<w:tr>${TC(CP(r[0], {c: '555555'}))}${TC(CP(r[1]))}</w:tr>`).join(''));
  body += P(R('Sommaire', {b: 1, sz: 21}), {before: 360, after: 80});
  body += M.toc.map(x => P([R(x, {sz: 19})], {num: 1})).join('');
  body += P(R(M.conf, {sz: 15, c: '777777'}), {before: 600});
  let first = true;
  for (const b of M) {
    if (b.t === 'h2') { body += P(b.x, {style: 'Heading1', brk: b.brk || first}); first = false; }
    else if (b.t === 'h3') body += P(b.x, {style: 'Heading2'});
    else if (b.t === 'p') body += P(b.x);
    else if (b.t === 'small') body += P(R(b.x, {sz: 15, c: '777777'}));
    else if (b.t === 'li') body += P([b.b ? R(b.b + ' ', {b: 1}) : '', R(b.x)], {num: 1});
    else if (b.t === 'ul') body += b.items.map(x => P([R(x)], {num: 1})).join('');
    else if (b.t === 'kpi') body += TBL(ws(null, b.items.length), `<w:tr>${b.items.map(k => TC(CP(R(k[0], {sz: 15, b: 1, c: '5A6B7B'}), {before: 90, after: 40}) + CP(R(k[1], {sz: 30, b: 1, c: '1A1A1A'}), {after: 90}), {fill: 'EEF2F6'})).join('')}</w:tr>`, 'Kpi') + gap;
    else if (b.t === 'table') {
      const W = ws(b.w, b.head.length), nm = i => (b.num || []).includes(i);
      body += TBL(W, `<w:tr><w:trPr><w:tblHeader/></w:trPr>${b.head.map((x, i) => TC(CP(x, {b: 1, sz: 15, r: nm(i)}), {fill: 'EEF2F6', w: W[i]})).join('')}</w:tr>` +
        b.rows.map((r, ri) => { const tot = b.total && ri === b.rows.length - 1; return `<w:tr><w:trPr><w:cantSplit/></w:trPr>${r.map((x, i) => {
          x = x || ''; const isC = b.crit === i && RC[x];
          return TC(CP([R(x, {sz: 16, b: tot || isC, c: isC ? rc(x).c : null})], {r: nm(i)}), {w: W[i], fill: b.heat && i >= 1 && i <= 4 && x ? rc(CRIT[i - 1][0]).bg : null});
        }).join('')}</w:tr>`; }).join('')) + gap;
    }
    else if (b.t === 'constat') {
      const k = rc(b.crit), W = ws([1.25, 5]);
      body += TBL(W, `<w:tr><w:trPr><w:cantSplit/></w:trPr>${TC(CP([R(b.n + '. ' + b.titre, {b: 1, sz: 18}), `<w:r><w:tab/></w:r>`, R(b.crit, {b: 1, sz: 16, c: k.c})], {before: 70, after: 70, tabs: TW - 150}), {span: 2, fill: k.bg, lb: k.bar})}</w:tr>` +
        b.rows.map(r => `<w:tr><w:trPr><w:cantSplit/></w:trPr>${TC(CP(r[0], {b: 1, sz: 15, c: '5A6B7B'}), {w: W[0]})}${TC(CP(r[1], {sz: 16}), {w: W[1]})}</w:tr>`).join('')) + gap;
    }
  }
  const W = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"';
  const fr = t => `<w:r><w:rPr><w:sz w:val="14"/><w:color w:val="888888"/></w:rPr>${t}</w:r>`;
  const footer = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:ftr ${W}><w:p><w:pPr><w:pBdr><w:top w:val="single" w:sz="4" w:space="4" w:color="D0D5DA"/></w:pBdr><w:tabs><w:tab w:val="right" w:pos="${TW}"/></w:tabs></w:pPr>${fr(`<w:t xml:space="preserve">${xmlEsc(M.footer)}</w:t>`)}${fr('<w:tab/>')}${fr('<w:t xml:space="preserve">Page </w:t>')}${fr('<w:fldChar w:fldCharType="begin"/>')}${fr('<w:instrText xml:space="preserve"> PAGE </w:instrText>')}${fr('<w:fldChar w:fldCharType="separate"/>')}${fr('<w:t>2</w:t>')}${fr('<w:fldChar w:fldCharType="end"/>')}</w:p></w:ftr>`;
  const footer0 = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:ftr ${W}><w:p/></w:ftr>`;
  const hdr = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:hdr ${W}><w:p><w:pPr><w:jc w:val="right"/></w:pPr>${M.visa ? '' : `<w:r><w:rPr><w:b/><w:sz w:val="14"/><w:color w:val="C0392B"/></w:rPr><w:t>PROJET</w:t></w:r>`}</w:p></w:hdr>`;
  const doc = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document ${W}><w:body>${body}<w:sectPr><w:headerReference w:type="default" r:id="rIdH"/><w:footerReference w:type="default" r:id="rIdF"/><w:footerReference w:type="first" r:id="rIdF0"/><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1100" w:right="1200" w:bottom="1200" w:left="1200" w:header="560" w:footer="560" w:gutter="0"/><w:titlePg/></w:sectPr></w:body></w:document>`;
  const lines = c => `<w:tblBorders><w:top w:val="single" w:sz="4" w:color="${c}"/><w:bottom w:val="single" w:sz="4" w:color="${c}"/><w:insideH w:val="single" w:sz="4" w:color="${c}"/><w:left w:val="nil"/><w:right w:val="nil"/><w:insideV w:val="nil"/></w:tblBorders>`;
  const styles = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:styles ${W}><w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="Arial" w:hAnsi="Arial" w:cs="Arial" w:eastAsia="Arial"/><w:sz w:val="19"/><w:szCs w:val="19"/><w:color w:val="1A1A1A"/><w:lang w:val="fr-FR"/></w:rPr></w:rPrDefault><w:pPrDefault><w:pPr><w:spacing w:after="110" w:line="264" w:lineRule="auto"/></w:pPr></w:pPrDefault></w:docDefaults>
<w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/></w:style>
<w:style w:type="paragraph" w:styleId="Heading1"><w:name w:val="heading 1"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:pPr><w:keepNext/><w:spacing w:before="200" w:after="140"/><w:outlineLvl w:val="0"/></w:pPr><w:rPr><w:b/><w:color w:val="${NAVY}"/><w:sz w:val="31"/></w:rPr></w:style>
<w:style w:type="paragraph" w:styleId="Heading2"><w:name w:val="heading 2"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:pPr><w:keepNext/><w:spacing w:before="220" w:after="90"/><w:outlineLvl w:val="1"/></w:pPr><w:rPr><w:b/><w:sz w:val="22"/></w:rPr></w:style>
<w:style w:type="table" w:styleId="Lignes"><w:name w:val="Lignes"/><w:tblPr>${lines('D5DBE1')}<w:tblCellMar><w:left w:w="90" w:type="dxa"/><w:right w:w="90" w:type="dxa"/></w:tblCellMar></w:tblPr></w:style>
<w:style w:type="table" w:styleId="Kpi"><w:name w:val="Kpi"/><w:tblPr><w:tblBorders><w:top w:val="single" w:sz="12" w:color="${NAVY}"/><w:left w:val="nil"/><w:bottom w:val="nil"/><w:right w:val="nil"/><w:insideH w:val="nil"/><w:insideV w:val="nil"/></w:tblBorders><w:tblCellMar><w:left w:w="120" w:type="dxa"/><w:right w:w="120" w:type="dxa"/></w:tblCellMar></w:tblPr></w:style>
<w:style w:type="table" w:styleId="Aucune"><w:name w:val="Aucune"/><w:tblPr><w:tblInd w:w="-1200" w:type="dxa"/><w:tblBorders><w:top w:val="nil"/><w:left w:val="nil"/><w:bottom w:val="nil"/><w:right w:val="nil"/><w:insideH w:val="nil"/><w:insideV w:val="nil"/></w:tblBorders></w:tblPr></w:style></w:styles>`;
  const numbering = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:numbering ${W}><w:abstractNum w:abstractNumId="0"><w:lvl w:ilvl="0"><w:start w:val="1"/><w:numFmt w:val="bullet"/><w:lvlText w:val="•"/><w:lvlJc w:val="left"/><w:pPr><w:ind w:left="360" w:hanging="220"/></w:pPr></w:lvl></w:abstractNum><w:num w:numId="1"><w:abstractNumId w:val="0"/></w:num></w:numbering>`;
  const z = new JSZip(), CT = 'application/vnd.openxmlformats-officedocument.wordprocessingml.';
  z.file('[Content_Types].xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="${CT}document.main+xml"/><Override PartName="/word/styles.xml" ContentType="${CT}styles+xml"/><Override PartName="/word/numbering.xml" ContentType="${CT}numbering+xml"/><Override PartName="/word/footer1.xml" ContentType="${CT}footer+xml"/><Override PartName="/word/footer0.xml" ContentType="${CT}footer+xml"/><Override PartName="/word/header1.xml" ContentType="${CT}header+xml"/></Types>`);
  z.file('_rels/.rels', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>');
  const RT = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships/';
  z.file('word/_rels/document.xml.rels', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rIdS" Type="${RT}styles" Target="styles.xml"/><Relationship Id="rIdN" Type="${RT}numbering" Target="numbering.xml"/><Relationship Id="rIdF" Type="${RT}footer" Target="footer1.xml"/><Relationship Id="rIdF0" Type="${RT}footer" Target="footer0.xml"/><Relationship Id="rIdH" Type="${RT}header" Target="header1.xml"/></Relationships>`);
  z.file('word/document.xml', doc); z.file('word/styles.xml', styles); z.file('word/numbering.xml', numbering); z.file('word/footer1.xml', footer); z.file('word/footer0.xml', footer0); z.file('word/header1.xml', hdr);
  return z.generateAsync({type: 'blob', mimeType: CT + 'document'});
}
function toPDF(M) {
  const {jsPDF} = window.jspdf; const doc = new jsPDF({unit: 'mm', format: 'a4'});
  // Les polices standard de jsPDF ne connaissent que le jeu Windows-1252 : un seul caractère hors de ce jeu fait basculer la ligne en UTF-16 (lettres espacées). On normalise.
  const W1252 = '€‚ƒ„…†‡ˆ‰Š‹ŒŽ‘’“”•–—˜™š›œžŸ';
  const MAPC = {'≈': 'env.', '≃': 'env.', '∼': '~', '≤': '<=', '≥': '>=', '≠': '<>', '→': '->', '←': '<-', '⇒': '=>', '↔': '<->', '‑': '-', '‐': '-', '−': '-', '‒': '-', '―': '-', '′': "'", '″': '"', '‹': '<', '›': '>', '‚': ',', '„': '"', '✓': 'v', '✔': 'v', '✗': 'x', '☐': '[ ]', '☑': '[x]', '·': '·', 'ﬁ': 'fi', 'ﬂ': 'fl', ' ': ' ', ' ': ' ', ' ': ' ', ' ': ' ', ' ': ' ', ' ': ' ', ' ': ' ', '​': '', '﻿': '', '­': ''};
  const cl = s => [...String(s ?? '').replace(/[\r\t]/g, ' ')].map(ch => { if (ch in MAPC) return MAPC[ch]; const c = ch.charCodeAt(0); if (c < 32) return ch === '\n' ? ch : ' '; if (c < 256 || W1252.includes(ch)) return ch; const b = ch.normalize('NFD').replace(/[̀-ͯ]/g, ''); return b && b.charCodeAt(0) < 256 ? b : '?'; }).join('');
  const hex = h => [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
  const tc = h => doc.setTextColor(...hex(h)), fc = h => doc.setFillColor(...hex(h)), dc = h => doc.setDrawColor(...hex(h));
  const ML = 18, TW = 174, TOP = 20, BOT = 276; let y = TOP;
  const newPage = () => { doc.addPage(); y = TOP; };
  const need = h => { if (y + h > BOT) { newPage(); return true; } return false; };
  const font = (sz, st = 'normal', col = '1A1A1A') => { doc.setFont('helvetica', st); doc.setFontSize(sz); tc(col); };
  // texte enrichi : segments [{t, b, c}] ; renvoie la hauteur
  const rich = (segs, x, w, sz, lh = 1.45, dry = false) => {
    const words = []; segs.forEach(sg => cl(sg.t).split(/(\s+)/).forEach(t => { if (t) words.push({t, b: sg.b, c: sg.c || '1A1A1A'}); }));
    const lines = [[]]; let cw = 0;
    words.forEach(wd => {
      doc.setFont('helvetica', wd.b ? 'bold' : 'normal'); doc.setFontSize(sz);
      const ww = doc.getTextWidth(wd.t);
      if (/^\s+$/.test(wd.t)) { if (lines[lines.length - 1].length) { lines[lines.length - 1].push({...wd, w: ww}); cw += ww; } return; }
      if (cw + ww > w && lines[lines.length - 1].length) { const L = lines[lines.length - 1]; while (L.length && /^\s+$/.test(L[L.length - 1].t)) L.pop(); lines.push([]); cw = 0; }
      lines[lines.length - 1].push({...wd, w: ww}); cw += ww;
    });
    const h = sz * 0.3528 * lh;
    if (dry) return lines.length * h;
    lines.forEach(L => { need(h); let cx = x; L.forEach(wd => { font(sz, wd.b ? 'bold' : 'normal', wd.c); doc.text(wd.t, cx, y + h * 0.74); cx += wd.w; }); y += h; });
    return lines.length * h;
  };
  const wrap = (t, w, sz, st = 'normal') => { doc.setFont('helvetica', st); doc.setFontSize(sz); return doc.splitTextToSize(cl(t), w); };
  /* ----- page de garde ----- */
  fc(NAVY); doc.rect(0, 0, 210, 96, 'F');
  if (M.brand) { font(9.5, 'normal', 'FFFFFF'); doc.text(cl(M.brand), ML + 2, 27); }
  let ty = 44; wrap(M.title, TW - 6, 23, 'bold').forEach(l => { font(23, 'bold', 'FFFFFF'); doc.text(l, ML + 2, ty); ty += 9.5; });
  ty += 0.5; wrap(M.sub, TW - 6, 11.5).forEach(l => { font(11.5, 'normal', 'DCE6F0'); doc.text(l, ML + 2, ty); ty += 5.5; });
  const st = cl(M.visa || M.stamp); font(9.5, 'bold'); const sw = doc.getTextWidth(st) + 12;
  fc(M.visa ? '2E7D4F' : 'C0392B'); doc.roundedRect(ML + 2, ty + 3, sw, 9, 1.5, 1.5, 'F'); font(9.5, 'bold', 'FFFFFF'); doc.text(st, ML + 8, ty + 9);
  y = 112;
  M.info.forEach(r => { const L = wrap(r[1], TW - 42, 8.5), h = L.length * 4.1 + 3; font(8.5, 'normal', '555555'); doc.text(cl(r[0]), ML + 2, y + 4.6); font(8.5); L.forEach((l, i) => doc.text(l, ML + 40, y + 4.6 + i * 4.1)); dc('D5DBE1'); doc.setLineWidth(0.2); doc.line(ML, y + h, ML + TW, y + h); y += h; });
  y += 9; font(10.5, 'bold'); doc.text('Sommaire', ML + 2, y); y += 3;
  M.toc.forEach(x => { y += 5.4; font(9, 'normal', '333333'); doc.text('•', ML + 3, y); doc.text(cl(x), ML + 7.5, y); });
  font(7.5, 'normal', '777777'); doc.text(cl(M.conf), ML, 286);
  /* ----- blocs ----- */
  const table = b => {
    const n = b.head.length, r0 = b.w || Array(n).fill(1), tot = r0.reduce((a, c) => a + c, 0), W = r0.map(x => x / tot * TW), nm = i => (b.num || []).includes(i);
    const row = (r, hd, isTot) => {
      const sz = hd ? 7.6 : 8.2, cells = r.map((c, i) => wrap(c || '', W[i] - 3, sz, hd || isTot || (b.crit === i && RC[c]) ? 'bold' : 'normal'));
      const lh = sz * 0.3528 * 1.35, h = Math.max(1, ...cells.map(c => c.length)) * lh + 3.4;
      return {cells, h, lh, sz, draw() {
        let x = ML;
        cells.forEach((c, i) => {
          const v = r[i] || '';
          if (hd) { fc('EEF2F6'); doc.rect(x, y, W[i], h, 'F'); }
          else if (b.heat && i >= 1 && i <= 4 && v) { fc(rc(CRIT[i - 1][0]).bg); doc.rect(x, y, W[i], h, 'F'); }
          const col = !hd && b.crit === i && RC[v] ? rc(v).c : hd ? '33475B' : '1A1A1A';
          font(sz, hd || isTot || (b.crit === i && RC[v]) ? 'bold' : 'normal', col);
          c.forEach((l, j) => nm(i) ? doc.text(l, x + W[i] - 1.6, y + 1.7 + lh * (j + 0.78), {align: 'right'}) : doc.text(l, x + 1.6, y + 1.7 + lh * (j + 0.78)));
          x += W[i];
        });
        doc.setLineWidth(hd ? 0.45 : 0.15); dc(hd ? NAVY : 'D5DBE1'); doc.line(ML, y + h, ML + TW, y + h); doc.setLineWidth(0.2);
        y += h;
      }};
    };
    const H = row(b.head, true);
    if (need(H.h + 8)) {} H.draw();
    b.rows.forEach((r, ri) => { const R = row(r, false, b.total && ri === b.rows.length - 1); if (y + R.h > BOT) { newPage(); row(b.head, true).draw(); } R.draw(); });
    y += 4;
  };
  const kpi = b => {
    need(24); const n = b.items.length, w = TW / n;
    fc('EEF2F6'); doc.rect(ML, y, TW, 19, 'F'); dc(NAVY); doc.setLineWidth(0.7); doc.line(ML, y, ML + TW, y); doc.setLineWidth(0.2);
    b.items.forEach((k, i) => { font(7.3, 'bold', '5A6B7B'); doc.text(wrap(k[0], w - 6, 7.3, 'bold')[0], ML + i * w + 3, y + 6); font(15, 'bold', '1A1A1A'); doc.text(cl(k[1]), ML + i * w + 3, y + 15); });
    y += 25;
  };
  const constat = b => {
    const k = rc(b.crit), LW = 30, VW = TW - LW - 4;
    const tl = wrap(b.n + '. ' + b.titre, TW - 42, 9.3, 'bold'), th = tl.length * 4.3 + 3.6;
    const first = b.rows[0] ? wrap(b.rows[0][1], VW, 8.1).length * 3.95 + 3 : 0;
    const all = th + b.rows.reduce((s, r) => s + wrap(r[1], VW, 8.1).length * 3.95 + 3, 0) + 2;
    if (all <= BOT - TOP && y + all > BOT) newPage(); else need(th + first + 6); y += 1.5;
    fc(k.bg); doc.rect(ML, y, TW, th, 'F'); fc(k.bar); doc.rect(ML, y, 1.3, th, 'F');
    font(9.3, 'bold', '1A1A1A'); tl.forEach((l, i) => doc.text(l, ML + 4, y + 4.6 + i * 4.3));
    font(8, 'bold', k.c); doc.text(cl(b.crit), ML + TW - 3, y + 4.6, {align: 'right'});
    y += th;
    b.rows.forEach(r => {
      const L = wrap(r[1], VW, 8.1), h = L.length * 3.95 + 3;
      if (y + Math.min(h, 12) > BOT) newPage();
      font(7.6, 'bold', '5A6B7B'); doc.text(cl(r[0]), ML + 2.5, y + 4.4);
      let yy = y; L.forEach(l => { if (yy + 5.4 > BOT) { newPage(); yy = y; font(7.6, 'bold', '5A6B7B'); doc.text(cl(r[0]) + ' (suite)', ML + 2.5, y + 4.4); } font(8.1); doc.text(l, ML + LW + 2, yy + 4.4); yy += 3.95; });
      y = yy + 3;
      dc('D5DBE1'); doc.setLineWidth(0.15); doc.line(ML, y, ML + TW, y); doc.setLineWidth(0.2);
    });
    y += 5;
  };
  newPage();
  let firstH = true;
  for (const b of M) {
    if (b.t === 'h2') { if (b.brk && !firstH && y > TOP + 5) newPage(); firstH = false; need(28); y += y > TOP + 2 ? 5 : 1; rich([{t: b.x, b: 1, c: NAVY}], ML, TW, 15, 1.25); y += 3; }
    else if (b.t === 'h3') { need(20); y += 3; rich([{t: b.x, b: 1}], ML, TW, 10.5, 1.3); y += 1.5; }
    else if (b.t === 'p') { rich([{t: b.x}], ML, TW, 9); y += 2.2; }
    else if (b.t === 'small') { y -= 2.5; rich([{t: b.x, c: '777777'}], ML, TW, 7.5); y += 3; }
    else if (b.t === 'li' || b.t === 'ul') {
      (b.items ? b.items.map(x => ({x})) : [b]).forEach(it => { need(5); font(9, 'normal', '333333'); doc.text('•', ML + 1.5, y + 3.5); rich(it.b ? [{t: it.b + ' ', b: 1}, {t: it.x}] : [{t: it.x}], ML + 6, TW - 6, 9); y += 1.1; });
      y += 1.5;
    }
    else if (b.t === 'kpi') kpi(b);
    else if (b.t === 'table') table(b);
    else if (b.t === 'constat') constat(b);
  }
  const np = doc.getNumberOfPages();
  for (let i = 2; i <= np; i++) {
    doc.setPage(i);
    if (!M.visa) { doc.saveGraphicsState(); doc.setGState(new doc.GState({opacity: 0.07})); font(92, 'bold', 'C0392B'); doc.text('PROJET', 105, 175, {align: 'center', angle: 35}); doc.restoreGraphicsState(); }
    dc('D5DBE1'); doc.setLineWidth(0.2); doc.line(ML, 284, ML + TW, 284);
    font(7, 'normal', '888888'); doc.text(cl(M.footer), ML, 288); doc.text('Page ' + i, ML + TW, 288, {align: 'right'});
  }
  doc.setProperties({title: cl((M.code ? M.code + ' · ' : '') + M.title), author: cl(M.cabinet || '')});
  return doc.output('blob');
}
async function toPPTX(M) {
  const p = new PptxGenJS(); p.layout = 'LAYOUT_WIDE'; p.title = M.title; if (M.cabinet) p.company = M.cabinet;
  const F = 'Arial', X = 0.55, SW = 13.333, CW = SW - 2 * X;
  p.defineSlideMaster({title: 'BODY', background: {color: 'FFFFFF'}, margin: [0.4, 0.55, 0.5, 0.55], objects: [
    {line: {x: X, y: 7.0, w: CW, h: 0, line: {color: 'D5DBE1', width: 0.75}}},
    {text: {text: M.footer, options: {x: X, y: 7.03, w: 10, h: 0.3, fontFace: F, fontSize: 9, color: '888888', margin: 0}}}].concat(M.visa ? [] : [
    {rect: {x: SW - X - 1.0, y: 0.32, w: 1.0, h: 0.3, fill: {color: 'C0392B'}, rectRadius: 0.04}},
    {text: {text: 'PROJET', options: {x: SW - X - 1.0, y: 0.32, w: 1.0, h: 0.3, fontFace: F, fontSize: 9, bold: true, color: 'FFFFFF', align: 'center', valign: 'middle', margin: 0}}}]),
    slideNumber: {x: SW - X - 0.8, y: 7.03, w: 0.8, h: 0.3, fontFace: F, fontSize: 9, color: '888888', align: 'right'}});
  const slide = t => { const s = p.addSlide({masterName: 'BODY'}); if (t) s.addText(t, {x: X, y: 0.35, w: CW - 1.3, h: 0.6, fontFace: F, fontSize: 24, bold: true, color: NAVY, margin: 0}); return s; };
  /* Estimation de la place occupée par un texte (Arial ≈ 0,52 em par caractère, 0,56 en gras) */
  const LH = sz => sz * 1.2 / 72;
  const nLines = (t, w, sz, bold) => String(t || '').split('\n').reduce((n, q) => n + Math.max(1, Math.ceil(q.length * sz * (bold ? 0.57 : 0.53) / 72 / Math.max(0.3, w - 0.05))), 0);
  const fitSz = (t, w, h, max, min = 9, bold) => { for (let z = max; z > min; z -= 0.5) if (nLines(t, w, z, bold) * LH(z) <= h) return z; return min; };
  const clip = (t, w, h, sz, bold) => { t = String(t || ''); if (nLines(t, w, sz, bold) * LH(sz) <= h) return t; let lo = 0, hi = t.length; while (hi - lo > 5) { const mid = (lo + hi) >> 1; if (nLines(t.slice(0, mid) + '… (suite dans le rapport)', w, sz, bold) * LH(sz) <= h) lo = mid; else hi = mid; } return t.slice(0, lo).replace(/\s+\S*$/, '') + '… (suite dans le rapport)'; };
  // Sections « intitulé + texte » ajustées à la zone : renvoie les objets texte pptxgenjs
  const sections = (L, w, h, max, min = 9.5, gap = 0.13) => {
    const tot = z => L.reduce((s, [hd, t]) => s + LH(Math.min(11, z)) + nLines(t, w, z) * LH(z) + gap, 0);
    let z = max; while (z > min && tot(z) > h) z -= 0.5;
    let room = h; const out = [];
    L.forEach(([hd, t]) => { const hh = LH(Math.min(11, z)); room -= hh + gap; if (room < LH(z)) return; const tt = clip(t, w, room, z); room -= nLines(tt, w, z) * LH(z);
      out.push({text: hd, options: {bold: true, color: '5A6B7B', fontSize: Math.min(11, z), breakLine: true}}, {text: tt, options: {fontSize: z, color: '1A1A1A', breakLine: true, paraSpaceAfter: gap * 72}}); });
    return out;
  };
  // Tableau paginé : une diapositive par tranche, en-tête répété, pied de page préservé
  const pageTable = (title, b, o = {}) => {
    const [rows0, opt] = tbl(b, Object.assign({autoPage: false}, o)); delete opt.autoPageRepeatHeader; delete opt.autoPageHeaderRows; delete opt.autoPageSlideStartY; delete opt.newSlideStartY;
    const fs = o.fs || 11, cw = opt.colW, pad = 0.13;
    rows0.forEach(r => r.forEach(c => c.options.fontSize = fs));
    const rh = r => Math.max(...r.map((c, i) => nLines(c.text, cw[i] - 0.12, fs * 0.94, c.options.bold))) * LH(fs) + pad;
    const head = rows0[0], body = rows0.slice(1), top = o.y || 1.25, avail = 6.8 - top - rh(head);
    const chunks = [[]]; let used = 0;
    body.forEach(r => { const h = rh(r); if (used + h > avail && chunks[chunks.length - 1].length) { chunks.push([]); used = 0; } chunks[chunks.length - 1].push(r); used += h; });
    chunks.forEach((ch, k) => { const s = slide(title + (k ? ' (suite)' : '')); s.addTable([head].concat(ch), Object.assign({}, opt, {y: top, margin: [3, 5, 3, 5]})); });
  };
  const sec = name => M.findIndex(b => b.t === 'h2' && b.x.replace(/^\d+\.\s*/, '') === name);
  const blocks = name => { const i = sec(name); if (i < 0) return null; const out = []; for (let j = i + 1; j < M.length && M[j].t !== 'h2'; j++) out.push(M[j]); return out; };
  const paraOf = (bl, max = 900) => { const t = (bl || []).filter(b => b.t === 'p').map(b => b.x).join('\n\n'); return t.length > max ? t.slice(0, max).replace(/\s+\S*$/, '') + '…' : t; };
  const hdr = h => h.map(x => ({text: x, options: {bold: true, color: '33475B', fill: {color: 'EEF2F6'}, fontSize: 11}}));
  const tbl = (b, opt) => {
    const rows = [hdr(b.head)].concat(b.rows.map((r, ri) => r.map((x, i) => { x = x || ''; const o = {fontSize: 11, color: '1A1A1A', align: (b.num || []).includes(i) ? 'right' : 'left'};
      if (b.crit === i && RC[x]) Object.assign(o, {bold: true, color: rc(x).c});
      if (b.heat && i >= 1 && i <= 4 && x) o.fill = {color: rc(CRIT[i - 1][0]).bg};
      if (b.total && ri === b.rows.length - 1) o.bold = true; return {text: x, options: o}; })));
    const tot = (b.w || b.head.map(() => 1)).reduce((a, c) => a + c, 0), w = opt.w || CW;
    return [rows, Object.assign({x: X, y: 1.25, w, colW: (b.w || b.head.map(() => 1)).map(c => c / tot * w), fontFace: F, border: {type: 'solid', pt: 0.5, color: 'D5DBE1'}, margin: 0.06, valign: 'middle', autoPage: true, autoPageRepeatHeader: true, autoPageHeaderRows: 1, autoPageSlideStartY: 1.25, newSlideStartY: 1.25}, opt)];
  };
  /* Couverture */
  const c = p.addSlide(); c.background = {color: NAVY};
  if (M.brand) c.addText(M.brand, {x: 0.9, y: 1.3, w: 11.5, h: 0.4, fontFace: F, fontSize: 14, color: 'DCE6F0', margin: 0});
  c.addText(M.title, {x: 0.9, y: 2.1, w: 11.5, h: 1.5, fontFace: F, fontSize: 40, bold: true, color: 'FFFFFF', margin: 0, valign: 'top'});
  c.addText(M.sub, {x: 0.9, y: 3.7, w: 11.5, h: 0.5, fontFace: F, fontSize: 18, color: 'DCE6F0', margin: 0});
  c.addText(M.visa || M.stamp, {x: 0.9, y: 4.6, w: 4.2, h: 0.5, fontFace: F, fontSize: 13, bold: true, color: 'FFFFFF', fill: {color: M.visa ? '2E7D4F' : 'C0392B'}, align: 'center', valign: 'middle', rectRadius: 0.05, shape: p.ShapeType.roundRect});
  c.addText(M.conf, {x: 0.9, y: 6.7, w: 11.5, h: 0.35, fontFace: F, fontSize: 10, color: 'B8C7D6', margin: 0});
  /* Synthèse */
  const syn = blocks('Synthèse');
  if (syn) {
    const s = slide('Synthèse'), k = syn.find(b => b.t === 'kpi');
    if (k) { const w = (CW - 0.3 * (k.items.length - 1)) / k.items.length; k.items.forEach((it, i) => { const x = X + i * (w + 0.3);
      s.addShape(p.ShapeType.rect, {x, y: 1.2, w, h: 1.15, fill: {color: 'EEF2F6'}, line: {color: 'EEF2F6'}}); s.addShape(p.ShapeType.line, {x, y: 1.2, w, h: 0, line: {color: NAVY, width: 2}});
      s.addText(it[0], {x: x + 0.15, y: 1.28, w: w - 0.3, h: 0.35, fontFace: F, fontSize: 11, bold: true, color: '5A6B7B', margin: 0});
      s.addText(it[1], {x: x + 0.15, y: 1.65, w: w - 0.3, h: 0.6, fontFace: F, fontSize: 26, bold: true, color: '1A1A1A', margin: 0}); }); }
    const lis = syn.filter(b => b.t === 'li'), txt = paraOf(syn, 700);
    const lw = txt && lis.length ? 7.6 : CW;
    if (lis.length) { s.addText('Les priorités', {x: X, y: 2.65, w: lw, h: 0.4, fontFace: F, fontSize: 15, bold: true, color: '1A1A1A', margin: 0});
      const lt = lis.map(l => l.b + ' ' + l.x).join('\n'), lz = fitSz(lt, lw - 0.25, 3.7 - lis.length * 0.1, 13, 9.5);
      s.addText(lis.flatMap(l => { const x = clip(l.x, lw - 0.25, (3.6 - lis.length * 0.1) / lis.length, lz); return [{text: l.b + ' ', options: {bold: true, bullet: {indent: 15}, breakLine: false}}, {text: x, options: {breakLine: true}}]; }), {x: X, y: 3.1, w: lw, h: 3.7, fontFace: F, fontSize: lz, color: '1A1A1A', valign: 'top', paraSpaceAfter: 7, margin: 0}); }
    if (txt) { const x = lis.length ? X + lw + 0.4 : X, w = lis.length ? CW - lw - 0.4 : CW;
      s.addText('Appréciation d\'ensemble', {x, y: 2.65, w, h: 0.4, fontFace: F, fontSize: 15, bold: true, color: '1A1A1A', margin: 0});
      const sz = fitSz(txt, w, 3.5, 12, 9.5); s.addText(clip(txt, w, 3.5, sz), {x, y: 3.1, w, h: 3.7, fontFace: F, fontSize: sz, color: '333333', valign: 'top', margin: 0, paraSpaceAfter: 6}); }
  }
  /* Contexte et périmètre */
  const ctx = blocks('Contexte et objectifs'), per = blocks('Périmètre, sources et méthode');
  if (ctx || per) {
    const s = slide('Contexte et périmètre'), ent = (per || []).find(b => b.t === 'table'), t = [paraOf(ctx, 500), paraOf((per || []).slice(0, (per || []).findIndex(b => b.t === 'table') + 1 || 2), 300)].filter(Boolean).join('\n\n');
    const cw0 = ent ? 5.2 : CW, cz = fitSz(t, cw0, 5.2, 13, 10); s.addText(clip(t, cw0, 5.2, cz) || '', {x: X, y: 1.25, w: cw0, h: 5.5, fontFace: F, fontSize: cz, color: '333333', valign: 'top', margin: 0, paraSpaceAfter: 6});
    if (ent) { const b = Object.assign({}, ent, {head: ent.head.slice(0, 5), rows: ent.rows.map(r => r.slice(0, 5)), w: [1, 1.5, .8, .9, 1]}); const [r, o] = tbl(b, {x: X + 5.6, w: CW - 5.6, autoPage: false}); const fz = r.length > 12 ? 9 : 10.5; r.forEach(row => row.forEach(c => c.options.fontSize = fz)); s.addTable(r.slice(0, 17), Object.assign(o, {margin: [2, 4, 2, 4]})); if (r.length > 17) s.addText('… et ' + (r.length - 17) + ' autres sociétés (voir le rapport)', {x: X + 5.6, y: 6.5, w: CW - 5.6, h: 0.3, fontFace: F, fontSize: 10, color: '777777', margin: 0}); }
  }
  /* Cartographie */
  const car = blocks('Cartographie des risques');
  if (car) {
    const tbs = car.filter(b => b.t === 'table');
    if (tbs.length >= 2) {
      const s = slide('Cartographie des risques');
      s.addText('Exposition par criticité', {x: X, y: 1.15, w: 5.6, h: 0.35, fontFace: F, fontSize: 13, bold: true, color: '1A1A1A', margin: 0});
      let [r, o] = tbl(Object.assign({}, tbs[0], {head: tbs[0].head.slice(0, 3), rows: tbs[0].rows.map(x => x.slice(0, 3)), w: [1.4, .9, 1.4]}), {w: 5.6, y: 1.6, autoPage: false}); s.addTable(r, o);
      s.addText('Constats par nature et criticité', {x: X + 6.1, y: 1.15, w: CW - 6.1, h: 0.35, fontFace: F, fontSize: 13, bold: true, color: '1A1A1A', margin: 0});
      [r, o] = tbl(tbs[1], {x: X + 6.1, w: CW - 6.1, y: 1.6, autoPage: false}); o.rows = undefined; r.forEach(row => row.forEach(cl => cl.options.fontSize = 10)); s.addTable(r, o);
    }
    if (tbs[2]) pageTable('Liste des constats', tbs[2]);
  }
  /* Un constat par diapositive */
  M.filter(b => b.t === 'constat').forEach(b => {
    const s = slide(null), k = rc(b.crit), get = l => (b.rows.find(r => r[0] === l) || [])[1] || '';
    const tw = CW - 1.7, tz = fitSz(b.titre, tw, 1.05, 22, 13, true), th = Math.min(1.05, nLines(b.titre, tw, tz, true) * LH(tz) + 0.05), top = Math.max(1.6, 0.72 + th + 0.2);
    s.addShape(p.ShapeType.rect, {x: X, y: 0.35, w: 0.12, h: th + 0.4, fill: {color: k.bar}, line: {color: k.bar}});
    s.addText('Constat ' + b.n + ' · ' + b.crit, {x: X + 0.3, y: 0.32, w: 8, h: 0.35, fontFace: F, fontSize: 12, bold: true, color: k.c, margin: 0});
    s.addText(clip(b.titre, tw, 1.05, tz, true), {x: X + 0.3, y: 0.7, w: tw, h: th, fontFace: F, fontSize: tz, bold: true, color: NAVY, margin: 0, valign: 'top'});
    const L = [['Constat', get('Constat')], ['Fondement', get('Fondement')], ['Référence', get('Référence')]].filter(x => x[1]);
    s.addText(sections(L, 7.4, 6.8 - top, 13), {x: X, y: top, w: 7.4, h: 6.8 - top, fontFace: F, valign: 'top', margin: 0});
    const rx = X + 7.8, rw = CW - 7.8;
    s.addShape(p.ShapeType.rect, {x: rx, y: top, w: rw, h: 1.25, fill: {color: k.bg}, line: {color: k.bg}});
    s.addText('Exposition estimée', {x: rx + 0.2, y: top + 0.1, w: rw - 0.4, h: 0.3, fontFace: F, fontSize: 11, bold: true, color: '5A6B7B', margin: 0});
    s.addText(b.total ? eur(b.total) : 'Non chiffré', {x: rx + 0.2, y: top + 0.45, w: rw - 0.4, h: 0.65, fontFace: F, fontSize: 28, bold: true, color: k.c, margin: 0});
    const R = [['Recommandation', get('Recommandation')], ['À confirmer', get('À confirmer')], ['Plan d\'action', get('Plan d\'action')]].filter(x => x[1]);
    s.addText(sections(R, rw, 6.8 - top - 1.5, 12.5), {x: rx, y: top + 1.5, w: rw, h: 6.8 - top - 1.5, fontFace: F, valign: 'top', margin: 0});
  });
  /* Points conformes et pièces manquantes */
  const ok = blocks('Points conformes'), mq = blocks('Pièces manquantes et points à confirmer');
  if (ok || mq) {
    const s = slide('Points conformes et points ouverts'), cap = (a, n) => a.length > n ? a.slice(0, n).concat(['… et ' + (a.length - n) + ' autres (voir le rapport)']) : a;
    const okL = (ok || []).filter(b => b.t === 'li').map(b => b.b + ' ' + b.x);
    const tb = (mq || []).find(b => b.t === 'table'), ul = (mq || []).find(b => b.t === 'ul');
    const opn = (tb ? tb.rows.map(r => r[0] + ' (' + r[1].toLowerCase() + ')') : []).concat(ul ? ul.items : []);
    [[X, 'Points conformes', okL, '2E7D4F'], [X + CW / 2 + 0.2, 'Pièces et points à obtenir', opn, 'B85410']].forEach(([x, h, items, col]) => {
      s.addText(h, {x, y: 1.2, w: CW / 2 - 0.2, h: 0.4, fontFace: F, fontSize: 15, bold: true, color: col, margin: 0});
      const cw1 = CW / 2 - 0.2, H1 = 5.0 - items.length * 0.07; let z = fitSz(items.join('\n'), cw1 - 0.25, H1, 12, 10.5); let it = items.slice();
      let keep = items.length; while (keep > 3 && nLines(cap(items, keep).join('\n'), cw1 - 0.25, z) * LH(z) > 5.0 - (keep + 1) * 0.07) keep--; it = cap(items, keep).map(t => clip(t, cw1 - 0.25, LH(z) * 3, z));
      s.addText(it.length ? it.map(t => ({text: t, options: {bullet: {indent: 15}, breakLine: true}})) : 'Aucun.', {x, y: 1.7, w: cw1, h: 5.1, fontFace: F, fontSize: z, color: '1A1A1A', valign: 'top', margin: 0, paraSpaceAfter: 5});
    });
  }
  /* Plan d'action */
  const pa = blocks('Plan d\'action');
  if (pa) { const t = pa.find(b => b.t === 'table'); if (t) pageTable('Plan d\'action', t); }
  /* Conclusion */
  const co = blocks('Conclusion');
  if (co) { const s = slide('Conclusion'); s.addText(paraOf(co, 1500), {x: X, y: 1.3, w: CW, h: 5.4, fontFace: F, fontSize: 15, color: '333333', valign: 'top', margin: 0, paraSpaceAfter: 8, fit: 'shrink'}); }
  return p.write({outputType: 'blob'});
}

/* ================== Export du dossier au format du kit Excel ================== */
async function toKitXLSX(d) {
  const b = atob(KIT_XLSX), u = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i);
  const z = await JSZip.loadAsync(u), P = new DOMParser(), XS = new XMLSerializer(), NS = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main';
  const wb = P.parseFromString(await z.file('xl/workbook.xml').async('string'), 'application/xml'), rels = P.parseFromString(await z.file('xl/_rels/workbook.xml.rels').async('string'), 'application/xml'), rmap = {};
  for (const r of rels.getElementsByTagName('Relationship')) rmap[r.getAttribute('Id')] = r.getAttribute('Target');
  const path = {}; for (const s of wb.getElementsByTagName('sheet')) { const rid = s.getAttribute('r:id') || s.getAttributeNS('http://schemas.openxmlformats.org/officeDocument/2006/relationships', 'id'); let t = rmap[rid] || ''; path[s.getAttribute('name')] = t.startsWith('/') ? t.slice(1) : 'xl/' + t.replace(/^\.\//, ''); }
  const colN = c => [...c].reduce((n, ch) => n * 26 + ch.charCodeAt(0) - 64, 0);
  const docs = {};
  const sheet = async name => { if (!docs[name]) docs[name] = P.parseFromString(await z.file(path[name]).async('string'), 'application/xml'); return docs[name]; };
  // Écrit une valeur (texte, nombre, date ISO) dans une cellule ; garde le style, ne touche jamais une formule sauf force
  const set = (doc, ref, v, o = {}) => {
    const [, col, rn] = ref.match(/([A-Z]+)(\d+)/), sd = doc.getElementsByTagNameNS(NS, 'sheetData')[0];
    let row = [...sd.getElementsByTagNameNS(NS, 'row')].find(r => r.getAttribute('r') === rn);
    if (!row) { row = doc.createElementNS(NS, 'row'); row.setAttribute('r', rn); const nx = [...sd.getElementsByTagNameNS(NS, 'row')].find(r => +r.getAttribute('r') > +rn); sd.insertBefore(row, nx || null); }
    let c = [...row.getElementsByTagNameNS(NS, 'c')].find(x => x.getAttribute('r') === ref);
    if (c && c.getElementsByTagNameNS(NS, 'f').length && !o.force) return;
    if (!c) { c = doc.createElementNS(NS, 'c'); c.setAttribute('r', ref); const nx = [...row.getElementsByTagNameNS(NS, 'c')].find(x => colN(x.getAttribute('r').replace(/\d+/, '')) > colN(col)); row.insertBefore(c, nx || null);
      if (o.styleFrom) { const s = o.styleFrom.getAttribute && o.styleFrom.getAttribute('s'); if (s) c.setAttribute('s', s); } }
    if (o.styleFrom && o.styleFrom.getAttribute && (o.forceStyle || !c.getAttribute('s')) && o.styleFrom.getAttribute('s')) c.setAttribute('s', o.styleFrom.getAttribute('s'));
    while (c.firstChild) c.removeChild(c.firstChild); c.removeAttribute('t');
    if (v === '' || v === null || v === undefined) return;
    if (typeof v === 'number' || (o.num && !isNaN(num(v)) && String(v).trim() !== '')) { const e = doc.createElementNS(NS, 'v'); e.textContent = String(typeof v === 'number' ? v : num(v)); c.appendChild(e); return; }
    if (o.date) { const dt = parseD(v); if (dt) { const e = doc.createElementNS(NS, 'v'); e.textContent = String(Math.round((Date.UTC(dt.getFullYear(), dt.getMonth(), dt.getDate()) - Date.UTC(1899, 11, 30)) / 864e5)); c.appendChild(e); return; } }
    c.setAttribute('t', 'inlineStr'); const is = doc.createElementNS(NS, 'is'), t = doc.createElementNS(NS, 't'); t.setAttribute('xml:space', 'preserve'); t.textContent = String(v).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, ''); is.appendChild(t); c.appendChild(is);
  };
  const cellOf = (doc, ref) => [...doc.getElementsByTagNameNS(NS, 'c')].find(x => x.getAttribute('r') === ref);
  const m = d.meta;
  /* Mission */
  const mi = await sheet('Mission');
  set(mi, 'B4', m.code || ''); set(mi, 'B5', m.dest || ''); set(mi, 'B7', (d.entites.find(e => e.idcc) || {}).idcc || '');
  set(mi, 'B9', m.d1 || '', {date: 1}); set(mi, 'B10', m.d2 || '', {date: 1}); set(mi, 'B11', m.dEnvoi || '', {date: 1});
  set(mi, 'B14', m.mods && m.mods.cac ? 'Oui' : 'Non'); set(mi, 'B15', m.mods && m.mods.dd ? 'Oui' : 'Non'); set(mi, 'B16', m.mods && m.mods.th ? 'Oui' : 'Non');
  if (m.type === 'th' && m.theme) set(mi, 'C16', 'Thème : ' + m.theme);
  set(mi, 'B18', num(m.taux) || 0.42);
  /* Entités */
  const en = await sheet('Entités');
  d.entites.slice(0, 15).forEach((e, i) => { const r = 6 + i; set(en, 'A' + r, e.code || ''); set(en, 'B' + r, e.siren || ''); set(en, 'C' + r, e.ape || ''); set(en, 'D' + r, e.idcc || ''); set(en, 'E' + r, e.eff || '', {num: 1}); set(en, 'AA' + r, e.rem || ''); });
  /* Pièces */
  const PL = {dem: 'Demandée', ok: 'Reçue', part: 'Partielle', abs: 'Manquante', na: 'Sans objet', dsn: 'Remplacée par la DSN'};
  const pi = await sheet('Pièces'), pRows = {};
  for (const c of pi.getElementsByTagNameNS(NS, 'c')) { const ref = c.getAttribute('r'); if (!/^A\d+$/.test(ref)) continue; const t = c.textContent.trim(); if (/^P\d+/.test(t)) pRows[t] = +ref.slice(1); }
  let pLast = Math.max(7, ...Object.values(pRows));
  allP(d).forEach(p => {
    const x = pS(d, p.id); let r = pRows[p.id];
    if (!r) { r = ++pLast; const tpl = cellOf(pi, 'C8'); set(pi, 'A' + r, p.id, {styleFrom: cellOf(pi, 'A8')}); set(pi, 'B' + r, p.dom, {styleFrom: cellOf(pi, 'B8')}); set(pi, 'C' + r, p.lib, {styleFrom: tpl}); set(pi, 'D' + r, p.prec || '', {styleFrom: cellOf(pi, 'D8')}); set(pi, 'E' + r, 'Ajoutée', {styleFrom: cellOf(pi, 'E8')}); set(pi, 'G' + r, 'Oui', {styleFrom: cellOf(pi, 'F8')}); }
    const sty = {styleFrom: cellOf(pi, 'H8')};
    set(pi, 'H' + r, PL[x.st] || '', sty); set(pi, 'I' + r, x.dr || '', {date: 1, forceStyle: 1, styleFrom: cellOf(pi, 'I8')});
    set(pi, 'J' + r, [x.ent ? '[' + x.ent + ']' : '', x.com || '', pAsm(d, p.id) ? 'Assumée (non bloquante)' + (x.asm.m ? ' : ' + x.asm.m : '') : '', x.dd ? 'demandée le ' + fD(x.dd) : '', x.n ? plural(x.n, 'relance') : ''].filter(Boolean).join(' · '), {styleFrom: cellOf(pi, 'J8')});
  });
  /* Contrôles */
  const RL = {c: 'Conforme', s: 'À surveiller', nc: 'Non conforme', so: 'Sans objet'};
  const co = await sheet('Contrôles'), cRows = {};
  for (const c of co.getElementsByTagNameNS(NS, 'c')) { const ref = c.getAttribute('r'); if (!/^A\d+$/.test(ref)) continue; const t = c.textContent.trim(); if (/^C\d+/.test(t)) cRows[t] = +ref.slice(1); }
  let cLast = Math.max(7, ...Object.values(cRows));
  allC(d).forEach(c => {
    const x = cS(d, c.id); let r = cRows[c.id];
    if (!r) { r = ++cLast; [['A', c.id], ['B', c.bloc], ['C', c.theme], ['D', c.ctl], ['E', c.att], ['F', c.src], ['G', c.pieces], ['H', c.pop], ['I', c.risque], ['J', 'Ajouté'], ['L', 'Oui']].forEach(([k, v]) => set(co, k + r, v || '', {styleFrom: cellOf(co, k + '8')})); }
    const sty = k => ({styleFrom: cellOf(co, k + '8')});
    set(co, 'M' + r, RL[x.r] || '', sty('M')); set(co, 'N' + r, x.ft || '', sty('N')); set(co, 'O' + r, [x.ent ? '[' + x.ent + ']' : '', x.com || ''].filter(Boolean).join(' '), sty('O'));
  });
  /* Constats : la ligne d'exemple est remplacée */
  const cs = await sheet('Constats');
  for (let r = 6; r <= 105; r++) ['B', 'D', 'E', 'F', 'G', 'H', 'I', 'N', 'P', 'R', 'S'].forEach(k => set(cs, k + r, ''));
  d.constats.slice(0, 100).forEach((c, i) => { const r = 6 + i;
    set(cs, 'B' + r, c.ctl || ''); set(cs, 'D' + r, [c.titre, c.constat && c.constat !== c.titre ? c.constat : ''].filter(Boolean).join(' : ') + (c.ent ? ' [' + c.ent + ']' : ''));
    set(cs, 'E' + r, c.sal || ''); set(cs, 'F' + r, c.risque || ''); set(cs, 'G' + r, c.crit || '');
    set(cs, 'H' + r, c.ecart || '', {num: 1}); set(cs, 'I' + r, c.mois || '', {num: 1}); set(cs, 'N' + r, c.forfait || '', {num: 1});
    set(cs, 'P' + r, [c.reco, c.conf ? 'À confirmer : ' + c.conf : ''].filter(Boolean).join(' · ')); set(cs, 'R' + r, c.resp || ''); set(cs, 'S' + r, c.suivi || 'À traiter'); });
  for (const [n, doc] of Object.entries(docs)) z.file(path[n], XS.serializeToString(doc));
  // Excel recalcule tout à l'ouverture
  let cp = wb.getElementsByTagNameNS(NS, 'calcPr')[0]; if (!cp) { cp = wb.createElementNS(NS, 'calcPr'); wb.documentElement.appendChild(cp); } cp.setAttribute('fullCalcOnLoad', '1');
  z.file('xl/workbook.xml', XS.serializeToString(wb));
  return z.generateAsync({type: 'blob', mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', compression: 'DEFLATE'});
}

/* ================== Fichiers ================== */
let dlCap;
async function saveFile(name, mime, data) {
  const blob = data instanceof Blob ? data : new Blob([data], {type: mime});
  if (window.self === window.top) {
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 4000); toast('Fichier enregistré : ' + name); return true;
  }
  try {
    if (dlCap === undefined) dlCap = window.claude && window.claude.use ? await window.claude.use('downloads') : null;
    if (dlCap) { await dlCap.save({filename: name, data: blob}); toast('Fichier enregistré : ' + name); return true; }
  } catch (e) { if (e && e.code === 'declined') { toast('Enregistrement annulé'); return false; } }
  if (typeof data === 'string') { copyModal(name, data); return false; }
  toast('Le téléchargement n\'est pas permis ici : ouvrez l\'assistant en local (fichier HTML).'); return false;
}
const fname = (d, ext, suf) => (d.meta.code || 'dossier').replace(/[^\w.-]+/g, '_') + (suf ? '_' + suf : '') + '_' + today() + '.' + ext;
async function exportReport(kind) {
  const d = D(), M = buildReport(d);
  try {
    if (kind === 'txt') await saveFile(fname(d, 'txt', 'rapport'), 'text/plain;charset=utf-8', '﻿' + toTXT(M));
    else if (kind === 'docx') await saveFile(fname(d, 'docx', 'rapport'), 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', await toDOCX(M));
    else if (kind === 'pdf') await saveFile(fname(d, 'pdf', 'rapport'), 'application/pdf', toPDF(M));
    else if (kind === 'pptx') await saveFile(fname(d, 'pptx', 'presentation'), 'application/vnd.openxmlformats-officedocument.presentationml.presentation', await toPPTX(M));
    log(d, 'Rapport exporté (' + kind.toUpperCase() + ')'); touch(d);
  } catch (e) { console.error(e); toast('Export impossible : ' + (e.message || e)); }
}
function exportJSON(id) {
  const d = S.dossiers[id]; if (!d) return;
  saveFile(fname(d, 'json', 'audit'), 'application/json', JSON.stringify({app: 'antevorta-audit', version: VERSION, exported: nowStamp(), dossier: d}, null, 1));
}
function importJSON(text) {
  let o; try { o = JSON.parse(text); } catch (e) { toast('Fichier JSON illisible'); return; }
  const d = o.dossier || o; if (!d || !d.meta) { toast('Ce fichier n\'est pas un dossier de l\'assistant'); return; }
  normalize(d);
  if (S.dossiers[d.id]) { d.id = uid(); d.meta.code = (d.meta.code || '') + ' (copie)'; }
  log(d, 'Dossier importé depuis un fichier JSON'); S.dossiers[d.id] = d; S.cur = d.id; touch(d); toast('Dossier importé : ' + (d.meta.code || 'sans code')); go('tableau');
}

/* Lecture minimale d'un classeur xlsx (kit prérempli par la page DSN) */
async function readXlsx(buf) {
  const z = await JSZip.loadAsync(buf), P = new DOMParser();
  const x = async p => { const f = z.file(p); return f ? P.parseFromString(await f.async('string'), 'application/xml') : null; };
  const ss = []; const sd = await x('xl/sharedStrings.xml');
  if (sd) for (const si of sd.getElementsByTagName('si')) ss.push([...si.getElementsByTagName('t')].map(t => t.textContent).join(''));
  const wb = await x('xl/workbook.xml'), rels = await x('xl/_rels/workbook.xml.rels'), rmap = {};
  for (const r of rels.getElementsByTagName('Relationship')) rmap[r.getAttribute('Id')] = r.getAttribute('Target');
  const sheets = {};
  for (const s of wb.getElementsByTagName('sheet')) { const rid = s.getAttribute('r:id') || s.getAttributeNS('http://schemas.openxmlformats.org/officeDocument/2006/relationships', 'id'); let t = rmap[rid] || ''; t = t.startsWith('/') ? t.slice(1) : 'xl/' + t.replace(/^\.\//, ''); sheets[s.getAttribute('name')] = t; }
  return {names: Object.keys(sheets), async sheet(name) {
    if (!sheets[name]) return null; const d = await x(sheets[name]); const rows = {};
    for (const c of d.getElementsByTagName('c')) {
      const m = (c.getAttribute('r') || '').match(/([A-Z]+)(\d+)/); if (!m) continue;
      const tp = c.getAttribute('t'), ve = c.getElementsByTagName('v')[0]; let v = null;
      if (tp === 's' && ve) v = ss[+ve.textContent]; else if (tp === 'inlineStr') v = [...c.getElementsByTagName('t')].map(t => t.textContent).join(''); else if (ve) v = ve.textContent;
      if (v != null) (rows[+m[2]] = rows[+m[2]] || {})[m[1]] = v;
    }
    return rows;
  }};
}
const xlDate = v => { if (!v) return ''; if (/^\d{4}-\d{2}-\d{2}/.test(v)) return v.slice(0, 10); const n = +v; if (!isFinite(n) || n < 20000) return ''; const d = new Date(Date.UTC(1899, 11, 30) + n * 864e5); return d.getUTCFullYear() + '-' + pad(d.getUTCMonth() + 1) + '-' + pad(d.getUTCDate()); };
async function importXlsx(buf, target) {
  let X; try { X = await readXlsx(buf); } catch (e) { toast('Classeur illisible'); return; }
  if (!X.names.includes('Contrôles')) { toast('Ce classeur ne ressemble pas au kit d\'audit (onglet Contrôles absent)'); return; }
  const d = target === 'cur' && D() ? D() : newDossier();
  const mi = await X.sheet('Mission'), en = await X.sheet('Entités'), co = await X.sheet('Contrôles'), pi = await X.sheet('Pièces'), cs = await X.sheet('Constats');
  const rc = {}; let nC = 0, nP = 0, nE = 0, nK = 0;
  if (mi) { for (const r in mi) { const a = (mi[r].A || '').toLowerCase(), b = mi[r].B; if (!b) continue;
    if (a.startsWith('code client') && !d.meta.code) d.meta.code = b; else if (a.startsWith('destinataire') && DEST.includes(b)) d.meta.dest = b;
    else if (a.startsWith('début de la période')) d.meta.d1 = xlDate(b) || d.meta.d1; else if (a.startsWith('fin de la période')) d.meta.d2 = xlDate(b) || d.meta.d2;
    else if (a.startsWith('date d\'envoi')) d.meta.dEnvoi = xlDate(b) || d.meta.dEnvoi; else if (a.startsWith('taux de charges')) d.meta.taux = num(b) || d.meta.taux;
    else if (a === 'module cac') d.meta.mods.cac = b === 'Oui'; else if (a === 'module due diligence') d.meta.mods.dd = b === 'Oui'; else if (a === 'module thématique') d.meta.mods.th = b === 'Oui'; } }
  if (en) { for (let r = 6; r <= 40; r++) { const row = en[r]; if (!row || !row.A || /^(total|seuils)/i.test(row.A)) continue; if (!row.B && !row.E) continue;
    const ex = d.entites.find(e => e.code === row.A); const o = {code: row.A, siren: row.B || '', ape: row.C || '', idcc: row.D || '', eff: row.E ? String(Math.round(num(row.E) * 10) / 10) : '', rem: row.AA || ''};
    if (ex) Object.assign(ex, o); else d.entites.push(o); nE++; } }
  const RM = {'Conforme': 'c', 'À surveiller': 's', 'Non conforme': 'nc', 'Non testé': 'nt', 'Sans objet': 'so'};
  if (co) for (const r in co) { const id = co[r].A; if (!/^C\d+/.test(id || '')) continue; const res = RM[co[r].M]; if (!res && !co[r].O) continue;
    const x = cS(d, id); if (res) x.r = res; if (co[r].N) x.ft = co[r].N; if (co[r].O) x.com = co[r].O; nC++; }
  const PM = {'Demandée': 'dem', 'Reçue': 'ok', 'Partielle': 'part', 'Manquante': 'abs', 'Sans objet': 'na', 'Remplacée par la DSN': 'dsn'};
  if (pi) for (const r in pi) { const id = pi[r].A; if (!/^P\d+/.test(id || '')) continue; const st = PM[pi[r].H]; if (!st && !pi[r].J) continue;
    const x = pS(d, id); if (st) x.st = st; if (pi[r].I) x.dr = xlDate(pi[r].I); if (pi[r].J) x.com = pi[r].J; nP++; }
  if (cs) for (const r in cs) { const row = cs[r]; if (+r < 6 || !row.D || /EXEMPLE/i.test(row.D)) continue;
    d.constats.push({id: uid(), ctl: row.B || '', titre: shortTitle(row.D).t, ent: '', sal: row.E || '', risque: RISQUES.some(x => x[0] === row.F) ? row.F : 'Rappel de salaire', crit: CRIT.some(x => x[0] === row.G) ? row.G : 'Modéré',
      ecart: row.H || '', mois: row.I || '', presc: '', forfait: row.N || '', constat: row.D, fond: '', reco: row.P || '', resp: row.R || '', ech: '', suivi: SUIVI.includes(row.S) ? row.S : 'À traiter'}); nK++; }
  const msg = `Kit importé : ${plural(nE, 'société')}, ${plural(nC, 'contrôle')}, ${plural(nP, 'pièce')}, ${plural(nK, 'constat')}`;
  log(d, msg); if (!S.dossiers[d.id]) S.dossiers[d.id] = d; S.cur = d.id; touch(d); toast(msg); if (target === 'cur') render(); else go('tableau');
}

/* ================== Mails ================== */
function mailModal(kind) {
  const d = D(), s = stats(d), m = d.meta, lim = dLim(d);
  const list = kind === 'rel' ? s.relance : s.P.filter(p => ['', 'dem'].includes(pS(d, p.id).st || ''));
  const byDom = {}; list.forEach(p => (byDom[p.dom] = byDom[p.dom] || []).push(p));
  const lines = Object.entries(byDom).map(([g, ps]) => g + '\n' + ps.map(p => { const x = pS(d, p.id); return '  - ' + p.lib + (p.prec ? ' (' + p.prec + ')' : '') + (x.st === 'part' ? ' : reçue partiellement' : '') + (x.ent ? ' [' + x.ent + ']' : '') + (x.com ? ' : ' + x.com : ''); }).join('\n')).join('\n\n');
  const subj = (kind === 'rel' ? 'Relance : pièces attendues pour l\'audit social' : 'Audit social : liste des pièces à nous transmettre') + (m.code ? ' (' + m.code + ')' : '');
  const hello = 'Bonjour' + (m.contact ? ' ' + m.contact : '') + ',';
  const body = kind === 'rel'
    ? `${hello}\n\nDans le cadre de l'audit social en cours, nous restons dans l'attente des pièces suivantes${lim ? ', attendues pour le ' + fD(lim) : ''} :\n\n${lines}\n\nPourriez-vous nous les transmettre${lim && lim < today() ? ' dès que possible' : lim ? ' d\'ici le ' + fD(lim) : ' rapidement'} ? Sans elles, les contrôles correspondants figureront en réserve dans le rapport.\n\nVous en remerciant par avance,\n${m.auditeur || ''}`
    : `${hello}\n\nPour mener l'audit social${m.d1 ? ' portant sur la période du ' + fD(m.d1) + ' au ' + fD(m.d2) : ''}, nous vous remercions de nous transmettre les pièces suivantes${lim ? ' avant le ' + fD(lim) : ''}. Les fichiers DSN mensuels et l'historique des effectifs sont à envoyer en priorité.\n\n${lines}\n\nLes documents peuvent être déposés au format électronique. N'hésitez pas à nous signaler les pièces qui n'existent pas ou ne vous concernent pas.\n\nBien cordialement,\n${m.auditeur || ''}`;
  const to = m.emailClient || '';
  const href = 'mailto:' + encodeURIComponent(to) + '?subject=' + encodeURIComponent(subj) + '&body=' + encodeURIComponent(body);
  modal(`<div class="modal wide"><div class="modal-h"><h3>${kind === 'rel' ? 'Relance des pièces' : 'Demande initiale de pièces'} · ${plural(list.length, 'pièce')}</h3><button class="icon" data-act="close" aria-label="Fermer">${IC.x}</button></div>
    <div class="modal-b"><label class="fld"><span>Destinataire</span><input value="${esc(to)}" data-b="meta.emailClient" placeholder="adresse du client (onglet Mission)"></label>
    <label class="fld"><span>Objet</span><input id="m-subj" value="${esc(subj)}"></label><label class="fld"><span>Message</span><textarea id="m-body" style="min-height:300px;font-family:var(--mono);font-size:12.5px">${esc(body)}</textarea></label>
    <label class="sub-i"><input type="checkbox" id="m-mark" checked> ${kind === 'rel' ? 'Compter une relance sur ces pièces et dater la prochaine à J+7' : 'Marquer ces pièces comme demandées aujourd\'hui'}</label></div>
    <div class="modal-f"><span class="small muted">Copiez le texte dans votre messagerie, ou ouvrez-la directement si votre poste le permet.</span><span class="sp"></span>
    <a class="btn" href="${esc(href)}" target="_blank" rel="noopener" data-act="mail-done" data-v="${kind}">${IC.mail}Ouvrir la messagerie</a><button class="btn primary" data-act="mail-copy" data-v="${kind}">${IC.copy}Copier le message</button></div></div>`);
  ui.mailList = list.map(p => p.id);
}
function mailDone(kind) {
  const d = D(); if (!$('#m-mark') || !$('#m-mark').checked) return;
  const t = today();
  ui.mailList.forEach(id => { const x = pS(d, id); if (kind === 'rel') { x.n = (x.n || 0) + 1; x.drl = addDays(t, 7); } else { if (!x.st) x.st = 'dem'; x.dd = x.dd || t; } });
  if (kind === 'init' && !d.meta.dEnvoi) d.meta.dEnvoi = t;
  if (kind === 'init') markSub(d, 'collecte', 0); else markSub(d, 'collecte', 2);
  log(d, kind === 'rel' ? 'Relance envoyée pour ' + plural(ui.mailList.length, 'pièce') : 'Demande de pièces envoyée (' + plural(ui.mailList.length, 'pièce') + ')'); touch(d);
}
function markSub(d, k, j) { const e = d.et[k] = d.et[k] || {}; e.subs = e.subs || {}; if (!e.subs[j]) e.subs[j] = today(); }

/* ================== Modales, panneaux, toasts ================== */
function modal(html) { $('#modal').innerHTML = `<div class="overlay" data-act="ovl">${html}</div>`; const f = $('#modal input, #modal textarea, #modal button'); if (f) setTimeout(() => f.focus(), 30); }
function closeModal() { $('#modal').innerHTML = ''; ui.cloudOpen = false; }
function toast(t, undo, lbl) {
  const el = document.createElement('div'); el.className = 'toast'; el.innerHTML = `<span>${esc(t)}</span>${undo ? '<button>' + esc(lbl || 'Annuler') + '</button>' : ''}`;
  if (undo) el.querySelector('button').onclick = () => { undo(); el.remove(); };
  $('#toasts').appendChild(el); setTimeout(() => el.remove(), undo ? 7000 : 3500);
}
function copyModal(name, text) {
  modal(`<div class="modal wide"><div class="modal-h"><h3>${esc(name)}</h3><button class="icon" data-act="close" aria-label="Fermer">${IC.x}</button></div><div class="modal-b"><div class="info">Le téléchargement n'est pas disponible ici. Copiez le contenu, ou ouvrez l'assistant en local pour enregistrer le fichier.</div><textarea id="cp-t" style="min-height:340px;font-family:var(--mono);font-size:12px">${esc(text)}</textarea></div><div class="modal-f"><span class="sp"></span><button class="btn primary" data-act="cp">${IC.copy}Copier</button></div></div>`);
}
async function copyText(t) {
  try { await navigator.clipboard.writeText(t); toast('Copié dans le presse-papiers'); }
  catch (e) { const ta = $('#cp-t') || $('#m-body'); if (ta) { ta.select(); try { document.execCommand('copy'); toast('Copié'); } catch (e2) { toast('Sélectionnez le texte puis Ctrl+C'); } } }
}
function confirmModal(title, text, okLabel, fn) {
  modal(`<div class="modal"><div class="modal-h"><h3>${esc(title)}</h3></div><div class="modal-b"><p style="margin:0">${esc(text)}</p></div><div class="modal-f"><span class="sp"></span><button class="btn" data-act="close">Annuler</button><button class="btn danger" id="cf-ok">${esc(okLabel)}</button></div></div>`);
  $('#cf-ok').onclick = () => { closeModal(); fn(); };
}
function renderPan() {
  const d = D(); $('#log-btn').classList.toggle('on', !!ui.pan);
  if (!ui.pan) { $('#pan').innerHTML = ''; return; }
  $('#pan').innerHTML = `<div class="pan"><div class="pan-h"><b>Journal du dossier</b><button class="icon" data-act="log" aria-label="Fermer">${IC.x}</button></div>${d ? (d.log.map(l => `<div class="lg"><span>${esc(l.t.replace(/^(\d+)-(\d+)-(\d+)/, '$3/$2'))}</span><div>${esc(l.a)}</div></div>`).join('') || '<div class="empty">Rien pour l\'instant.</div>') : '<div class="empty">Ouvrez un dossier pour voir son journal.</div>'}</div>`;
}
function newModal() {
  modal(`<div class="modal"><div class="modal-h"><h3>Nouveau dossier d'audit</h3><button class="icon" data-act="close" aria-label="Fermer">${IC.x}</button></div>
    <div class="modal-b"><label class="fld"><span>Code client (pas de nom en clair)</span><input id="n-code" placeholder="CLIENT-001"></label>
    <div class="fld"><span>Type de mission</span><div class="opts" id="n-type">${Object.entries(TYPES).map(([k, t], i) => `<button class="opt ${i ? '' : 'on'}" data-v="${k}" type="button">${t.l}</button>`).join('')}</div><div class="small muted" id="n-desc">${TYPES.complet.d}</div></div>
    <label class="fld"><span>Destinataire du rapport</span><select id="n-dest">${DEST.map(x => `<option>${x}</option>`).join('')}</select></label></div>
    <div class="modal-f"><span class="sp"></span><button class="btn" data-act="close">Annuler</button><button class="btn primary" id="n-ok">Créer le dossier</button></div></div>`);
  let type = 'complet';
  $('#n-type').onclick = e => { const b = e.target.closest('button'); if (!b) return; type = b.dataset.v; [...$('#n-type').children].forEach(x => x.classList.toggle('on', x === b)); $('#n-desc').textContent = TYPES[type].d; $('#n-dest').value = TYPES[type].dest; };
  $('#n-ok').onclick = () => { const d = newDossier({code: $('#n-code').value.trim(), type, dest: $('#n-dest').value}); S.dossiers[d.id] = d; S.cur = d.id; touch(d); closeModal(); go('mission'); };
}
function demo() {
  const d = newDossier({code: 'DEMO-01', type: 'complet'}); const m = d.meta;
  Object.assign(m, {d1: '2026-01-01', d2: '2026-09-30', dEnvoi: addDays(today(), -12), dRapport: addDays(today(), 18), auditeur: 'Auditeur', associe: 'Associé', contact: 'Madame la DRH', taux: 0.42});
  d.entites = [{code: 'ALP', siren: '000000001', ape: '7022Z', idcc: '1486', eff: '64', rem: 'Société fictive'}, {code: 'BOR', siren: '000000002', ape: '6202A', idcc: '1486', eff: '18', rem: 'Société fictive'}];
  ['P01', 'P02', 'P06', 'P07', 'P08', 'P17', 'P23', 'P24', 'P27', 'P49', 'P51', 'P52'].forEach(id => Object.assign(pS(d, id), {st: 'ok', dd: m.dEnvoi, dr: addDays(m.dEnvoi, 6)}));
  ['P20', 'P21', 'P26'].forEach(id => Object.assign(pS(d, id), {st: 'part', dd: m.dEnvoi, dr: addDays(m.dEnvoi, 8), com: 'Manque le 2e trimestre'}));
  ['P14', 'P15', 'P28', 'P31', 'P33'].forEach(id => Object.assign(pS(d, id), {st: 'dem', dd: m.dEnvoi}));
  Object.assign(pS(d, 'P50'), {st: 'dsn'}); Object.assign(pS(d, 'P30'), {st: 'na'}); Object.assign(pS(d, 'P41'), {st: 'abs', com: 'Pas de procédure formalisée'});
  [['C101', 'c'], ['C102', 'c'], ['C304', 's', 'CDD pour accroissement fréquents chez ALP'], ['C306', 'c'], ['C312', 'nc', '6 salariés au-delà du contingent de 220 h'], ['C419', 's', 'Taux FNAL à confirmer pour BOR']].forEach(([id, r, com]) => Object.assign(cS(d, id), {r, com: com || ''}));
  const k1 = newConstat(d, 'C312'); Object.assign(k1, {titre: 'Contingent annuel d\'heures supplémentaires dépassé', crit: 'Critique', ent: 'ALP', sal: '6 salariés', ecart: '180', mois: '9', constat: 'Six salariés dépassent le contingent de 220 heures sur la période, sans contrepartie obligatoire en repos.', reco: 'Attribuer la contrepartie obligatoire en repos et suivre le cumul mensuel.', resp: 'Paie client'});
  const k2 = newConstat(d, 'C304'); Object.assign(k2, {titre: 'Recours fréquent aux CDD pour accroissement d\'activité', crit: 'Significatif', ent: 'ALP', risque: 'Exécution du contrat', forfait: '9000', constat: 'Douze CDD successifs pour accroissement d\'activité sur des postes permanents.', reco: 'Documenter le motif de chaque contrat et envisager des CDI.', resp: 'RH'});
  k1.conf = 'Existence d\'un accord d\'entreprise fixant un autre contingent';
  const k3 = newConstat(d, 'C402'); Object.assign(k3, {titre: 'Taux horaires sous le minimum conventionnel', crit: 'Modéré', ent: 'BOR', sal: '2 salariés', ecart: '45', mois: '9', constat: 'Deux salariés ont un taux horaire de base inférieur au minimum de leur coefficient.', reco: 'Régulariser les salaires de base et vérifier la grille à chaque revalorisation.', resp: 'Paie client', conf: 'Classification retenue pour ces deux salariés'});
  const k4 = newConstat(d, 'C420'); Object.assign(k4, {titre: 'Classification conventionnelle absente de la DSN', crit: 'Amélioration', ent: 'ALP, BOR', constat: 'La rubrique de classification n\'est pas renseignée dans les DSN.', fond: 'Cahier technique DSN.', reco: 'Paramétrer la rubrique dans le logiciel de paie.', resp: 'Éditeur de paie'});
  d.constats.push(k1, k2, k3, k4);
  d.et.cadrage = {deb: addDays(today(), -20), ech: addDays(today(), -14), subs: {0: addDays(today(), -18), 1: addDays(today(), -16), 2: addDays(today(), -16), 3: addDays(today(), -15)}};
  d.et.collecte = {deb: m.dEnvoi, ech: addDays(today(), 3), subs: {0: m.dEnvoi, 1: addDays(m.dEnvoi, 6)}};
  d.et.controles = {ech: addDays(today(), 10), subs: {0: addDays(today(), -3)}};
  d.rv.push({id: uid(), t: 'Justifier le taux de charges retenu', cible: 'Constat 1', st: 'o', d: today(), ech: addDays(today(), 5)});
  log(d, 'Dossier d\'exemple créé (données fictives)');
  S.dossiers[d.id] = d; S.cur = d.id; touch(d); go('tableau');
}

/* ================== Liaison des champs ================== */
function getP(o, path) { return path.split('.').reduce((a, k) => a == null ? a : a[k], o); }
function setP(o, path, v) {
  const ks = path.split('.'); let a = o;
  ks.slice(0, -1).forEach(k => { if (a[k] == null) a[k] = {}; a = a[k]; }); a[ks.at(-1)] = v;
}
document.addEventListener('input', e => {
  const el = e.target;
  if (el.id === 'q') { ui.q = el.value; clearTimeout(ui.qT); ui.qT = setTimeout(() => { const pos = el.selectionStart; render(); const q = $('#q'); if (q) { q.focus(); q.setSelectionRange(pos, pos); } }, 200); return; }
  if (!el.dataset.b || el.type === 'checkbox') return;
  const d = D(); if (!d) return;
  setP(d, el.dataset.b, el.value); touch(d);
  if (el.dataset.cc) { const c = d.constats.find(x => x.id === el.dataset.cc); const box = document.querySelector(`[data-calc="box-${c.id}"]`); if (box) box.innerHTML = calcBox(d, c); const tt = document.querySelector(`[data-calc="tot-${c.id}"]`); if (tt) { const k = calc(d, c); tt.textContent = k.total ? eur(k.total) : 'non chiffré'; } }
  if (el.dataset.pv) { clearTimeout(pvT); pvT = setTimeout(refreshPreview, 200); }
  if (el.dataset.tid) { const id = el.dataset.tid, h = document.querySelector(`[data-ti="${id}"]`), tc = document.querySelector(`[data-tc="${id}"]`); if (h) h.textContent = el.value || 'Constat sans titre'; if (tc) tc.innerHTML = titleHint(el.value, id); }
  if (el.classList.contains('autog')) autoGrow(el);
});
// Titre : pas de retour à la ligne (Entrée valide), hauteur ajustée au contenu
document.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.classList && e.target.classList.contains('autog')) { e.preventDefault(); e.target.blur(); } });
document.addEventListener('change', e => {
  const el = e.target;
  if (el.id === 'entf') { ui.ent = el.value; render(); return; }
  if (el.id === 'file-json') { const f = el.files[0]; if (f) f.text().then(importJSON); el.value = ''; return; }
  if (el.id === 'file-xlsx') { const f = el.files[0]; if (f) f.arrayBuffer().then(b => importXlsx(b, ui.xlTarget)); el.value = ''; return; }
  if (!el.dataset.b || el.type === 'checkbox') return;
  const d = D(); if (!d) return;
  setP(d, el.dataset.b, el.value); touch(d);
  if (el.dataset.b === 'visa.date' && el.value) { log(d, 'Rapport visé par ' + (d.visa.nom || d.meta.associe || 'l\'associé')); markSub(d, 'redaction', 2); }
  const b = el.dataset.b;
  if (el.dataset.rr || /^(meta\.(eff|taux|d1|d2|dEnvoi|dLim|code)|entites\.\d+\.(eff|code))/.test(b)) render();
  else nav();
});

/* ================== Actions ================== */
const A = {
  go: el => { closeModal(); go(el.dataset.v); },
  fold: el => { const v = el.dataset.v; ui.fold.has(v) ? ui.fold.delete(v) : ui.fold.add(v); el.closest('.sec').classList.toggle('fold'); },
  toggle: el => { const v = el.dataset.v; ui.open.has(v) ? ui.open.delete(v) : ui.open.add(v); render(); },
  open: el => { S.cur = el.dataset.v; save(); go('tableau'); },
  new: () => newModal(), demo: () => demo(),
  dup: el => { const s = S.dossiers[el.dataset.v]; const d = JSON.parse(JSON.stringify(s)); d.id = uid(); d.meta.code = (d.meta.code || '') + ' (copie)'; d.visa = {nom: '', date: ''}; d.log = []; log(d, 'Dossier dupliqué depuis ' + (s.meta.code || 'sans code')); S.dossiers[d.id] = d; touch(d); render(); },
  del: el => { const d = S.dossiers[el.dataset.v]; confirmModal('Supprimer le dossier ' + (d.meta.code || ''), 'Le dossier sera effacé de ce navigateur et, si vous êtes connecté, de la sauvegarde en ligne. Exportez-le en JSON d\'abord si vous voulez le garder.', 'Supprimer', () => { delete S.dossiers[d.id]; (S.tomb = S.tomb || {})[d.id] = Date.now(); if (S.cur === d.id) S.cur = null; save(); cloudQueue(d.id); render(); toast('Dossier supprimé', () => { S.dossiers[d.id] = d; delete S.tomb[d.id]; touch(d); render(); }); }); },
  'exp-json': el => exportJSON(el.dataset.v),
  'kit-dossier': async () => { const d = D(); if (!d) return; try { await saveFile(fname(d, 'xlsx', 'kit'), 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', await toKitXLSX(d)); log(d, 'Kit Excel exporté'); touch(d); } catch (e) { console.error(e); toast('Export impossible : ' + (e.message || e)); } },
  'kit-xlsx': () => { const b = atob(KIT_XLSX), a = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) a[i] = b.charCodeAt(i); saveFile('Kit_audit_social_v2_vierge.xlsx', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', new Blob([a], {type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'})); },
  'imp-json': () => $('#file-json').click(),
  'imp-xlsx': el => { ui.xlTarget = el.dataset.v; $('#file-xlsx').click(); },
  log: () => { ui.pan = !ui.pan; renderPan(); },
  type: el => { const d = D(), t = el.dataset.v; d.meta.type = t; d.meta.mods = {...TYPES[t].mods}; log(d, 'Type de mission : ' + TYPES[t].l); touch(d); render(); },
  mod: el => { const d = D(), k = el.dataset.v; d.meta.mods[k] = !d.meta.mods[k]; touch(d); render(); },
  bloc: el => { const d = D(), k = el.dataset.v; d.meta.blocOff[k] = !d.meta.blocOff[k]; touch(d); render(); },
  dom: el => { const d = D(), k = el.dataset.v; d.meta.domOff[k] = !d.meta.domOff[k]; touch(d); render(); },
  'ent-add': () => { const d = D(); d.entites.push({code: '', siren: '', ape: '', idcc: '', eff: '', rem: ''}); touch(d); render(); const ins = document.querySelectorAll('input[data-b$=".code"]'); if (ins.length) ins[ins.length - 1].focus(); },
  'ent-del': el => { const d = D(), i = +el.dataset.v, e = d.entites[i]; d.entites.splice(i, 1); touch(d); render(); toast('Société retirée', () => { d.entites.splice(i, 0, e); touch(d); render(); }); },
  submode: el => { const d = D(), e = ETAPES.find(x => x.k === el.dataset.v), j = +el.dataset.j; const s = d.et[e.k] = d.et[e.k] || {}; s.off = s.off || {}; const cur = subMode(d, e, j), nx = {req: 'opt', opt: 'na', na: 'req'}[cur]; s.off[j] = nx; if (nx === 'na' && s.subs) delete s.subs[j]; log(d, e.l + ' : « ' + e.subs[j] + ' » ' + {req: 'obligatoire', opt: 'facultative', na: 'sans objet'}[nx]); touch(d); render(); },
  etna: el => { const d = D(), e = ETAPES.find(x => x.k === el.dataset.v); const s = d.et[e.k] = d.et[e.k] || {}; s.na = !s.na; log(d, 'Étape « ' + e.l + ' » ' + (s.na ? 'non applicable' : 'réactivée')); touch(d); render(); },
  sub: el => { const d = D(), e = ETAPES.find(x => x.k === el.dataset.v), j = +el.dataset.j; const s = d.et[e.k] = d.et[e.k] || {}; s.subs = s.subs || {}; if (s.subs[j]) delete s.subs[j]; else { s.subs[j] = today(); log(d, e.l + ' : ' + e.subs[j]); } touch(d); render(); },
  pf: el => { ui.pf = el.dataset.v; render(); }, cf: el => { ui.cf = el.dataset.v; render(); },
  ptick: el => { const d = D(), id = el.dataset.v, x = pS(d, id); const was = ['ok', 'dsn'].includes(x.st); x.st = was ? 'dem' : 'ok'; if (!was) x.dr = x.dr || today(); log(d, id + ' : ' + pst(x.st)[1].toLowerCase()); touch(d); render(); },
  pset: el => { const d = D(), id = el.dataset.v, x = pS(d, id); x.st = el.dataset.s; if (['ok', 'part', 'dsn'].includes(x.st)) x.dr = x.dr || today(); if (x.st === 'dem') x.dd = x.dd || today(); log(d, id + ' : ' + pst(x.st)[1].toLowerCase()); touch(d); render(); },
  pbulk: el => { const G = ui.pgrp && ui.pgrp[+el.dataset.v]; if (!G || !G.ids.length) return;
    modal(`<div class="modal" style="max-width:520px"><div class="modal-h"><h3>État du bloc « ${esc(G.g)} »</h3><button class="icon" data-act="close" aria-label="Fermer">${IC.x}</button></div><div class="modal-b">
      <p class="small muted" style="margin:0 0 12px">L'état choisi s'applique aux ${plural(G.ids.length, 'pièce affichée', 'pièces affichées')} de ce bloc${ui.q || ui.pf !== 'all' || ui.ent ? ' (selon le filtre en cours)' : ''}. Vous pourrez annuler juste après.</p>
      <div class="states">${PST.map(s => `<button class="chip c-${s[2]}" data-act="pbulk-set" data-v="${el.dataset.v}" data-s="${s[0]}">${s[1]}</button>`).join('')}</div>
      <div style="border-top:1px solid var(--line);margin-top:14px;padding-top:12px"><b class="small">Assumer les pièces manquantes ou partielles du bloc</b><div class="small muted" style="margin:2px 0 8px">Elles gardent leur état mais ne bloquent plus la suite et sortent des relances.</div>
        <label class="fld"><span>Motif</span><input id="pbulk-m" placeholder="ex. non déterminant pour les contrôles de ce bloc"></label><button class="btn sm" style="margin-top:8px" data-act="pbulk-asm" data-v="${el.dataset.v}">Assumer et poursuivre</button></div></div></div>`); },
  'pbulk-set': el => { const G = ui.pgrp && ui.pgrp[+el.dataset.v]; if (!G) return; const d = D(), st = el.dataset.s, t = today(), old = {};
    G.ids.forEach(id => { const x = pS(d, id); old[id] = {st: x.st || '', dd: x.dd || '', dr: x.dr || ''}; x.st = st; if (['ok', 'part', 'dsn'].includes(st)) x.dr = x.dr || t; if (st === 'dem') x.dd = x.dd || t; });
    if (st === 'dem' && !d.meta.dEnvoi) d.meta.dEnvoi = t;
    log(d, G.g + ' : ' + plural(G.ids.length, 'pièce') + ' passée(s) à « ' + pst(st)[1].toLowerCase() + ' »'); touch(d); closeModal(); render();
    toast(plural(G.ids.length, 'pièce') + ' : ' + pst(st)[1].toLowerCase(), () => { Object.entries(old).forEach(([id, o]) => Object.assign(pS(d, id), o)); log(d, G.g + ' : changement d\'état annulé'); touch(d); render(); }); },
  'pasm-set': el => { const d = D(), id = el.dataset.v, inp = document.getElementById('pasm-' + id), m = inp ? inp.value.trim() : ''; const x = pS(d, id);
    x.asm = {d: today(), m}; log(d, id + ' : pièce assumée (' + pst(x.st)[1].toLowerCase() + ')' + (m ? ' : ' + m : '')); touch(d); render(); },
  'pasm-del': el => { const d = D(), id = el.dataset.v, x = pS(d, id), old = x.asm; delete x.asm; log(d, id + ' : pièce de nouveau attendue'); touch(d); render(); toast('Pièce de nouveau attendue', () => { x.asm = old; touch(d); render(); }); },
  'pbulk-asm': el => { const G = ui.pgrp && ui.pgrp[+el.dataset.v]; if (!G) return; const d = D(), m = ($('#pbulk-m') || {}).value || '', t = today();
    const ids = G.ids.filter(id => ['', 'dem', 'part', 'abs'].includes(pS(d, id).st || '') && !pAsm(d, id)); if (!ids.length) { toast('Aucune pièce manquante ou partielle dans ce bloc.'); return; }
    ids.forEach(id => pS(d, id).asm = {d: t, m: m.trim()}); log(d, G.g + ' : ' + plural(ids.length, 'pièce assumée', 'pièces assumées') + (m.trim() ? ' (' + m.trim() + ')' : '')); touch(d); closeModal(); render();
    toast(plural(ids.length, 'pièce assumée', 'pièces assumées'), () => { ids.forEach(id => delete pS(d, id).asm); touch(d); render(); }); },
  'bulk-dem': () => { const d = D(), s = stats(d), t = today(); s.aDemander.forEach(p => Object.assign(pS(d, p.id), {st: 'dem', dd: t})); if (!d.meta.dEnvoi) d.meta.dEnvoi = t; markSub(d, 'collecte', 0); log(d, plural(s.aDemander.length, 'pièce') + ' marquée(s) comme demandées'); touch(d); render(); },
  'xp-add': () => {
    modal(`<div class="modal"><div class="modal-h"><h3>Ajouter une pièce</h3><button class="icon" data-act="close" aria-label="Fermer">${IC.x}</button></div><div class="modal-b">
      <label class="fld"><span>Pièce</span><input id="x-lib" placeholder="ex. Plannings des repas du personnel"></label><label class="fld"><span>Précisions</span><input id="x-prec"></label>
      <label class="fld"><span>Domaine</span><select id="x-dom">${DOMS.map(x => `<option>${esc(x)}</option>`).join('')}</select></label></div>
      <div class="modal-f"><span class="sp"></span><button class="btn" data-act="close">Annuler</button><button class="btn primary" id="x-ok">Ajouter</button></div></div>`);
    $('#x-ok').onclick = () => { const d = D(), lib = $('#x-lib').value.trim(); if (!lib) return; const id = 'X' + pad(d.xp.length + 1); d.xp.push({id, dom: $('#x-dom').value, lib, prec: $('#x-prec').value.trim(), mod: 'Socle', seuil: 0, x: 1}); log(d, 'Pièce ajoutée : ' + lib); touch(d); closeModal(); render(); };
  },
  'xp-del': el => { const d = D(); d.xp = d.xp.filter(p => p.id !== el.dataset.v); delete d.pc[el.dataset.v]; touch(d); render(); },
  'xc-add': () => {
    modal(`<div class="modal"><div class="modal-h"><h3>Ajouter un contrôle</h3><button class="icon" data-act="close" aria-label="Fermer">${IC.x}</button></div><div class="modal-b">
      <label class="fld"><span>Contrôle à réaliser</span><input id="y-ctl"></label><label class="fld"><span>Thème</span><input id="y-th"></label>
      <label class="fld"><span>Attendu (règle)</span><input id="y-att"></label><label class="fld"><span>Source</span><input id="y-src" placeholder="C. trav., …"></label>
      <div class="grid"><label class="fld"><span>Bloc</span><select id="y-bloc">${BLOCS.map(x => `<option>${esc(x)}</option>`).join('')}</select></label><label class="fld"><span>Risque</span><select id="y-r">${RISQUES.map(x => `<option>${x[0]}</option>`).join('')}</select></label></div></div>
      <div class="modal-f"><span class="sp"></span><button class="btn" data-act="close">Annuler</button><button class="btn primary" id="y-ok">Ajouter</button></div></div>`);
    $('#y-ok').onclick = () => { const d = D(), ctl = $('#y-ctl').value.trim(); if (!ctl) return; const id = 'CX' + pad(d.xc.length + 1); d.xc.push({id, bloc: $('#y-bloc').value, theme: $('#y-th').value.trim() || 'Contrôle ajouté', ctl, att: $('#y-att').value.trim(), src: $('#y-src').value.trim(), pieces: '', pop: '', risque: $('#y-r').value, mod: 'Socle', seuil: 0, dsn: '', x: 1}); log(d, 'Contrôle ajouté : ' + ctl); touch(d); closeModal(); render(); };
  },
  'xc-del': el => { const d = D(); d.xc = d.xc.filter(c => c.id !== el.dataset.v); delete d.ct[el.dataset.v]; touch(d); render(); },
  ctick: el => { const d = D(), id = el.dataset.v, x = cS(d, id); x.r = ['c', 's', 'nc'].includes(x.r) ? 'nt' : 'c'; log(d, id + ' : ' + cres(x.r)[1].toLowerCase()); touch(d); render(); },
  crev: el => { const d = D(), id = el.dataset.v, x = cS(d, id); if (el.checked) { x.rev = {d: today(), by: d.meta.auditeur || ''}; log(d, id + ' : revu par l\'auditeur'); } else { delete x.rev; log(d, id + ' : revue retirée'); } touch(d); render(); return 'pass'; },
  'crev-bloc': el => { const G = ui.cgrp && ui.cgrp[+el.dataset.v]; if (!G) return; const d = D(), t = today(), on = el.checked;
    const prev = G.ids.map(id => [id, cS(d, id).rev]), ids = G.ids.filter(id => on ? !cS(d, id).rev : !!cS(d, id).rev); if (!ids.length) { render(); return; }
    ids.forEach(id => { if (on) cS(d, id).rev = {d: t, by: d.meta.auditeur || ''}; else delete cS(d, id).rev; });
    const msg = on ? plural(ids.length, 'contrôle revu', 'contrôles revus') : plural(ids.length, 'revue retirée', 'revues retirées');
    log(d, G.g + ' : ' + msg); touch(d); render();
    toast(msg, () => { prev.forEach(([id, r]) => { if (r) cS(d, id).rev = r; else delete cS(d, id).rev; }); touch(d); render(); }); return 'pass'; },
  cset: el => { const d = D(), id = el.dataset.v, x = cS(d, id); x.r = el.dataset.s; log(d, id + ' : ' + cres(x.r)[1].toLowerCase()); touch(d); render(); },
  goctl: el => { const id = el.dataset.v; ui.cf = 'all'; ui.q = ''; ui.open.add('c' + id); const c = allC(D()).find(x => x.id === id); if (c) ui.fold.delete('c-' + c.bloc); closeModal(); go('controles'); setTimeout(() => { const t = document.getElementById('ctl-' + id); if (t) t.scrollIntoView({block: 'center'}); }, 60); },
  gocst: el => { const id = el.dataset.v; ui.open.add('k' + id); go('constats'); setTimeout(() => { const t = document.getElementById('cst-' + id); if (t) t.scrollIntoView({block: 'start'}); }, 60); },
  'cst-from': el => { const d = D(), c = newConstat(d, el.dataset.v); d.constats.push(c); log(d, 'Constat ouvert depuis ' + el.dataset.v); touch(d); A.gocst({dataset: {v: c.id}}); },
  'cst-new': () => { const d = D(), c = newConstat(d, ''); d.constats.push(c); log(d, 'Nouveau constat'); touch(d); ui.open.add('k' + c.id); render(); setTimeout(() => { const t = document.getElementById('cst-' + c.id); if (t) { t.scrollIntoView({block: 'start'}); const i = t.querySelector('input'); if (i) i.focus(); } }, 50); },
  'cst-del': el => { const d = D(), i = +el.dataset.v, c = d.constats[i]; d.constats.splice(i, 1); log(d, 'Constat supprimé : ' + (c.titre || '')); touch(d); render(); toast('Constat supprimé', () => { d.constats.splice(i, 0, c); touch(d); render(); }); },
  'cst-up': el => { const d = D(), i = +el.dataset.v; if (!i) return; [d.constats[i - 1], d.constats[i]] = [d.constats[i], d.constats[i - 1]]; touch(d); render(); },
  'short-one': el => { const d = D(), c = d.constats.find(x => x.id === el.dataset.v); if (!c) return; const old = {titre: c.titre, constat: c.constat};
    if (!shortenConstat(c)) { toast('Ce titre ne peut pas être raccourci automatiquement.'); return; } log(d, 'Titre raccourci : ' + c.titre); touch(d); render(); toast('Titre raccourci', () => { Object.assign(c, old); touch(d); render(); }); },
  'short-all': () => { const d = D(), old = d.constats.map(c => ({c, titre: c.titre, constat: c.constat})); let n = 0;
    d.constats.forEach(c => { if ((c.titre || '').length > TITLE_MAX && shortenConstat(c)) n++; });
    if (!n) { toast('Aucun titre à raccourcir.'); return; } log(d, plural(n, 'titre raccourci', 'titres raccourcis')); touch(d); render();
    toast(plural(n, 'titre raccourci', 'titres raccourcis') + ' ; le détail est passé dans « Constat »', () => { old.forEach(o => { o.c.titre = o.titre; o.c.constat = o.constat; }); touch(d); render(); }); },
  'sort-cst': () => { const d = D(); d.constats.sort((a, b) => CRIT.findIndex(k => k[0] === a.crit) - CRIT.findIndex(k => k[0] === b.crit) || calc(d, b).total - calc(d, a).total); log(d, 'Constats triés par criticité'); touch(d); render(); },
  mail: el => mailModal(el.dataset.v),
  'mail-copy': el => { copyText($('#m-subj').value + '\n\n' + $('#m-body').value); mailDone(el.dataset.v); },
  'mail-done': el => { setTimeout(() => mailDone(el.dataset.v), 50); return 'pass'; },
  close: () => { ui.cloudOpen = false; closeModal(); render(); },
  ovl: (el, e) => { if (e.target === el) { ui.cloudOpen = false; closeModal(); render(); } },
  cp: () => copyText($('#cp-t').value),
  rok: el => { const d = D(), k = el.dataset.v; d.redac.ok = d.redac.ok || {}; const l = (REDAC.find(r => r[0] === k) || [, k])[1];
    if (el.checked) { d.redac.ok[k] = {d: today(), t: d.redac[k] || ''}; log(d, 'Rédaction : bloc « ' + l + ' » validé'); } else { delete d.redac.ok[k]; log(d, 'Rédaction : validation du bloc « ' + l + ' » retirée'); }
    touch(d); render(); return 'pass'; },
  rinc: el => { const d = D(); d.redac.inc[el.dataset.v] = el.checked; touch(d); render(); return 'pass'; },
  rclr: el => { const d = D(), k = el.dataset.v, old = d.redac[k] || ''; if (!old.trim()) { toast('Ce bloc est déjà vide.'); return; } d.redac[k] = ''; touch(d); render();
    toast('Texte effacé : ' + (REDAC.find(r => r[0] === k) || [, k])[1], () => { d.redac[k] = old; touch(d); render(); }); },
  'rclr-all': () => { const d = D(), old = {}; REDAC.forEach(([k]) => { if ((d.redac[k] || '').trim()) old[k] = d.redac[k]; }); const n = Object.keys(old).length; if (!n) { toast('Aucun texte à effacer.'); return; }
    confirmModal('Effacer tous les textes ?', 'Les ' + n + ' blocs rédigés seront vidés. Les tableaux repris automatiquement ne changent pas. Vous pourrez annuler juste après.', 'Tout effacer', () => { Object.keys(old).forEach(k => d.redac[k] = ''); log(d, 'Textes de rédaction effacés (' + n + ' blocs)'); touch(d); render();
      toast(plural(n, 'bloc vidé', 'blocs vidés'), () => { Object.assign(d.redac, old); touch(d); render(); }); }); },
  'rprop-all': () => { const d = D(), blocks = rdBlocks(d).filter(b => b.inc);
    const props = {}; blocks.forEach(b => { const p = proposal(d, b.k); if (p) props[b.k] = p; });
    const empty = Object.keys(props).filter(k => !(d.redac[k] || '').trim()), diff = Object.keys(props).filter(k => (d.redac[k] || '').trim() && d.redac[k].trim() !== props[k].trim());
    const apply = keys => { if (!keys.length) { toast('Aucun bloc à remplir.'); return; } const old = {}; keys.forEach(k => { old[k] = d.redac[k] || ''; d.redac[k] = props[k]; });
      log(d, 'Textes proposés insérés (' + plural(keys.length, 'bloc') + ')'); touch(d); closeModal(); render();
      toast(plural(keys.length, 'bloc rempli', 'blocs remplis'), () => { Object.assign(d.redac, old); touch(d); render(); }); };
    if (!diff.length) { apply(empty); return; }
    modal(`<div class="modal"><div class="modal-h"><h3>Proposer tous les textes</h3><button class="icon" data-act="close" aria-label="Fermer">${IC.x}</button></div><div class="modal-b"><p style="margin:0">${plural(diff.length, 'bloc contient', 'blocs contiennent')} déjà un texte saisi${empty.length ? ', ' + plural(empty.length, 'bloc est vide', 'blocs sont vides') : ''}. Vous pourrez annuler juste après.</p></div>
      <div class="modal-f"><span class="sp"></span>${empty.length ? `<button class="btn" id="rp-empty">Remplir les ${plural(empty.length, 'bloc vide', 'blocs vides')}</button>` : ''}<button class="btn danger" id="rp-all">Tout remplacer</button></div></div>`);
    if (empty.length) $('#rp-empty').onclick = () => apply(empty);
    $('#rp-all').onclick = () => apply(empty.concat(diff)); },
  rprop: el => { const d = D(), k = el.dataset.v, cur = (d.redac[k] || '').trim(), p = proposal(d, k);
    const apply = () => { d.redac[k] = p; touch(d); render(); };
    if (cur && cur !== p) confirmModal('Remplacer le texte ?', 'Le bloc contient déjà un texte. Le premier jet proposé le remplacera.', 'Remplacer', apply); else apply(); },
  'rv-add': () => { const d = D(), t = $('#rv-t').value.trim(); if (!t) return; d.rv.push({id: uid(), t, cible: $('#rv-c').value.trim(), ech: $('#rv-e').value, st: 'o', d: today()}); if (d.visa.date) { d.visa.date = ''; } log(d, 'Point de revue ouvert : ' + t); touch(d); render(); },
  'rv-tg': el => { const d = D(), r = d.rv.find(x => x.id === el.dataset.v); r.st = r.st === 'l' ? 'o' : 'l'; r.dl = r.st === 'l' ? today() : ''; log(d, 'Point de revue ' + (r.st === 'l' ? 'levé' : 'rouvert') + ' : ' + r.t); if (!d.rv.some(x => x.st !== 'l')) markSub(d, 'redaction', 1); touch(d); render(); return 'pass'; },
  'rv-del': el => { const d = D(); d.rv = d.rv.filter(x => x.id !== el.dataset.v); touch(d); render(); },
  export: el => exportReport(el.dataset.v),
  print: () => { $('#print').innerHTML = '<div class="doc">' + toHTML(buildReport(D())) + '</div>'; window.print(); }
};
/* ================== Synchronisation Firebase ================== */
const FB_VER = '10.14.1';
const PAGES_URL = 'https://lasiatdescotisations.github.io/assistant-audit-social/';
const inFrame = window.self !== window.top;
const C = {cfg: null, auth: null, db: null, user: null, st: 'off', msg: '', unsub: null, pend: new Set(), t: null, enc: {}};
function cloudCfg() { try { const o = JSON.parse(localStorage.getItem(STORE + '-fb') || 'null'); if (o && o.apiKey) return o; } catch (e) {} return (typeof FB_DEFAULT !== 'undefined' && FB_DEFAULT && FB_DEFAULT.apiKey) ? FB_DEFAULT : null; }
function loadScript(src) { return new Promise((res, rej) => { const s = document.createElement('script'); s.src = src; s.onload = res; s.onerror = () => rej(new Error('Firebase injoignable (hors ligne ?)')); document.head.appendChild(s); }); }
const errMsg = e => e && e.code === 'permission-denied' ? 'accès refusé par les règles Firestore (adresse non autorisée ?)' : (e && (e.message || e.code)) || String(e);
function setCloud(st, msg = '') {
  C.st = st; C.msg = msg;
  const b = $('#cloud-btn'); if (b) { b.className = 'icon cloud st-' + st; b.title = {off: 'Synchronisation non configurée', file: 'Synchronisation disponible depuis l\'adresse github.io', frame: 'Synchronisation indisponible dans l\'aperçu', out: 'Non connecté : cliquez pour vous connecter', busy: msg || 'Synchronisation…', ok: 'Synchronisé avec ' + (C.user ? C.user.email : ''), err: 'Erreur : ' + msg}[st] || ''; }
  const sy = $('#sync'); if (sy && storageOk) { sy.className = 'sync' + (st === 'busy' ? ' busy' : st === 'err' ? ' err' : ''); sy.querySelector('span').textContent = st === 'ok' ? 'Synchronisé' : st === 'busy' ? (msg || 'Synchronisation…') : st === 'err' ? 'Hors synchronisation' : 'Enregistré sur ce poste'; }
  if (ui.cloudOpen) cloudModal();
}
async function cloudInit() {
  if (inFrame) return setCloud('frame');
  if (location.protocol === 'file:') return setCloud('file');
  C.cfg = cloudCfg(); if (!C.cfg) return setCloud('off');
  setCloud('busy', 'Connexion…');
  try {
    if (!window.firebase) { const b = 'https://www.gstatic.com/firebasejs/' + FB_VER + '/'; await loadScript(b + 'firebase-app-compat.js'); await loadScript(b + 'firebase-auth-compat.js'); await loadScript(b + 'firebase-firestore-compat.js'); }
    if (!firebase.apps.length) firebase.initializeApp(C.cfg);
    C.auth = firebase.auth(); C.db = firebase.firestore();
    C.auth.onAuthStateChanged(u => { C.user = u; stopListen(); if (!u) return setCloud('out'); cloudStart(); });
  } catch (e) { setCloud('err', errMsg(e)); }
}
const col = () => C.db.collection('users/' + C.user.uid + '/dossiers');
function stopListen() { if (C.unsub) { C.unsub(); C.unsub = null; } }
async function applyRemote(id, r, key) {
  const l = S.dossiers[id], lts = l ? (l.ts || 0) : ((S.tomb || {})[id] || 0);
  if (r.ct && !key) { if (!r.del) C.enc[id] = r; return false; }
  delete C.enc[id];
  if ((r.ts || 0) <= lts) return false;
  if (r.del) { if (l) { delete S.dossiers[id]; if (S.cur === id) S.cur = null; } (S.tomb = S.tomb || {})[id] = r.ts; save(); return true; }
  try { const d = r.ct ? await dec(key, r) : JSON.parse(r.data); normalize(d); d.ts = r.ts; S.dossiers[id] = d; if (S.tomb) delete S.tomb[id]; save(); return true; }
  catch (e) { console.warn('Dossier en ligne illisible', id, e); return false; }
}
async function cloudStart() {
  setCloud('busy', 'Synchronisation…');
  try {
    const snap = await col().get(), remote = {};
    snap.docs.forEach(doc => { if (doc.id !== '_') remote[doc.id] = doc.data(); });
    for (const id in remote) await applyRemote(id, remote[id]);
    for (const id in S.dossiers) { const r = remote[id]; if (!r || r.ct || (S.dossiers[id].ts || 0) > (r.ts || 0)) C.pend.add(id); }
    for (const id in (S.tomb || {})) if (!remote[id] || !remote[id].del) C.pend.add(id);
    await flush();
    stopListen();
    C.unsub = col().onSnapshot(s => {
      s.docChanges().forEach(ch => { if (ch.type !== 'removed' && !ch.doc.metadata.hasPendingWrites) applyRemote(ch.doc.id, ch.doc.data()).then(c => { if (c) softRender(); }); });
    }, e => setCloud('err', errMsg(e)));
    if (S.cur && !S.dossiers[S.cur]) S.cur = null;
    render(); setCloud('ok');
    if (Object.keys(C.enc).length) toast(plural(Object.keys(C.enc).length, 'dossier chiffré') + ' par l\'ancienne version à récupérer', () => cloudModal(), 'Récupérer');
  } catch (e) { setCloud('err', errMsg(e)); }
}
function softRender() {
  const a = document.activeElement;
  if (a && /INPUT|TEXTAREA|SELECT/.test(a.tagName) && $('#main').contains(a)) { toast('Dossiers mis à jour depuis un autre poste', () => render(), 'Afficher'); return; }
  if (!D() && view !== 'dossiers') return go('dossiers');
  render();
}
function cloudQueue(id) { if (!C.user) return; C.pend.add(id); clearTimeout(C.t); C.t = setTimeout(flush, 1500); setCloud('busy', 'Envoi…'); }
async function flush() {
  if (!C.user) return;
  const ids = [...C.pend]; C.pend.clear();
  try {
    for (const id of ids) {
      const d = S.dossiers[id];
      if (d) await col().doc(id).set({data: JSON.stringify(d), code: d.meta.code || '', ts: d.ts || Date.now(), v: VERSION});
      else if ((S.tomb || {})[id]) await col().doc(id).set({del: true, ts: S.tomb[id]});
    }
    setCloud('ok');
  } catch (e) { ids.forEach(i => C.pend.add(i)); setCloud('err', /exceeds|too large|1048/i.test(e.message || '') ? 'dossier trop volumineux pour Firestore (1 Mo)' : errMsg(e)); }
}
/* Reprise des dossiers chiffrés envoyés par la version 0.2.0 (phrase secrète) */
function b64d(s) { const b = atob(s), a = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) a[i] = b.charCodeAt(i); return a; }
async function derive(pass, salt) {
  const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(pass), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey({name: 'PBKDF2', salt, iterations: 310000, hash: 'SHA-256'}, base, {name: 'AES-GCM', length: 256}, false, ['decrypt']);
}
async function dec(key, o) { const pt = await crypto.subtle.decrypt({name: 'AES-GCM', iv: b64d(o.iv)}, key, b64d(o.ct)); return JSON.parse(new TextDecoder().decode(pt)); }
async function recoverEnc(pass) {
  const u = await C.db.doc('users/' + C.user.uid).get(); if (!u.exists || !u.data().salt) throw new Error('Aucune phrase secrète enregistrée pour ce compte');
  const key = await derive(pass, b64d(u.data().salt));
  try { if ((await dec(key, u.data().chk)).ok !== 'antevorta-audit') throw 0; } catch (e) { throw new Error('Phrase secrète incorrecte'); }
  for (const [id, r] of Object.entries(C.enc)) { delete S.dossiers[id]; await applyRemote(id, r, key); if (S.dossiers[id]) { S.dossiers[id].ts = Date.now(); C.pend.add(id); } }
  await flush(); render(); toast('Dossiers récupérés et réenregistrés sans chiffrement');
}
function parseCfg(t) {
  const o = {}; String(t).replace(/["']?(\w+)["']?\s*:\s*["']([^"']+)["']/g, (_, k, v) => { o[k] = v; });
  return o.apiKey && o.projectId && o.authDomain ? {apiKey: o.apiKey, authDomain: o.authDomain, projectId: o.projectId, storageBucket: o.storageBucket || '', messagingSenderId: o.messagingSenderId || '', appId: o.appId || ''} : null;
}
function cloudModal() {
  ui.cloudOpen = true; const st = C.st, u = C.user, nEnc = Object.keys(C.enc).length;
  const stLbl = {ok: '<span class="chip c-ok">Synchronisé</span>', busy: '<span class="chip c-ask">' + esc(C.msg || 'Synchronisation…') + '</span>', err: '<span class="chip c-late">Erreur</span>'}[st] || '';
  let b = '';
  if (st === 'frame' || st === 'file') b = `<div class="info">La synchronisation entre postes fonctionne depuis l'adresse en ligne de l'assistant : <a href="${PAGES_URL}" target="_blank" rel="noopener">${PAGES_URL}</a>${st === 'frame' ? '. L\'aperçu Claude bloque les connexions vers Firebase.' : '. Le fichier ouvert en local reste utilisable hors ligne, avec ses données propres à ce poste.'}</div>`;
  else if (st === 'off') b = `<div class="info">Aucun projet Firebase n'est configuré. Collez ici le bloc <code>firebaseConfig</code> de la console Firebase (Paramètres du projet › Vos applications). Il n'est pas secret.</div><textarea id="fb-cfg" style="font-family:var(--mono);font-size:12px"></textarea><div><button class="btn primary" data-act="fb-save">Enregistrer la configuration</button></div>`;
  else if (st === 'out' || (st === 'busy' && !u)) b = `<p style="margin:0">Connectez-vous avec votre compte Google pour retrouver vos dossiers sur tous vos postes.</p><div><button class="btn primary" data-act="fb-in" ${st === 'busy' ? 'disabled' : ''}>Se connecter avec Google</button></div>`;
  else b = `<dl class="kv"><dt>Compte</dt><dd>${esc(u ? u.email : '—')}</dd><dt>État</dt><dd>${stLbl}${st === 'err' ? ' <span class="small">' + esc(C.msg) + '</span>' : ''}</dd><dt>Dossiers</dt><dd>${Object.keys(S.dossiers).length} sur ce poste</dd><dt>Stockage</dt><dd>Firestore, région Europe. Seul votre compte y accède (règles d'accès du projet).</dd></dl>
    ${nEnc ? `<div class="info warn">${plural(nEnc, 'dossier a été envoyé chiffré', 'dossiers ont été envoyés chiffrés')} par la version précédente. Saisissez la phrase secrète choisie alors pour ${nEnc > 1 ? 'les' : 'le'} récupérer ; ${nEnc > 1 ? 'ils seront réenregistrés' : 'il sera réenregistré'} sans chiffrement.</div>
      <div class="grid"><label class="fld w2"><span>Ancienne phrase secrète</span><input type="password" id="fb-old"></label></div><div id="fb-err" class="small" style="color:var(--stop)"></div><div><button class="btn primary" data-act="fb-recover">Récupérer</button></div>` : ''}
    <div class="lnk"><button class="btn" data-act="fb-sync">Synchroniser maintenant</button><button class="btn" data-act="fb-out">Se déconnecter</button></div>`;
  const adv = `<details class="small muted"><summary>Options avancées</summary><div class="lnk" style="margin-top:8px">${C.cfg && st !== 'frame' ? '<button class="btn sm" data-act="fb-reset">Changer de projet Firebase</button>' : ''}<button class="btn sm danger" data-act="wipe">Effacer les dossiers de ce poste</button></div></details>`;
  modal(`<div class="modal"><div class="modal-h"><h3>Compte et synchronisation</h3><button class="icon" data-act="close" aria-label="Fermer">${IC.x}</button></div><div class="modal-b">${b}
    <p class="small muted" style="margin:0">Les dossiers restent aussi enregistrés dans ce navigateur : sur un poste partagé, déconnectez-vous et effacez-les après usage. L'export JSON reste la sauvegarde de secours.</p>${adv}</div></div>`);
}
Object.assign(A, {
  cloud: () => cloudModal(),
  'fb-save': () => { const c = parseCfg($('#fb-cfg').value); if (!c) { toast('Configuration incomplète : il faut au moins apiKey, authDomain et projectId'); return; } try { localStorage.setItem(STORE + '-fb', JSON.stringify(c)); } catch (e) {} location.reload(); },
  'fb-reset': () => confirmModal('Changer de projet Firebase', 'La configuration de ce poste sera effacée ; la page se recharge. Les dossiers locaux sont conservés.', 'Effacer la configuration', () => { try { localStorage.removeItem(STORE + '-fb'); } catch (e) {} location.reload(); }),
  'fb-in': async () => { try { await C.auth.signInWithPopup(new firebase.auth.GoogleAuthProvider()); } catch (e) { if (e.code !== 'auth/popup-closed-by-user' && e.code !== 'auth/cancelled-popup-request') toast('Connexion impossible : ' + errMsg(e)); } },
  'fb-out': async () => { await C.auth.signOut(); toast('Déconnecté. Les dossiers restent sur ce poste.'); },
  'fb-sync': () => cloudStart(),
  'fb-recover': async () => { const err = $('#fb-err'); err.textContent = 'Déchiffrement…'; try { await recoverEnc($('#fb-old').value); } catch (e) { const x = $('#fb-err'); if (x) x.textContent = errMsg(e); } },
  wipe: () => confirmModal('Effacer les dossiers de ce poste', 'Les dossiers enregistrés dans ce navigateur seront supprimés. Ceux synchronisés restent en ligne et reviendront à la prochaine connexion.', 'Effacer', () => { S = {v: 1, cur: null, dossiers: {}}; try { localStorage.removeItem(STORE); } catch (e) {} go('dossiers'); render(); toast('Dossiers effacés de ce poste'); })
});

document.addEventListener('click', e => {
  const el = e.target.closest('[data-act]'); if (!el) return;
  const lb = e.target.closest('label'); if (lb && el.contains(lb) && lb !== el) return; // clic sur le libellé d'une case : laisser le navigateur cocher la case
  const f = A[el.dataset.act]; if (!f) return;
  const r = f(el, e);
  if (r !== 'pass' && el.tagName !== 'INPUT') e.preventDefault();
});
document.addEventListener('keydown', e => {
  if (e.key === 'Escape') { if ($('#modal').innerHTML) { ui.cloudOpen = false; closeModal(); render(); } else if (ui.pan) { ui.pan = false; renderPan(); } }
  if (e.key === 'Enter' && e.target.classList && e.target.classList.contains('tile')) e.target.click();
  if (e.key === 'Enter' && e.target.id === 'rv-t') A['rv-add']();
});
window.addEventListener('hashchange', route);
window.addEventListener('storage', e => { if (e.key === STORE) { load(); render(); } });

$('#ver').textContent = 'Alpha ' + VERSION;
load();
if (S.cur && !S.dossiers[S.cur]) S.cur = null;
route();
cloudInit();
}
