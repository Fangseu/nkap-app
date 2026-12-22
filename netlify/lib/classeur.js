// Export Excel complet d'une association, côté serveur (sauvegarde mensuelle, 22/12/2026).
// Même contenu que le bouton « Exporter en Excel » du navigateur (src/js/62-export-excel.js) :
// garder les deux listes de tables identiques. Fichier .xlsx écrit sans bibliothèque
// (archive ZIP compressée « deflate » + XML SpreadsheetML minimal).
const zlib = require("zlib");

const TABLES = [
  ["membres", "Membres"], ["bureau", "Bureau"], ["historique_bureaux", "Anciens bureaux"], ["delegations_bureau", "Délégations"],
  ["fonds_adhesion", "Fonds d'adhésion"], ["adhesions", "Adhésions"], ["cotisations", "Cotisations"],
  ["retards", "Retards"], ["amendes", "Amendes"], ["declarations_paiement", "Déclarations de paiement"],
  ["dons", "Enveloppes"], ["remboursements", "Remboursements"],
  ["reunions", "Réunions"], ["reunion_reponses", "Réponses aux réunions"],
  ["entrees_caisse", "Entrées caisse"], ["sorties_caisse", "Sorties caisse"], ["virements_cotisation", "Virements cotisation"], ["soldes_ouverture", "Soldes d'ouverture"],
  ["caisses_perso", "Caisses perso"], ["caisse_operations", "Opérations des caisses"],
  ["projets", "Projets"], ["projets_participants", "Participants aux projets"], ["acomptes_projets", "Acomptes projets"],
  ["prets", "Prêts (anciens)"], ["prets_interets", "Prêts à intérêts (anciens)"],
  ["tontines", "Tontines"], ["tontine_membres", "Tontine - membres"], ["tontine_tirage", "Tontine - tirage"], ["tontine_cotisations", "Tontine - cotisations"],
  ["tontine_distributions", "Tontine - versements"], ["tontine_echanges", "Tontine - échanges"], ["tontine_prets_primes", "Tontine - prêts primes"], ["tontine_primes_repartition", "Tontine - répartition primes"],
  ["va_depots", "Vente Argent - dépôts"], ["va_retraits", "Vente Argent - retraits"], ["va_prets", "Vente Argent - ventes"],
  ["va_fond_interets", "Vente Argent - intérêts"], ["va_interets_membres", "Vente Argent - intérêts membres"],
  ["va_demandes_pret", "VA - demandes de vente"], ["va_demandes_depot", "VA - demandes de dépôt"], ["va_demandes_retrait", "VA - demandes de retrait"],
  ["votes", "Votes"], ["votes_reponses", "Votes - réponses"],
  ["elections", "Élections"], ["election_postes", "Élections - postes"], ["election_candidats", "Élections - candidats"], ["election_emargements", "Élections - émargements"],
  ["bilans_saison", "Bilans de saison"], ["documents", "Documents"],
];
const COL_MEMBRE = /^(membre_id|beneficiaire_id|emprunteur_id|president_id|tresorier_id|secretaire_id|commissaire_id|vice_president_id|hote_membre_id|auteur_membre_id|candidat_id|membre_delegue_id)$/;

let TABLE_CRC = null;
function crc32(buf) {
  if (!TABLE_CRC) {
    TABLE_CRC = new Uint32Array(256);
    for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; TABLE_CRC[n] = c >>> 0; }
  }
  let crc = 0xffffffff;
  for (let i = 0; i < buf.length; i++) crc = TABLE_CRC[(crc ^ buf[i]) & 0xff] ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}

// fichiers : [{nom, texte}] → Buffer zip (méthode 8 = deflate)
function zip(fichiers, date = new Date()) {
  const parts = [], central = [];
  let offset = 0;
  const dosTime = (date.getHours() << 11) | (date.getMinutes() << 5) | (date.getSeconds() >> 1);
  const dosDate = ((date.getFullYear() - 1980) << 9) | ((date.getMonth() + 1) << 5) | date.getDate();
  for (const f of fichiers) {
    const nom = Buffer.from(f.nom, "utf8"), brut = Buffer.from(f.texte, "utf8");
    const comp = zlib.deflateRawSync(brut, { level: 9 }), crc = crc32(brut);
    const h = Buffer.alloc(30);
    h.writeUInt32LE(0x04034b50, 0); h.writeUInt16LE(20, 4); h.writeUInt16LE(0x0800, 6); h.writeUInt16LE(8, 8);
    h.writeUInt16LE(dosTime, 10); h.writeUInt16LE(dosDate, 12); h.writeUInt32LE(crc, 14);
    h.writeUInt32LE(comp.length, 18); h.writeUInt32LE(brut.length, 22); h.writeUInt16LE(nom.length, 26); h.writeUInt16LE(0, 28);
    parts.push(h, nom, comp);
    const c = Buffer.alloc(46);
    c.writeUInt32LE(0x02014b50, 0); c.writeUInt16LE(20, 4); c.writeUInt16LE(20, 6); c.writeUInt16LE(0x0800, 8); c.writeUInt16LE(8, 10);
    c.writeUInt16LE(dosTime, 12); c.writeUInt16LE(dosDate, 14); c.writeUInt32LE(crc, 16); c.writeUInt32LE(comp.length, 20); c.writeUInt32LE(brut.length, 24);
    c.writeUInt16LE(nom.length, 28); c.writeUInt32LE(offset, 42);
    central.push(c, nom);
    offset += 30 + nom.length + comp.length;
  }
  const tailleCentral = central.reduce((s, b) => s + b.length, 0);
  const e = Buffer.alloc(22);
  e.writeUInt32LE(0x06054b50, 0); e.writeUInt16LE(fichiers.length, 8); e.writeUInt16LE(fichiers.length, 10);
  e.writeUInt32LE(tailleCentral, 12); e.writeUInt32LE(offset, 16);
  return Buffer.concat([...parts, ...central, e]);
}

const xml = (v) => String(v).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, "");
function colLettre(i) { let s = ""; i++; while (i > 0) { const m = (i - 1) % 26; s = String.fromCharCode(65 + m) + s; i = Math.floor((i - 1) / 26); } return s; }

function feuille(lignes) {
  let out = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><sheetData>';
  lignes.forEach((l, r) => {
    out += '<row r="' + (r + 1) + '">';
    l.forEach((v, c) => {
      if (v === null || v === undefined || v === "") return;
      const ref = colLettre(c) + (r + 1), st = r === 0 ? ' s="1"' : "";
      if (typeof v === "number" && isFinite(v)) out += '<c r="' + ref + '"' + st + "><v>" + v + "</v></c>";
      else {
        if (typeof v === "boolean") v = v ? "oui" : "non";
        else if (typeof v === "object") v = JSON.stringify(v);
        v = String(v); if (v.length > 32000) v = v.slice(0, 32000) + "…";
        out += '<c r="' + ref + '" t="inlineStr"' + st + '><is><t xml:space="preserve">' + xml(v) + "</t></is></c>";
      }
    });
    out += "</row>";
  });
  return out + "</sheetData></worksheet>";
}

// feuilles : [{nom, lignes}] → Buffer .xlsx
function classeur(feuilles) {
  const noms = {};
  feuilles.forEach((f) => {
    let n = f.nom.replace(/[\[\]\*\?\/\\:]/g, "-").slice(0, 31); const b = n; let k = 2;
    while (noms[n.toLowerCase()]) n = b.slice(0, 28) + " " + k++;
    noms[n.toLowerCase()] = 1; f.nomOk = n;
  });
  const fs = [];
  fs.push({ nom: "[Content_Types].xml", texte: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>' +
    feuilles.map((f, i) => '<Override PartName="/xl/worksheets/sheet' + (i + 1) + '.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>').join("") + "</Types>" });
  fs.push({ nom: "_rels/.rels", texte: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>' });
  fs.push({ nom: "xl/workbook.xml", texte: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>' +
    feuilles.map((f, i) => '<sheet name="' + xml(f.nomOk) + '" sheetId="' + (i + 1) + '" r:id="rId' + (i + 1) + '"/>').join("") + "</sheets></workbook>" });
  fs.push({ nom: "xl/_rels/workbook.xml.rels", texte: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
    feuilles.map((f, i) => '<Relationship Id="rId' + (i + 1) + '" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet' + (i + 1) + '.xml"/>').join("") +
    '<Relationship Id="rId' + (feuilles.length + 1) + '" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>' });
  fs.push({ nom: "xl/styles.xml", texte: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="2"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/></cellXfs></styleSheet>' });
  feuilles.forEach((f, i) => fs.push({ nom: "xl/worksheets/sheet" + (i + 1) + ".xml", texte: feuille(f.lignes) }));
  return zip(fs);
}

// rangées d'une table → lignes de feuille (en-têtes + noms des membres à côté des identifiants)
function lignesTable(rows, noms) {
  if (!rows.length) return [["(aucune donnée)"]];
  const cols = [];
  rows.forEach((r) => Object.keys(r).forEach((k) => { if (k !== "association_id" && !cols.includes(k)) cols.push(k); }));
  const entete = [];
  cols.forEach((k) => { entete.push(k); if (COL_MEMBRE.test(k)) entete.push(k.replace(/_id$/, "") + " (nom)"); });
  const out = [entete];
  rows.forEach((r) => {
    const l = [];
    cols.forEach((k) => {
      let v = r[k];
      if (typeof v === "string" && /^-?\d+(\.\d+)?$/.test(v) && v.length < 16 && !/(_id|^id|tel|telephone|code)$/i.test(k)) v = +v;
      l.push(v);
      if (COL_MEMBRE.test(k)) l.push(v ? noms[v] || "" : "");
    });
    out.push(l);
  });
  return out;
}

// Classeur complet : tables = {nomTable: rows|null}, assoc = ligne associations
function exportAssociation(assoc, tables, quand = new Date()) {
  const noms = {};
  (tables.membres || []).forEach((m) => { noms[m.id] = ((m.prenom || "") + " " + (m.nom || "")).trim(); });
  const resume = [["Sauvegarde Nkap.", ""], ["Association", assoc.nom || ""], ["Date de la sauvegarde", quand.toLocaleString("fr-FR", { timeZone: "Europe/Brussels" })], ["Devise", assoc.devise || "EUR"], ["", ""], ["Onglet", "Nombre de lignes"]];
  const feuilles = [], erreurs = [];
  for (const [t, lib] of TABLES) {
    const rows = tables[t];
    if (!rows) { erreurs.push(lib); continue; }
    resume.push([lib, rows.length]);
    if (rows.length) feuilles.push({ nom: lib, lignes: lignesTable(rows, noms) });
  }
  if (erreurs.length) { resume.push(["", ""]); resume.push(["Non exportés (erreur de lecture)", erreurs.join(", ")]); }
  resume.push(["", ""]); resume.push(["Non inclus", "bulletins de vote secrets, comptes de connexion, messages, données techniques"]);
  const cfg = {};
  ["nom", "devise", "duree_remboursement", "regle_adhesion", "regle_va", "created_at"].forEach((k) => { if (assoc[k] !== undefined) cfg[k] = assoc[k]; });
  feuilles.unshift({ nom: "Association", lignes: [["Paramètre", "Valeur"]].concat(Object.keys(cfg).map((k) => [k, cfg[k]])) });
  feuilles.unshift({ nom: "Résumé", lignes: resume });
  return { fichier: classeur(feuilles), nbOnglets: feuilles.length - 2, erreurs };
}

module.exports = { TABLES, exportAssociation, classeur, zip, crc32 };
