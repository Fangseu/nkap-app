// ================================================================
// Nkap. — Envoi d'emails transactionnels via Brevo
// Appelée par envoyerEmail() dans index.html : POST /.netlify/functions/send-email
// Body attendu : { to, subject, template, data }
// Variables d'environnement à définir dans Netlify (Site configuration
// → Environment variables) :
//   BREVO_API_KEY   (obligatoire) — clé API de votre compte Brevo
//   EMAIL_FROM      (optionnel)   — ex: "Nkap. <notifications@votredomaine.com>"
//                                   l'adresse doit être ajoutée et validée dans
//                                   Brevo → Paramètres → Expéditeurs & IP, sinon
//                                   l'envoi échoue (pas besoin de vérif DNS complète
//                                   comme Resend — juste valider l'adresse une fois).
//                                   Sans cette variable, on retombe sur
//                                   "Nkap. <fangseu@gmail.com>" (déjà validé dans Brevo).
//   APP_URL         (optionnel)   — ex: "https://votredomaine.com" — si définie,
//                                   ajoute un bouton "Ouvrir mon espace" dans l'email.
//   SUPABASE_URL, SUPABASE_ANON_KEY (obligatoires) — déjà définies sur ce site
//                                   pour le build (build.js) ; réutilisées ici pour
//                                   vérifier que l'appelant a une session valide.
//
// ⚠️ Cette fonction était auparavant un relais ouvert : aucune vérification
// d'authentification, donc n'importe qui connaissant l'URL pouvait faire
// envoyer un email (spam/phishing) via le compte Brevo de l'app, vers
// n'importe quelle adresse. Elle exige maintenant soit :
//   - un token de session Supabase valide (Authorization: Bearer <access_token>),
//     envoyé automatiquement par envoyerEmail() côté client ;
//   - soit un appel interne de confiance (header X-Internal-Key = la clé
//     service_role), utilisé par rappels-quotidiens.js qui tourne sans
//     session utilisateur.
// ================================================================

const VERT_H1 = "#2d7a52";
const VERT_H2 = "#173d29";
const VERT_TEXTE = "#4f8a6b";
const INDIGO = "#6366f1";
const CARTE_BG = "#eef0fb";
const TEXT = "#141b17";
const BORDER = "#e6e9ef";
const BG = "#f4f6f9";
const ROUGE = "#e85656";

function esc(s) {
  return String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

// Étape numérotée (e-mail de bienvenue) ; html déjà échappé par l'appelant
function etape(n, html) {
  return `<tr>
    <td style="padding:10px 10px 10px 0;vertical-align:top;width:28px"><span style="display:inline-block;width:24px;height:24px;line-height:24px;border-radius:12px;background:${INDIGO};color:#ffffff;font-size:13px;font-weight:800;text-align:center">${n}</span></td>
    <td style="padding:10px 0;color:${TEXT};font-size:14px;line-height:1.45;text-align:left">${html}</td>
  </tr>`;
}

function ligneCard(label, valeur) {
  if (valeur === undefined || valeur === null || valeur === "") return "";
  return `<tr>
    <td style="padding:9px 0;color:${VERT_TEXTE};font-size:14px;text-align:left">${esc(label)}</td>
    <td style="padding:9px 0;color:${TEXT};font-size:15px;font-weight:800;text-align:right">${esc(valeur)}</td>
  </tr>`;
}

// Lieu cliquable : l'adresse (après "Chez X — ") ouvre Google Maps. Sans adresse → texte simple.
function adresseDuLieu(lieu) {
  const l = String(lieu || "");
  if (l.indexOf(" — ") >= 0) return l.split(" — ").slice(1).join(" — ").trim();
  return l.indexOf("Chez ") === 0 ? "" : l.trim();
}
function mapsUrl(lieu) {
  const adr = adresseDuLieu(lieu);
  return adr ? "https://www.google.com/maps/search/?api=1&query=" + encodeURIComponent(adr) : "";
}
function ligneLieu(lieu) {
  if (!lieu) return ligneCard("Lieu", "À confirmer");
  const url = mapsUrl(lieu);
  if (!url) return ligneCard("Lieu", lieu);
  return `<tr>
    <td style="padding:9px 0;color:${VERT_TEXTE};font-size:14px;text-align:left;vertical-align:top">Lieu</td>
    <td style="padding:9px 0;font-size:15px;font-weight:800;text-align:right"><a href="${esc(url)}" style="color:${INDIGO};text-decoration:underline">${esc(lieu)}</a></td>
  </tr>`;
}

function badge(texte, couleur) {
  if (!texte) return "";
  return `<span style="display:inline-block;padding:5px 14px;border-radius:20px;font-size:13px;font-weight:700;background:${couleur}1a;color:${couleur}">${esc(texte)}</span>`;
}

// Contenu par template : icône (emoji large), titre, sous-titre, lignes de détail,
// pastille éventuelle (résultat de vote) et phrase de clôture chaleureuse.
function contenuTemplate(template, data) {
  data = data || {};
  switch (template) {
    // Envoyé quand l'admin crée la fiche : le membre n'a PAS encore de compte → lui dire comment le créer
    case "bienvenue":
      return {
        icone: "👋",
        titre: "Bienvenue" + (data.prenom ? ", " + esc(data.prenom) : "") + " !",
        souslitre: "Tu es membre de l'association <strong>" + esc(data.assoc || "") + "</strong> sur Nkap. Voici comment nous rejoindre :",
        lignes:
          etape(1, data._lien ? "Touche le bouton <strong>«&nbsp;Rejoindre l'association&nbsp;»</strong> ci-dessous (ce lien est personnel : ne le transfère pas)." : "Ouvre l'application avec le bouton ci-dessous.") +
          etape(2, data._lien && data.compte_existant ? "Tu as déjà un compte Nkap. : connecte-toi avec <strong>ton mot de passe habituel</strong> (le même que pour ton autre association). Tu passeras ensuite d’une association à l’autre avec le bouton «&nbsp;⇄&nbsp;Changer&nbsp;»." : data._lien ? "Choisis ton mot de passe (8 caractères minimum). Si tu as déjà un compte Nkap., connecte-toi simplement." : "Clique sur <strong>«&nbsp;Créer un compte&nbsp;»</strong> et laisse le champ «&nbsp;Nom de l'association&nbsp;» vide.") +
          etape(3, "Utilise exactement cette adresse e-mail : <strong>" + esc(data.email || "celle qui a reçu ce message") + "</strong>.") +
          etape(4, "Accepte les <strong>notifications</strong> quand l'application te les propose. Sur iPhone, ajoute d'abord Nkap. à l'écran d'accueil (bouton Partager → «&nbsp;Sur l'écran d'accueil&nbsp;»)."),
        cloture: "Dans ton espace : ce que tu dois, les prochaines réunions, ton tour de tontine, et la déclaration de tes paiements. Une question ? Adresse-toi au bureau de " + esc(data.assoc || "l'association") + ".",
        bouton: data._lien ? "Rejoindre l'association →" : "Créer mon compte →",
        lien: data._lien || null,
      };
    case "annexe_pv":
      return {
        icone: "🗂️",
        titre: "Copie de sauvegarde du PV",
        souslitre: "Procès-verbal validé et situation financière complète de l'association",
        lignes: ligneCard("Réunion", esc(data.reunion || "")) + ligneCard("Date", esc(data.date || "")),
        cloture: "Le fichier joint s'ouvre dans un navigateur (et s'imprime en PDF). Conservez ce mail : il permet de reconstituer les comptes si l'application devenait indisponible. Document réservé au bureau.",
      };
    case "paiement_valide":
      return {
        icone: "✅",
        titre: "Paiement validé",
        souslitre: "Merci, votre règlement a bien été reçu",
        lignes: ligneCard("Type", data.type) + ligneCard("Montant", data.montant) + ligneCard("Date", data.date),
        cloture: "Merci pour votre confiance !",
      };
    case "rappel_cotisation":
      return {
        icone: "💳",
        titre: "Rappel de cotisation",
        souslitre: "Une cotisation reste à régler",
        lignes: ligneCard("Mois", data.mois) + ligneCard("Montant", data.montant),
        cloture: "Merci de régulariser dès que possible.",
      };
    case "rappel_reunion":
      return {
        icone: "📅",
        titre: "Rappel de réunion",
        souslitre: "Une réunion est prévue prochainement",
        lignes: ligneCard("Date", data.date) + ligneCard("Heure", data.heure) + ligneLieu(data.lieu),
        cloture: "Votre présence est importante. À bientôt !<br><br>💳 <b>Vous réglez une cotisation, une tontine ou un autre montant à la réunion ?</b> Déclarez aussi votre paiement dans votre espace Nkap. (onglet Finances) pour que le trésorier le valide : votre situation sera ainsi à jour.",
      };
    case "rappel_reunion_j1":
      return {
        icone: "⏰",
        titre: "Réunion demain !",
        souslitre: "N'oubliez pas la réunion de demain",
        lignes: ligneCard("Date", data.date) + ligneCard("Heure", data.heure) + ligneLieu(data.lieu),
        cloture: "Votre présence est importante. À bientôt !<br><br>💳 <b>Vous réglez une cotisation, une tontine ou un autre montant à la réunion ?</b> Déclarez aussi votre paiement dans votre espace Nkap. (onglet Finances) pour que le trésorier le valide : votre situation sera ainsi à jour.",
      };
    case "rappel_reunion_h2":
      return {
        icone: "🏠",
        titre: "La réunion, c'est tout à l'heure !",
        souslitre: "La famille, voici l'adresse de la maison pour ceux qui ne l'ont pas.",
        lignes: ligneCard("Heure", data.heure) + (data.hote ? ligneCard("Chez", data.hote) : "") + ligneLieu(data.lieu),
        itineraire: mapsUrl(data.lieu),
        cloture: "À tout à l'heure !<br><br>💳 Un paiement à la réunion ? Pensez à le déclarer aussi dans votre espace Nkap. (onglet Finances) pour que le trésorier le valide.",
      };
    case "tour_tontine":
      return {
        icone: "🎰",
        titre: "C'est votre tour !",
        souslitre: "Votre tour de tontine est arrivé",
        lignes: ligneCard("Mois", data.mois) + ligneCard("Gain", data.gain),
        cloture: "Félicitations !",
      };
    case "rappel_tontine":
      return {
        icone: "🎰",
        titre: "Votre tour de tontine approche !",
        souslitre: "Votre gain sera versé lors de la prochaine réunion",
        lignes: ligneCard("Montant", data.montant) + ligneCard("Date réunion", data.date) + ligneCard("Heure", data.heure) + ligneLieu(data.lieu),
        cloture: "Pensez à être présent(e) pour recevoir votre gain !",
      };
    case "rappel_projet":
      return {
        icone: "⏳",
        titre: "Échéance projet bientôt !",
        souslitre: `Projet « ${esc(data.projet)} »`,
        lignes: ligneCard("Reste à payer", data.montant) + ligneCard("Jours restants", data.jours) + ligneCard("Date limite", data.date_limite),
        cloture: "Merci de régulariser avant la date limite.",
      };
    case "bilan_saison":
      return {
        icone: "📊",
        titre: "Le bureau fait son bilan",
        souslitre: "Saison " + esc(data.saison) + " — merci pour votre engagement",
        lignes: ligneCard("Réunions tenues", data.reunions) + ligneCard("Mouvement caisse principale", data.caisse),
        cloture: "Le bureau vous présente le détail complet (projets, enveloppes, caisses, Vente Argent) dans l'onglet « Bilans » de votre espace membre.",
      };
    case "rappel_declarations":
      return {
        icone: "📥",
        titre: "Paiements en attente de validation",
        souslitre: `${esc(data.nombre)} déclaration(s) à vérifier`,
        lignes: ligneCard("Nombre", data.nombre) + ligneCard("Montant total", data.total),
        cloture: "Connectez-vous à votre espace admin pour les valider.",
      };
    case "sanction":
      return {
        icone: "⚠️",
        titre: `${esc(data.type_sanction || "Sanction")} enregistrée`,
        souslitre: "Une sanction a été appliquée à votre compte",
        lignes: ligneCard("Type", data.type_sanction) + ligneCard("Montant", data.montant) + ligneCard("Motif", data.motif) + ligneCard("Date", data.date),
        cloture: "N'hésitez pas à contacter le bureau pour toute question.",
      };
    case "gain_verse":
      return {
        icone: "💰",
        titre: "Versement effectué",
        souslitre: "Un montant vous a été versé",
        lignes: ligneCard("Montant", data.montant) + ligneCard("Date", data.date),
        cloture: "Merci de votre participation !",
      };
    case "echange_recu":
      return {
        icone: "🔀",
        titre: "Demande d'échange",
        souslitre: `${esc(data.demandeur)} vous propose un échange de tour`,
        lignes: ligneCard("Il cède", data.mois_demandeur) + ligneCard("Contre votre mois", data.mois_accepteur),
        cloture: data.raison ? `« ${data.raison} » — Consultez votre espace membre pour répondre.` : "Consultez votre espace membre pour répondre.",
      };
    case "tour_change":
      return {
        icone: "🔀",
        titre: "Votre tour de tontine a changé",
        souslitre: data.tontine ? `Tontine « ${esc(data.tontine)} »` : "Changement fait par le bureau",
        lignes: ligneCard("Ancien mois", data.ancien_mois) + ligneCard("Nouveau mois", data.nouveau_mois) + (data.raison ? ligneCard("Raison", data.raison) : ""),
        cloture: "Si vous n'êtes pas à l'origine de ce changement, voyez avec le bureau.",
      };
    case "echange_accepte":
      return {
        icone: "✅",
        titre: "Échange accepté",
        souslitre: `${esc(data.accepteur)} a accepté votre échange`,
        lignes: ligneCard("Nouveau mois", data.nouveau_mois),
        cloture: "À bientôt !",
      };
    case "nouveau_vote":
      return {
        icone: "🗳️",
        titre: "Nouveau vote",
        souslitre: esc(data.titre),
        lignes: ligneCard("Majorité requise", data.majorite) + ligneCard("Date limite", data.date_limite),
        cloture: "Rendez-vous dans votre espace membre pour voter.",
      };
    case "resultat_vote": {
      const adopte = data.resultat && /adopt/i.test(data.resultat);
      return {
        icone: "📊",
        titre: "Résultat du vote",
        souslitre: esc(data.titre),
        pastille: badge(data.resultat, adopte ? VERT_H1 : ROUGE),
        lignes: ligneCard("Pour", data.pour) + ligneCard("Contre", data.contre) + ligneCard("Abstention", data.abstention),
        cloture: "Merci à tous les votants !",
      };
    }
    case "election_candidatures":
      return {
        icone: "🗳️",
        titre: "Élections : candidatures ouvertes",
        souslitre: esc(data.titre),
        lignes: ligneCard("Postes", data.postes) + ligneCard("Candidatures jusqu'au", data.date),
        cloture: "Vous souhaitez vous présenter ? Déposez votre candidature depuis votre espace membre, onglet « Élections ».",
      };
    case "election_vote":
      return {
        icone: data.rappel ? "⏰" : "🗳️",
        titre: data.rappel ? "N'oubliez pas de voter !" : "Le vote est ouvert",
        souslitre: esc(data.titre),
        lignes: ligneCard("Fin du vote", data.date),
        cloture: "Votez depuis votre espace membre, onglet « Élections ». Le vote est secret.",
      };
    case "election_resultats":
      return {
        icone: "🎉",
        titre: "Résultats des élections",
        souslitre: esc(data.titre),
        lignes: (Array.isArray(data.postes) ? data.postes : []).map((x) => ligneCard(x.poste, x.elu)).join(""),
        cloture: "Félicitations aux élus et merci à tous les votants !",
      };
    case "alerte_commissaire":
      return {
        icone: "🔍",
        titre: "Contrôle des comptes",
        souslitre: esc(data.operation),
        lignes: ligneCard("Montant", data.montant) + ligneCard("Membre concerné", data.membre) + ligneCard("Effectué par", data.par) + ligneCard("Date", data.date) + ligneCard("Détail", data.detail),
        cloture: "Vous recevez ce message en tant que commissaire aux comptes. Vous pouvez tout vérifier dans l'application (lecture seule).",
      };
    // Fonds d'adhésion : augmentation annuelle (règle d'association, voir rappels-quotidiens.js)
    case "rappel_adhesion":
      return {
        icone: data.icone || "⏰",
        titre: esc(data.titre || "Fonds d'adhésion"),
        souslitre: (data.prenom ? "Bonjour " + esc(data.prenom) + ", " : "") + esc(data.texte || ""),
        lignes: ligneCard("Montant à verser", data.montant) + ligneCard("Votre fonds actuel", data.actuel) + ligneCard("Après versement", data.apres) +
          ligneCard("Date limite", data.date_limite) + ligneCard("Intérêts de retard", data.interets),
        cloture: esc(data.cloture || "Après votre virement, déclarez-le depuis votre espace (onglet Finances)."),
      };
    case "rappel_abonnement":
      return {
        icone: data.icone || "💳",
        titre: esc(data.titre || "Abonnement Nkap."),
        souslitre: esc(data.texte || ""),
        lignes: ligneCard("Association", data.assoc) + ligneCard("Offre actuelle", data.offre) + ligneCard("Date de fin", data.date_fin) +
          ligneCard("Lecture seule à partir du", data.lecture_seule),
        cloture: "Pour continuer : Configuration → Abonnement. Mensuel 10 €, annuel 100 €, 2 ans 168 € ou 3 ans 200 € : plus la durée est longue, moins c'est cher. Vos données restent toujours consultables et exportables.",
        bouton: "Choisir une offre →",
      };
    // Compte créé par le bureau avec un mot de passe provisoire (appel serveur uniquement)
    case "acces_cree":
      return {
        icone: "🔑",
        titre: "Votre espace membre est prêt",
        souslitre: (data.prenom ? "Bonjour " + esc(data.prenom) + ", " : "") + "votre association " + esc(data.assoc) + " a créé votre accès à Nkap.",
        lignes: ligneCard("Identifiant (votre e-mail)", data.email) + ligneCard("Mot de passe provisoire", data.mot_de_passe),
        cloture: "1. Ouvrez Nkap. avec le bouton ci-dessous et connectez-vous avec ces informations. " +
          "2. L'application vous demandera aussitôt de choisir votre propre mot de passe. " +
          "3. Astuce : ajoutez Nkap. à l'écran d'accueil de votre téléphone et activez les notifications. " +
          "Ce mot de passe provisoire est personnel : ne le transmettez à personne.",
        bouton: "Me connecter →",
      };
    // Rapport hebdomadaire Vente Argent (rappels-quotidiens, appel serveur uniquement)
    case "rapport_va": {
      const titreL = (t) => `<tr><td colspan="2" style="padding:16px 0 4px;color:${TEXT};font-size:13px;font-weight:800;text-transform:uppercase;letter-spacing:.04em;border-bottom:1px solid #e5e7eb">${esc(t)}</td></tr>`;
      const lignes = (a) => (Array.isArray(a) ? a : []).map((x) => ligneCard(x[0], x[1])).join("");
      const corr = Array.isArray(data.corrections) ? data.corrections : [];
      return {
        icone: corr.length ? "⚠️" : "🧾",
        titre: "Rapport Vente Argent",
        souslitre: esc(data.assoc) + " — opérations " + esc(data.periode),
        lignes: titreL("Résumé") + lignes(data.resume) +
          (corr.length ? titreL("⚠️ Corrections et suppressions (" + corr.length + ")") + lignes(corr) : "") +
          titreL("Détail des opérations") + lignes(data.operations) +
          (data.reste ? ligneCard("… et " + data.reste + " autre(s) opération(s)", "voir l'application") : ""),
        cloture: "Vous recevez ce rapport chaque lundi en tant que " + (data.role === "commissaire" ? "commissaire aux comptes" : "président (pas de commissaire aux comptes désigné)") +
          ". Montants signés : + entrée dans la caisse, − sortie. Vérifiez le détail dans l'application (Vente Argent, Historique des opérations).",
      };
    }
    default:
      return {
        icone: "🔔",
        titre: "Notification",
        souslitre: `Nouvelle notification de ${esc(data.assoc || "Nkap.")}`,
        lignes: "",
        cloture: "",
      };
  }
}

function buildHtml(template, data) {
  data = data || {};
  const c = contenuTemplate(template, data);
  const appUrl = c.lien || process.env.APP_URL;
  const bouton = appUrl
    ? `<table cellpadding="0" cellspacing="0" style="margin:24px auto 0"><tr><td style="border-radius:10px;background:${VERT_H1}">
         <a href="${esc(appUrl)}" style="display:inline-block;padding:12px 26px;color:#ffffff;font-size:14px;font-weight:700;text-decoration:none;font-family:Arial,sans-serif">${esc(c.bouton || "Ouvrir mon espace →")}</a>
       </td></tr></table>`
    : "";

  return `<!doctype html><html><body style="margin:0;padding:0;background:${BG};font-family:Arial,Helvetica,sans-serif">
  <table width="100%" cellpadding="0" cellspacing="0" style="background:${BG};padding:32px 12px">
    <tr><td align="center">
      <table width="100%" style="max-width:480px" cellpadding="0" cellspacing="0">

        <!-- En-tête -->
        <tr><td style="background:linear-gradient(135deg,${VERT_H1},${VERT_H2});background-color:${VERT_H2};border-radius:16px 16px 0 0;padding:24px 28px">
          <span style="color:#ffffff;font-size:26px;font-weight:800;font-family:Georgia,'Times New Roman',serif">Nkap.</span>
          ${data.assoc ? `<span style="color:#cfe3d7;font-size:12px;letter-spacing:1px;font-weight:700;margin-left:8px">${esc(String(data.assoc).toUpperCase())}</span>` : ""}
        </td></tr>

        <!-- Corps -->
        <tr><td style="background:#ffffff;padding:38px 28px;text-align:center;border-left:1px solid ${BORDER};border-right:1px solid ${BORDER}">
          <div style="font-size:56px;line-height:1">${c.icone}</div>
          <h1 style="margin:18px 0 6px;color:${TEXT};font-size:23px;font-weight:800">${c.titre}</h1>
          ${c.souslitre ? `<p style="margin:0 0 24px;color:${VERT_TEXTE};font-size:15px">${c.souslitre}</p>` : ""}

          ${
            c.lignes
              ? `<table width="100%" cellpadding="0" cellspacing="0" style="background:${CARTE_BG};border-left:4px solid ${INDIGO};border-radius:10px;text-align:left">
                   <tr><td style="padding:4px 20px">
                     <table width="100%" cellpadding="0" cellspacing="0">${c.lignes}</table>
                   </td></tr>
                 </table>`
              : ""
          }

          ${c.itineraire ? `<table cellpadding="0" cellspacing="0" style="margin:20px auto 0"><tr><td style="border-radius:10px;background:${INDIGO}"><a href="${esc(c.itineraire)}" style="display:inline-block;padding:12px 26px;color:#ffffff;font-size:15px;font-weight:700;text-decoration:none;font-family:Arial,sans-serif">🧭 Itinéraire</a></td></tr></table>` : ""}

          ${c.pastille ? `<div style="margin-top:18px">${c.pastille}</div>` : ""}

          ${c.cloture ? `<p style="margin:24px 0 0;color:${VERT_TEXTE};font-size:14px">${c.cloture}</p>` : ""}

          ${bouton}
        </td></tr>

        <!-- Pied de page -->
        <tr><td style="background:${BG};border-radius:0 0 16px 16px;border:1px solid ${BORDER};border-top:none;padding:18px 28px;text-align:center">
          <span style="color:#8a9a91;font-size:12px">Envoyé par <strong>${esc(data.assoc || "Nkap.")}</strong> via Nkap.</span><br>
          <span style="color:#a9b8b0;font-size:11px">Notre nkap mérite mieux qu'Excel.</span>
        </td></tr>

      </table>
    </td></tr>
  </table>
  </body></html>`;
}

async function getAuthenticatedUser(authHeader) {
  const sbUrl = process.env.SUPABASE_URL;
  const sbAnonKey = process.env.SUPABASE_ANON_KEY;
  if (!authHeader || !authHeader.startsWith("Bearer ") || !sbUrl || !sbAnonKey) return null;
  const token = authHeader.slice(7).trim();
  if (!token) return null;
  try {
    const r = await fetch(`${sbUrl}/auth/v1/user`, {
      headers: { Authorization: `Bearer ${token}`, apikey: sbAnonKey },
    });
    if (!r.ok) return null;
    return await r.json();
  } catch (e) {
    return null;
  }
}

// Appel interne de confiance (ex. rappels-quotidiens.js, un cron sans session
// utilisateur) : authentifié par la clé service_role, jamais exposée au
// navigateur, transmise dans un header dédié plutôt que dans Authorization
// (pour ne pas la confondre avec un token de session utilisateur classique).
function isInternalCall(event) {
  const key = event.headers["x-internal-key"];
  const expected = process.env.SUPABASE_SERVICE_ROLE_KEY;
  return !!key && !!expected && key === expected;
}

// ── Notification d'abord, e-mail ensuite ─────────────────────────────────────
// Pour ne pas doubler les messages : quand le destinataire a activé les notifications
// (push_subscriptions), les e-mails qui ont une notification équivalente ne partent pas.
// Toujours envoyés par e-mail : tour de tontine (tour_tontine, rappel_tontine), bilan de
// fin d'année (bilan_saison), et tout ce qui n'a pas de notification (échanges de tour,
// Vente Argent, élections, bienvenue, contrôle des comptes…).
const DOUBLE_PAR_PUSH = new Set([
  "rappel_reunion", "rappel_reunion_j1", "rappel_reunion_h2", "rappel_cotisation", "rappel_projet",
  "rappel_declarations", "rappel_adhesion", "sanction", "nouveau_vote", "resultat_vote", "tour_change",
]);
// Modèles partagés avec la Vente Argent (sans notification) : seulement si l'appelant le précise
const DOUBLE_SI_PRECISE = new Set(["paiement_valide", "gain_verse"]);

function emailRemplaceParPush(template, data) {
  if (DOUBLE_PAR_PUSH.has(template)) return true;
  return DOUBLE_SI_PRECISE.has(template) && !!(data && data.push_couvert);
}

// Le destinataire (fiche membre ou compte, par e-mail) a-t-il au moins un appareil abonné ?
// En cas de doute ou d'erreur : false → l'e-mail part (on ne perd jamais un message).
// Destinataire autorisé + quota du jour (fonction SQL email_autoriser, clé service) ; null si la base ne répond pas
async function autoriserEnvoi(userId, to, template) {
  const url = process.env.SUPABASE_URL, cle = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !cle) return null;
  try {
    const r = await fetch(url + "/rest/v1/rpc/email_autoriser", {
      method: "POST",
      headers: { apikey: cle, Authorization: "Bearer " + cle, "Content-Type": "application/json" },
      body: JSON.stringify({ p_user: userId, p_to: to, p_template: template || null }),
    });
    if (!r.ok) return null;
    return await r.json();
  } catch (e) {
    return null;
  }
}

async function aDesNotifications(email) {
  const url = process.env.SUPABASE_URL, cle = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const em = String(email || "").trim().toLowerCase();
  if (!url || !cle || !em || /[,()*]/.test(em)) return false;
  const h = { apikey: cle, Authorization: "Bearer " + cle };
  const lire = async (chemin) => { const r = await fetch(url + "/rest/v1/" + chemin, { headers: h }); if (!r.ok) throw new Error(r.status); return r.json(); };
  try {
    const q = encodeURIComponent(em);
    const [mbs, us] = await Promise.all([
      lire("membres?email=ilike." + q + "&select=id,email"),
      lire("utilisateurs?email=ilike." + q + "&select=auth_user_id,email"),
    ]);
    // ilike : « _ » est un joker → re-vérification exacte
    const mIds = mbs.filter((x) => String(x.email || "").trim().toLowerCase() === em).map((x) => x.id);
    const uIds = us.filter((x) => String(x.email || "").trim().toLowerCase() === em && x.auth_user_id).map((x) => x.auth_user_id);
    const ou = [];
    if (mIds.length) ou.push("membre_id.in.(" + mIds.join(",") + ")");
    if (uIds.length) ou.push("auth_user_id.in.(" + uIds.join(",") + ")");
    if (!ou.length) return false;
    const subs = await lire("push_subscriptions?or=(" + ou.join(",") + ")&select=id&limit=1");
    return subs.length > 0;
  } catch (e) {
    console.warn("[send-email] vérification notifications impossible :", e.message);
    return false;
  }
}

// ── Copie de sauvegarde du PV (template annexe_pv) ──────────────────────────
// Le navigateur envoie le PV + l'annexe ; le SERVEUR choisit les destinataires (président,
// trésorier, commissaire aux comptes du bureau en base) après avoir vérifié que l'appelant
// est admin de cette association → impossible d'envoyer ce fichier à une adresse quelconque.
const UUID = /^[0-9a-f-]{36}$/i;
async function envoyerAnnexePV(user, data, apiKey, headers, fetchFn) {
  const f = fetchFn || fetch;
  const rep = (code, corps) => ({ statusCode: code, headers, body: JSON.stringify(corps) });
  const url = process.env.SUPABASE_URL, cle = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const aid = String(data.association_id || "");
  if (!user || !user.id) return rep(401, { success: false, error: "Session requise" });
  if (!url || !cle || !UUID.test(aid) || !UUID.test(String(user.id))) return rep(400, { success: false, error: "Association invalide" });
  if (typeof data.fichier !== "string" || !data.fichier || data.fichier.length > 4000000) return rep(400, { success: false, error: "Fichier invalide" });
  const h = { apikey: cle, Authorization: "Bearer " + cle };
  const lire = async (chemin) => { const r = await f(url + "/rest/v1/" + chemin, { headers: h }); if (!r.ok) throw new Error("lecture " + r.status); return r.json(); };
  try {
    const us = await lire("utilisateurs?auth_user_id=eq." + user.id + "&association_id=eq." + aid + "&role=eq.admin&support_jusqu_a=is.null&select=id");
    if (!us.length) return rep(403, { success: false, error: "Réservé aux administrateurs de l'association" });
    const bur = (await lire("bureau?association_id=eq." + aid + "&select=president_id,tresorier_id,commissaire_id"))[0] || {};
    const ids = [bur.president_id, bur.tresorier_id, bur.commissaire_id].filter((x) => UUID.test(String(x || "")));
    if (!ids.length) return rep(200, { success: true, envoye: 0, skipped: "pas de bureau" });
    const mbs = await lire("membres?id=in.(" + ids.join(",") + ")&association_id=eq." + aid + "&select=email");
    const emails = [...new Set(mbs.map((m) => String(m.email || "").trim().toLowerCase()).filter((e) => /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(e)))];
    if (!emails.length) return rep(200, { success: true, envoye: 0, skipped: "pas d'e-mail" });
    const fromRaw = process.env.EMAIL_FROM || "Nkap. <fangseu@gmail.com>";
    const fm = fromRaw.match(/^(.*)<(.+)>$/);
    const sender = { name: fm ? fm[1].trim() || "Nkap." : "Nkap.", email: fm ? fm[2].trim() : fromRaw.trim() };
    const d = String(data.date || "").slice(0, 10);
    const dateFr = /^\d{4}-\d{2}-\d{2}$/.test(d) ? d.split("-").reverse().join("/") : "";
    const nom = "PV-situation-financiere" + (dateFr ? "-" + d : "") + ".html";
    const html = buildHtml("annexe_pv", { assoc: data.assoc, reunion: data.reunion, date: dateFr });
    const sujet = "PV et situation financière — " + String(data.assoc || "").slice(0, 80) + (dateFr ? " (" + dateFr + ")" : "");
    const piece = Buffer.from(data.fichier, "utf8").toString("base64");
    let envoye = 0;
    for (const em of emails) {
      const r = await f("https://api.brevo.com/v3/smtp/email", {
        method: "POST",
        headers: { "api-key": apiKey, "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify({ sender, to: [{ email: em }], subject: sujet, htmlContent: html, attachment: [{ name: nom, content: piece }] }),
      });
      if (r.ok) envoye++; else console.warn("[send-email] annexe_pv refusé par Brevo :", r.status, await r.text());
    }
    return rep(200, { success: envoye > 0, envoye });
  } catch (e) {
    return rep(500, { success: false, error: String(e.message || e) });
  }
}

exports.handler = async function (event) {
  const headers = {
    "Content-Type": "application/json",
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Headers": "Content-Type, Authorization",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
  };

  if (event.httpMethod === "OPTIONS") {
    return { statusCode: 200, headers, body: "" };
  }
  if (event.httpMethod !== "POST") {
    return { statusCode: 405, headers, body: JSON.stringify({ success: false, error: "Méthode non autorisée" }) };
  }

  let user = null;
  if (!isInternalCall(event)) {
    const authHeader = event.headers.authorization || event.headers.Authorization;
    user = await getAuthenticatedUser(authHeader);
    if (!user || !user.id) {
      return { statusCode: 401, headers, body: JSON.stringify({ success: false, error: "Authentification requise" }) };
    }
  }

  const apiKey = process.env.BREVO_API_KEY;
  if (!apiKey) {
    return { statusCode: 500, headers, body: JSON.stringify({ success: false, error: "BREVO_API_KEY manquante côté serveur" }) };
  }

  let payload;
  try {
    payload = JSON.parse(event.body || "{}");
  } catch (e) {
    return { statusCode: 400, headers, body: JSON.stringify({ success: false, error: "Corps de requête invalide" }) };
  }

  const { to, subject, template, data } = payload;

  // Modèles réservés aux appels serveur (destinataire choisi par le serveur)
  if (user && (template === "rapport_va" || template === "acces_cree")) {
    return { statusCode: 403, headers, body: JSON.stringify({ success: false, error: "Modèle réservé au serveur" }) };
  }
  if (template === "annexe_pv") return envoyerAnnexePV(user, data || {}, apiKey, headers);
  if (typeof to !== "string" || !to || !subject) {
    return { statusCode: 400, headers, body: JSON.stringify({ success: false, error: "Champs 'to' et 'subject' requis" }) };
  }
  const sujet = String(subject).replace(/[\r\n]+/g, " ").slice(0, 150);
  const donnees = Object.assign({}, data || {});
  delete donnees._lien;
  // Compte connecté (test d'intrusion 22/12/2026) : seulement vers les membres / comptes de SES associations
  // (ou lui-même), avec un quota par jour ; sinon n'importe qui pouvait envoyer des e-mails « Nkap. » à tout le monde.
  if (user) {
    const aut = await autoriserEnvoi(user.id, to, template);
    if (!aut || !aut.ok) {
      const raison = (aut && aut.raison) || "indisponible";
      console.warn("[send-email] refusé :", raison, template);
      return { statusCode: raison === "quota" ? 429 : 403, headers, body: JSON.stringify({ success: false, error: "Envoi refusé (" + raison + ")" }) };
    }
    if (template === "bienvenue" && aut.code && /^[0-9a-f]{32}$/.test(aut.code) && process.env.APP_URL) {
      donnees._lien = process.env.APP_URL.replace(/\/+$/, "") + "/?invitation=" + aut.code + "&email=" + encodeURIComponent(to.trim().toLowerCase()) + (donnees.compte_existant ? "&compte=1" : "");
    }
  }

  if (emailRemplaceParPush(template, donnees) && (await aDesNotifications(to))) {
    console.log("[send-email] remplacé par la notification :", template);
    return { statusCode: 200, headers, body: JSON.stringify({ success: true, skipped: "notification" }) };
  }

  // EMAIL_FROM au format "Nom <email>" ou juste "email" — Brevo veut les 2 champs séparés,
  // et l'adresse doit correspondre à un expéditeur validé dans Brevo (Paramètres → Expéditeurs).
  const fromRaw = process.env.EMAIL_FROM || "Nkap. <fangseu@gmail.com>";
  const fromMatch = fromRaw.match(/^(.*)<(.+)>$/);
  const senderName = fromMatch ? fromMatch[1].trim() || "Nkap." : "Nkap.";
  const senderEmail = fromMatch ? fromMatch[2].trim() : fromRaw.trim();

  // Bienvenue : l'adresse à utiliser pour créer le compte = celle qui reçoit l'e-mail
  const html = buildHtml(template, template === "bienvenue" ? Object.assign({ email: to }, donnees) : donnees);

  try {
    const r = await fetch("https://api.brevo.com/v3/smtp/email", {
      method: "POST",
      headers: {
        "api-key": apiKey,
        "Content-Type": "application/json",
        Accept: "application/json",
      },
      body: JSON.stringify({
        sender: { name: senderName, email: senderEmail },
        to: [{ email: to }],
        subject: sujet,
        htmlContent: html,
      }),
    });
    const resData = await r.json();
    if (!r.ok) {
      return { statusCode: r.status, headers, body: JSON.stringify({ success: false, error: resData }) };
    }
    return { statusCode: 200, headers, body: JSON.stringify({ success: true, id: resData.messageId }) };
  } catch (e) {
    return { statusCode: 500, headers, body: JSON.stringify({ success: false, error: String(e.message || e) }) };
  }
};

exports._test = { emailRemplaceParPush, aDesNotifications, envoyerAnnexePV, buildHtml };
