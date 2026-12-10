// ================================================================
// Nkap. — Notifications push immédiates (appelée par la base Supabase)
// Déclencheurs SQL (sql/2026-12-10_notifications_push.sql) → POST ici avec l'en-tête
// x-nkap-secret (secret partagé, coffre Supabase ↔ variable Netlify PUSH_WEBHOOK_SECRET).
//   declarations_paiement INSERT          → trésorier + président (+ délégués) : « à valider »
//   declarations_paiement statut validee/refusee → le membre concerné
//   retards / amendes INSERT              → le membre concerné
//   messages INSERT                       → toute l'association sauf l'auteur
// Envoi Web Push (clés VAPID_PUBLIC_KEY / VAPID_PRIVATE_KEY). Abonnements expirés (404/410) supprimés.
// ================================================================
const webpush = require("web-push");

const SB_URL = process.env.SUPABASE_URL;
const SB_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;
const APP = (process.env.APP_URL || "https://nkap-app.be").replace(/\/$/, "");

function sbGet(chemin) {
  return fetch(SB_URL + "/rest/v1/" + chemin, { headers: { apikey: SB_KEY, Authorization: "Bearer " + SB_KEY } })
    .then(r => r.ok ? r.json() : r.text().then(t => { throw new Error("Supabase " + r.status + " " + t.slice(0, 200)); }));
}
function sbDelete(chemin) {
  return fetch(SB_URL + "/rest/v1/" + chemin, { method: "DELETE", headers: { apikey: SB_KEY, Authorization: "Bearer " + SB_KEY } });
}
const enc = encodeURIComponent;
const liste = ids => "(" + ids.map(x => '"' + String(x).replace(/"/g, "") + '"').join(",") + ")";

const LIBELLES = { cotisation: "cotisation", adhesion: "adhésion", retard: "retard", amende: "amende", tontine: "tontine", tontine_cotisation: "tontine",
  remboursement: "remboursement", don: "enveloppe", projet: "projet", va_depot: "dépôt Vente Argent" };
function montant(v, devise) {
  const sym = { EUR: "€", USD: "$", GBP: "£", XAF: "FCFA", XOF: "FCFA", CAD: "$", CHF: "CHF", MAD: "DH" }[devise] || devise || "€";
  return Number(v || 0).toLocaleString("fr-FR", { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + " " + sym;
}
const court = (t, n) => { t = String(t || "").replace(/\s+/g, " ").trim(); return t.length > n ? t.slice(0, n - 1) + "…" : t; };

// Comptes (auth_user_id) liés à des fiches membres : par l'email de la fiche
async function comptesDeMembres(membreIds) {
  if (!membreIds.length) return [];
  const m = await sbGet("membres?select=email&id=in." + liste(membreIds));
  const emails = [...new Set(m.map(x => (x.email || "").trim().toLowerCase()).filter(Boolean))];
  if (!emails.length) return [];
  const u = await sbGet("utilisateurs?select=auth_user_id,email&email=in." + liste(emails));
  const u2 = await sbGet("utilisateurs?select=auth_user_id,email&or=(" + emails.map(e => "email.ilike." + enc(e)).join(",") + ")");
  return [...new Set(u.concat(u2).map(x => x.auth_user_id).filter(Boolean))];
}

// Abonnements : ceux des comptes + ceux enregistrés directement avec la fiche membre
async function abonnements({ comptes = [], membres = [], association = null, saufCompte = null }) {
  const parts = [];
  if (comptes.length) parts.push(sbGet("push_subscriptions?select=*&auth_user_id=in." + liste(comptes)));
  if (membres.length) parts.push(sbGet("push_subscriptions?select=*&membre_id=in." + liste(membres)));
  if (association) parts.push(sbGet("push_subscriptions?select=*&association_id=eq." + enc(association)));
  const tous = (await Promise.all(parts)).flat();
  const vus = new Set();
  return tous.filter(s => s.endpoint && s.p256dh && s.auth_key && !s.endpoint.startsWith("local-") &&
    (!saufCompte || s.auth_user_id !== saufCompte) && !vus.has(s.endpoint) && vus.add(s.endpoint));
}

async function envoyer(subs, msg) {
  let ok = 0, supprimes = 0;
  await Promise.all(subs.map(s => webpush.sendNotification(
    { endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth_key } },
    JSON.stringify(msg), { TTL: 86400, urgency: "high" }
  ).then(() => { ok++; }).catch(e => {
    if (e.statusCode === 404 || e.statusCode === 410) { supprimes++; return sbDelete("push_subscriptions?endpoint=eq." + enc(s.endpoint)); }
    console.error("[push] échec", e.statusCode, (e.body || e.message || "").toString().slice(0, 200));
  })));
  return { abonnes: subs.length, envoyes: ok, expires_supprimes: supprimes };
}

async function traiter(ev) {
  const t = ev.table, r = ev.record || {};
  if (!r.association_id) return { ignore: "pas d'association" };
  const [asso] = await sbGet("associations?select=nom,devise&id=eq." + enc(r.association_id));
  const devise = asso && asso.devise, nomAsso = (asso && asso.nom) || "Nkap.";
  const nomMembre = async id => { if (!id) return ""; const [m] = await sbGet("membres?select=prenom,nom&id=eq." + enc(id)); return m ? ((m.prenom || "") + " " + (m.nom || "")).trim() : ""; };

  if (t === "declarations_paiement" && ev.op === "INSERT") {
    if (r.statut && r.statut !== "en_attente") return { ignore: "statut " + r.statut };
    const [b] = await sbGet("bureau?select=tresorier_id,president_id,secretaire_id,commissaire_id,censeur_id&association_id=eq." + enc(r.association_id));
    const auj = new Date().toISOString().slice(0, 10);
    const del = await sbGet("delegations_bureau?select=membre_id,role_delegue&association_id=eq." + enc(r.association_id) +
      "&date_debut=lte." + auj + "&or=(date_fin.gte." + auj + ",date_fin.is.null)");
    const valideurs = del.filter(d => d.role_delegue === "tresorier" || d.role_delegue === "president").map(d => d.membre_id);
    const resp = [...new Set([b && b.tresorier_id, b && b.president_id].concat(valideurs).filter(Boolean))];
    // Admins sans rôle au bureau = droits complets dans l'app (comme le président) → prévenus aussi.
    // Secrétaire / commissaire / censeur (rôle direct ou délégué) ne valident pas les paiements → exclus.
    const autresRoles = [b && b.secretaire_id, b && b.commissaire_id, b && b.censeur_id]
      .concat(del.filter(d => !valideurs.includes(d.membre_id)).map(d => d.membre_id)).filter(Boolean);
    const exclus = await comptesDeMembres(autresRoles);
    const admins = (await sbGet("utilisateurs?select=auth_user_id&role=eq.admin&association_id=eq." + enc(r.association_id)))
      .map(x => x.auth_user_id).filter(a => a && !exclus.includes(a));
    const comptes = [...new Set((await comptesDeMembres(resp)).concat(admins))];
    const auteur = await comptesDeMembres(r.membre_id ? [r.membre_id] : []);
    const subs = (await abonnements({ comptes })).filter(s => !auteur.includes(s.auth_user_id));
    return envoyer(subs, { title: "💶 Paiement à valider — " + nomAsso,
      body: (await nomMembre(r.membre_id) || "Un membre") + " déclare " + montant(r.montant, devise) + " (" + (LIBELLES[r.type] || r.type || "paiement") + ").",
      url: APP + "/#app", tag: "decl-" + r.id });
  }
  if (t === "declarations_paiement" && ev.op === "UPDATE") {
    if (r.statut !== "validee" && r.statut !== "refusee") return { ignore: "statut " + r.statut };
    const comptes = await comptesDeMembres(r.membre_id ? [r.membre_id] : []);
    const subs = await abonnements({ comptes, membres: r.membre_id ? [r.membre_id] : [] });
    const okv = r.statut === "validee";
    return envoyer(subs, { title: okv ? "✅ Paiement accepté" : "❌ Paiement refusé",
      body: "Votre paiement de " + montant(r.montant, devise) + " (" + (LIBELLES[r.type] || r.type || "paiement") + ") " + (okv ? "a été validé par le trésorier." : "n'a pas été accepté. Contactez le trésorier."),
      url: APP + "/#app", tag: "decl-" + r.id });
  }
  if (t === "retards" || t === "amendes") {
    if (!r.membre_id) return { ignore: "pas de membre" };
    const comptes = await comptesDeMembres([r.membre_id]);
    const subs = await abonnements({ comptes, membres: [r.membre_id] });
    const quoi = t === "retards" ? "⏰ Retard enregistré" : "⚠️ Amende enregistrée";
    return envoyer(subs, { title: quoi + " — " + nomAsso,
      body: montant(r.montant, devise) + (r.motif ? " · " + court(r.motif, 80) : "") + ". Vous pouvez " + (t === "retards" ? "le" : "la") + " régler depuis votre espace.",
      url: APP + "/#app", tag: t + "-" + r.id });
  }
  if (t === "messages") {
    const comptesAsso = (await sbGet("utilisateurs?select=auth_user_id&association_id=eq." + enc(r.association_id))).map(x => x.auth_user_id).filter(Boolean);
    const membresAsso = (await sbGet("membres?select=id&association_id=eq." + enc(r.association_id) + "&statut=eq.actif")).map(x => x.id);
    const comptesMembres = await comptesDeMembres(membresAsso);
    const subs = await abonnements({ comptes: [...new Set(comptesAsso.concat(comptesMembres))], association: r.association_id, saufCompte: r.auth_user_id });
    return envoyer(subs, { title: "💬 " + (r.auteur_nom || "Nouveau message") + " — " + nomAsso,
      body: court(r.contenu, 140), url: APP + "/#app", tag: "chat-" + r.association_id });
  }
  return { ignore: "événement non géré " + t + " " + ev.op };
}

exports.handler = async (event) => {
  if (event.httpMethod !== "POST") return { statusCode: 405, body: "POST uniquement" };
  const secret = process.env.PUSH_WEBHOOK_SECRET;
  const recu = event.headers["x-nkap-secret"] || event.headers["X-Nkap-Secret"];
  if (!secret || recu !== secret) return { statusCode: 401, body: "non autorisé" };
  if (!process.env.VAPID_PUBLIC_KEY || !process.env.VAPID_PRIVATE_KEY || !SB_URL || !SB_KEY) return { statusCode: 500, body: "configuration incomplète" };
  webpush.setVapidDetails("mailto:" + (process.env.PUSH_CONTACT || "contact@nkap-app.be"), process.env.VAPID_PUBLIC_KEY, process.env.VAPID_PRIVATE_KEY);
  try {
    const ev = JSON.parse(event.body || "{}");
    const res = await traiter(ev);
    console.log("[push]", ev.table, ev.op, JSON.stringify(res));
    return { statusCode: 200, body: JSON.stringify(res) };
  } catch (e) {
    console.error("[push] erreur", e.message);
    return { statusCode: 500, body: "erreur" };
  }
};
