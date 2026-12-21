// ================================================================
// Nkap. — module commun Stripe (abonnements des associations)
// Hors de functions/ : esbuild l'embarque. Aucune dépendance npm :
// appels REST directs à l'API Stripe.
// Variables : STRIPE_SECRET_KEY, STRIPE_WEBHOOK_SECRET.
// ================================================================
const crypto = require("crypto");

// Grille unique des offres (même grille que NK_OFFRES côté navigateur, 58-abonnement.js)
const OFFRES = {
  mensuel: { centimes: 1000, nom: "Nkap. — Abonnement mensuel", intervalle: "month" },
  annuel: { centimes: 10000, nom: "Nkap. — Abonnement annuel", intervalle: "year" },
  deux_ans: { centimes: 16800, nom: "Nkap. — Abonnement 2 ans", intervalle: "year", nombre: 2 },
  trois_ans: { centimes: 20000, nom: "Nkap. — Abonnement 3 ans", intervalle: "year", nombre: 3 },
  // « a_vie » (200 € une fois) retiré le 21/12/2026 : plus vendu ; une association qui l'aurait garde son accès.
};

// Encodage « form » de Stripe : objets imbriqués → a[b][c]=…
function formulaire(obj, prefixe, out = []) {
  for (const [k, v] of Object.entries(obj)) {
    if (v === undefined || v === null) continue;
    const cle = prefixe ? prefixe + "[" + k + "]" : k;
    if (typeof v === "object") formulaire(v, cle, out);
    else out.push(encodeURIComponent(cle) + "=" + encodeURIComponent(String(v)));
  }
  return out.join("&");
}

async function stripe(methode, chemin, donnees) {
  const cle = process.env.STRIPE_SECRET_KEY;
  if (!cle) throw new Error("STRIPE_SECRET_KEY absente");
  const r = await fetch("https://api.stripe.com/v1/" + chemin, {
    method: methode,
    headers: { Authorization: "Bearer " + cle, "Content-Type": "application/x-www-form-urlencoded" },
    body: donnees ? formulaire(donnees) : undefined,
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error("Stripe " + r.status + " : " + ((j.error && j.error.message) || "erreur"));
  return j;
}

// Vérifie l'en-tête Stripe-Signature (t=…,v1=…) : HMAC-SHA256 de « t.corps », 5 minutes de tolérance
function signatureValide(corps, entete, secret, maintenant = Date.now()) {
  if (!entete || !secret) return false;
  const parts = {};
  String(entete).split(",").forEach((p) => {
    const i = p.indexOf("=");
    if (i > 0) (parts[p.slice(0, i).trim()] ||= []).push(p.slice(i + 1).trim());
  });
  const t = parts.t && parts.t[0];
  if (!t || !parts.v1) return false;
  if (Math.abs(maintenant / 1000 - Number(t)) > 300) return false;
  const attendu = crypto.createHmac("sha256", secret).update(t + "." + corps, "utf8").digest("hex");
  return parts.v1.some((v) => v.length === attendu.length && crypto.timingSafeEqual(Buffer.from(v), Buffer.from(attendu)));
}

// Fin de période d'un abonnement (champ déplacé dans les items depuis l'API 2025)
function finPeriode(sub) {
  const s = sub.current_period_end || (sub.items && sub.items.data && sub.items.data[0] && sub.items.data[0].current_period_end);
  return s ? new Date(s * 1000).toISOString() : null;
}

module.exports = { OFFRES, stripe, formulaire, signatureValide, finPeriode };
