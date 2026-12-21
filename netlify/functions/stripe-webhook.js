// ================================================================
// Nkap. — Webhook Stripe : tient à jour l'abonnement des associations
// URL à déclarer dans Stripe : https://nkap-app.be/.netlify/functions/stripe-webhook
// Événements : checkout.session.completed, invoice.paid, invoice.payment_failed,
//              customer.subscription.updated, customer.subscription.deleted
// Chaque mise à jour pose des valeurs (jamais d'ajout) : recevoir deux fois le même
// événement ne change rien. Les paiements sont journalisés dans abonnement_paiements.
// Variables : STRIPE_SECRET_KEY, STRIPE_WEBHOOK_SECRET, SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY.
// ================================================================
const { stripe, signatureValide, finPeriode } = require("../lib/stripe");

const SB_URL = process.env.SUPABASE_URL;
const SB_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;
const SUPERADMIN = "superadmin@mboa.app";
const H = (x) => Object.assign({ apikey: SB_KEY, Authorization: "Bearer " + SB_KEY, "Content-Type": "application/json" }, x || {});
const enc = encodeURIComponent;
const LIB = { mensuel: "mensuel", annuel: "annuel", deux_ans: "2 ans", trois_ans: "3 ans", a_vie: "à vie" };

let deps = {
  async sbGet(chemin) {
    const r = await fetch(SB_URL + "/rest/v1/" + chemin, { headers: H() });
    if (!r.ok) throw new Error("Supabase " + r.status + " " + (await r.text()).slice(0, 200));
    return r.json();
  },
  async sbPatch(table, filtre, corps) {
    const r = await fetch(SB_URL + "/rest/v1/" + table + "?" + filtre, { method: "PATCH", headers: H({ Prefer: "return=minimal" }), body: JSON.stringify(corps) });
    if (!r.ok) throw new Error("Supabase PATCH " + r.status + " " + (await r.text()).slice(0, 200));
  },
  async journal(ligne) {
    const r = await fetch(SB_URL + "/rest/v1/abonnement_paiements?on_conflict=stripe_event_id", {
      method: "POST", headers: H({ Prefer: "resolution=ignore-duplicates,return=minimal" }), body: JSON.stringify(ligne),
    });
    if (!r.ok) console.warn("[stripe-webhook] journal", r.status);
  },
  stripe,
  async push(titre, texte) {
    try {
      const PUSH = require("../lib/push");
      const emails = [SUPERADMIN].concat(String(process.env.SENTINELLE_EMAIL || "").split(/[,;\s]+/)).map((e) => e.trim().toLowerCase()).filter(Boolean);
      const u = await deps.sbGet("utilisateurs?select=auth_user_id,email&auth_user_id=not.is.null&or=(" + emails.map((e) => "email.ilike." + enc(e)).join(",") + ")");
      const comptes = [...new Set(u.filter((x) => emails.includes((x.email || "").trim().toLowerCase())).map((x) => x.auth_user_id))];
      if (!comptes.length) return;
      await PUSH.envoyer(await PUSH.abonnements({ comptes }), { title: titre, body: texte, url: PUSH.APP + "/#app", tag: "abonnement" });
    } catch (e) { console.warn("[stripe-webhook] push", e.message); }
  },
};

async function association(id) {
  if (!id || !/^[0-9a-f-]{36}$/i.test(id)) return null;
  const [a] = await deps.sbGet("associations?select=id,nom,plan,plan_expire_at,stripe_customer_id,stripe_subscription_id,stripe_statut&id=eq." + enc(id));
  return a || null;
}
async function associationParAbonnement(subId, meta) {
  const parMeta = meta && await association(meta.association_id);
  if (parMeta) return parMeta;
  if (!subId) return null;
  const [a] = await deps.sbGet("associations?select=id,nom,plan,plan_expire_at,stripe_customer_id,stripe_subscription_id,stripe_statut&stripe_subscription_id=eq." + enc(subId));
  return a || null;
}
const idDe = (x) => (x && typeof x === "object" ? x.id : x) || null;
const majAssoc = (id, corps) => deps.sbPatch("associations", "id=eq." + enc(id), corps);
const euros = (c) => Math.round(Number(c || 0)) / 100;

// Résilie les autres abonnements Stripe de la même association (changement mensuel ↔ annuel, passage à vie)
async function resilierAutres(client, aid, garder) {
  if (!client) return;
  const l = await deps.stripe("GET", "subscriptions?customer=" + enc(client) + "&status=all&limit=20");
  for (const s of l.data || []) {
    if (s.id === garder || !["active", "trialing", "past_due", "unpaid"].includes(s.status)) continue;
    if ((s.metadata || {}).association_id !== aid) continue;
    try { await deps.stripe("DELETE", "subscriptions/" + s.id); } catch (e) { console.warn("[stripe-webhook] résiliation", s.id, e.message); }
  }
}

async function traiter(ev) {
  const o = ev.data && ev.data.object || {};
  switch (ev.type) {
    case "checkout.session.completed": {
      const aid = o.client_reference_id || (o.metadata || {}).association_id;
      const a = await association(aid);
      if (!a) return "association inconnue";
      const offre = (o.metadata || {}).offre;
      const client = idDe(o.customer);
      if (o.mode === "payment") {
        if (o.payment_status !== "paid") return "paiement non confirmé";
        await resilierAutres(client || a.stripe_customer_id, a.id, null);
        await majAssoc(a.id, { plan: "a_vie", plan_expire_at: null, stripe_customer_id: client || a.stripe_customer_id, stripe_subscription_id: null, stripe_statut: "paye" });
        await deps.journal({ association_id: a.id, stripe_event_id: ev.id, type: "paiement", offre: "a_vie", montant: euros(o.amount_total), devise: (o.currency || "eur").toUpperCase(), periode_fin: null });
        await deps.push("💳 Licence à vie payée", a.nom + " — " + euros(o.amount_total) + " €");
        return "à vie";
      }
      const subId = idDe(o.subscription);
      const sub = await deps.stripe("GET", "subscriptions/" + subId);
      // État réel chez Stripe (l'avis peut être renvoyé après une résiliation)
      const statut = ["canceled", "incomplete_expired"].includes(sub.status) ? "annule"
        : (sub.cancel_at_period_end || sub.cancel_at) ? "annule_fin"
        : ["past_due", "unpaid"].includes(sub.status) ? "impaye" : "actif";
      await majAssoc(a.id, { plan: offre || a.plan, plan_expire_at: finPeriode(sub), stripe_customer_id: client, stripe_subscription_id: subId, stripe_statut: statut });
      await resilierAutres(client, a.id, subId);
      if (sub.status === "trialing") await deps.push("💳 Abonnement souscrit", a.nom + " — " + (LIB[offre] || offre) + ", premier prélèvement à la fin de l'essai");
      return "abonnement " + offre;
    }
    case "invoice.paid": {
      const det = o.subscription_details || (o.parent && o.parent.subscription_details) || {};
      const subId = idDe(o.subscription) || idDe(det.subscription);
      if (!subId) return "facture sans abonnement (à vie : déjà traité)";
      const meta = det.metadata || {};
      const a = await associationParAbonnement(subId, meta);
      if (!a) return "association inconnue";
      const fins = ((o.lines && o.lines.data) || []).map((l) => l.period && l.period.end).filter(Boolean);
      const fin = fins.length ? new Date(Math.max(...fins) * 1000).toISOString() : null;
      const corps = { stripe_subscription_id: subId, stripe_customer_id: idDe(o.customer) || a.stripe_customer_id };
      if (meta.offre) corps.plan = meta.offre;
      if (fin && (!a.plan_expire_at || Date.parse(fin) > Date.parse(a.plan_expire_at))) corps.plan_expire_at = fin;
      if (a.stripe_statut !== "annule_fin") corps.stripe_statut = "actif";
      await majAssoc(a.id, corps);
      if (Number(o.amount_paid) > 0) {
        await deps.journal({ association_id: a.id, stripe_event_id: ev.id, type: "paiement", offre: meta.offre || a.plan, montant: euros(o.amount_paid), devise: (o.currency || "eur").toUpperCase(), periode_fin: fin, facture_url: o.hosted_invoice_url || null });
        await deps.push("💳 Paiement reçu", a.nom + " — " + euros(o.amount_paid) + " € (" + (LIB[meta.offre || a.plan] || a.plan) + ")");
      }
      return "facture payée";
    }
    case "invoice.payment_failed": {
      const det = o.subscription_details || (o.parent && o.parent.subscription_details) || {};
      const subId = idDe(o.subscription) || idDe(det.subscription);
      const a = await associationParAbonnement(subId, det.metadata || {});
      if (!a) return "association inconnue";
      await majAssoc(a.id, { stripe_statut: "impaye" });
      await deps.journal({ association_id: a.id, stripe_event_id: ev.id, type: "echec", offre: (det.metadata || {}).offre || a.plan, montant: euros(o.amount_due), devise: (o.currency || "eur").toUpperCase(), periode_fin: null });
      await deps.push("⚠️ Paiement refusé", a.nom + " — la carte a été refusée, Stripe va réessayer");
      return "échec";
    }
    case "customer.subscription.updated":
    case "customer.subscription.deleted": {
      const a = await associationParAbonnement(o.id, o.metadata || {});
      if (!a || (a.stripe_subscription_id && a.stripe_subscription_id !== o.id)) return "autre abonnement";
      if (a.plan === "a_vie") return "à vie";
      let statut;
      if (ev.type === "customer.subscription.deleted" || o.status === "canceled") statut = "annule";
      else if (o.cancel_at_period_end || o.cancel_at) statut = "annule_fin";
      else if (["past_due", "unpaid"].includes(o.status)) statut = "impaye";
      else if (["active", "trialing"].includes(o.status)) statut = "actif";
      const corps = {};
      if (statut) corps.stripe_statut = statut;
      const fin = finPeriode(o);
      if (fin && statut !== "annule" && (!a.plan_expire_at || Date.parse(fin) > Date.parse(a.plan_expire_at))) corps.plan_expire_at = fin;
      if (Object.keys(corps).length) await majAssoc(a.id, corps);
      if (statut && statut !== a.stripe_statut && /^annule/.test(statut)) await deps.push("🔕 Abonnement résilié", a.nom + " — accès jusqu'à la fin de la période payée");
      return "abonnement " + (statut || "inchangé");
    }
    default:
      return "ignoré";
  }
}

exports.handler = async function (event) {
  if (event.httpMethod !== "POST") return { statusCode: 405 };
  const corps = event.isBase64Encoded ? Buffer.from(event.body || "", "base64").toString("utf8") : (event.body || "");
  const sig = event.headers["stripe-signature"] || event.headers["Stripe-Signature"];
  if (!signatureValide(corps, sig, process.env.STRIPE_WEBHOOK_SECRET)) return { statusCode: 400, body: "signature invalide" };
  let ev;
  try { ev = JSON.parse(corps); } catch (e) { return { statusCode: 400, body: "json" }; }
  try {
    const r = await traiter(ev);
    console.log("[stripe-webhook]", ev.type, ev.id, "→", r);
    return { statusCode: 200, body: JSON.stringify({ ok: true, r }) };
  } catch (e) {
    console.error("[stripe-webhook]", ev.type, ev.id, e.message);
    return { statusCode: 500, body: "erreur" }; // Stripe réessaiera
  }
};
exports._test = { traiter, setDeps: (d) => { deps = Object.assign({}, deps, d); } };
