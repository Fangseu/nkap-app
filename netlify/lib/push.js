// ================================================================
// Nkap. — module commun d'envoi des notifications push (Web Push)
// Utilisé par les fonctions push-evenement, rappels-quotidiens, rappel-reunion-2h.
// Hors du dossier functions/ : ce n'est pas une fonction, esbuild l'embarque.
// Variables : SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY,
//             PUSH_WEBHOOK_SECRET (signature des liens « Je viens / Je ne viens pas »).
// ================================================================
const crypto = require("crypto");
const webpush = require("web-push");

const SB_URL = process.env.SUPABASE_URL;
const SB_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;
const APP = (process.env.APP_URL || "https://nkap-app.be").replace(/\/$/, "");
const enc = encodeURIComponent;
const liste = ids => "(" + ids.map(x => '"' + String(x).replace(/"/g, "") + '"').join(",") + ")";
const H = () => ({ apikey: SB_KEY, Authorization: "Bearer " + SB_KEY });

let pret = null;
function pushPret() {
  if (pret !== null) return pret;
  pret = !!(process.env.VAPID_PUBLIC_KEY && process.env.VAPID_PRIVATE_KEY && SB_URL && SB_KEY);
  if (pret) webpush.setVapidDetails("mailto:" + (process.env.PUSH_CONTACT || "contact@nkap-app.be"),
    process.env.VAPID_PUBLIC_KEY, process.env.VAPID_PRIVATE_KEY);
  return pret;
}

function sbGet(chemin) {
  return fetch(SB_URL + "/rest/v1/" + chemin, { headers: H() })
    .then(r => r.ok ? r.json() : r.text().then(t => { throw new Error("Supabase " + r.status + " " + t.slice(0, 200)); }));
}
function sbDelete(chemin) { return fetch(SB_URL + "/rest/v1/" + chemin, { method: "DELETE", headers: H() }); }

// Lecture d'un filtre in.(…) par paquets (évite les URL trop longues)
async function parPaquets(ids, f, n = 80) {
  const out = [];
  for (let i = 0; i < ids.length; i += n) out.push(...await f(ids.slice(i, i + n)));
  return out;
}

const SYM = { EUR: "€", USD: "$", GBP: "£", XAF: "FCFA", XOF: "FCFA", CAD: "$", CHF: "CHF", MAD: "DH" };
function montant(v, devise) {
  return Number(v || 0).toLocaleString("fr-FR", { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + " " + (SYM[devise] || devise || "€");
}
const court = (t, n) => { t = String(t || "").replace(/\s+/g, " ").trim(); return t.length > n ? t.slice(0, n - 1) + "…" : t; };
const dateFr = d => d ? new Date(d + "T12:00:00Z").toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" }) : "";
const moisFr = ym => { const M = ["janvier","février","mars","avril","mai","juin","juillet","août","septembre","octobre","novembre","décembre"]; const p = String(ym || "").split("-"); return p.length > 1 ? M[(+p[1]) - 1] + " " + p[0] : ym; };

// Comptes par email, sans tenir compte de la casse. ilike traite « _ » comme joker :
// on revérifie l égalité exacte pour ne jamais viser le compte de quelqu un d autre.
async function utilisateursParEmails(emails) {
  if (!emails.length) return [];
  const u = await parPaquets(emails, p => sbGet("utilisateurs?select=auth_user_id,email&or=(" + p.map(e => "email.ilike." + enc(e)).join(",") + ")"));
  const ok = new Set(emails);
  return u.filter(x => ok.has((x.email || "").trim().toLowerCase()));
}

// Comptes (auth_user_id) liés à des fiches membres, par l'email de la fiche
async function comptesDeMembres(membreIds) {
  const m = membreIds.length ? await parPaquets(membreIds, p => sbGet("membres?select=email&id=in." + liste(p))) : [];
  const emails = [...new Set(m.map(x => (x.email || "").trim().toLowerCase()).filter(Boolean))];
  if (!emails.length) return [];
  const u = await utilisateursParEmails(emails);
  return [...new Set(u.map(x => x.auth_user_id).filter(Boolean))];
}

function valides(subs) {
  const vus = new Set();
  return subs.filter(s => s.endpoint && s.p256dh && s.auth_key && !s.endpoint.startsWith("local-") && !vus.has(s.endpoint) && vus.add(s.endpoint));
}

// Abonnements : ceux des comptes + ceux enregistrés avec la fiche membre (+ toute l'association)
async function abonnements({ comptes = [], membres = [], association = null, saufCompte = null }) {
  const parts = [];
  if (comptes.length) parts.push(parPaquets(comptes, p => sbGet("push_subscriptions?select=*&auth_user_id=in." + liste(p))));
  if (membres.length) parts.push(parPaquets(membres, p => sbGet("push_subscriptions?select=*&membre_id=in." + liste(p))));
  if (association) parts.push(sbGet("push_subscriptions?select=*&association_id=eq." + enc(association)));
  return valides((await Promise.all(parts)).flat()).filter(s => !saufCompte || s.auth_user_id !== saufCompte);
}

// Pour des messages personnalisés : { membre_id → [abonnements] }
async function abonnesParMembre(membreIds) {
  const res = {};
  membreIds = [...new Set(membreIds.filter(Boolean))];
  if (!membreIds.length) return res;
  const fiches = await parPaquets(membreIds, p => sbGet("membres?select=id,email&id=in." + liste(p)));
  const emails = [...new Set(fiches.map(f => (f.email || "").trim().toLowerCase()).filter(Boolean))];
  const users = await utilisateursParEmails(emails);
  const comptesParEmail = {};
  users.forEach(u => { if (u.auth_user_id) (comptesParEmail[(u.email || "").trim().toLowerCase()] ||= new Set()).add(u.auth_user_id); });
  const tousComptes = [...new Set(users.map(u => u.auth_user_id).filter(Boolean))];
  const [sc, sm] = await Promise.all([
    tousComptes.length ? parPaquets(tousComptes, p => sbGet("push_subscriptions?select=*&auth_user_id=in." + liste(p))) : [],
    parPaquets(membreIds, p => sbGet("push_subscriptions?select=*&membre_id=in." + liste(p))),
  ]);
  fiches.forEach(f => {
    const cpt = comptesParEmail[(f.email || "").trim().toLowerCase()] || new Set();
    const s = valides(sc.filter(x => cpt.has(x.auth_user_id)).concat(sm.filter(x => x.membre_id === f.id)));
    if (s.length) res[f.id] = s;
  });
  return res;
}

async function envoyer(subs, msg) {
  let ok = 0, supprimes = 0;
  if (!subs.length || !pushPret()) return { abonnes: subs.length, envoyes: 0, expires_supprimes: 0 };
  await Promise.all(subs.map(s => webpush.sendNotification(
    { endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth_key } },
    JSON.stringify(msg), { TTL: msg.ttl || 86400, urgency: "high" }
  ).then(() => { ok++; }).catch(e => {
    if (e.statusCode === 404 || e.statusCode === 410) { supprimes++; return sbDelete("push_subscriptions?endpoint=eq." + enc(s.endpoint)); }
    console.error("[push] échec", e.statusCode, (e.body || e.message || "").toString().slice(0, 200));
  })));
  return { abonnes: subs.length, envoyes: ok, expires_supprimes: supprimes };
}

// Envoi personnalisé : fabrique(membre_id) → message (ou null pour sauter)
async function envoyerAuxMembres(membreIds, fabrique) {
  const map = await abonnesParMembre(membreIds);
  let total = 0;
  for (const mid of Object.keys(map)) {
    const msg = fabrique(mid);
    if (msg) total += (await envoyer(map[mid], msg)).envoyes;
  }
  return total;
}

// Lien signé « Je viens / Je ne viens pas » (fonction presence) : ne permet que
// de fixer la réponse de CE membre à CETTE réunion.
function signerPresence(reunionId, membreId) {
  return crypto.createHmac("sha256", process.env.PUSH_WEBHOOK_SECRET || "").update(reunionId + "|" + membreId).digest("hex").slice(0, 32);
}
function liensPresence(reunionId, membreId) {
  const b = APP + "/.netlify/functions/presence?r=" + enc(reunionId) + "&m=" + enc(membreId) + "&s=" + signerPresence(reunionId, membreId) + "&rep=";
  return { oui: b + "oui", non: b + "non" };
}

module.exports = { APP, sbGet, liste, enc, montant, court, dateFr, moisFr, comptesDeMembres, abonnements,
  abonnesParMembre, envoyer, envoyerAuxMembres, signerPresence, liensPresence, pushPret };
