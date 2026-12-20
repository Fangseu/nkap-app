// ================================================================
// Nkap. — Création des accès membres avec mot de passe provisoire (Kit de démarrage)
// POST { action:"creer", association_id, emails:[…] }     (10 au plus par appel)
//   → crée le compte de chaque invitation en attente (membre actif de l'association),
//     mot de passe aléatoire personnel, changement obligatoire à la 1re connexion
//     (user_metadata.mdp_provisoire = true), e-mail « acces_cree » au membre.
// POST { action:"renvoyer", association_id, email }
//   → nouveau mot de passe provisoire pour un compte jamais connecté (l'ancien ne marche plus).
// En-tête Authorization: Bearer <jeton de session>. Droit vérifié par la base avec le jeton
// de l'utilisateur : peut_gerer_acces (président, ou support ouvert en mode « démarrage »).
// Le mot de passe n'est jamais renvoyé au navigateur : il part seulement par e-mail.
// Variables : SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, SUPABASE_ANON_KEY, URL/APP_URL.
// ================================================================
const crypto = require("crypto");

const SB_URL = process.env.SUPABASE_URL;
const SB_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;
const ANON = process.env.SUPABASE_ANON_KEY || SB_KEY;
const SITE = (process.env.URL || process.env.APP_URL || "https://nkap-app.be").replace(/\/$/, "");
const enc = encodeURIComponent;
const EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;
const MAX = 10;

const rep = (code, corps) => ({ statusCode: code, headers: { "Content-Type": "application/json" }, body: JSON.stringify(corps) });
const H = () => ({ apikey: SB_KEY, Authorization: "Bearer " + SB_KEY, "Content-Type": "application/json" });

async function api(methode, chemin, corps) {
  const r = await fetch(SB_URL + chemin, { method: methode, headers: Object.assign({ Prefer: "return=representation" }, H()), body: corps ? JSON.stringify(corps) : undefined });
  let j = null; try { j = await r.json(); } catch (e) {}
  return { ok: r.ok, status: r.status, j };
}
async function get(chemin) {
  const r = await api("GET", "/rest/v1/" + chemin);
  if (!r.ok) throw new Error("Supabase " + r.status);
  return r.j || [];
}

const ALPHA = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
const bloc = () => Array.from({ length: 4 }, () => ALPHA[crypto.randomInt(ALPHA.length)]).join("");
const motDePasse = () => "Nkap-" + bloc() + "-" + bloc();

async function envoyerMail(email, prenom, assoc, mdp, nouvel) {
  const r = await fetch(SITE + "/.netlify/functions/send-email", {
    method: "POST", headers: { "Content-Type": "application/json", "X-Internal-Key": SB_KEY },
    body: JSON.stringify({ to: email, subject: "🔑 Votre espace " + assoc + " est prêt — Nkap." + (nouvel ? " (nouvel envoi)" : ""), template: "acces_cree",
      data: { assoc, prenom, email, mot_de_passe: mdp } }),
  });
  return r.ok;
}

exports.handler = async function (event) {
  if (event.httpMethod !== "POST") return rep(405, { erreur: "Méthode non autorisée" });
  if (!SB_URL || !SB_KEY) return rep(503, { erreur: "Service indisponible" });
  let d;
  try { d = JSON.parse(event.body || "{}"); } catch (e) { return rep(400, { erreur: "Requête invalide" }); }
  const aid = String(d.association_id || "");
  if (!/^[0-9a-f-]{36}$/i.test(aid)) return rep(400, { erreur: "Association invalide" });

  const jeton = String(event.headers.authorization || event.headers.Authorization || "").replace(/^Bearer\s+/i, "");
  if (!jeton) return rep(401, { erreur: "Connexion requise" });
  // Droit vérifié par la base, avec le jeton de l'utilisateur lui-même
  const droit = await fetch(SB_URL + "/rest/v1/rpc/peut_gerer_acces", {
    method: "POST", headers: { apikey: ANON, Authorization: "Bearer " + jeton, "Content-Type": "application/json" },
    body: JSON.stringify({ p_aid: aid }),
  });
  if (droit.status === 401) return rep(401, { erreur: "Connexion requise" });
  if (!droit.ok || (await droit.json()) !== true)
    return rep(403, { erreur: "Seul le président de l'association peut créer les accès des membres." });

  try {
    const [asso] = await get("associations?select=nom&id=eq." + enc(aid));
    if (!asso) return rep(404, { erreur: "Association introuvable" });
    const membres = await get("membres?select=prenom,nom,email&statut=eq.actif&association_id=eq." + enc(aid));
    const actifs = new Map(membres.filter((m) => m.email).map((m) => [String(m.email).trim().toLowerCase(), m]));

    if (d.action === "creer") {
      const demandes = [...new Set((Array.isArray(d.emails) ? d.emails : []).map((e) => String(e || "").trim().toLowerCase()))].filter((e) => EMAIL.test(e));
      if (!demandes.length) return rep(400, { erreur: "Aucun membre indiqué" });
      if (demandes.length > MAX) return rep(400, { erreur: "Trop de membres en une fois (" + MAX + " au plus)" });
      const invits = await get("utilisateurs?select=id,email,prenom,nom&role=in.(membre,admin)&auth_user_id=is.null&support_jusqu_a=is.null&association_id=eq." + enc(aid));
      const parEmail = new Map(invits.map((u) => [String(u.email || "").trim().toLowerCase(), u]));
      const resultats = [];
      for (const email of demandes) {
        const u = parEmail.get(email), m = actifs.get(email);
        if (!u || !m) { resultats.push({ email, resultat: "pas_invite" }); continue; }
        const prenom = (m.prenom || u.prenom || "").trim(), nom = (m.nom || u.nom || "").trim();
        const mdp = motDePasse();
        const c = await api("POST", "/auth/v1/admin/users", { email, password: mdp, email_confirm: true, user_metadata: { prenom, nom, mdp_provisoire: true } });
        if (!c.ok) {
          const t = JSON.stringify(c.j || "");
          resultats.push({ email, resultat: c.status === 422 || /already|exists|registered/i.test(t) ? "deja_compte" : "erreur" });
          continue;
        }
        const uid = (c.j && (c.j.id || (c.j.user && c.j.user.id))) || null;
        if (!uid) { resultats.push({ email, resultat: "erreur" }); continue; }
        const l = await api("PATCH", "/rest/v1/utilisateurs?id=eq." + enc(u.id) + "&auth_user_id=is.null", { auth_user_id: uid });
        const lie = l.ok && Array.isArray(l.j) && l.j.length === 1;
        const mail = lie && await envoyerMail(email, prenom, asso.nom, mdp, false);
        if (lie && mail) { resultats.push({ email, resultat: "cree" }); continue; }
        // Lien ou e-mail impossible : on annule ce compte (retour à l'invitation simple)
        if (lie) await api("PATCH", "/rest/v1/utilisateurs?id=eq." + enc(u.id) + "&auth_user_id=eq." + enc(uid), { auth_user_id: null });
        await api("DELETE", "/auth/v1/admin/users/" + enc(uid));
        resultats.push({ email, resultat: "annule" });
      }
      return rep(200, { resultats });
    }

    if (d.action === "renvoyer") {
      const email = String(d.email || "").trim().toLowerCase();
      if (!EMAIL.test(email)) return rep(400, { erreur: "E-mail invalide" });
      const [u] = await get("utilisateurs?select=auth_user_id,prenom&role=in.(membre,admin)&support_jusqu_a=is.null&auth_user_id=not.is.null&association_id=eq." + enc(aid) + "&email=ilike." + enc(email));
      if (!u) return rep(404, { erreur: "Aucun accès créé pour ce membre." });
      const a = await api("GET", "/auth/v1/admin/users/" + enc(u.auth_user_id));
      const au = a.j || {}, meta = au.user_metadata || {};
      if (!a.ok || String(au.email || "").toLowerCase() !== email) return rep(404, { erreur: "Compte introuvable." });
      if (au.last_sign_in_at || meta.mdp_provisoire !== true)
        return rep(409, { erreur: "Ce membre s'est déjà connecté : il peut utiliser « Mot de passe oublié » sur l'écran de connexion." });
      const mdp = motDePasse();
      const p = await api("PUT", "/auth/v1/admin/users/" + enc(u.auth_user_id), { password: mdp, user_metadata: Object.assign({}, meta, { mdp_provisoire: true }) });
      if (!p.ok) return rep(500, { erreur: "Le mot de passe n'a pas pu être changé." });
      const m = actifs.get(email) || {};
      const ok = await envoyerMail(email, meta.prenom || m.prenom || u.prenom || "", asso.nom, mdp, true);
      return ok ? rep(200, { ok: true }) : rep(502, { erreur: "Le nouveau mot de passe est enregistré mais l'e-mail n'est pas parti. Réessayez." });
    }

    return rep(400, { erreur: "Action inconnue" });
  } catch (e) {
    return rep(500, { erreur: "Erreur serveur" });
  }
};
