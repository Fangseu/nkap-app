// ── Export Excel complet de l'association (20/12/2026) ──────────────────────
// « Vos données vous appartiennent » : un vrai fichier .xlsx, un onglet par module,
// noms des membres en clair à côté des identifiants. Écrit sans bibliothèque :
// archive ZIP « stockée » (sans compression) + XML SpreadsheetML minimal.
// Ne contient pas : bulletins de vote secrets, comptes de connexion, messages privés,
// abonnements aux notifications, données techniques.

var NK_EXPORT_TABLES=[
  ["membres","Membres"],["bureau","Bureau"],["historique_bureaux","Anciens bureaux"],["delegations_bureau","Délégations"],
  ["fonds_adhesion","Fonds d'adhésion"],["adhesions","Adhésions"],["cotisations","Cotisations"],
  ["retards","Retards"],["amendes","Amendes"],["declarations_paiement","Déclarations de paiement"],
  ["dons","Enveloppes"],["remboursements","Remboursements"],
  ["reunions","Réunions"],["reunion_reponses","Réponses aux réunions"],
  ["entrees_caisse","Entrées caisse"],["sorties_caisse","Sorties caisse"],["virements_cotisation","Virements cotisation"],["soldes_ouverture","Soldes d'ouverture"],
  ["caisses_perso","Caisses perso"],["caisse_operations","Opérations des caisses"],
  ["projets","Projets"],["projets_participants","Participants aux projets"],["acomptes_projets","Acomptes projets"],
  ["prets","Prêts (anciens)"],["prets_interets","Prêts à intérêts (anciens)"],
  ["tontines","Tontines"],["tontine_membres","Tontine - membres"],["tontine_tirage","Tontine - tirage"],["tontine_cotisations","Tontine - cotisations"],
  ["tontine_distributions","Tontine - versements"],["tontine_echanges","Tontine - échanges"],["tontine_prets_primes","Tontine - prêts primes"],["tontine_primes_repartition","Tontine - répartition primes"],
  ["va_depots","Vente Argent - dépôts"],["va_retraits","Vente Argent - retraits"],["va_prets","Vente Argent - ventes"],
  ["va_fond_interets","Vente Argent - intérêts"],["va_interets_membres","Vente Argent - intérêts membres"],
  ["va_demandes_pret","VA - demandes de vente"],["va_demandes_depot","VA - demandes de dépôt"],["va_demandes_retrait","VA - demandes de retrait"],
  ["votes","Votes"],["votes_reponses","Votes - réponses"],
  ["elections","Élections"],["election_postes","Élections - postes"],["election_candidats","Élections - candidats"],["election_emargements","Élections - émargements"],
  ["bilans_saison","Bilans de saison"],["documents","Documents"]
];
// colonnes qui désignent un membre → colonne « nom » ajoutée à côté
var NK_EXPORT_COL_MEMBRE=/^(membre_id|beneficiaire_id|emprunteur_id|president_id|tresorier_id|secretaire_id|commissaire_id|vice_president_id|hote_membre_id|auteur_membre_id|candidat_id|membre_delegue_id)$/;

function _nkCrc32(bytes){
  var t=_nkCrc32.t;
  if(!t){t=_nkCrc32.t=new Uint32Array(256);for(var n=0;n<256;n++){var c=n;for(var k=0;k<8;k++)c=c&1?0xEDB88320^(c>>>1):c>>>1;t[n]=c>>>0;}}
  var crc=0xFFFFFFFF;for(var i=0;i<bytes.length;i++)crc=t[(crc^bytes[i])&0xFF]^(crc>>>8);
  return (crc^0xFFFFFFFF)>>>0;
}
// fichiers : [{nom, texte}] → Blob zip (méthode « stored »)
function _nkZip(fichiers){
  var enc=new TextEncoder(),parts=[],central=[],offset=0;
  var d=new Date(),dosTime=(d.getHours()<<11)|(d.getMinutes()<<5)|(d.getSeconds()>>1),dosDate=((d.getFullYear()-1980)<<9)|((d.getMonth()+1)<<5)|d.getDate();
  fichiers.forEach(function(f){
    var nom=enc.encode(f.nom),data=enc.encode(f.texte),crc=_nkCrc32(data);
    var h=new DataView(new ArrayBuffer(30));
    h.setUint32(0,0x04034b50,true);h.setUint16(4,20,true);h.setUint16(6,0x0800,true);h.setUint16(8,0,true);
    h.setUint16(10,dosTime,true);h.setUint16(12,dosDate,true);h.setUint32(14,crc,true);
    h.setUint32(18,data.length,true);h.setUint32(22,data.length,true);h.setUint16(26,nom.length,true);h.setUint16(28,0,true);
    parts.push(h.buffer,nom,data);
    var c=new DataView(new ArrayBuffer(46));
    c.setUint32(0,0x02014b50,true);c.setUint16(4,20,true);c.setUint16(6,20,true);c.setUint16(8,0x0800,true);c.setUint16(10,0,true);
    c.setUint16(12,dosTime,true);c.setUint16(14,dosDate,true);c.setUint32(16,crc,true);c.setUint32(20,data.length,true);c.setUint32(24,data.length,true);
    c.setUint16(28,nom.length,true);c.setUint16(30,0,true);c.setUint16(32,0,true);c.setUint16(34,0,true);c.setUint16(36,0,true);
    c.setUint32(38,0,true);c.setUint32(42,offset,true);
    central.push(c.buffer,nom);
    offset+=30+nom.length+data.length;
  });
  var tailleCentral=central.reduce(function(s,x){return s+(x.byteLength!=null?x.byteLength:x.length);},0);
  var e=new DataView(new ArrayBuffer(22));
  e.setUint32(0,0x06054b50,true);e.setUint16(8,fichiers.length,true);e.setUint16(10,fichiers.length,true);
  e.setUint32(12,tailleCentral,true);e.setUint32(16,offset,true);
  return new Blob(parts.concat(central,[e.buffer]),{type:"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"});
}
function _nkXml(v){return String(v).replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;").replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g,"");}
function _nkColLettre(i){var s="";i++;while(i>0){var m=(i-1)%26;s=String.fromCharCode(65+m)+s;i=Math.floor((i-1)/26);}return s;}
function _nkFeuille(lignes){
  // lignes : tableau de tableaux (1re ligne = en-têtes)
  var xml='<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><sheetData>';
  lignes.forEach(function(l,r){
    xml+='<row r="'+(r+1)+'">';
    l.forEach(function(v,c){
      if(v===null||v===undefined||v==="")return;
      var ref=_nkColLettre(c)+(r+1),st=r===0?' s="1"':'';
      if(typeof v==="number"&&isFinite(v))xml+='<c r="'+ref+'"'+st+'><v>'+v+'</v></c>';
      else{
        if(typeof v==="object")v=JSON.stringify(v);
        if(typeof v==="boolean")v=v?"oui":"non";
        v=String(v);if(v.length>32000)v=v.slice(0,32000)+"…";
        xml+='<c r="'+ref+'" t="inlineStr"'+st+'><is><t xml:space="preserve">'+_nkXml(v)+'</t></is></c>';
      }
    });
    xml+='</row>';
  });
  return xml+'</sheetData></worksheet>';
}
function _nkClasseur(feuilles){
  // feuilles : [{nom, lignes}]
  var noms={},fs=[];
  feuilles.forEach(function(f,i){
    var n=f.nom.replace(/[\[\]\*\?\/\\:]/g,"-").slice(0,31),b=n,k=2;
    while(noms[n.toLowerCase()]){n=b.slice(0,28)+" "+k++;}
    noms[n.toLowerCase()]=1;f.nomOk=n;
  });
  fs.push({nom:"[Content_Types].xml",texte:'<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>'+
    feuilles.map(function(f,i){return '<Override PartName="/xl/worksheets/sheet'+(i+1)+'.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>';}).join("")+'</Types>'});
  fs.push({nom:"_rels/.rels",texte:'<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>'});
  fs.push({nom:"xl/workbook.xml",texte:'<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>'+
    feuilles.map(function(f,i){return '<sheet name="'+_nkXml(f.nomOk)+'" sheetId="'+(i+1)+'" r:id="rId'+(i+1)+'"/>';}).join("")+'</sheets></workbook>'});
  fs.push({nom:"xl/_rels/workbook.xml.rels",texte:'<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'+
    feuilles.map(function(f,i){return '<Relationship Id="rId'+(i+1)+'" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet'+(i+1)+'.xml"/>';}).join("")+
    '<Relationship Id="rId'+(feuilles.length+1)+'" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>'});
  fs.push({nom:"xl/styles.xml",texte:'<?xml version="1.0" encoding="UTF-8" standalone="yes"?><styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="2"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/></cellXfs></styleSheet>'});
  feuilles.forEach(function(f,i){fs.push({nom:"xl/worksheets/sheet"+(i+1)+".xml",texte:_nkFeuille(f.lignes)});});
  return _nkZip(fs);
}
// rangées d'une table → lignes de feuille (en-têtes + noms des membres)
function _nkLignesTable(rows,noms){
  if(!rows.length)return [["(aucune donnée)"]];
  var cols=[];
  rows.forEach(function(r){Object.keys(r).forEach(function(k){if(k!=="association_id"&&cols.indexOf(k)<0)cols.push(k);});});
  var entete=[];
  cols.forEach(function(k){entete.push(k);if(NK_EXPORT_COL_MEMBRE.test(k))entete.push(k.replace(/_id$/,"")+" (nom)");});
  var out=[entete];
  rows.forEach(function(r){
    var l=[];
    cols.forEach(function(k){
      var v=r[k];
      if(typeof v==="string"&&/^-?\d+(\.\d+)?$/.test(v)&&v.length<16&&!/(_id|^id|tel|telephone|code)$/i.test(k))v=+v;
      l.push(v);
      if(NK_EXPORT_COL_MEMBRE.test(k))l.push(v?(noms[v]||""):"");
    });
    out.push(l);
  });
  return out;
}
var _nkExportEnCours=false;
function exporterExcel(){
  if(!CA||_nkExportEnCours)return;
  _nkExportEnCours=true;
  var btn=E("export-excel-btn");if(btn){btn.disabled=true;btn.textContent="⏳ Export en cours…";}
  var aid=CA.id,erreurs=[];
  Promise.all(NK_EXPORT_TABLES.map(function(t){
    return sb.from(t[0]).select("*").eq("association_id",aid).then(function(r){
      if(r.error){erreurs.push(t[1]);return {t:t,rows:null};}
      return {t:t,rows:r.data||[]};
    },function(){erreurs.push(t[1]);return {t:t,rows:null};});
  })).then(function(res){
    var noms={};
    var mem=res.find(function(x){return x.t[0]==="membres";});
    ((mem&&mem.rows)||[]).forEach(function(m){noms[m.id]=((m.prenom||"")+" "+(m.nom||"")).trim();});
    var sym=getSym();
    var resume=[["Export Nkap.",""],["Association",CA.nom||""],["Date de l'export",new Date().toLocaleString("fr-FR")],["Devise",CA.devise||sym],["",""],["Onglet","Nombre de lignes"]];
    var feuilles=[];
    res.forEach(function(x){
      if(!x.rows)return;
      resume.push([x.t[1],x.rows.length]);
      if(x.rows.length)feuilles.push({nom:x.t[1],lignes:_nkLignesTable(x.rows,noms)});
    });
    if(erreurs.length){resume.push(["",""]);resume.push(["Non exportés (accès refusé)",erreurs.join(", ")]);}
    resume.push(["",""]);resume.push(["Non inclus","bulletins de vote secrets, comptes de connexion, messages, données techniques"]);
    var cfg={};["nom","devise","duree_remboursement","regle_adhesion","regle_va","created_at"].forEach(function(k){if(CA[k]!==undefined)cfg[k]=CA[k];});
    feuilles.unshift({nom:"Association",lignes:[["Paramètre","Valeur"]].concat(Object.keys(cfg).map(function(k){return [k,cfg[k]];}))});
    feuilles.unshift({nom:"Résumé",lignes:resume});
    var blob=_nkClasseur(feuilles);
    var a=document.createElement("a");
    a.href=URL.createObjectURL(blob);
    a.download="nkap-export-"+(CA.nom||"association").replace(/[^\w\-]+/g,"-").toLowerCase()+"-"+td()+".xlsx";
    document.body.appendChild(a);a.click();
    setTimeout(function(){URL.revokeObjectURL(a.href);a.remove();},2000);
    toastOk("✅ Export Excel téléchargé ("+(feuilles.length-2)+" onglets de données).");
  }).catch(function(e){toastErr("Export impossible : "+((e&&e.message)||e));})
  .then(function(){_nkExportEnCours=false;if(btn){btn.disabled=false;btn.textContent="📊 Exporter en Excel";}});
}
