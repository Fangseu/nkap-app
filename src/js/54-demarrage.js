// ══════════════════════════════════════════════════════════════
// KIT DE DÉMARRAGE (page « demarrage », président / superadmin)
//  1. Import des membres (copier-coller depuis Excel ou fichier CSV)
//     → RPC importer_membres (fiches + fond d'adhésion, une transaction)
//  2. Fonds d'adhésion de départ des membres existants
//  3. Soldes d'ouverture : caisse principale / fond cotisations
//     (table soldes_ouverture) et caisses perso. (opération « entree »,
//     source 'ouverture', dans caisse_operations)
//  4. Invitations en masse (même mécanisme qu'« Activer l'accès »)
// ══════════════════════════════════════════════════════════════
var _dmImport=null; // lignes analysées en attente d'import

// ── Lecture des montants et des dates saisis à la main ou copiés d'Excel
function dmMontant(v){
  var s=String(v==null?"":v).replace(/[\s  €$£]|FCFA|CFA|XAF|EUR/gi,"");
  if(!s)return 0;
  var c=s.lastIndexOf(","),p=s.lastIndexOf(".");
  if(c>=0&&p>=0){if(c>p)s=s.replace(/\./g,"").replace(",",".");else s=s.replace(/,/g,"");}
  else if(c>=0){s=/,\d{3}$/.test(s)&&s.split(",").length>2?s.replace(/,/g,""):s.replace(",",".");}
  else if(p>=0&&s.split(".").length>2)s=s.replace(/\./g,"");
  var n=Number(s);
  return isFinite(n)?Math.round(n*100)/100:NaN;
}
function dmDate(v){
  var s=String(v==null?"":v).trim();
  if(!s)return "";
  var m=s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
  var y,mo,d;
  if(m){y=+m[1];mo=+m[2];d=+m[3];}
  else{m=s.match(/^(\d{1,2})[\/.\-](\d{1,2})[\/.\-](\d{2}|\d{4})$/);if(!m)return null;d=+m[1];mo=+m[2];y=+m[3];if(y<100)y+=2000;}
  var dt=new Date(Date.UTC(y,mo-1,d));
  if(dt.getUTCFullYear()!==y||dt.getUTCMonth()!==mo-1||dt.getUTCDate()!==d||y<1950||y>2100)return null;
  return y+"-"+(mo<10?"0":"")+mo+"-"+(d<10?"0":"")+d;
}

// ── Découpe d'un texte CSV / copié d'Excel (tabulations, ; ou ,) en lignes de cellules
function dmDecouper(txt){
  txt=String(txt||"").replace(/^﻿/,"").replace(/\r\n?/g,"\n");
  var premiere=(txt.split("\n").find(function(l){return l.trim();})||"");
  var sep=premiere.indexOf("\t")>=0?"\t":premiere.indexOf(";")>=0?";":",";
  var lignes=[],cell="",row=[],q=false;
  for(var i=0;i<txt.length;i++){
    var ch=txt[i];
    if(q){if(ch==='"'){if(txt[i+1]==='"'){cell+='"';i++;}else q=false;}else cell+=ch;}
    else if(ch==='"'&&cell==="")q=true;
    else if(ch===sep){row.push(cell);cell="";}
    else if(ch==="\n"){row.push(cell);lignes.push(row);row=[];cell="";}
    else cell+=ch;
  }
  if(cell!==""||row.length){row.push(cell);lignes.push(row);}
  return lignes.filter(function(r){return r.some(function(c){return String(c).trim();});});
}

// ── Associe les colonnes (en-tête reconnu, sinon ordre du modèle)
var DM_COLS=["prenom","nom","email","tel","date_adhesion","fonds"];
function dmColonnes(entete){
  var norm=function(s){return String(s||"").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g,"").replace(/[^a-z]/g,"");};
  var idx={},trouve=0;
  entete.forEach(function(h,i){
    var n=norm(h);
    var k=n.indexOf("prenom")===0?"prenom":(n==="nom"||n==="nomdefamille"||n==="name")?"nom":
      (n.indexOf("mail")>=0)?"email":(n.indexOf("tel")===0||n.indexOf("phone")>=0||n.indexOf("gsm")>=0||n.indexOf("portable")>=0)?"tel":
      (n.indexOf("date")===0||n.indexOf("adhesionle")>=0)?"date_adhesion":(n.indexOf("fond")===0||n.indexOf("solde")===0||n.indexOf("montant")===0)?"fonds":null;
    if(k&&idx[k]===undefined){idx[k]=i;trouve++;}
  });
  return trouve>=2&&idx.prenom!==undefined&&idx.nom!==undefined?idx:null;
}

// ── Analyse : lignes prêtes à importer + problèmes repérés avant l'envoi
function dmAnalyser(txt,membresExistants){
  var rows=dmDecouper(txt);
  if(!rows.length)return {lignes:[],entete:false};
  var idx=dmColonnes(rows[0]),entete=!!idx;
  if(!idx){idx={};DM_COLS.forEach(function(k,i){idx[k]=i;});}
  var vus={};
  (membresExistants||[]).forEach(function(m){
    if(m.email)vus["e:"+String(m.email).toLowerCase().trim()]="déjà dans l'association";
    vus["n:"+(String(m.prenom||"")+" "+String(m.nom||"")).toLowerCase().replace(/\s+/g," ").trim()]="déjà dans l'association";
  });
  var lignes=rows.slice(entete?1:0).map(function(r,i){
    var g=function(k){return idx[k]===undefined?"":String(r[idx[k]]==null?"":r[idx[k]]).trim();};
    var l={ligne:i+(entete?2:1),prenom:g("prenom"),nom:g("nom"),email:g("email").toLowerCase().replace(/\s+/g,""),tel:g("tel"),dateBrute:g("date_adhesion"),fondsBrut:g("fonds"),probleme:""};
    l.date_adhesion=dmDate(l.dateBrute);
    l.fonds=dmMontant(l.fondsBrut);
    if(!l.prenom||!l.nom)l.probleme="prénom ou nom manquant";
    else if(l.email&&!/^[^@\s]+@[^@\s]+\.[a-z]{2,}$/.test(l.email))l.probleme="email invalide";
    else if(l.date_adhesion===null)l.probleme="date illisible (JJ/MM/AAAA)";
    else if(isNaN(l.fonds)||l.fonds<0)l.probleme="fond d'adhésion illisible";
    else{
      var kn="n:"+(l.prenom+" "+l.nom).toLowerCase().replace(/\s+/g," ").trim(),ke=l.email?"e:"+l.email:null;
      var d=(ke&&vus[ke])||vus[kn];
      if(d)l.probleme=d==="déjà dans l'association"?d:"en double dans la liste";
      else{vus[kn]="liste";if(ke)vus[ke]="liste";}
    }
    return l;
  });
  return {lignes:lignes,entete:entete};
}

function dmModeleCSV(){
  var csv="﻿Prénom;Nom;Email;Téléphone;Date d'adhésion;Fond d'adhésion\r\nJean;Exemple;jean.exemple@gmail.com;+32 470 12 34 56;15/10/2023;250\r\n";
  var a=document.createElement("a");a.href="data:text/csv;charset=utf-8,"+encodeURIComponent(csv);a.download="nkap-modele-membres.csv";
  document.body.appendChild(a);a.click();a.remove();
}

function _dmSym(){return (typeof getSym==="function")?getSym():"€";}
function _dmMsg(id,txt,type){var e=E(id);if(!e)return;e.className=type==="e"?"alert alert-error":type==="w"?"alert alert-warning":"alert alert-success";e.innerHTML=txt;e.style.display=txt?"block":"none";}
function _dmPeutArgent(){var r=window._roleInBureau;return !r||r==="tresorier"||r==="president"||(typeof CU!=="undefined"&&CU&&CU.email===SUPERADMIN_EMAIL);}

// ── Rendu de la page
function rDemarrage(){
  var z=E("demarrage-zone");if(!z||!CA)return;
  z.innerHTML='<div class="empty">Chargement…</div>';
  var aid=CA.id;
  Promise.all([
    sb.from("membres").select("id,prenom,nom,email,statut").eq("association_id",aid).order("prenom"),
    sb.from("fonds_adhesion").select("membre_id,solde").eq("association_id",aid),
    sb.from("soldes_ouverture").select("caisse,montant,date_solde").eq("association_id",aid),
    sb.from("caisses_perso").select("id,nom,projet_id").eq("association_id",aid).order("created_at"),
    sb.from("caisse_operations").select("id,caisse_id,montant,date_operation").eq("association_id",aid).eq("source","ouverture"),
    sb.from("utilisateurs").select("email,auth_user_id,role").eq("association_id",aid)
  ]).then(function(rs){
    var membres=rs[0].data||[],fonds={},ouv={},caisses=(rs[3].data||[]).filter(function(c){return !c.projet_id;}),opsOuv={},acces={};
    (rs[1].data||[]).forEach(function(f){fonds[f.membre_id]=+f.solde||0;});
    (rs[2].data||[]).forEach(function(o){ouv[o.caisse]=o;});
    (rs[4].data||[]).forEach(function(o){opsOuv[o.caisse_id]=o;});
    (rs[5].data||[]).forEach(function(u){if(u.email)acces[String(u.email).toLowerCase()]=u;});
    window._dmEtat={membres:membres,fonds:fonds,ouv:ouv,caisses:caisses,opsOuv:opsOuv,acces:acces};
    var actifs=membres.filter(function(m){return m.statut==="actif";});
    var avecEmail=actifs.filter(function(m){return m.email;});
    var actives=avecEmail.filter(function(m){var u=acces[m.email.toLowerCase()];return u&&u.auth_user_id;});
    var dateOuv=(ouv.principale&&ouv.principale.date_solde)||(ouv.cotisations&&ouv.cotisations.date_solde)||td();
    var sym=_dmSym(),peut=_dmPeutArgent();
    var etape=function(n,ok,titre,sous){return '<div style="display:flex;gap:10px;align-items:center;padding:8px 0"><div style="width:26px;height:26px;border-radius:50%;display:flex;align-items:center;justify-content:center;font-weight:700;font-size:13px;flex-shrink:0;'+(ok?'background:var(--green);color:#fff':'background:var(--bg3);color:var(--text2)')+'">'+(ok?'✓':n)+'</div><div><div style="font-weight:600;font-size:14px">'+titre+'</div><div style="font-size:12px;color:var(--text3)">'+sous+'</div></div></div>';};
    var h='<div class="card"><div class="card-title">🚀 Mettre l\'association en route</div>'+
      '<p style="font-size:13px;color:var(--text2);margin:0 0 8px">Quatre étapes pour démarrer avec des chiffres justes dès le premier jour. Vous pouvez y revenir à tout moment.</p>'+
      etape(1,actifs.length>0,"Membres",actifs.length+" membre(s) actif(s)")+
      etape(2,actifs.some(function(m){return fonds[m.id]>0;}),"Fonds d'adhésion de départ",fmt(actifs.reduce(function(s,m){return s+(fonds[m.id]||0);},0))+" "+sym+" au total")+
      etape(3,!!(ouv.principale||ouv.cotisations||Object.keys(opsOuv).length),"Soldes d'ouverture des caisses",(ouv.principale||ouv.cotisations||Object.keys(opsOuv).length)?"saisis au "+fdD(dateOuv):"pas encore saisis")+
      etape(4,avecEmail.length>0&&actives.length===avecEmail.length,"Invitations",actives.length+" espace(s) membre créé(s) sur "+actifs.length+" membre(s)"+(actifs.length-avecEmail.length?" · "+(actifs.length-avecEmail.length)+" sans email":""))+
      '</div>';

    // 1. Import
    h+='<div class="card"><div class="card-title">1. 👥 Importer les membres</div>'+
      '<ol style="font-size:13px;color:var(--text2);margin:0 0 12px;padding-left:18px;line-height:1.7">'+
      '<li>Téléchargez le modèle, ou utilisez votre propre liste Excel avec les colonnes <strong>Prénom, Nom, Email, Téléphone, Date d\'adhésion, Fond d\'adhésion</strong> (seuls prénom et nom sont obligatoires).</li>'+
      '<li>Dans Excel, sélectionnez les lignes (avec l\'en-tête), copiez-les et collez-les ci-dessous. Ou choisissez le fichier enregistré en CSV.</li>'+
      '<li>Vérifiez l\'aperçu, puis importez. Les membres déjà présents ne sont pas recréés.</li></ol>'+
      '<div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:10px">'+
      '<button type="button" class="btn btn-secondary" onclick="dmModeleCSV()">⬇️ Télécharger le modèle</button>'+
      '<button type="button" class="btn btn-secondary" onclick="E(\'dm-fichier\').click()">📂 Choisir un fichier CSV</button><input type="file" id="dm-fichier" accept=".csv,.txt,text/csv" style="display:none" onchange="dmLireFichier(this)"></div>'+
      '<textarea id="dm-coller" rows="6" placeholder="Collez ici les lignes copiées depuis Excel…" style="width:100%;font-family:monospace;font-size:12px"></textarea>'+
      (peut?'':'<div class="alert alert-warning" style="margin-top:8px">Le fond d\'adhésion de départ est réservé au président ou au trésorier : laissez cette colonne vide.</div>')+
      '<button type="button" class="btn btn-primary" style="margin-top:10px" onclick="dmApercu()">🔍 Analyser la liste</button>'+
      '<div id="dm-apercu" style="margin-top:12px"></div><div id="dm-import-msg" style="display:none;margin-top:10px"></div></div>';

    // 2. Fonds d'adhésion
    h+='<div class="card"><div class="card-title">2. 💰 Fonds d\'adhésion de départ</div>'+
      '<p style="font-size:13px;color:var(--text2);margin:0 0 10px">Le montant que chaque membre a déjà dans son fond d\'adhésion au moment du démarrage. À utiliser au lancement : ensuite, le fond évolue avec les paiements enregistrés.</p>'+
      (actifs.length?'<div class="table-wrap"><table><thead><tr><th>Membre</th><th style="width:180px">Fond d\'adhésion ('+sym+')</th></tr></thead><tbody>'+
        actifs.map(function(m){return '<tr><td>'+esc(m.prenom+" "+m.nom)+'</td><td><input type="text" inputmode="decimal" class="dm-fonds" data-id="'+m.id+'" data-avant="'+(fonds[m.id]||0)+'" value="'+(fonds[m.id]?String(fonds[m.id]).replace(".",","):"")+'" placeholder="0" '+(peut?'':'disabled')+' style="text-align:right"></td></tr>';}).join("")+
        '</tbody></table></div>'+(peut?'<button type="button" class="btn btn-primary" style="margin-top:10px" onclick="dmEnregistrerFonds()">💾 Enregistrer les fonds</button>':'')
        :'<div class="empty">Importez d\'abord les membres.</div>')+
      '<div id="dm-fonds-msg" style="display:none;margin-top:10px"></div></div>';

    // 3. Soldes d'ouverture
    var champ=function(id,label,val,aide){return '<div class="form-group"><label>'+label+'</label><input type="text" inputmode="decimal" id="'+id+'" value="'+(val?String(val).replace(".",","):"")+'" placeholder="0" '+(peut?'':'disabled')+' style="text-align:right">'+(aide?'<div style="font-size:11px;color:var(--text3);margin-top:3px">'+aide+'</div>':'')+'</div>';};
    h+='<div class="card"><div class="card-title">3. 🏦 Soldes d\'ouverture des caisses</div>'+
      '<p style="font-size:13px;color:var(--text2);margin:0 0 10px">L\'argent que l\'association a déjà dans chaque caisse à la date de démarrage. Il est ajouté au solde de la caisse dans le tableau de bord, les journaux, l\'espace membre et les procès-verbaux des réunions tenues à partir de cette date.</p>'+
      '<div class="form-grid">'+
      '<div class="form-group"><label>Date des soldes</label><input type="date" id="dm-ouv-date" value="'+dateOuv+'" '+(peut?'':'disabled')+'></div>'+
      champ("dm-ouv-principale","Caisse principale ("+sym+")",ouv.principale&&+ouv.principale.montant,"Retards, amendes, sorties de caisse")+
      champ("dm-ouv-cotisations","Fond cotisations ("+sym+")",ouv.cotisations&&+ouv.cotisations.montant,"Cotisations et virements")+
      caisses.map(function(c){var o=opsOuv[c.id];return champ("dm-ouv-c-"+c.id,"Caisse « "+esc(c.nom)+" » ("+sym+")",o&&+o.montant,"Caisse perso.");}).join("")+
      '</div>'+(peut?'<button type="button" class="btn btn-primary" onclick="dmEnregistrerOuverture()">💾 Enregistrer les soldes d\'ouverture</button>':'<div class="alert alert-warning">Réservé au président ou au trésorier.</div>')+
      '<div id="dm-ouv-msg" style="display:none;margin-top:10px"></div></div>';

    // 4. Invitations
    var aInviter=avecEmail.filter(function(m){return !acces[m.email.toLowerCase()];});
    var enAttente=avecEmail.filter(function(m){var u=acces[m.email.toLowerCase()];return u&&!u.auth_user_id&&u.role==="membre";});
    var sansEmail=actifs.filter(function(m){return !m.email;});
    var liste=function(arr){return arr.map(function(m){return esc(m.prenom+" "+m.nom);}).join(", ");};
    h+='<div class="card"><div class="card-title">4. ✉️ Inviter les membres à créer leur espace</div>'+
      '<p style="font-size:13px;color:var(--text2);margin:0 0 10px">Chaque membre invité reçoit l\'email de bienvenue avec les étapes pour créer son compte (avec l\'adresse de sa fiche). Une fois son compte créé, il voit ses cotisations, ses dettes et peut déclarer ses paiements.</p>'+
      '<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:10px;margin-bottom:12px">'+
      '<div class="stat-card green"><div class="stat-label">Espace créé</div><div class="stat-val">'+actives.length+'</div></div>'+
      '<div class="stat-card yellow"><div class="stat-label">Invités, en attente</div><div class="stat-val">'+enAttente.length+'</div></div>'+
      '<div class="stat-card blue"><div class="stat-label">À inviter</div><div class="stat-val">'+aInviter.length+'</div></div>'+
      '<div class="stat-card red"><div class="stat-label">Sans email</div><div class="stat-val">'+sansEmail.length+'</div></div></div>'+
      (sansEmail.length?'<div class="alert alert-warning" style="margin-bottom:10px">Sans email, pas d\'invitation possible : '+liste(sansEmail)+'. Complétez leur fiche (page Membres) ou réimportez la liste avec les emails.</div>':'')+
      (aInviter.length?'<div style="font-size:13px;margin-bottom:8px"><strong>À inviter :</strong> '+liste(aInviter)+'</div><button type="button" class="btn btn-primary" onclick="dmInviter(false)">✉️ Inviter les '+aInviter.length+' membre(s)</button>':'<div style="font-size:13px;color:var(--text3)">Aucun nouveau membre à inviter.</div>')+
      (enAttente.length?'<div style="font-size:13px;margin:12px 0 8px"><strong>Pas encore inscrits :</strong> '+liste(enAttente)+'</div><button type="button" class="btn btn-secondary" onclick="dmInviter(true)">🔁 Relancer les '+enAttente.length+' invitation(s)</button>':'')+
      '<div id="dm-inv-msg" style="display:none;margin-top:10px"></div>'+
      '<div id="dm-acces-prov"></div></div>';
    z.innerHTML=h;
    if(typeof dmAccesProvRendu==="function")dmAccesProvRendu();
  }).catch(function(e){z.innerHTML='<div class="alert alert-error">Chargement impossible : '+esc(e&&e.message||String(e))+'</div>';});
}

function dmLireFichier(inp){
  var f=inp.files&&inp.files[0];if(!f)return;
  var r=new FileReader();
  r.onload=function(){var t=String(r.result||"");
    // Excel enregistre souvent en Windows-1252 : relire si les accents sont cassés
    if(t.indexOf("�")>=0){var r2=new FileReader();r2.onload=function(){E("dm-coller").value=r2.result;dmApercu();};r2.readAsText(f,"windows-1252");return;}
    E("dm-coller").value=t;dmApercu();};
  r.readAsText(f,"utf-8");inp.value="";
}

function dmApercu(){
  var et=window._dmEtat||{membres:[]};
  var res=dmAnalyser((E("dm-coller")||{}).value,et.membres);
  _dmMsg("dm-import-msg","");
  var z=E("dm-apercu");
  if(!res.lignes.length){z.innerHTML='<div class="alert alert-warning">Rien à analyser : collez des lignes ou choisissez un fichier.</div>';_dmImport=null;return;}
  var ok=res.lignes.filter(function(l){return !l.probleme;}),ko=res.lignes.filter(function(l){return l.probleme;});
  if(!_dmPeutArgent()&&ok.some(function(l){return l.fonds>0;})){z.innerHTML='<div class="alert alert-error">La liste contient des fonds d\'adhésion : seul le président ou le trésorier peut les importer. Videz cette colonne.</div>';_dmImport=null;return;}
  _dmImport=ok;
  var sym=_dmSym(),tot=ok.reduce(function(s,l){return s+(l.fonds||0);},0);
  var tr=function(l){return '<tr'+(l.probleme?' style="opacity:.6"':'')+'><td>'+l.ligne+'</td><td>'+esc(l.prenom)+' '+esc(l.nom)+'</td><td>'+esc(l.email||"—")+'</td><td>'+esc(l.tel||"—")+'</td><td>'+(l.date_adhesion?fdD(l.date_adhesion):esc(l.dateBrute||"—"))+'</td><td style="text-align:right">'+(isNaN(l.fonds)?esc(l.fondsBrut):fmt(l.fonds))+'</td><td>'+(l.probleme?'<span class="badge badge-red">'+esc(l.probleme)+'</span>':'<span class="badge badge-green">OK</span>')+'</td></tr>';};
  z.innerHTML='<div class="alert '+(ko.length?'alert-warning':'alert-success')+'">'+(res.entete?'En-tête reconnu. ':'Pas d\'en-tête reconnu : colonnes lues dans l\'ordre du modèle. ')+
    '<strong>'+ok.length+'</strong> membre(s) prêt(s) à importer'+(tot?' · fonds d\'adhésion : <strong>'+fmt(tot)+' '+sym+'</strong>':'')+(ko.length?' · <strong>'+ko.length+'</strong> ligne(s) écartée(s)':'')+'.</div>'+
    '<div class="table-wrap" style="max-height:340px;overflow:auto"><table><thead><tr><th>Ligne</th><th>Membre</th><th>Email</th><th>Téléphone</th><th>Adhésion</th><th style="text-align:right">Fond ('+sym+')</th><th>Statut</th></tr></thead><tbody>'+
    ko.concat(ok).map(tr).join("")+'</tbody></table></div>'+
    (ok.length?'<button type="button" class="btn btn-primary" style="margin-top:10px" id="dm-btn-import" onclick="dmImporter()">✅ Importer '+ok.length+' membre(s)</button>':'');
}

function dmImporter(){
  if(!_dmImport||!_dmImport.length||!CA)return;
  var btn=E("dm-btn-import");if(btn){btn.disabled=true;btn.textContent="Import en cours…";}
  var payload=_dmImport.map(function(l){return {ligne:l.ligne,prenom:l.prenom,nom:l.nom,email:l.email||"",tel:l.tel||"",date_adhesion:l.date_adhesion||"",fonds:l.fonds?String(l.fonds):""};});
  sb.rpc("importer_membres",{p_assoc:CA.id,p_membres:payload}).then(function(r){
    if(r.error){if(btn){btn.disabled=false;btn.textContent="✅ Importer";}_dmMsg("dm-import-msg","Import refusé : "+esc(r.error.message),"e");return;}
    var d=r.data||{},ign=d.ignores||[];
    _dmImport=null;
    var msg='✅ <strong>'+(d.crees||0)+'</strong> membre(s) importé(s)'+(+d.fonds_total?' · fonds d\'adhésion : <strong>'+fmt(d.fonds_total)+' '+_dmSym()+'</strong>':'')+'.'+
      (ign.length?'<br>Non importés : '+ign.map(function(x){return esc((x.nom||"ligne "+x.ligne)+" ("+x.raison+")");}).join(", "):'')+
      '<br>Étape suivante : vérifiez les fonds et les soldes d\'ouverture, puis invitez les membres.';
    var keep=msg;
    refreshCache(true).then(function(){rDemarrage();setTimeout(function(){_dmMsg("dm-import-msg",keep,ign.length?"w":"s");},400);});
  });
}

function dmEnregistrerFonds(){
  if(!CA||!_dmPeutArgent())return;
  var champs=[].slice.call(document.querySelectorAll(".dm-fonds")),maj=[],err=[];
  champs.forEach(function(inp){
    var v=inp.value.trim()===""?0:dmMontant(inp.value),avant=+inp.getAttribute("data-avant")||0;
    if(isNaN(v)||v<0){err.push(inp);return;}
    if(Math.abs(v-avant)>0.004)maj.push({association_id:CA.id,membre_id:inp.getAttribute("data-id"),solde:v,updated_at:new Date().toISOString()});
  });
  if(err.length){_dmMsg("dm-fonds-msg","Montant illisible pour "+err.length+" membre(s) : corrigez les cases en rouge.","e");err.forEach(function(i){i.style.borderColor="var(--red)";});return;}
  if(!maj.length){_dmMsg("dm-fonds-msg","Aucun changement à enregistrer.","w");return;}
  if(!confirm("Enregistrer le fond d'adhésion de départ de "+maj.length+" membre(s) ?\n\nCes montants remplacent le fond actuel de ces membres."))return;
  sb.from("fonds_adhesion").upsert(maj,{onConflict:"association_id,membre_id"}).then(function(r){
    if(r.error){_dmMsg("dm-fonds-msg","Enregistrement refusé : "+esc(r.error.message),"e");return;}
    refreshCache(true).then(function(){rDemarrage();setTimeout(function(){_dmMsg("dm-fonds-msg","✅ Fonds d'adhésion enregistrés pour "+maj.length+" membre(s).","s");},400);});
  });
}

function dmEnregistrerOuverture(){
  if(!CA||!_dmPeutArgent())return;
  var et=window._dmEtat||{caisses:[],opsOuv:{},ouv:{}};
  var date=(E("dm-ouv-date")||{}).value||td();
  var lire=function(id){var v=((E(id)||{}).value||"").trim();return v===""?0:dmMontant(v);};
  var vals={principale:lire("dm-ouv-principale"),cotisations:lire("dm-ouv-cotisations")},perso={};
  et.caisses.forEach(function(c){perso[c.id]=lire("dm-ouv-c-"+c.id);});
  var tous=[vals.principale,vals.cotisations].concat(Object.keys(perso).map(function(k){return perso[k];}));
  if(tous.some(function(v){return isNaN(v)||v<0;})){_dmMsg("dm-ouv-msg","Un montant est illisible ou négatif.","e");return;}
  var ops=[];
  ["principale","cotisations"].forEach(function(k){
    if(vals[k]>0)ops.push(sb.from("soldes_ouverture").upsert({association_id:CA.id,caisse:k,montant:vals[k],date_solde:date,note:"Solde d'ouverture"},{onConflict:"association_id,caisse"}));
    else if(et.ouv[k])ops.push(sb.from("soldes_ouverture").delete().eq("association_id",CA.id).eq("caisse",k));
  });
  et.caisses.forEach(function(c){
    var v=perso[c.id],o=et.opsOuv[c.id];
    if(v>0&&o)ops.push(sb.from("caisse_operations").update({montant:v,date_operation:date}).eq("id",o.id));
    else if(v>0)ops.push(sb.from("caisse_operations").insert({caisse_id:c.id,association_id:CA.id,type:"entree",source:"ouverture",montant:v,description:"Solde d'ouverture",date_operation:date}));
    else if(o)ops.push(sb.from("caisse_operations").delete().eq("id",o.id));
  });
  if(!ops.length){_dmMsg("dm-ouv-msg","Aucun solde à enregistrer.","w");return;}
  Promise.all(ops).then(function(rs){
    var e=rs.find(function(r){return r&&r.error;});
    if(e){_dmMsg("dm-ouv-msg","Enregistrement refusé : "+esc(e.error.message),"e");return;}
    rDemarrage();setTimeout(function(){_dmMsg("dm-ouv-msg","✅ Soldes d'ouverture enregistrés au "+fdD(date)+".","s");},400);
  });
}

// ── Invitations en masse : même règle qu'« Activer l'accès » (ligne utilisateurs role membre + email de bienvenue)
function dmInviter(relance){
  var et=window._dmEtat;if(!et||!CA)return;
  var mon=((typeof CU!=="undefined"&&CU&&CU.email)||"").toLowerCase();
  var cibles=et.membres.filter(function(m){
    if(m.statut!=="actif"||!m.email)return false;
    var e=m.email.toLowerCase().trim();if(e===mon)return false;
    if(!/^[^@\s]+@[^@\s]+\.[a-z]{2,}$/.test(e))return false;
    var u=et.acces[e];
    return relance?(u&&!u.auth_user_id&&u.role==="membre"):!u;
  });
  if(!cibles.length){_dmMsg("dm-inv-msg","Personne à inviter.","w");return;}
  if(!confirm((relance?"Relancer":"Envoyer")+" l'invitation à "+cibles.length+" membre(s) ?\n\n"+cibles.map(function(m){return "• "+m.prenom+" "+m.nom+" — "+m.email;}).join("\n")+"\n\nChacun recevra l'email de bienvenue de "+CA.nom+"."))return;
  var i=0,ok=0,ko=[];
  var suivant=function(){
    if(i>=cibles.length){
      rDemarrage();
      setTimeout(function(){_dmMsg("dm-inv-msg","✅ "+ok+" invitation(s) "+(relance?"relancée(s)":"envoyée(s)")+"."+(ko.length?"<br>Échec : "+ko.map(esc).join(", "):""),ko.length?"w":"s");},400);
      return;
    }
    var m=cibles[i++],email=m.email.toLowerCase().trim();
    _dmMsg("dm-inv-msg","Envoi "+i+" / "+cibles.length+"…","w");
    var p=relance?Promise.resolve({error:null}):sb.from("utilisateurs").insert({association_id:CA.id,email:email,prenom:m.prenom,nom:m.nom,role:"membre",auth_user_id:null});
    p.then(function(r){
      if(r&&r.error){ko.push(m.prenom+" "+m.nom);}
      else{envoyerBienvenue(m.prenom,email);ok++;}
      setTimeout(suivant,350);
    },function(){ko.push(m.prenom+" "+m.nom);setTimeout(suivant,350);});
  };
  suivant();
}

// ── Routage : la page est gérée ici, après l'aiguillage principal
(function(){
  if(typeof G!=="function")return;
  var _G0=G;
  G=function(p){
    var r=_G0.apply(this,arguments);
    if(p==="demarrage"&&E("page-demarrage")&&E("page-demarrage").classList.contains("active")){
      var te=E("page-title");if(te)te.textContent="Démarrage de l'association";
      rDemarrage();
    }
    return r;
  };
})();
