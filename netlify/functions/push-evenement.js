// ================================================================
// Nkap. — Notifications push immédiates (appelée par la base Supabase)
// Déclencheurs SQL (sql/2026-12-10_notifications_push*.sql) → POST ici avec l'en-tête
// x-nkap-secret (secret partagé, coffre Supabase ↔ variable Netlify PUSH_WEBHOOK_SECRET).
//   declarations_paiement INSERT          → trésorier + président (+ délégués) + admins sans rôle
//   declarations_paiement statut validee/refusee → le membre concerné
//   retards / amendes INSERT              → le membre concerné
//   messages INSERT                       → toute l'association sauf l'auteur (cités : « vous a mentionné » ; wizz : seulement les cibles)
//   votes INSERT / statut valide          → membres actifs (nouveau vote / résultat)
//   reunions pv_valide                    → membres actifs (« le compte rendu est disponible »)
//   tontines statut verrouille            → chaque bénéficiaire (son ou ses mois de gain)
//   dons INSERT (« Enveloppes »)          → le bénéficiaire
//   tontine_echanges INSERT accepte       → les deux membres (changement de tour fait par le bureau)
//   acces_support INSERT / fin            → le support (ouverture) ; le président qui l'a ouvert (fin)
// Un accès support (utilisateurs.support_jusqu_a) ne reçoit JAMAIS les notifications de l'association.
// Envoi : module commun netlify/lib/push.js.
// ================================================================
const P = require("../lib/push");
const { sbGet, enc, liste, montant, court, dateFr, moisFr, comptesDeMembres, abonnements, envoyer, envoyerAuxMembres, APP } = P;

const LIBELLES = { cotisation: "cotisation", adhesion: "adhésion", retard: "retard", amende: "amende", tontine: "tontine", tontine_cotisation: "tontine", pret_tontine: "remboursement de prêt tontine",
  remboursement: "remboursement", don: "enveloppe", projet: "projet", va_depot: "dépôt Vente Argent", va_remboursement: "remboursement Vente Argent" };

const membresActifs = aid => sbGet("membres?select=id&association_id=eq." + enc(aid) + "&statut=eq.actif").then(l => l.map(x => x.id));

async function traiter(ev) {
  const t = ev.table, r = ev.record || {};
  if (!r.association_id) return { ignore: "pas d'association" };
  const [asso] = await sbGet("associations?select=nom,devise,slug&id=eq." + enc(r.association_id));
  if (asso && String(asso.slug || "").startsWith("demo-nkap")) return { ignore: "démo" };
  const devise = asso && asso.devise, nomAsso = (asso && asso.nom) || "Nkap.";
  const nomMembre = async id => { if (!id) return ""; const [m] = await sbGet("membres?select=prenom,nom&id=eq." + enc(id)); return m ? ((m.prenom || "") + " " + (m.nom || "")).trim() : ""; };

  if (t === "acces_support") {
    const MODE = { consultation: "consultation (lecture seule)", demarrage: "consultation + démarrage" };
    const fin = new Date(r.fin).toLocaleString("fr-FR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit", timeZone: "Europe/Brussels" });
    const sa = await sbGet("utilisateurs?select=auth_user_id&email=eq." + enc("superadmin@mboa.app") + "&auth_user_id=not.is.null");
    const comptesSA = [...new Set(sa.map(x => x.auth_user_id))];
    if (ev.op === "INSERT") {
      return envoyer(await abonnements({ comptes: comptesSA }), { title: "🛟 Accès support ouvert — " + nomAsso,
        body: "Mode " + (MODE[r.mode] || r.mode) + " jusqu'au " + fin + (r.motif ? ". Motif : " + court(r.motif, 90) : "."), url: APP + "/#app", tag: "support-" + r.id });
    }
    const par = String(r.termine_par || "");
    const raison = par === "expiration" ? "L'accès est arrivé à échéance." : par === "support" ? "Le support a terminé son intervention." : "L'accès a été coupé par le président.";
    const res = [];
    if (r.ouvert_par) res.push(await envoyer(await abonnements({ comptes: [r.ouvert_par] }), { title: "🛟 Accès support terminé — " + nomAsso,
      body: raison + " Le support ne voit plus rien de l'association.", url: APP + "/#app", tag: "support-" + r.id }));
    if (par !== "support") res.push(await envoyer(await abonnements({ comptes: comptesSA }), { title: "🛟 Accès support terminé — " + nomAsso, body: raison, url: APP + "/#app", tag: "support-" + r.id }));
    return res;
  }
  // Abonnements des personnes qui valident l'argent (trésorier, président, délégués, admins sans rôle), sauf l'auteur
  const valideursArgent = async () => {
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
    const admins = (await sbGet("utilisateurs?select=auth_user_id&role=eq.admin&support_jusqu_a=is.null&association_id=eq." + enc(r.association_id)))
      .map(x => x.auth_user_id).filter(a => a && !exclus.includes(a));
    const comptes = [...new Set((await comptesDeMembres(resp)).concat(admins))];
    const auteur = await comptesDeMembres(r.membre_id ? [r.membre_id] : []);
    const subs = (await abonnements({ comptes })).filter(s => !auteur.includes(s.auth_user_id));
    return subs;
  };
  if (t === "declarations_paiement" && ev.op === "INSERT") {
    if (r.statut && r.statut !== "en_attente") return { ignore: "statut " + r.statut };
    const subs = await valideursArgent();
    return envoyer(subs, { title: "💶 Paiement à valider — " + nomAsso,
      body: (await nomMembre(r.membre_id) || "Un membre") + " déclare " + montant(r.montant, devise) + " (" + (LIBELLES[r.type] || r.type || "paiement") + ").",
      url: APP + "/#app", tag: "decl-" + r.id });
  }
  if (t === "va_demandes_pret" && ev.op === "INSERT") {
    const subs = await valideursArgent();
    return envoyer(subs, { title: "💸 Demande de vente d'argent — " + nomAsso,
      body: (await nomMembre(r.membre_id) || "Un membre") + " demande " + montant(r.montant, devise) + " sur " + r.duree_mois + " mois" + (r.motif ? " · " + court(r.motif, 70) : "") + ".",
      url: APP + "/#app", tag: "va-dp-" + r.id });
  }
  if (t === "va_demandes_pret" && ev.op === "UPDATE") {
    if (r.statut !== "accepte" && r.statut !== "refuse") return { ignore: "statut " + r.statut };
    const comptes = await comptesDeMembres([r.membre_id]);
    const subs = await abonnements({ comptes, membres: [r.membre_id] });
    const ok = r.statut === "accepte";
    return envoyer(subs, { title: ok ? "✅ Vente d'argent accordée" : "❌ Vente d'argent refusée",
      body: "Votre demande de " + montant(r.montant, devise) + (ok ? " est accordée. Le trésorier vous remet l'argent ; le détail est dans votre espace." : " n'a pas été accordée" + (r.reponse ? " : " + court(r.reponse, 100) : ".")),
      url: APP + "/?onglet=va#app", tag: "va-dp-" + r.id });
  }
  if (t === "declarations_paiement" && ev.op === "UPDATE") {
    if (r.statut !== "validee" && r.statut !== "refusee") return { ignore: "statut " + r.statut };
    const comptes = await comptesDeMembres(r.membre_id ? [r.membre_id] : []);
    const subs = await abonnements({ comptes, membres: r.membre_id ? [r.membre_id] : [] });
    const okv = r.statut === "validee";
    return envoyer(subs, { title: okv ? "✅ Paiement accepté" : "❌ Paiement refusé",
      body: "Votre paiement de " + montant(r.montant, devise) + " (" + (LIBELLES[r.type] || r.type || "paiement") + ") " + (okv ? "a été validé par le trésorier." : "n'a pas été accepté. Contactez le trésorier."),
      url: APP + "/?onglet=finances#app", tag: "decl-" + r.id });
  }
  if (t === "retards" || t === "amendes") {
    if (!r.membre_id) return { ignore: "pas de membre" };
    const comptes = await comptesDeMembres([r.membre_id]);
    const subs = await abonnements({ comptes, membres: [r.membre_id] });
    const quoi = t === "retards" ? "⏰ Retard enregistré" : "⚠️ Amende enregistrée";
    return envoyer(subs, { title: quoi + " — " + nomAsso,
      body: montant(r.montant, devise) + (r.motif ? " · " + court(r.motif, 80) : "") + ". Vous pouvez " + (t === "retards" ? "le" : "la") + " régler depuis votre espace.",
      url: APP + "/?onglet=finances#app", tag: t + "-" + r.id });
  }
  if (t === "messages") {
    const url = APP + "/?onglet=messages#app";
    const cibles = Array.isArray(r.cibles) ? r.cibles.filter(Boolean) : [];
    // Wizz : seulement les membres visés (le déclencheur a déjà retiré ceux qui refusent les wizz)
    if (r.genre === "wizz") {
      if (!cibles.length) return { ignore: "wizz sans cible" };
      const comptes = await comptesDeMembres(cibles);
      const subs = await abonnements({ comptes, membres: cibles, saufCompte: r.auth_user_id });
      return envoyer(subs, { title: "⚡ " + (r.auteur_nom || "Un membre") + " vous envoie un wizz !",
        body: "Ouvrez la Discussion de " + nomAsso + ".", url, tag: "wizz-" + r.id });
    }
    const comptesAsso = (await sbGet("utilisateurs?select=auth_user_id&support_jusqu_a=is.null&association_id=eq." + enc(r.association_id))).map(x => x.auth_user_id).filter(Boolean);
    const comptesMembres = await comptesDeMembres(await membresActifs(r.association_id));
    const subs = await abonnements({ comptes: [...new Set(comptesAsso.concat(comptesMembres))], association: r.association_id, saufCompte: r.auth_user_id });
    // Annonce officielle : tout le monde ; relance (UPDATE de relance_le) : ceux qui ne l'ont pas encore lue
    if (r.genre === "annonce") {
      if (ev.op === "UPDATE") {
        const lus = new Set((await sbGet("message_lectures?select=auth_user_id&message_id=eq." + enc(r.id))).map(x => x.auth_user_id));
        const nonLus = subs.filter(s => !s.auth_user_id || !lus.has(s.auth_user_id));
        return envoyer(nonLus, { title: "📢 Rappel : annonce du bureau — " + nomAsso, body: court(r.contenu, 140), url, tag: "annonce-" + r.id });
      }
      return envoyer(subs, { title: "📢 Annonce du bureau — " + nomAsso, body: court(r.contenu, 140), url, tag: "annonce-" + r.id });
    }
    const normal = { title: "💬 " + (r.auteur_nom || "Nouveau message") + " — " + nomAsso, body: court(r.contenu, 140), url, tag: "chat-" + r.association_id };
    // Personnes citées (@mention) : « X vous a mentionné »
    const comptesCites = new Set(cibles.length ? await comptesDeMembres(cibles) : []);
    const estCite = s => (s.auth_user_id && comptesCites.has(s.auth_user_id)) || (!s.auth_user_id && s.membre_id && cibles.includes(s.membre_id));
    // Réponse : l'auteur du message cité reçoit « X a répondu à votre message »
    let orig = null;
    if (r.reponse_a) [orig] = await sbGet("messages?select=auth_user_id,membre_id&association_id=eq." + enc(r.association_id) + "&id=eq." + enc(r.reponse_a));
    if (orig && (!orig.auth_user_id || orig.auth_user_id === r.auth_user_id)) orig = null;
    const estAuteur = s => !!orig && (s.auth_user_id === orig.auth_user_id || (!s.auth_user_id && orig.membre_id && s.membre_id === orig.membre_id));
    const aut = r.auteur_nom || "Un membre";
    const cites = subs.filter(estCite), auteurs = subs.filter(s => !estCite(s) && estAuteur(s)), autres = subs.filter(s => !estCite(s) && !estAuteur(s));
    const res = [];
    if (cites.length) res.push(await envoyer(cites, { title: "💬 " + aut + " vous a mentionné — " + nomAsso, body: court(r.contenu, 140), url, tag: "chat-ment-" + r.id }));
    if (auteurs.length) res.push(await envoyer(auteurs, { title: "💬 " + aut + " a répondu à votre message — " + nomAsso, body: court(r.contenu, 140), url, tag: "chat-rep-" + r.id }));
    res.push(await envoyer(autres, normal));
    return res.length === 1 ? res[0] : res;
  }
  if (t === "cartes_soutien") {
    const url = APP + "/?onglet=messages#app";
    const benef = await nomMembre(r.beneficiaire_id);
    const comptesBenef = new Set(await comptesDeMembres([r.beneficiaire_id]));
    if (ev.op === "INSERT") {
      // Tout le monde sauf le bénéficiaire (la carte est une surprise) et sauf celui qui l'a ouverte
      const ids = (await membresActifs(r.association_id)).filter(id => id !== r.beneficiaire_id);
      const comptes = (await comptesDeMembres(ids)).filter(c => !comptesBenef.has(c));
      const subs = (await abonnements({ comptes, membres: ids, saufCompte: r.cree_par }))
        .filter(s => !(s.auth_user_id && comptesBenef.has(s.auth_user_id)) && s.membre_id !== r.beneficiaire_id);
      return envoyer(subs, { title: "💛 Carte de soutien — " + nomAsso, body: court(r.titre, 90) + (benef ? " · Laissez un mot pour " + benef + " dans la Discussion." : "."), url, tag: "carte-" + r.id });
    }
    const mots = await sbGet("cartes_mots?select=id&carte_id=eq." + enc(r.id));
    const subs = await abonnements({ comptes: [...comptesBenef], membres: [r.beneficiaire_id] });
    return envoyer(subs, { title: "💌 Les membres de " + nomAsso + " vous ont envoyé une carte",
      body: court(r.titre, 90) + " · " + (mots.length > 1 ? mots.length + " mots vous attendent. " : mots.length ? "Un mot vous attend. " : "") + "Ouvrez votre espace pour découvrir votre carte." + (r.don_id ? " Votre enveloppe vous attend aussi : confirmez sa réception." : ""),
      url: APP + "/?onglet=accueil#app", tag: "carte-" + r.id });
  }
  if (t === "votes") {
    const ids = await membresActifs(r.association_id);
    const comptes = await comptesDeMembres(ids);
    const subs = await abonnements({ comptes, membres: ids });
    if (ev.op === "INSERT") {
      if (r.statut && r.statut !== "ouvert") return { ignore: "vote " + r.statut };
      return envoyer(subs, { title: "🗳️ Nouveau vote — " + nomAsso,
        body: court(r.titre, 90) + (r.date_limite ? " · Votez avant le " + dateFr(r.date_limite) : "") + ".",
        url: APP + "/?onglet=votes#app", tag: "vote-" + r.id });
    }
    if (r.statut !== "valide") return { ignore: "vote " + r.statut };
    const adopte = r.resultat === "adopte";
    return envoyer(subs, { title: "📊 Résultat du vote — " + nomAsso,
      body: court(r.titre, 90) + " : " + (adopte ? "✅ adopté" : "❌ rejeté") + ".",
      url: APP + "/?onglet=votes#app", tag: "vote-" + r.id });
  }
  if (t === "reunions") {
    if (!r.pv_valide) return { ignore: "PV non validé" };
    const ids = await membresActifs(r.association_id);
    const subs = await abonnements({ comptes: await comptesDeMembres(ids), membres: ids });
    return envoyer(subs, { title: "📄 Compte rendu disponible — " + nomAsso,
      body: "Le PV de la réunion du " + dateFr(r.date_reunion) + " est validé. Vous pouvez le consulter dans votre espace.",
      url: APP + "/?onglet=reunions#app", tag: "pv-" + r.id });
  }
  if (t === "tontines") {
    if (r.statut !== "verrouille") return { ignore: "tontine " + r.statut };
    const tirage = await sbGet("tontine_tirage?select=membre_id,mois_calendrier,montant_gain&tontine_id=eq." + enc(r.id) + "&order=mois_calendrier.asc");
    const parMembre = {};
    tirage.forEach(x => { if (x.membre_id) (parMembre[x.membre_id] ||= []).push(x); });
    const n = await envoyerAuxMembres(Object.keys(parMembre), mid => {
      const g = parMembre[mid];
      const quand = g.map(x => moisFr(x.mois_calendrier) + " (" + montant(x.montant_gain, devise) + ")").join(", ");
      return { title: "🎰 Tirage de la tontine — " + nomAsso,
        body: (r.nom ? "« " + court(r.nom, 40) + " » : " : "") + "vous bénéficiez en " + quand + ".",
        url: APP + "/?onglet=tontine#app", tag: "tirage-" + r.id };
    });
    return { beneficiaires: Object.keys(parMembre).length, envoyes: n };
  }
  if (t === "dons") {
    if (!r.beneficiaire_id) return { ignore: "pas de bénéficiaire" };
    const subs = await abonnements({ comptes: await comptesDeMembres([r.beneficiaire_id]), membres: [r.beneficiaire_id] });
    if (r.statut === "a_verser") return { ignore: "pas encore versée" };
    // Remise avec une carte de soutien (même événement) : la notification de la carte suffit
    const carteLiee = await sbGet("cartes_soutien?select=id,statut&don_id=eq." + enc(r.id));
    if (carteLiee.length && carteLiee[0].statut === "remise") return { ignore: "remise avec la carte de soutien" };
    return envoyer(subs, { title: "✉️ Enveloppe remise — " + nomAsso,
      body: "Une enveloppe de " + montant(r.montant, devise) + " vous a été remise" + (r.motif ? " · " + court(r.motif, 80) : "") + ". Confirmez la réception dans votre espace.",
      url: APP + "/?onglet=finances#app", tag: "don-" + r.id });
  }
  if (t === "tontine_distributions") {
    if (r.confirme_par_beneficiaire || !r.membre_id) return { ignore: "déjà confirmé" };
    const subs = await abonnements({ comptes: await comptesDeMembres([r.membre_id]), membres: [r.membre_id] });
    return envoyer(subs, { title: "💰 Gain de tontine versé — " + nomAsso,
      body: "Le versement de " + montant(r.montant, devise) + " a été enregistré. Confirmez la réception dans votre espace (onglet Tontine).",
      url: APP + "/?onglet=tontine#app", tag: "tont-conf-" + r.id });
  }
  // Vente Argent : somme remise au membre (vente accordée ou retrait) → il confirme l'avoir reçue
  if ((t === "va_prets" || t === "va_retraits") && ev.op === "INSERT") {
    const mid = t === "va_prets" ? r.emprunteur_id : r.membre_id;
    if (r.confirme_par_beneficiaire !== false || !mid) return { ignore: "rien à confirmer" };
    const somme = t === "va_prets" ? (r.net_recu != null ? r.net_recu : r.capital) : r.montant;
    const subs = await abonnements({ comptes: await comptesDeMembres([mid]), membres: [mid] });
    return envoyer(subs, { title: (t === "va_prets" ? "💸 Vente d'argent remise — " : "💸 Retrait Vente Argent — ") + nomAsso,
      body: montant(somme, devise) + " vous " + (t === "va_prets" ? "a été remis" : "a été versé") + ". Confirmez la réception dans votre espace (onglet Vente Argent).",
      url: APP + "/?onglet=va#app", tag: "va-conf-" + r.id });
  }
  // Changement de tour fait par le bureau (inséré directement « accepte ») → les deux membres
  if (t === "tontine_echanges" && ev.op === "INSERT") {
    if (r.statut !== "accepte") return { ignore: "demande en attente" };
    const tir = await sbGet("tontine_tirage?select=id,mois_calendrier&id=in.(" + [r.tirage_demandeur, r.tirage_accepteur].filter(Boolean).map(enc).join(",") + ")");
    const mois = {}; tir.forEach(x => { mois[x.id] = x.mois_calendrier; });
    const [tt] = r.tontine_id ? await sbGet("tontines?select=nom&id=eq." + enc(r.tontine_id)) : [];
    // Après l'échange : le demandeur a pris le mois de l'accepteur, et inversement
    const pour = { [r.demandeur_id]: [mois[r.tirage_demandeur], mois[r.tirage_accepteur]], [r.accepteur_id]: [mois[r.tirage_accepteur], mois[r.tirage_demandeur]] };
    const n = await envoyerAuxMembres([r.demandeur_id, r.accepteur_id].filter(Boolean), mid => {
      const [avant, apres] = pour[mid] || [];
      return { title: "🔀 Votre tour de tontine a changé — " + nomAsso,
        body: (tt && tt.nom ? "« " + court(tt.nom, 40) + " » : " : "") + "vous passez " + (avant ? (/^[aeiouyàâéèêî]/i.test(moisFr(avant)) ? "d'" : "de ") + moisFr(avant) + " " : "") + "à " + (apres ? moisFr(apres) : "un autre mois") + "." +
          (r.raison ? " Raison : " + court(r.raison, 80) + "." : "") + " Si vous n'êtes pas à l'origine de ce changement, voyez avec le bureau.",
        url: APP + "/?onglet=tontine#app", tag: "echange-" + r.id };
    });
    return { membres: 2, envoyes: n };
  }
  return { ignore: "événement non géré " + t + " " + ev.op };
}

exports.handler = async (event) => {
  if (event.httpMethod !== "POST") return { statusCode: 405, body: "POST uniquement" };
  const secret = process.env.PUSH_WEBHOOK_SECRET;
  const recu = event.headers["x-nkap-secret"] || event.headers["X-Nkap-Secret"];
  if (!secret || recu !== secret) return { statusCode: 401, body: "non autorisé" };
  if (!P.pushPret()) return { statusCode: 500, body: "configuration incomplète" };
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
