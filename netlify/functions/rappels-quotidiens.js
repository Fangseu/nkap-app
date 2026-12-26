// ================================================================
// Nkap. — Rappels automatiques quotidiens (réunions, cotisations)
// Fonction PROGRAMMÉE Netlify : tourne toute seule, indépendamment
// de toute connexion admin (contrairement à verifierEtNotifier() côté
// client, qui ne s'exécute que si un admin a l'app ouverte).
//
// Variables d'environnement requises dans Netlify (Site configuration
// → Environment variables), sur CHAQUE site :
//   SUPABASE_URL                — ex: https://nkfzmzbteqrdbyjtgwsh.supabase.co
//   SUPABASE_SERVICE_ROLE_KEY   — clé service_role (Project Settings → API sur Supabase)
//                                  ⚠️ Ne JAMAIS mettre cette clé dans le code / git.
//
// Réutilise la fonction /.netlify/functions/send-email déjà en place
// (même template, aucun code dupliqué) pour l'envoi des emails.
// ================================================================
// L'horaire d'exécution ("0 7 * * *", tous les jours à 7h UTC) est
// déclaré dans netlify.toml ([functions."rappels-quotidiens"]) —
// aucune dépendance npm nécessaire.
//
// ⚠️ Ce dépôt est déployé sur 2 sites Netlify différents (même base
// Supabase). Sans garde-fou, les deux enverraient les rappels en même
// temps chaque jour → doublons. Seul le site "principal" (celui avec
// la variable PRIMARY_SITE=true) exécute réellement les envois.
//   PRIMARY_SITE (obligatoire) — mettre "true" UNIQUEMENT sur le site
//                                 principal (nkap-app.be), absente/
//                                 différente sur les autres sites.
// ================================================================

const SB_URL = process.env.SUPABASE_URL;
const SB_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;
// Notifications push (en plus des emails) — module commun, voir netlify/lib/push.js
const PUSH = require("../lib/push");

// Un échec du push ne doit jamais empêcher les emails ni les autres associations
async function sansRisque(nom, f) {
  try { return await f(); } catch (e) { console.warn("[rappels] push " + nom + " :", e.message); }
}

// Heure de la réunion : colonne heure_debut, sinon "Heure : HH:MM" des notes, sinon la configuration
function heureDe(r, conf) {
  if (r.heure_debut) return String(r.heure_debut).slice(0, 5);
  const m = (r.notes || "").match(/Heure : (\d{1,2}:\d{2})/);
  return m ? m[1].padStart(5, "0") : (conf.heure || "17:00");
}

// Ajouté à chaque rappel de réunion (push) : payer à la réunion ne suffit pas, le membre déclare aussi dans son espace
const RAPPEL_DECLARER = " 💳 Vous payez quelque chose ? Déclarez-le aussi dans votre espace pour que le trésorier le valide.";

// Réunion : annonce avec « Je viens / Je ne viens pas » (mode "annonce"), ou veille (mode "veille") :
// relance seulement ceux qui n'ont pas répondu + récapitulatif à l'hôte.
async function pushReunion(assoc, r, mode) {
  const conf = assoc.config_recurrence || {};
  const heure = heureDe(r, conf);
  const membres = await sbGet("membres", `association_id=eq.${assoc.id}&statut=eq.actif&select=id`);
  const ids = membres.map((m) => m.id);
  const reps = await sbGet("reunion_reponses", `reunion_id=eq.${r.id}&select=membre_id,reponse`);
  const rep = {};
  reps.forEach((x) => { rep[x.membre_id] = x.reponse; });
  const quand = (mode === "veille" ? "demain, " : "") + PUSH.dateFr(r.date_reunion) + " à " + heure;
  const lieu = r.lieu ? "📍 " + PUSH.court(r.lieu, 70) + ". " : "";
  const cibles = mode === "veille" ? ids.filter((id) => !rep[id] && id !== r.hote_membre_id) : ids;
  await PUSH.envoyerAuxMembres(cibles, (mid) => {
    const dejaRepondu = rep[mid];
    const msg = {
      title: "📅 Réunion " + quand + " — " + assoc.nom,
      body: lieu + (dejaRepondu ? (dejaRepondu === "oui" ? "Vous avez dit que vous venez." : "Vous avez dit que vous ne venez pas.")
        : mid === r.hote_membre_id ? "C'est vous qui recevez !" : "Serez-vous présent(e) ?") + RAPPEL_DECLARER,
      url: PUSH.APP + "/?onglet=reunions#app", tag: "reu-" + r.id,
    };
    if (!dejaRepondu && mid !== r.hote_membre_id) {
      const l = PUSH.liensPresence(r.id, mid);
      msg.actions = [{ action: "oui", title: "✅ Je viens" }, { action: "non", title: "❌ Je ne viens pas" }];
      msg.presence = { oui: l.oui, non: l.non };
    }
    return msg;
  });
  // Veille : récapitulatif pour l'hôte (combien de personnes recevoir)
  if (mode === "veille" && r.hote_membre_id) {
    const oui = ids.filter((id) => rep[id] === "oui" && id !== r.hote_membre_id).length;
    const non = ids.filter((id) => rep[id] === "non").length;
    const sans = ids.filter((id) => !rep[id] && id !== r.hote_membre_id).length;
    await PUSH.envoyerAuxMembres([r.hote_membre_id], () => ({
      title: "🏠 Demain chez vous — " + assoc.nom,
      body: oui + " personne(s) ont confirmé leur venue" + (non ? ", " + non + " excusée(s)" : "") + (sans ? ", " + sans + " sans réponse" : "") + ".",
      url: PUSH.APP + "/?onglet=reunions#app", tag: "hote-" + r.id,
    }));
  }
}

// Une fois par semaine : « Vous devez actuellement … » (même calcul que l'accueil membre)
async function traiterDettesPush(assoc) {
  const etat = await sbGet("notif_daily_state", `association_id=eq.${assoc.id}&type=eq.push_dettes&select=last_date`);
  if (etat.length && Math.floor((new Date(td()) - new Date(etat[0].last_date)) / 86400000) < 7) return;
  const now = new Date(), curYM = now.toISOString().slice(0, 7);
  const [cots, rets, ams, tonts, tcots, projs] = await Promise.all([
    sbGet("cotisations", `association_id=eq.${assoc.id}&statut=eq.impaye&select=membre_id,montant`),
    sbGet("retards", `association_id=eq.${assoc.id}&statut=eq.impaye&select=membre_id,montant`),
    sbGet("amendes", `association_id=eq.${assoc.id}&statut=eq.impaye&select=membre_id,montant`),
    sbGet("tontines", `association_id=eq.${assoc.id}&statut=in.(en_negociation,verrouille,en_cours)&select=id`),
    sbGet("tontine_cotisations", `association_id=eq.${assoc.id}&statut=neq.valide&mois_calendrier=lte.${curYM}&select=membre_id,tontine_id,montant_du,montant_paye`),
    sbGet("projets_participants", `association_id=eq.${assoc.id}&solde_restant=gt.0&select=membre_id,solde_restant,projets(statut)`),
  ]);
  const actives = new Set(tonts.map((t) => t.id));
  const du = {};
  const ajoute = (mid, cle, v) => { if (!mid || !(v > 0)) return; (du[mid] ||= {})[cle] = ((du[mid] || {})[cle] || 0) + v; };
  cots.forEach((c) => ajoute(c.membre_id, "cotisations", +c.montant || 0));
  rets.forEach((c) => ajoute(c.membre_id, "retards", +c.montant || 0));
  ams.forEach((c) => ajoute(c.membre_id, "amendes", +c.montant || 0));
  tcots.filter((c) => actives.has(c.tontine_id)).forEach((c) => ajoute(c.membre_id, "tontine", Math.max(0, (+c.montant_du || 0) - (+c.montant_paye || 0))));
  projs.filter((p) => !p.projets || p.projets.statut !== "cloture").forEach((p) => ajoute(p.membre_id, "projets", +p.solde_restant || 0));
  const actifs = new Set((await sbGet("membres", `association_id=eq.${assoc.id}&statut=eq.actif&select=id`)).map((m) => m.id));
  const ids = Object.keys(du).filter((id) => actifs.has(id));
  if (ids.length) {
    await PUSH.envoyerAuxMembres(ids, (mid) => {
      const d = du[mid], total = Object.values(d).reduce((s, v) => s + v, 0);
      const detail = Object.keys(d).map((k) => k + " " + PUSH.montant(d[k], assoc.devise)).join(", ");
      return { title: "💳 Rappel — " + assoc.nom, body: "Vous devez actuellement " + PUSH.montant(total, assoc.devise) + " (" + detail + "). Réglez ou déclarez votre paiement dans l'application.",
        url: PUSH.APP + "/?onglet=finances#app", tag: "dettes-" + assoc.id };
    });
  }
  await sbUpsert("notif_daily_state", { association_id: assoc.id, type: "push_dettes", last_date: td() });
}

// Veille de la date limite d'un vote : relance ceux qui n'ont pas encore voté
async function traiterVotesRelance(assoc) {
  const demain = new Date(Date.now() + 86400000).toISOString().slice(0, 10);
  const votes = await sbGet("votes", `association_id=eq.${assoc.id}&statut=eq.ouvert&date_limite=eq.${demain}&select=id,titre`);
  if (!votes.length) return;
  const etat = await sbGet("notif_daily_state", `association_id=eq.${assoc.id}&type=eq.push_votes&select=last_date`);
  if (etat.length && etat[0].last_date === td()) return; // déjà relancé aujourd'hui
  await sbUpsert("notif_daily_state", { association_id: assoc.id, type: "push_votes", last_date: td() });
  const actifs = (await sbGet("membres", `association_id=eq.${assoc.id}&statut=eq.actif&select=id`)).map((m) => m.id);
  for (const v of votes) {
    const deja = new Set((await sbGet("votes_reponses", `vote_id=eq.${v.id}&select=membre_id`)).map((x) => x.membre_id));
    await PUSH.envoyerAuxMembres(actifs.filter((id) => !deja.has(id)), () => ({
      title: "🗳️ Dernier jour demain — " + assoc.nom,
      body: "Vous n'avez pas encore voté : « " + PUSH.court(v.titre, 80) + " ».",
      url: PUSH.APP + "/?onglet=votes#app", tag: "vote-" + v.id,
    }));
  }
}

// Tontine : chaque jour, rappel au gagnant tant qu'il n'a pas confirmé la réception de son gain
async function traiterConfirmationsTontine(assoc, jour = td()) {
  const dist = await sbGet("tontine_distributions", `association_id=eq.${assoc.id}&statut=eq.verse&confirme_par_beneficiaire=eq.false&select=id,membre_id,montant,date_versement`);
  // Le jour même du versement, la notification immédiate (déclencheur) suffit
  const aRelancer = dist.filter((d) => d.membre_id && (!d.date_versement || d.date_versement < jour));
  if (!aRelancer.length) return;
  const etat = await sbGet("notif_daily_state", `association_id=eq.${assoc.id}&type=eq.push_tontine_conf&select=last_date`);
  if (etat.length && etat[0].last_date === jour) return; // déjà relancé aujourd'hui
  await sbUpsert("notif_daily_state", { association_id: assoc.id, type: "push_tontine_conf", last_date: jour });
  const actifs = new Set((await sbGet("membres", `association_id=eq.${assoc.id}&statut=eq.actif&select=id`)).map((m) => m.id));
  const parMembre = {};
  aRelancer.filter((d) => actifs.has(d.membre_id)).forEach((d) => { (parMembre[d.membre_id] ||= []).push(d); });
  await PUSH.envoyerAuxMembres(Object.keys(parMembre), (mid) => {
    const l = parMembre[mid], total = l.reduce((x, d) => x + (+d.montant || 0), 0);
    return { title: "💰 Confirmez la réception de votre gain — " + assoc.nom,
      body: "Le versement de " + PUSH.montant(total, assoc.devise) + " est enregistré" + (l[0].date_versement ? " depuis le " + PUSH.dateFr(l[0].date_versement) : "") +
        " mais vous n'avez pas encore confirmé l'avoir reçu. Ouvrez votre espace, onglet Tontine.",
      url: PUSH.APP + "/?onglet=tontine#app", tag: "tont-conf-" + mid };
  });
}

// Vente Argent : chaque jour, rappel au membre tant qu'il n'a pas confirmé avoir reçu
// une vente accordée ou un retrait (le jour même, la notification immédiate suffit)
async function traiterConfirmationsVA(assoc, jour = td()) {
  const [prets, rets] = await Promise.all([
    sbGet("va_prets", `association_id=eq.${assoc.id}&confirme_par_beneficiaire=eq.false&select=id,emprunteur_id,net_recu,capital,date_octroi`),
    sbGet("va_retraits", `association_id=eq.${assoc.id}&confirme_par_beneficiaire=eq.false&select=id,membre_id,montant,date_retrait`),
  ]);
  const l = prets.map((p) => ({ mid: p.emprunteur_id, m: p.net_recu != null ? p.net_recu : p.capital, d: p.date_octroi }))
    .concat(rets.map((r) => ({ mid: r.membre_id, m: r.montant, d: r.date_retrait })))
    .filter((x) => x.mid && (!x.d || x.d < jour));
  if (!l.length) return;
  const etat = await sbGet("notif_daily_state", `association_id=eq.${assoc.id}&type=eq.push_va_conf&select=last_date`);
  if (etat.length && etat[0].last_date === jour) return;
  await sbUpsert("notif_daily_state", { association_id: assoc.id, type: "push_va_conf", last_date: jour });
  const actifs = new Set((await sbGet("membres", `association_id=eq.${assoc.id}&statut=eq.actif&select=id`)).map((m) => m.id));
  const parMembre = {};
  l.filter((x) => actifs.has(x.mid)).forEach((x) => { (parMembre[x.mid] ||= []).push(x); });
  await PUSH.envoyerAuxMembres(Object.keys(parMembre), (mid) => {
    const v = parMembre[mid], total = v.reduce((a, x) => a + (+x.m || 0), 0);
    return { title: "💸 Confirmez la réception — " + assoc.nom,
      body: "La remise de " + PUSH.montant(total, assoc.devise) + " (Vente Argent) est enregistrée mais vous n'avez pas encore confirmé l'avoir reçue. Ouvrez votre espace, onglet Vente Argent.",
      url: PUSH.APP + "/?onglet=va#app", tag: "va-conf-" + mid };
  });
}

// Enveloppes versées que le bénéficiaire n'a pas encore confirmées : rappel une fois par jour
// (dès le lendemain du versement ; notif_daily_state push_env_conf).
async function traiterConfirmationsEnveloppes(assoc, jour = td()) {
  const dons = await sbGet("dons", `association_id=eq.${assoc.id}&statut=eq.verse&confirme_par_beneficiaire=eq.false&select=id,beneficiaire_id,montant,date_versement`);
  const l = dons.filter((d) => d.beneficiaire_id && (!d.date_versement || d.date_versement < jour));
  if (!l.length) return;
  const etat = await sbGet("notif_daily_state", `association_id=eq.${assoc.id}&type=eq.push_env_conf&select=last_date`);
  if (etat.length && etat[0].last_date === jour) return;
  await sbUpsert("notif_daily_state", { association_id: assoc.id, type: "push_env_conf", last_date: jour });
  const actifs = new Set((await sbGet("membres", `association_id=eq.${assoc.id}&statut=eq.actif&select=id`)).map((m) => m.id));
  const parMembre = {};
  l.filter((d) => actifs.has(d.beneficiaire_id)).forEach((d) => { (parMembre[d.beneficiaire_id] ||= []).push(d); });
  await PUSH.envoyerAuxMembres(Object.keys(parMembre), (mid) => {
    const total = parMembre[mid].reduce((a, d) => a + (+d.montant || 0), 0);
    return { title: "✉️ Confirmez la réception — " + assoc.nom,
      body: "L'enveloppe de " + PUSH.montant(total, assoc.devise) + " est enregistrée comme remise mais vous n'avez pas encore confirmé l'avoir reçue. Ouvrez votre espace.",
      url: PUSH.APP + "/?onglet=finances#app", tag: "env-conf-" + mid };
  });
}

// ── Tontine aux enchères : prêts sur la caisse des primes ─────────────────────────────
// Rappel 3 jours avant l'échéance ; en retard : le lendemain de l'échéance puis chaque semaine.
// Notification seulement (une fois par jour et par association : notif_daily_state push_pret_tontine).
function joursEntre(a, b) { return Math.round((Date.parse(b + "T00:00:00Z") - Date.parse(a + "T00:00:00Z")) / 86400000); }
function pretsARappeler(prets, jour) {
  return prets.filter((p) => {
    if (p.statut !== "en_cours" || !p.membre_id || !p.date_echeance) return false;
    const d = joursEntre(jour, p.date_echeance); // > 0 : échéance à venir
    return d === 3 || (d < 0 && (-d) % 7 === 1);
  });
}
async function traiterPretsTontine(assoc, jour = td()) {
  const prets = await sbGet("tontine_prets_primes", `association_id=eq.${assoc.id}&statut=eq.en_cours&select=id,membre_id,montant,interets,date_echeance`);
  const aRappeler = pretsARappeler(prets, jour);
  if (!aRappeler.length) return;
  const etat = await sbGet("notif_daily_state", `association_id=eq.${assoc.id}&type=eq.push_pret_tontine&select=last_date`);
  if (etat.length && etat[0].last_date === jour) return;
  await sbUpsert("notif_daily_state", { association_id: assoc.id, type: "push_pret_tontine", last_date: jour });
  const parMembre = {};
  aRappeler.forEach((p) => { (parMembre[p.membre_id] ||= []).push(p); });
  await PUSH.envoyerAuxMembres(Object.keys(parMembre), (mid) => {
    const l = parMembre[mid], p = l[0];
    const du = l.reduce((x, q) => x + (+q.montant || 0) + (+q.interets || 0), 0);
    const retard = joursEntre(jour, p.date_echeance) < 0;
    return { title: (retard ? "⚠️ Prêt tontine en retard — " : "🏦 Remboursement de prêt bientôt — ") + assoc.nom,
      body: "Vous devez rembourser " + PUSH.montant(du, assoc.devise) + (retard ? " depuis le " : " au plus tard le ") + PUSH.dateFr(p.date_echeance) +
        " (caisse des primes de la tontine). Après remboursement, déclarez-le dans votre espace.",
      url: PUSH.APP + "/?onglet=tontine#app", tag: "pret-tontine-" + mid };
  });
}

// ── Fonds d'adhésion : augmentation annuelle (règle PROPRE à l'association) ─────────────
// associations.regle_adhesion = {"mode":"annuelle","montant":50,"delai_mois":3,"taux":10,"depuis":2027}
// NULL (défaut) = rien. Cycle = 2e samedi d'octobre (même règle que ds2() dans l'app).
// Échéance = réunion du dernier mois du délai (mois de début compris), sinon 2e samedi de ce mois.
//  • ouverture : une adhésion « à payer » (note « Augmentation annuelle AAAA ») par membre actif
//  • rappels : ouverture, mi-parcours et jour J seulement — notification si abonné, sinon email
//  • après l'échéance : amende « Intérêts de retard » = taux % du montant par mois de retard
//    commencé (intérêt simple), tant que l'adhésion n'est pas payée (max 12).
function deuxiemeSamedi(annee, mois0) {
  const d = new Date(Date.UTC(annee, mois0, 1));
  while (d.getUTCDay() !== 6) d.setUTCDate(d.getUTCDate() + 1);
  d.setUTCDate(d.getUTCDate() + 7);
  return d.toISOString().slice(0, 10);
}
function cycleAdhesion(jour) {
  const y = +jour.slice(0, 4), s = deuxiemeSamedi(y, 9);
  return jour >= s ? { annee: y, debut: s } : { annee: y - 1, debut: deuxiemeSamedi(y - 1, 9) };
}
function ajouterMois(dateStr, n) {
  const [y, m, d] = dateStr.split("-").map(Number);
  const x = new Date(Date.UTC(y, m - 1 + n, 1));
  const fin = new Date(Date.UTC(x.getUTCFullYear(), x.getUTCMonth() + 1, 0)).getUTCDate();
  x.setUTCDate(Math.min(d, fin));
  return x.toISOString().slice(0, 10);
}
const lendemain = (j) => new Date(Date.parse(j + "T12:00:00Z") + 86400000).toISOString().slice(0, 10);

async function echeanceAdhesion(assoc, debut, delaiMois) {
  const mois = ajouterMois(debut.slice(0, 7) + "-01", delaiMois - 1);
  const reu = await sbGet("reunions", `association_id=eq.${assoc.id}&date_a_confirmer=is.false&date_reunion=gte.${mois}&date_reunion=lt.${ajouterMois(mois, 1)}&select=date_reunion&order=date_reunion.asc&limit=1`);
  return reu.length ? reu[0].date_reunion : deuxiemeSamedi(+mois.slice(0, 4), +mois.slice(5, 7) - 1);
}

async function sbInsert(path, rows) {
  const r = await fetch(`${SB_URL}/rest/v1/${path}`, {
    method: "POST",
    headers: { apikey: SB_KEY, Authorization: `Bearer ${SB_KEY}`, "Content-Type": "application/json", Prefer: "return=representation" },
    body: JSON.stringify(rows),
  });
  if (!r.ok) throw new Error(`INSERT ${path} → ${r.status} ${await r.text()}`);
  return r.json();
}

async function traiterAdhesionAnnuelle(assoc, jour = td()) {
  const r = assoc.regle_adhesion;
  if (!r || r.mode !== "annuelle" || !(+r.montant > 0)) return;
  const { annee, debut } = cycleAdhesion(jour);
  if (r.depuis && annee < +r.depuis) return;
  const delai = Math.max(1, Math.min(12, Math.round(+r.delai_mois || 3)));
  const echeance = await echeanceAdhesion(assoc, debut, delai);
  const mt = +r.montant, taux = Math.max(0, +r.taux || 0), dev = assoc.devise;
  const interet = Math.round(mt * taux) / 100;
  const note = "Augmentation annuelle " + annee;

  const membres = await sbGet("membres", `association_id=eq.${assoc.id}&statut=eq.actif&select=id,prenom,email,date_adhesion`);
  const lignes = await sbGet("adhesions", `association_id=eq.${assoc.id}&annee=eq.${annee}&note=eq.${encodeURIComponent(note)}&select=id,membre_id,statut`);
  const avecLigne = new Set(lignes.map((l) => l.membre_id));

  // 1) Ouverture de l'appel (jamais après l'échéance : pas d'intérêts surprise sur un appel jamais annoncé)
  let ouverts = [];
  if (jour <= echeance) {
    const nouveaux = membres.filter((m) => !avecLigne.has(m.id) && !(m.date_adhesion && m.date_adhesion >= debut));
    if (nouveaux.length) {
      const crees = await sbInsert("adhesions", nouveaux.map((m) => ({ association_id: assoc.id, membre_id: m.id, annee, montant: mt, statut: "impaye", note })));
      lignes.push(...crees);
      ouverts = crees.map((c) => c.membre_id);
    }
  }

  const fiche = {};
  membres.forEach((m) => { fiche[m.id] = m; });
  // Seulement les membres encore actifs (un membre parti ne reçoit ni rappel ni intérêts)
  const impayes = lignes.filter((l) => (l.statut === "impaye" || l.statut === "impayé") && fiche[l.membre_id]).map((l) => l.membre_id);
  if (!impayes.length) return;
  const fonds = {};
  (await sbGet("fonds_adhesion", `association_id=eq.${assoc.id}&select=membre_id,solde`)).forEach((f) => { fonds[f.membre_id] = +f.solde || 0; });
  const quand = PUSH.dateFr(echeance) + " " + echeance.slice(0, 4);
  const regleInteret = taux > 0 ? taux + " % par mois de retard (" + PUSH.montant(interet, dev) + ")" : "";

  // Notification si le membre est abonné, sinon email
  async function prevenir(ids, push, mail) {
    const abonnes = await PUSH.abonnesParMembre(ids);
    for (const id of ids) {
      const m = fiche[id];
      if (!m) continue;
      if (abonnes[id]) { if (push) await PUSH.envoyer(abonnes[id], push(m)); }
      else if (m.email && mail) { const e = mail(m); await envoyerEmail(m.email, e.sujet, "rappel_adhesion", e.data); }
    }
  }
  const donnees = (m, extra) => Object.assign({
    assoc: assoc.nom, prenom: m.prenom, montant: PUSH.montant(mt, dev),
    actuel: PUSH.montant(fonds[m.id] || 0, dev), apres: PUSH.montant((fonds[m.id] || 0) + mt, dev),
    date_limite: quand, interets: regleInteret,
  }, extra);

  // 2) Rappels avant l'échéance (une seule vague par jour)
  if (jour <= echeance) {
    const etat = await sbGet("notif_daily_state", `association_id=eq.${assoc.id}&type=eq.adhesion_rappel&select=last_date`);
    if (!(etat.length && etat[0].last_date === jour)) {
      const total = Math.round((Date.parse(echeance) - Date.parse(debut)) / 86400000);
      const mi = new Date(Date.parse(debut + "T12:00:00Z") + Math.floor(total / 2) * 86400000).toISOString().slice(0, 10);
      const reste = Math.round((Date.parse(echeance) - Date.parse(jour)) / 86400000);
      const jourJ = reste === 0, rappel = jourJ || jour === mi;
      const vague = ouverts.length ? ouverts : rappel ? impayes : [];
      if (vague.length) {
        await sbUpsert("notif_daily_state", { association_id: assoc.id, type: "adhesion_rappel", last_date: jour });
        const ouverture = !!ouverts.length;
        const titre = ouverture ? "📣 Fonds d'adhésion — nouveau cycle" : jourJ ? "⏰ Fonds d'adhésion — dernier jour aujourd'hui" : "⏰ Fonds d'adhésion — plus que " + reste + " jour(s)";
        await prevenir(vague,
          (m) => ({ title: titre + " — " + assoc.nom, url: PUSH.APP + "/?onglet=finances#app", tag: "adhesion-" + annee,
            body: (jourJ ? "Aujourd'hui est la date limite pour augmenter" : "Augmentez") + " votre fonds d'adhésion de " + PUSH.montant(mt, dev) +
              (jourJ ? "" : " avant le " + quand) + " (passage de " + PUSH.montant(fonds[m.id] || 0, dev) + " à " + PUSH.montant((fonds[m.id] || 0) + mt, dev) + ")." +
              (taux ? " Passé ce jour : " + taux + " % d'intérêt par mois de retard." : "") }),
          (m) => ({ sujet: titre + " — " + assoc.nom, data: donnees(m, {
            icone: ouverture ? "📣" : "⏰",
            titre: ouverture ? "Fonds d'adhésion : appel annuel" : jourJ ? "Fonds d'adhésion : dernier jour" : "Fonds d'adhésion : rappel",
            texte: ouverture ? "le nouveau cycle commence : augmentez votre fonds d'adhésion de " + PUSH.montant(mt, dev) + " avant le " + quand + "."
              : jourJ ? "aujourd'hui est la date limite pour augmenter votre fonds d'adhésion de " + PUSH.montant(mt, dev) + "."
              : "il vous reste " + reste + " jour(s) pour augmenter votre fonds d'adhésion de " + PUSH.montant(mt, dev) + ".",
            cloture: (taux ? "Passé ce jour, " + taux + " % d'intérêt par mois de retard. " : "") + "Après votre virement, déclarez-le depuis votre espace (onglet Finances).",
          }) }));
      }
    }
  }

  // 3) Intérêts de retard : une amende par mois de retard commencé (l'insertion déclenche la notification « Amende enregistrée »)
  if (jour > echeance && interet > 0) {
    const prefixe = "Intérêts de retard – fonds d'adhésion " + annee;
    const existantes = await sbGet("amendes", `association_id=eq.${assoc.id}&motif=like.${encodeURIComponent(prefixe + "*")}&select=membre_id`);
    const nb = {};
    existantes.forEach((a) => { nb[a.membre_id] = (nb[a.membre_id] || 0) + 1; });
    let moisRetard = 0;
    while (moisRetard < 12 && jour > ajouterMois(echeance, moisRetard)) moisRetard++;
    const aCreer = [], touches = [];
    impayes.forEach((id) => {
      for (let k = (nb[id] || 0) + 1; k <= moisRetard; k++) {
        aCreer.push({ association_id: assoc.id, membre_id: id, montant: interet, statut: "impaye",
          date_infraction: lendemain(ajouterMois(echeance, k - 1)), motif: prefixe + " (mois " + k + ")" });
        if (!touches.includes(id)) touches.push(id);
      }
    });
    if (aCreer.length) {
      await sbInsert("amendes", aCreer);
      // Les abonnés reçoivent déjà la notification « Amende enregistrée » (déclencheur) : email pour les autres
      await prevenir(touches, null, (m) => ({ sujet: "⚠️ Intérêts de retard — fonds d'adhésion — " + assoc.nom, data: donnees(m, {
        icone: "⚠️", titre: "Intérêts de retard",
        texte: "votre augmentation de fonds d'adhésion n'est pas réglée : des intérêts de retard de " + PUSH.montant(interet, dev) + " ont été ajoutés (" + moisRetard + " mois de retard).",
        cloture: "Chaque mois de retard ajoute " + PUSH.montant(interet, dev) + ". Réglez au plus vite et déclarez votre paiement depuis votre espace (onglet Finances).",
      }) }));
    }
  }
}

function td() {
  return new Date().toISOString().slice(0, 10);
}

async function sbGet(path, query) {
  const url = `${SB_URL}/rest/v1/${path}?${query || ""}`;
  const r = await fetch(url, {
    headers: { apikey: SB_KEY, Authorization: `Bearer ${SB_KEY}` },
  });
  if (!r.ok) throw new Error(`GET ${path} → ${r.status} ${await r.text()}`);
  return r.json();
}

async function sbRpc(nom, args) {
  const r = await fetch(`${SB_URL}/rest/v1/rpc/${nom}`, {
    method: "POST",
    headers: { apikey: SB_KEY, Authorization: `Bearer ${SB_KEY}`, "Content-Type": "application/json" },
    body: JSON.stringify(args),
  });
  if (!r.ok) throw new Error(`RPC ${nom} → ${r.status} ${await r.text()}`);
  return r.json();
}

async function sbPatch(path, query, body) {
  const url = `${SB_URL}/rest/v1/${path}?${query}`;
  const r = await fetch(url, {
    method: "PATCH",
    headers: {
      apikey: SB_KEY,
      Authorization: `Bearer ${SB_KEY}`,
      "Content-Type": "application/json",
      Prefer: "return=minimal",
    },
    body: JSON.stringify(body),
  });
  if (!r.ok) throw new Error(`PATCH ${path} → ${r.status} ${await r.text()}`);
}

async function sbUpsert(path, body) {
  const url = `${SB_URL}/rest/v1/${path}`;
  const r = await fetch(url, {
    method: "POST",
    headers: {
      apikey: SB_KEY,
      Authorization: `Bearer ${SB_KEY}`,
      "Content-Type": "application/json",
      Prefer: "resolution=merge-duplicates,return=minimal",
    },
    body: JSON.stringify(body),
  });
  if (!r.ok) throw new Error(`UPSERT ${path} → ${r.status} ${await r.text()}`);
}

// Envoie un email via la fonction send-email déjà déployée (même template)
async function envoyerEmail(to, subject, template, data) {
  if (!to) return;
  try {
    const r = await fetch(`${process.env.URL}/.netlify/functions/send-email`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-Internal-Key": SB_KEY },
      body: JSON.stringify({ to, subject, template, data }),
    });
    if (!r.ok) console.warn("[rappels] email KO", to, template, r.status);
  } catch (e) {
    console.warn("[rappels] email erreur", to, template, e.message);
  }
}

async function envoyerWhatsApp(telephone, templateName, params, assocNom) {
  if (!telephone) return;
  try {
    await fetch(`${SB_URL}/functions/v1/send-whatsapp`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${SB_KEY}`, apikey: SB_KEY },
      body: JSON.stringify({ telephone, template: templateName, params: [assocNom || "Nkap."].concat(params || []), langue: "fr_BE" }),
    });
  } catch (e) {
    console.warn("[rappels] whatsapp erreur", telephone, e.message);
  }
}

async function traiterReunions(assoc) {
  const dans3j = new Date(Date.now() + 3 * 86400000).toISOString().slice(0, 10);
  const reunions = await sbGet(
    "reunions",
    `association_id=eq.${assoc.id}&date_a_confirmer=is.false&date_reunion=gte.${td()}&date_reunion=lte.${dans3j}&or=(rappel_envoye.eq.false,rappel_j1_envoye.eq.false)&select=id,titre,date_reunion,lieu,heure_debut,notes,hote_membre_id,rappel_envoye,rappel_j1_envoye`
  );
  if (!reunions.length) return;

  const conf = assoc.config_recurrence || {};
  const rappelJours = conf.rappel != null ? conf.rappel : 2;
  const heure = conf.heure || "17:00";
  const membres = await sbGet("membres", `association_id=eq.${assoc.id}&statut=eq.actif&select=email,tel`);

  for (const r of reunions) {
    const diffJours = Math.round((new Date(r.date_reunion) - new Date(td())) / 86400000);
    const dateStr = new Date(r.date_reunion).toLocaleDateString("fr-FR");
    const lieu = r.lieu || "";

    if (diffJours <= rappelJours && !r.rappel_envoye) {
      for (const m of membres) {
        await envoyerEmail(m.email, `📅 Réunion — ${r.titre} — ${assoc.nom}`, "rappel_reunion", { assoc: assoc.nom, date: dateStr, heure, lieu });
        await envoyerWhatsApp(m.tel, "rappel_reunion", [dateStr, lieu], assoc.nom);
      }
      await sbPatch("reunions", `id=eq.${r.id}`, { rappel_envoye: true });
      await sansRisque("réunion", () => pushReunion(assoc, r, "annonce"));
      r._annonceAujourdhui = true;
    }

    if (diffJours === 1 && !r.rappel_j1_envoye) {
      for (const m of membres) {
        await envoyerEmail(m.email, `⏰ Rappel — Réunion DEMAIN — ${assoc.nom}`, "rappel_reunion_j1", { assoc: assoc.nom, date: dateStr, heure, lieu });
      }
      await sbPatch("reunions", `id=eq.${r.id}`, { rappel_j1_envoye: true });
      // Le jour même de l annonce (rappel = 1 jour), pas de deuxième notification
      if (!r._annonceAujourdhui) await sansRisque("réunion veille", () => pushReunion(assoc, r, "veille"));
    }
  }
}

// Le versement de la tontine se fait lors de la réunion mensuelle : on rappelle
// donc leur gain aux membres tirés au sort pour le mois d'une réunion à venir,
// en même temps qu'on rappelle la réunion elle-même.
async function traiterTontine(assoc) {
  const dans3j = new Date(Date.now() + 3 * 86400000).toISOString().slice(0, 10);
  const reunions = await sbGet(
    "reunions",
    `association_id=eq.${assoc.id}&date_a_confirmer=is.false&date_reunion=gte.${td()}&date_reunion=lte.${dans3j}&select=id,titre,date_reunion,lieu`
  );
  if (!reunions.length) return;

  const conf = assoc.config_recurrence || {};
  const rappelJours = conf.rappel != null ? conf.rappel : 2;
  const heure = conf.heure || "17:00";
  const sym = { EUR: "€", USD: "$", GBP: "£", XAF: "FCFA", XOF: "CFA" }[assoc.devise] || assoc.devise || "€";

  for (const r of reunions) {
    const diffJours = Math.round((new Date(r.date_reunion) - new Date(td())) / 86400000);
    if (diffJours > rappelJours) continue;

    const mois = r.date_reunion.slice(0, 7);
    const tirages = await sbGet(
      "tontine_tirage",
      `association_id=eq.${assoc.id}&mois_calendrier=eq.${mois}&rappel_envoye=eq.false&select=id,membre_id,montant_gain`
    );
    if (!tirages.length) continue;

    const dateStr = new Date(r.date_reunion).toLocaleDateString("fr-FR");
    const lieu = r.lieu || "";
    const membreIds = [...new Set(tirages.map((t) => t.membre_id))];
    const membres = await sbGet("membres", `id=in.(${membreIds.join(",")})&select=id,prenom,nom,email,tel`);

    for (const t of tirages) {
      const mb = membres.find((m) => m.id === t.membre_id);
      if (!mb) continue;
      await envoyerEmail(mb.email, `🎰 Votre tour de tontine approche — ${assoc.nom}`, "rappel_tontine", {
        assoc: assoc.nom,
        membre: `${mb.prenom} ${mb.nom}`,
        montant: `${t.montant_gain} ${sym}`,
        date: dateStr,
        heure,
        lieu,
      });
      await envoyerWhatsApp(mb.tel, "rappel_tontine", [`${t.montant_gain} ${sym}`, dateStr], assoc.nom);
      await sansRisque("tontine", () => PUSH.envoyerAuxMembres([mb.id], () => ({
        title: "🎰 Votre tour de tontine — " + assoc.nom,
        body: "Vous recevez " + PUSH.montant(t.montant_gain, assoc.devise) + " à la réunion du " + PUSH.dateFr(r.date_reunion) + ".",
        url: PUSH.APP + "/?onglet=tontine#app", tag: "tontine-" + t.id,
      })));
      await sbPatch("tontine_tirage", `id=eq.${t.id}`, { rappel_envoye: true });
    }
  }
}

async function traiterCotisations(assoc) {
  const cots = await sbGet("cotisations", `association_id=eq.${assoc.id}&statut=eq.impaye&select=membre_id,mois,montant`);
  if (cots.length < 3) return;

  const etat = await sbGet("notif_daily_state", `association_id=eq.${assoc.id}&type=eq.cotisations&select=last_date`);
  if (etat.length && etat[0].last_date === td()) return; // déjà envoyé aujourd'hui

  const membreIds = [...new Set(cots.map((c) => c.membre_id))];
  const membres = await sbGet("membres", `id=in.(${membreIds.join(",")})&select=id,prenom,nom,email,tel`);
  const sym = { EUR: "€", USD: "$", GBP: "£", XAF: "FCFA", XOF: "CFA" }[assoc.devise] || assoc.devise || "€";

  for (const cot of cots) {
    const mb = membres.find((m) => m.id === cot.membre_id);
    if (!mb) continue;
    await envoyerEmail(mb.email, `💳 Rappel cotisation — ${assoc.nom}`, "rappel_cotisation", {
      assoc: assoc.nom,
      membre: `${mb.prenom} ${mb.nom}`,
      montant: `${cot.montant} ${sym}`,
      mois: cot.mois,
    });
    await envoyerWhatsApp(mb.tel, "rappel_cotisation", [`${cot.montant} ${sym}`, cot.mois || ""], assoc.nom);
  }

  await sbUpsert("notif_daily_state", { association_id: assoc.id, type: "cotisations", last_date: td() });
}

// Rappelle aux participants d'un projet qui n'ont pas encore soldé leur
// quote-part, une semaine avant la date limite de paiement du projet, combien
// il leur reste à payer et le nombre de jours restants. Un seul rappel par
// participant (rappel_delai_envoye), même si le cron tourne plusieurs jours
// de suite pendant la fenêtre des 7 jours.
async function traiterProjets(assoc) {
  const dans7j = new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10);
  const projets = await sbGet(
    "projets",
    `association_id=eq.${assoc.id}&statut=eq.ouvert&date_limite=gte.${td()}&date_limite=lte.${dans7j}&select=id,nom,date_limite`
  );
  if (!projets.length) return;

  const sym = { EUR: "€", USD: "$", GBP: "£", XAF: "FCFA", XOF: "CFA" }[assoc.devise] || assoc.devise || "€";

  for (const p of projets) {
    const parts = await sbGet(
      "projets_participants",
      `projet_id=eq.${p.id}&solde_restant=gt.0&rappel_delai_envoye=eq.false&select=id,membre_id,solde_restant`
    );
    if (!parts.length) continue;

    const diffJours = Math.max(0, Math.round((new Date(p.date_limite) - new Date(td())) / 86400000));
    const dateLimiteStr = new Date(p.date_limite).toLocaleDateString("fr-FR");
    const membreIds = [...new Set(parts.map((pp) => pp.membre_id))];
    const membres = await sbGet("membres", `id=in.(${membreIds.join(",")})&select=id,prenom,nom,email,tel`);

    for (const pp of parts) {
      const mb = membres.find((m) => m.id === pp.membre_id);
      if (!mb) continue;
      await envoyerEmail(mb.email, `⏳ Projet « ${p.nom} » — ${diffJours} jour(s) restant(s) — ${assoc.nom}`, "rappel_projet", {
        assoc: assoc.nom,
        membre: `${mb.prenom} ${mb.nom}`,
        projet: p.nom,
        montant: `${pp.solde_restant} ${sym}`,
        jours: String(diffJours),
        date_limite: dateLimiteStr,
      });
      await envoyerWhatsApp(mb.tel, "rappel_projet", [p.nom, `${pp.solde_restant} ${sym}`, String(diffJours)], assoc.nom);
      await sansRisque("projet", () => PUSH.envoyerAuxMembres([mb.id], () => ({
        title: "⏳ Projet « " + PUSH.court(p.nom, 40) + " » — " + assoc.nom,
        body: "Il vous reste " + PUSH.montant(pp.solde_restant, assoc.devise) + " à payer, avant le " + dateLimiteStr + " (" + diffJours + " jour(s)).",
        url: PUSH.APP + "/?onglet=finances#app", tag: "projet-" + pp.id,
      })));
      await sbPatch("projets_participants", `id=eq.${pp.id}`, { rappel_delai_envoye: true });
    }
  }
}

// Alerte au bureau (comptes admin actifs) : paiements déclarés par des membres en attente de validation
// Fréquence : tous les 2 jours (pas quotidien, pour éviter de sursolliciter le bureau)
async function traiterDeclarationsEnAttente(assoc) {
  const decls = await sbGet("declarations_paiement", `association_id=eq.${assoc.id}&statut=eq.en_attente&select=id,montant`);
  if (!decls.length) return;

  const etat = await sbGet("notif_daily_state", `association_id=eq.${assoc.id}&type=eq.declarations&select=last_date`);
  if (etat.length) {
    const joursDepuis = Math.floor((new Date(td()) - new Date(etat[0].last_date)) / 86400000);
    if (joursDepuis < 2) return;
  }

  const admins = await sbGet("utilisateurs", `association_id=eq.${assoc.id}&role=eq.admin&auth_user_id=not.is.null&support_jusqu_a=is.null&select=email`);
  if (!admins.length) return;

  const sym = { EUR: "€", USD: "$", GBP: "£", XAF: "FCFA", XOF: "CFA" }[assoc.devise] || assoc.devise || "€";
  const total = decls.reduce((s, d) => s + (Number(d.montant) || 0), 0);

  for (const a of admins) {
    await envoyerEmail(a.email, `📥 ${decls.length} paiement(s) en attente de validation — ${assoc.nom}`, "rappel_declarations", {
      assoc: assoc.nom,
      nombre: String(decls.length),
      total: `${total} ${sym}`,
    });
  }

  await sbUpsert("notif_daily_state", { association_id: assoc.id, type: "declarations", last_date: td() });
}

// ── Abonnement : rappels aux admins (J-7, J-1, fin + 1 jour, début de la lecture seule)
// Pas de date de fin = aucune limite. Renouvellement Stripe automatique (stripe_statut actif) = pas de rappel.
const OFFRE_LIB = { essai: "Essai gratuit", mensuel: "Abonnement mensuel", annuel: "Abonnement annuel", offert: "Accès offert" };
const GRACE_JOURS = 7;
function etapeAbonnement(assoc, jour = td()) {
  if (!assoc.plan_expire_at || assoc.plan === "a_vie" || assoc.stripe_statut === "actif") return null;
  const fin = new Date(assoc.plan_expire_at);
  const jourFin = fin.toLocaleDateString("sv-SE", { timeZone: "Europe/Brussels" });
  const reste = Math.round((Date.parse(jourFin) - Date.parse(jour)) / 86400000);
  const lecture = new Date(fin.getTime() + GRACE_JOURS * 86400000);
  const f = (d) => d.toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric", timeZone: "Europe/Brussels" });
  const lib = OFFRE_LIB[assoc.plan] || "Abonnement";
  const base = { offre: lib, date_fin: f(fin), lecture_seule: f(lecture) };
  if (reste === 7) return Object.assign(base, { cle: "j7", icone: "⏳", titre: lib + " : fin dans 7 jours", texte: "L'accès complet de " + assoc.nom + " à Nkap. se termine le " + f(fin) + "." });
  if (reste === 1) return Object.assign(base, { cle: "j1", icone: "⏰", titre: lib + " : fin demain", texte: "L'accès complet de " + assoc.nom + " se termine demain (" + f(fin) + ")." });
  if (reste === -1) return Object.assign(base, { cle: "grace", icone: "⚠️", titre: lib + " terminé", texte: "Il vous reste " + (GRACE_JOURS - 1) + " jours pour renouveler. Ensuite, l'application passe en lecture seule pour le bureau (les membres gardent leur espace)." });
  if (reste === -GRACE_JOURS) return Object.assign(base, { cle: "lecture", icone: "🔒", titre: "Nkap. est en lecture seule", texte: "Sans renouvellement, le bureau de " + assoc.nom + " peut consulter et exporter, mais plus rien saisir. Tout redevient normal dès le paiement." });
  return null;
}
async function traiterAbonnement(assoc, jour = td()) {
  const e = etapeAbonnement(assoc, jour);
  if (!e) return;
  const etat = await sbGet("notif_daily_state", `association_id=eq.${assoc.id}&type=eq.abonnement&select=last_date`);
  if (etat.length && etat[0].last_date === jour) return;
  await sbUpsert("notif_daily_state", { association_id: assoc.id, type: "abonnement", last_date: jour });
  const admins = await sbGet("utilisateurs", `association_id=eq.${assoc.id}&role=eq.admin&support_jusqu_a=is.null&select=email,auth_user_id`);
  const comptes = [...new Set(admins.map((a) => a.auth_user_id).filter(Boolean))];
  if (comptes.length) await sansRisque("abonnement", async () => {
    const subs = await PUSH.abonnements({ comptes });
    await PUSH.envoyer(subs, { title: e.icone + " " + e.titre, body: PUSH.court(e.texte, 160), url: PUSH.APP + "/?onglet=abonnement#app", tag: "abonnement-" + assoc.id });
  });
  for (const em of [...new Set(admins.map((a) => (a.email || "").trim().toLowerCase()).filter(Boolean))]) {
    await envoyerEmail(em, e.icone + " " + e.titre + " — " + assoc.nom, "rappel_abonnement", Object.assign({ assoc: assoc.nom }, e));
  }
}

// ── Rapport hebdomadaire Vente Argent (contrôle) ─────────────────────────────
// Chaque lundi : toutes les opérations Vente Argent de la semaine écoulée (lundi→dimanche)
// et les corrections/suppressions repérées dans audit_log, envoyées au commissaire aux
// comptes, sinon au président (rôle direct, sinon délégation active). Calcul en SQL :
// va_rapport_hebdo (service_role). Rien à signaler → pas d'e-mail.
const RAPPORT_VA_MAX = 150;
const TABLES_VA = { va_depots: "Dépôt", va_retraits: "Retrait", va_prets: "Vente", va_fond_interets: "Fond des intérêts", va_interets_membres: "Intérêts distribués" };
function semainePrecedente(jour) {
  const d = new Date(jour + "T12:00:00Z");
  if (d.getUTCDay() !== 1) return null;
  const j = (n) => { const x = new Date(d); x.setUTCDate(x.getUTCDate() + n); return x.toISOString().slice(0, 10); };
  return { debut: j(-7), fin: j(-1) };
}
function contenuRapportVA(r, assoc, debut, fin) {
  const ops = r.operations || [], corr = r.corrections || [];
  if (!ops.length && !corr.length) return null;
  const dv = (assoc.devise || "EUR").toUpperCase();
  const sym = dv === "EUR" ? "€" : dv === "XAF" || dv === "XOF" ? "FCFA" : dv;
  const m = (x) => (Number(x) < 0 ? "−" : "") + Math.abs(Number(x) || 0).toLocaleString("fr-FR", { minimumFractionDigits: 2, maximumFractionDigits: 2 }).replace(/[\u202f ]/g, "\u00a0") + "\u00a0" + sym;
  const ms = (x) => (Number(x) > 0 ? "+" : "") + m(x);
  const f = (d) => String(d || "").slice(0, 10).split("-").reverse().join("/");
  const somme = (t) => ops.filter((o) => o.type === t).reduce((a, o) => a + Math.abs(Number(o.montant) || 0), 0);
  const resume = [];
  [["Dépôt", "Dépôts"], ["Retrait", "Retraits"], ["Vente accordée", "Ventes accordées (remis)"], ["Remboursement", "Remboursements"], ["Frais de garantie", "Frais de garantie"], ["Intérêts distribués", "Intérêts distribués"]]
    .forEach(([t, l]) => { const n = ops.filter((o) => o.type === t).length; if (n) resume.push([l + " (" + n + ")", m(somme(t))]); });
  resume.push(["Épargne des membres", m(r.epargne)], ["Ventes en cours (" + (r.nb_en_cours || 0) + ")", m(r.en_cours)], ["Disponible en caisse", m(r.disponible)], ["Fond des intérêts du cycle", m(r.fond_interets)]);
  if (r.nb_retard) resume.push(["⚠️ Ventes en retard d'échéance", String(r.nb_retard)]);
  if (r.nb_non_confirmes) resume.push(["⚠️ Remises non confirmées par le membre", String(r.nb_non_confirmes)]);
  const operations = ops.slice(0, RAPPORT_VA_MAX).map((o) => [f(o.date) + " · " + o.type + " · " + (o.membre || "—") + (o.detail ? " (" + o.detail + ")" : ""), ms(o.montant)]);
  const corrections = corr.map((c) => [f(c.quand) + " · " + (c.operation === "DELETE" ? "Suppression" : "Modification") + " · " + (TABLES_VA[c.table] || c.table) + " · par " + (c.par || "?"),
    c.operation === "DELETE" ? (c.avant != null ? m(c.avant) : "—") : (c.avant != null || c.apres != null ? m(c.avant) + " → " + m(c.apres) : "détail modifié")]);
  return {
    sujet: (corr.length ? "⚠️ " : "") + "Rapport Vente Argent du " + f(debut) + " au " + f(fin) + " — " + assoc.nom,
    data: { assoc: assoc.nom, periode: "du " + f(debut) + " au " + f(fin), resume, operations, corrections, reste: Math.max(0, ops.length - RAPPORT_VA_MAX) },
  };
}
async function traiterRapportVA(assoc, jour = td()) {
  const sem = semainePrecedente(jour);
  if (!sem) return;
  const etat = await sbGet("notif_daily_state", `association_id=eq.${assoc.id}&type=eq.rapport_va&select=last_date`);
  if (etat.length && etat[0].last_date === jour) return;
  await sbUpsert("notif_daily_state", { association_id: assoc.id, type: "rapport_va", last_date: jour });
  const r = await sbRpc("va_rapport_hebdo", { p_assoc: assoc.id, p_debut: sem.debut, p_fin: sem.fin });
  const c = contenuRapportVA(r || {}, assoc, sem.debut, sem.fin);
  if (!c) return;
  const dest = r.destinataire;
  if (!dest || !dest.email) { console.warn("[rappels] rapport VA : ni commissaire ni président avec e-mail", assoc.id); return; }
  c.data.role = dest.role;
  await envoyerEmail(dest.email, c.sujet, "rapport_va", c.data);
}

// Battement de cœur pour la Sentinelle (table sentinelle_etat, service_role) : jamais bloquant
async function battementSentinelle(nom) {
  try {
    await fetch(SB_URL + "/rest/v1/sentinelle_etat", {
      method: "POST",
      headers: { apikey: SB_KEY, Authorization: "Bearer " + SB_KEY, "Content-Type": "application/json", Prefer: "resolution=merge-duplicates,return=minimal" },
      body: JSON.stringify({ cle: "battement:" + nom, valeur: { quand: new Date().toISOString() }, maj: new Date().toISOString() }),
    });
  } catch (e) { console.warn("[" + nom + "] battement :", e.message); }
}

exports._test = { traiterConfirmationsVA, traiterConfirmationsEnveloppes, contenuRapportVA, semainePrecedente, etapeAbonnement, traiterAdhesionAnnuelle, cycleAdhesion, echeanceAdhesion, traiterConfirmationsTontine, pretsARappeler };
exports.handler = async function () {
  if (process.env.PRIMARY_SITE !== "true") {
    console.log("[rappels] Site non-principal — envoi desactive ici pour eviter les doublons avec le site principal.");
    return { statusCode: 200 };
  }

  if (!SB_URL || !SB_KEY) {
    console.error("[rappels] SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY manquantes");
    return { statusCode: 500 };
  }

  // L'association de démonstration (slug « demo-nkap… ») ne reçoit aucun rappel
  const associations = await sbGet("associations", "select=id,nom,devise,config_recurrence,regle_adhesion,plan,plan_expire_at,stripe_statut&slug=not.like.demo-nkap*");

  for (const assoc of associations) {
    try {
      await traiterReunions(assoc);
      await traiterTontine(assoc);
      await traiterCotisations(assoc);
      await traiterProjets(assoc);
      await traiterDeclarationsEnAttente(assoc);
      await sansRisque("dettes", () => traiterDettesPush(assoc));
      await sansRisque("votes", () => traiterVotesRelance(assoc));
      await sansRisque("adhésion annuelle", () => traiterAdhesionAnnuelle(assoc));
      await sansRisque("confirmation tontine", () => traiterConfirmationsTontine(assoc));
      await sansRisque("confirmation Vente Argent", () => traiterConfirmationsVA(assoc));
      await sansRisque("confirmation enveloppes", () => traiterConfirmationsEnveloppes(assoc));
      await sansRisque("prêts tontine", () => traiterPretsTontine(assoc));
      await sansRisque("abonnement", () => traiterAbonnement(assoc));
      await sansRisque("rapport Vente Argent", () => traiterRapportVA(assoc));
    } catch (e) {
      console.error("[rappels] erreur association", assoc.id, e.message);
    }
  }

  console.log(`[rappels] terminé pour ${associations.length} association(s)`);
  await battementSentinelle("rappels-quotidiens");
  return { statusCode: 200 };
};
