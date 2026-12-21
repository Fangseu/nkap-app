// ================================================================
// Nkap. — Page de paiement Stripe pour l'abonnement d'une association
// POST { action:"payer", association_id, offre: mensuel|annuel|deux_ans|trois_ans }
//   → { url } de la page Stripe Checkout (prix fixés ici, jamais par le navigateur)
// POST { action:"portail", association_id }
//   → { url } de l'espace client Stripe (carte, factures, résiliation)
// En-tête Authorization: Bearer <jeton de session Supabase> ; réservé aux
// admins de l'association (pas au support).
// Variables : STRIPE_SECRET_KEY, SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, SUPABASE_ANON_KEY, APP_URL.
// ================================================================
const { OFFRES, stripe } = require("../lib/stripe");

const SB_URL = process.env.SUPABASE_URL;
const SB_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;
const APP = (process.env.APP_URL || "https://nkap-app.be").replace(/\/$/, "");
const H = () => ({ apikey: SB_KEY, Authorization: "Bearer " + SB_KEY });
const enc = encodeURIComponent;

const rep = (code, corps) => ({ statusCode: code, headers: { "Content-Type": "application/json" }, body: JSON.stringify(corps) });

async function sbGet(chemin) {
  const r = await fetch(SB_URL + "/rest/v1/" + chemin, { headers: H() });
  if (!r.ok) throw new Error("Supabase " + r.status);
  return r.json();
}

async function utilisateur(jeton) {
  const r = await fetch(SB_URL + "/auth/v1/user", { headers: { Authorization: "Bearer " + jeton, apikey: process.env.SUPABASE_ANON_KEY || SB_KEY } });
  return r.ok ? r.json() : null;
}

exports.handler = async function (event) {
  if (event.httpMethod !== "POST") return rep(405, { erreur: "Méthode non autorisée" });
  if (!process.env.STRIPE_SECRET_KEY) return rep(503, { erreur: "Le paiement en ligne n'est pas encore activé. Contactez Nkap." });
  let d;
  try { d = JSON.parse(event.body || "{}"); } catch (e) { return rep(400, { erreur: "Requête invalide" }); }
  const aid = String(d.association_id || "");
  if (!/^[0-9a-f-]{36}$/i.test(aid)) return rep(400, { erreur: "Association invalide" });

  const auth = event.headers.authorization || event.headers.Authorization || "";
  const jeton = auth.replace(/^Bearer\s+/i, "");
  const u = jeton && await utilisateur(jeton);
  if (!u || !u.id) return rep(401, { erreur: "Connexion requise" });

  // Admin de l'association, compte normal (pas un accès support)
  const adm = await sbGet("utilisateurs?select=email&auth_user_id=eq." + enc(u.id) + "&association_id=eq." + enc(aid) + "&role=eq.admin&support_jusqu_a=is.null");
  if (!adm.length) return rep(403, { erreur: "Seuls les administrateurs de l'association peuvent gérer l'abonnement." });
  const [a] = await sbGet("associations?select=id,nom,plan,plan_expire_at,stripe_customer_id,stripe_subscription_id,stripe_statut&id=eq." + enc(aid));
  if (!a) return rep(404, { erreur: "Association introuvable" });

  try {
    if (d.action === "portail") {
      if (!a.stripe_customer_id) return rep(400, { erreur: "Aucun paiement Stripe pour cette association." });
      const p = await stripe("POST", "billing_portal/sessions", { customer: a.stripe_customer_id, return_url: APP + "/?abonnement=retour#app", locale: "fr" });
      return rep(200, { url: p.url });
    }

    const offre = String(d.offre || "");
    const o = OFFRES[offre];
    if (!o) return rep(400, { erreur: "Offre inconnue" });
    if (a.plan === "a_vie") return rep(400, { erreur: "Votre association a déjà la licence à vie." });
    if (o.intervalle && a.stripe_subscription_id && ["actif", "impaye"].includes(a.stripe_statut))
      return rep(400, { erreur: "Un abonnement est déjà en cours. Pour le modifier, utilisez « Gérer mon abonnement »." });

    const meta = { association_id: aid, offre };
    const session = {
      mode: o.intervalle ? "subscription" : "payment",
      client_reference_id: aid,
      metadata: meta,
      locale: "fr",
      allow_promotion_codes: "true",
      success_url: APP + "/?abonnement=ok#app",
      cancel_url: APP + "/?abonnement=annule#app",
      line_items: { 0: { quantity: 1, price_data: { currency: "eur", unit_amount: o.centimes, product_data: { name: o.nom, description: a.nom }, recurring: o.intervalle ? { interval: o.intervalle, interval_count: o.nombre || 1 } : undefined } } },
    };
    if (a.stripe_customer_id) session.customer = a.stripe_customer_id;
    else {
      session.customer_email = u.email;
      if (!o.intervalle) session.customer_creation = "always";
    }
    if (o.intervalle) {
      session.subscription_data = { metadata: meta };
      // Les jours d'essai restants sont conservés : premier prélèvement à la fin de l'essai
      const fin = a.plan_expire_at ? Date.parse(a.plan_expire_at) : 0;
      if (a.plan === "essai" && fin > Date.now() + 2 * 86400000) session.subscription_data.trial_end = Math.floor(fin / 1000);
    } else {
      session.payment_intent_data = { metadata: meta };
      session.invoice_creation = { enabled: "true", invoice_data: { metadata: meta } };
    }
    const s = await stripe("POST", "checkout/sessions", session);
    return rep(200, { url: s.url });
  } catch (e) {
    console.error("[stripe-checkout]", e.message);
    const portail = /portal|configuration/i.test(e.message);
    return rep(502, { erreur: portail ? "L'espace client Stripe n'est pas encore configuré." : "Stripe indisponible pour le moment. Réessayez dans quelques minutes." });
  }
};
