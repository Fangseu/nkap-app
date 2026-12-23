// ================================================================
// Nkap. — Sauvegarde mensuelle hors Supabase (fonction PROGRAMMÉE, voir netlify.toml)
// Le 1er de chaque mois (rattrapage les jours suivants), chaque association dont
// associations.sauvegarde_mensuelle = true reçoit par e-mail un classeur Excel complet
// (même contenu que Configuration → Outils → « Exporter en Excel »).
// Destinataires : RPC sauvegarde_destinataires(p_assoc) → président + trésorier du bureau
// (délégation active à défaut, sinon les comptes administrateurs de l'association).
// Le texte de l'e-mail ne contient aucun montant ; les journaux ne contiennent aucune donnée.
// Une seule fois par association et par mois : notif_daily_state type « sauvegarde_mensuelle ».
// Variables : SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, BREVO_API_KEY, EMAIL_FROM, APP_URL,
//   PRIMARY_SITE=true (site principal seulement).
// Test sans envoi ni écriture : exports._test.preparer(assocId) renvoie le fichier.
// ================================================================
const { TABLES, exportAssociation } = require("../lib/classeur");

const SB_URL = process.env.SUPABASE_URL;
const SB_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;
const TYPE = "sauvegarde_mensuelle";
const TAILLE_MAX = 7 * 1024 * 1024;   // pièce jointe : au-delà, e-mail sans fichier
const BUDGET_MS = 22000;              // les fonctions programmées sont coupées à 30 s
const PAR_LOT = 3;                    // associations traitées en parallèle

const H = (extra) => Object.assign({ apikey: SB_KEY, Authorization: "Bearer " + SB_KEY }, extra || {});
async function sbGet(chemin) {
  const r = await fetch(SB_URL + "/rest/v1/" + chemin, { headers: H() });
  if (!r.ok) throw new Error("GET " + chemin.split("?")[0] + " → " + r.status);
  return r.json();
}
async function rpc(nom, args) {
  const r = await fetch(SB_URL + "/rest/v1/rpc/" + nom, { method: "POST", headers: H({ "Content-Type": "application/json" }), body: JSON.stringify(args || {}) });
  if (!r.ok) throw new Error("RPC " + nom + " → " + r.status);
  return r.json();
}
async function noter(assocId, jour) {
  const r = await fetch(SB_URL + "/rest/v1/notif_daily_state?on_conflict=association_id,type", {
    method: "POST", headers: H({ "Content-Type": "application/json", Prefer: "resolution=merge-duplicates,return=minimal" }),
    body: JSON.stringify({ association_id: assocId, type: TYPE, last_date: jour }),
  });
  if (!r.ok) throw new Error("notif_daily_state → " + r.status);
}

// Toutes les lignes d'une table pour une association (par pages de 1000)
async function lireTable(table, assocId) {
  const tout = [];
  let ordre = "&order=id.asc";
  for (let debut = 0; ; debut += 1000) {
    const url = SB_URL + "/rest/v1/" + table + "?select=*&association_id=eq." + assocId + ordre + "&limit=1000&offset=" + debut;
    let r = await fetch(url, { headers: H() });
    if (!r.ok && ordre && debut === 0) { ordre = ""; r = await fetch(url.replace("&order=id.asc", ""), { headers: H() }); } // table sans colonne id
    if (!r.ok) return null; // onglet signalé « non exporté » dans le résumé
    const rows = await r.json();
    tout.push(...rows);
    if (rows.length < 1000 || !ordre) return tout;
  }
}

const jourBxl = (d) => new Date(d).toLocaleDateString("sv-SE", { timeZone: "Europe/Brussels" }); // AAAA-MM-JJ
const moisFr = (d) => new Date(d).toLocaleDateString("fr-FR", { month: "long", year: "numeric", timeZone: "Europe/Brussels" });
const esc = (t) => String(t == null ? "" : t).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const nomFichier = (nom, jour) => "Nkap-sauvegarde-" + (String(nom || "association").normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^A-Za-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40) || "association") + "-" + jour + ".xlsx";

async function preparer(assoc, quand = new Date()) {
  const tables = {};
  await Promise.all(TABLES.map(async ([t]) => { tables[t] = await lireTable(t, assoc.id); }));
  return exportAssociation(assoc, tables, quand);
}

function htmlEmail(assoc, mois, avecFichier) {
  const app = process.env.APP_URL || "https://nkap-app.be";
  const corps = avecFichier
    ? "<p>Voici la sauvegarde complète de <b>" + esc(assoc.nom) + "</b> pour " + esc(mois) + ", en pièce jointe (fichier Excel : un onglet par module).</p>" +
      "<p>Gardez ce fichier en lieu sûr (ordinateur, clé USB, cloud personnel). Il permet de retrouver la situation de l'association même si l'application était indisponible.</p>" +
      "<p style=\"color:#a33\"><b>Ce fichier contient les données personnelles des membres</b> : ne le transférez pas en dehors du bureau.</p>"
    : "<p>La sauvegarde de <b>" + esc(assoc.nom) + "</b> pour " + esc(mois) + " est trop volumineuse pour être envoyée par e-mail.</p>" +
      "<p>Téléchargez-la vous-même dans l'application : <b>Configuration → Outils → Exporter en Excel</b>.</p>";
  return '<div style="font-family:Arial,sans-serif;max-width:560px;margin:auto;color:#222;font-size:14px;line-height:1.5">' +
    '<h2 style="margin:0 0 12px">💾 Sauvegarde mensuelle</h2>' + corps +
    '<p style="margin:22px 0"><a href="' + esc(app) + '" style="background:#1a7f5a;color:#fff;padding:10px 18px;border-radius:6px;text-decoration:none">Ouvrir Nkap. →</a></p>' +
    '<p style="font-size:12px;color:#777">Vous recevez cet e-mail car vous êtes président(e), trésorier(ère) ou administrateur de l\'association. ' +
    "Le président peut désactiver cet envoi dans Configuration → Outils.</p></div>";
}

async function envoyer(dest, sujet, html, fichier, nom) {
  const fromRaw = process.env.EMAIL_FROM || "Nkap. <nkap@nkap-app.be>";
  const fm = fromRaw.match(/^(.*)<(.+)>$/);
  const sender = { name: "Nkap.", email: fm ? fm[2].trim() : fromRaw.trim() };
  const corps = { sender, to: [{ email: dest }], subject: sujet, htmlContent: html };
  if (fichier) corps.attachment = [{ name: nom, content: fichier.toString("base64") }];
  const r = await fetch("https://api.brevo.com/v3/smtp/email", {
    method: "POST", headers: { "api-key": process.env.BREVO_API_KEY, "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify(corps),
  });
  return r.ok;
}

async function traiter(assoc, now) {
  const dest = (await rpc("sauvegarde_destinataires", { p_assoc: assoc.id })) || [];
  const jour = jourBxl(now);
  if (!dest.length) { await noter(assoc.id, jour); return "sans destinataire"; }
  const { fichier } = await preparer(assoc, now);
  const avecFichier = fichier.length <= TAILLE_MAX;
  const mois = moisFr(now);
  const html = htmlEmail(assoc, mois, avecFichier);
  const sujet = "💾 Sauvegarde " + mois + " — " + String(assoc.nom || "").slice(0, 80);
  let ok = 0;
  for (const d of dest) if (await envoyer(d.email, sujet, html, avecFichier ? fichier : null, nomFichier(assoc.nom, jour))) ok++;
  if (!ok) throw new Error("aucun e-mail accepté par Brevo");
  await noter(assoc.id, jour);
  return ok + " envoi(s)" + (avecFichier ? "" : " sans pièce jointe (trop gros)");
}

exports.handler = async function () {
  if (process.env.PRIMARY_SITE !== "true") return { statusCode: 200, body: "site secondaire : rien" };
  if (!SB_URL || !SB_KEY || !process.env.BREVO_API_KEY) { console.warn("[sauvegarde] variables manquantes"); return { statusCode: 200, body: "config" }; }
  const t0 = Date.now(), now = new Date();
  const debutMois = jourBxl(now).slice(0, 8) + "01";
  const assocs = await sbGet("associations?select=id,nom,devise,duree_remboursement,regle_adhesion,regle_va,created_at&sauvegarde_mensuelle=is.true");
  const faits = await sbGet("notif_daily_state?select=association_id&type=eq." + TYPE + "&last_date=gte." + debutMois);
  const dejaFait = new Set(faits.map((f) => f.association_id));
  const aFaire = assocs.filter((a) => !dejaFait.has(a.id));
  let n = 0, erreurs = 0, reste = 0;
  for (let i = 0; i < aFaire.length; i += PAR_LOT) {
    if (Date.now() - t0 > BUDGET_MS) { reste = aFaire.length - i; break; }
    const lot = aFaire.slice(i, i + PAR_LOT);
    const res = await Promise.allSettled(lot.map((a) => traiter(a, now)));
    res.forEach((r, k) => {
      if (r.status === "fulfilled") n++;
      else { erreurs++; console.warn("[sauvegarde] association " + lot[k].id.slice(0, 8) + " : " + r.reason.message); }
    });
  }
  const bilan = n + " traitée(s), " + erreurs + " erreur(s), " + reste + " reportée(s) au prochain passage";
  console.log("[sauvegarde] " + bilan);
  return { statusCode: 200, body: bilan };
};

exports._test = { preparer, htmlEmail, nomFichier, lireTable, envoyer };
