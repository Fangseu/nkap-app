// ── Enveloppes : enregistrement, versement séparé, confirmation du bénéficiaire (19/12/2026) ──
// 1. On enregistre l'enveloppe : statut « a_verser », rien n'est débité, aucun remboursement.
// 2. Le trésorier (ou le président) clique « Verser » le jour de la remise : fonction SQL
//    verser_enveloppe (une transaction) → contrôle des soldes, débit du fonds d'adhésion des autres
//    membres actifs, remboursements avec échéance comptée depuis le versement.
// 3. Le bénéficiaire confirme la réception depuis son espace (don_confirmer_reception).
// Annuler une enveloppe pas encore versée ne touche à aucun solde.
// sql/2026-12-19_enveloppes_versement.sql

function envPeutVerser(){
  var r=window._roleInBureau;
  if(r==="secretaire"||r==="commissaire")return false;
  if(window._supportActif&&window._supportMode==="consultation")return false;
  return typeof isAdmin!=="function"||isAdmin();
}

// Aperçu du formulaire
prvDon=function(){
  var mt=+(E("don-mt")||{}).value||0,benef=(E("don-benef")||{}).value;
  var contrib=MC.filter(function(m){return m.statut==="actif"&&m.id!==benef;});
  if(!mt||!contrib.length){sH("don-preview","");return;}
  var part=+(mt/contrib.length).toFixed(2);
  sH("don-preview",'<div class="alert alert-info">Au versement, '+contrib.length+" membre(s) contribueront chacun <strong>"+fmt(part)+' '+getSym()+"</strong> sur leur fonds d'adhésion — délai de remboursement : "+dRemb()+" mois à partir du versement.</div>");
};
previewDon=prvDon;

// Enregistrement : rien n'est débité
var _addDonEnCours=false;
addDon=function(){
  var benefId=gV("don-benef"),montant=+E("don-mt").value,date=E("don-dt").value,motif=gV("don-mo");
  // Circonstance + carte de soutien liée (70-cartes-enveloppes.js)
  var circ=gV("don-circ")||null,avecCarte=!!(E("don-carte")&&E("don-carte").checked);
  if(!motif&&circ&&typeof NK_CARTES!=="undefined"&&NK_CARTES[circ])motif=NK_CARTES[circ].nom;
  if(!benefId||!montant||!date){alert("Remplissez tous les champs.");return;}
  if(montant<=0){alert("Montant invalide.");return;}
  var contrib=MC.filter(function(m){return m.statut==="actif"&&m.id!==benefId;});
  if(!contrib.length){alert("Pas assez de membres actifs.");return;}
  if(_addDonEnCours)return;
  _addDonEnCours=true;
  var part=+(montant/contrib.length).toFixed(2);
  _soldesFondsAdhesion().then(function(soldes){
    var manque=contrib.filter(function(m){return (soldes[m.id]||0)+0.004<part;});
    if(manque.length&&!confirm("Attention : "+manque.length+" membre(s) n'ont pas aujourd'hui "+fmt(part)+" "+getSym()+" sur leur fonds d'adhésion :\n\n"+
        manque.slice(0,10).map(function(m){return "• "+m.prenom+" "+m.nom+" : "+fmt(soldes[m.id]||0)+" "+getSym();}).join("\n")+
        (manque.length>10?"\n… et "+(manque.length-10)+" autre(s)":"")+
        "\n\nL'enveloppe peut être enregistrée, mais le versement sera refusé tant que leurs soldes ne suffisent pas.\nEnregistrer quand même ?")){
      _addDonEnCours=false;return;
    }
    return sb.from("dons").insert({association_id:CA.id,beneficiaire_id:benefId,montant:montant,date_don:date,motif:motif||null,circonstance:circ,statut:"a_verser"}).select().single().then(function(r){
      _addDonEnCours=false;
      if(r.error){toastErr("Erreur : "+r.error.message);return;}
      sH("don-preview","");
      ["don-benef","don-mt","don-mo","don-circ"].forEach(function(id){var el=E(id);if(el)el.value="";});
      if(typeof envCarteZone==="function")envCarteZone();
      if(avecCarte&&typeof envCarteOuvrir==="function")envCarteOuvrir(r.data,circ);
      if(envPeutVerser()&&date<=td()&&confirm("✅ Enveloppe enregistrée (à verser).\n\nLa remettez-vous maintenant ? Les fonds d'adhésion seront débités aujourd'hui."+(avecCarte?"\n\nLa carte de soutien n'a pas encore de mots : elle restera ouverte pour que les membres signent, puis vous la remettrez depuis la Discussion.":""))){
        if(hasPerm("dons-liste"))G("dons-liste");
        envOuvrirVersement(r.data.id);
        return;
      }
      apresSaisie(null,"dons-liste","✅ Enveloppe enregistrée — à verser",[]);
    });
  }).catch(function(e){_addDonEnCours=false;toastErr("Impossible de lire les soldes : "+((e&&e.message)||e));});
};

// Suppression : une enveloppe pas encore versée s'annule sans toucher aux soldes
var _delDonVerse=delDon;
delDon=function(id){
  sb.from("dons").select("id,statut").eq("id",id).eq("association_id",CA.id).maybeSingle().then(function(r){
    if(r.error||!r.data){toastErr("Enveloppe introuvable.");rDons();return;}
    if(r.data.statut!=="a_verser"){_delDonVerse(id);return;}
    if(!confirm("Annuler cette enveloppe pas encore versée ?\n(Aucun solde n'est touché.)"))return;
    sb.from("dons").delete().eq("id",id).eq("statut","a_verser").select("id").then(function(rd){
      if(rd.error||!(rd.data||[]).length){toastErr("Annulation refusée"+(rd.error?" : "+rd.error.message:" (déjà versée ou droits insuffisants)")+".");}
      else toastOk("Enveloppe annulée.");
      rDons();
    });
  });
};

// Fenêtre de versement
function envOuvrirVersement(id){
  sb.from("dons").select("*").eq("id",id).eq("association_id",CA.id).maybeSingle().then(function(r){
    var d=r.data;
    if(!d){toastErr("Enveloppe introuvable.");return;}
    if(d.statut!=="a_verser"){toastErr("Cette enveloppe est déjà versée.");rDons();return;}
    var contrib=MC.filter(function(m){return m.statut==="actif"&&m.id!==d.beneficiaire_id;});
    var part=contrib.length?+(d.montant/contrib.length).toFixed(2):0;
    _soldesFondsAdhesion().then(function(soldes){
      var manque=contrib.filter(function(m){return (soldes[m.id]||0)+0.004<part;});
      var old=E("nk-env-verser");if(old)old.remove();
      var w=document.createElement("div");
      w.id="nk-env-verser";
      w.style.cssText="position:fixed;inset:0;background:rgba(0,0,0,.45);z-index:9000;display:flex;align-items:center;justify-content:center;padding:16px";
      w.innerHTML='<div class="card" style="max-width:440px;width:100%;margin:0">'+
        '<div class="card-title">💸 Verser l\'enveloppe</div>'+
        '<div style="font-size:14px;margin-bottom:10px">'+esc(mNm(d.beneficiaire_id))+' · <strong>'+fmt(d.montant)+' '+getSym()+'</strong>'+(d.motif?' · '+esc(d.motif):'')+'</div>'+
        '<div class="form-group"><label>Date de remise</label><input type="date" id="nk-env-date" value="'+td()+'" max="'+td()+'"></div>'+
        '<div class="alert alert-info" style="margin-top:10px">'+contrib.length+' membre(s) seront débités de <strong>'+fmt(part)+' '+getSym()+'</strong> sur leur fonds d\'adhésion. Délai de remboursement : '+dRemb()+' mois à partir de cette date. Le bénéficiaire devra confirmer la réception.</div>'+
        (manque.length?'<div class="alert alert-danger" style="margin-top:8px">⚠ '+manque.length+' membre(s) n\'ont pas assez : '+manque.slice(0,8).map(function(m){return esc(m.prenom+" "+m.nom)+" ("+fmt(soldes[m.id]||0)+")";}).join(", ")+(manque.length>8?"…":"")+'. Le versement sera refusé.</div>':'')+
        '<div style="display:flex;gap:8px;justify-content:flex-end;margin-top:14px">'+
          '<button class="btn btn-s" onclick="envFermerVersement()">Annuler</button>'+
          '<button class="btn btn-primary" id="nk-env-ok" onclick="envConfirmerVersement(\''+escJs(d.id)+'\')">Confirmer le versement</button>'+
        '</div></div>';
      document.body.appendChild(w);
    }).catch(function(e){toastErr("Impossible de lire les soldes : "+((e&&e.message)||e));});
  });
}
function envFermerVersement(){var w=E("nk-env-verser");if(w)w.remove();}
function envConfirmerVersement(id){
  var date=(E("nk-env-date")||{}).value||td();
  var b=E("nk-env-ok");if(b){if(b.disabled)return;b.disabled=true;b.textContent="Versement…";}
  sb.rpc("verser_enveloppe",{p_don:id,p_date:date}).then(function(r){
    if(r.error){
      if(b){b.disabled=false;b.textContent="Confirmer le versement";}
      alert("Versement refusé :\n\n"+r.error.message+"\n\nRien n'a été débité.");
      return;
    }
    envFermerVersement();
    // soldes relus (le cache FC sert ailleurs)
    _soldesFondsAdhesion().then(function(s){Object.keys(s).forEach(function(k){FC[k]=s[k];});}).catch(function(){});
    toastOk("✅ Enveloppe versée — "+r.data.contributeurs+" membre(s) débités de "+fmt(r.data.part)+" "+getSym()+".");
    rDons();
  });
}

// Liste des enveloppes + page des remboursements (filtres de 06 conservés)
rDons=function(){
  if(!CA)return;
  var sym=getSym();
  Promise.all([
    sb.from("dons").select("*").eq("association_id",CA.id).order("date_don",{ascending:false}),
    sb.from("remboursements").select("*").eq("association_id",CA.id).eq("type","don")
  ]).then(function(rs){
    var dons=rs[0].data||[],rembs=rs[1].data||[];
    _donRembData={dons:dons,rembs:rembs};
    var peut=envPeutVerser();
    var rMap={};rembs.forEach(function(r){(rMap[r.reference_id]=rMap[r.reference_id]||[]).push(r);});
    // à verser d'abord
    var tri=dons.filter(function(d){return d.statut==="a_verser";}).concat(dons.filter(function(d){return d.statut!=="a_verser";}));
    sH("don-tbody",tri.length?tri.map(function(d){
      var aVerser=d.statut==="a_verser";
      var statut=aVerser?'<span class="badge badge-yellow">⏳ À verser</span>':
        '<span class="badge badge-green">✅ Versée</span>'+
        (d.confirme_par_beneficiaire===true?'<div style="font-size:11px;color:var(--green);margin-top:3px">👍 Reçu confirmé le '+fdD(d.date_confirmation)+'</div>':
         d.confirme_par_beneficiaire===false?'<div style="font-size:11px;color:var(--orange,#e8913a);margin-top:3px">⏳ Réception non confirmée</div>':'');
      var rs2=rMap[d.id]||[],payes=rs2.filter(function(r){return r.statut==="paye";}).length;
      var pct=rs2.length?Math.round(payes/rs2.length*100):0;
      var remb=aVerser?'<span style="font-size:12px;color:var(--text3)">au versement</span>':
        '<div style="display:flex;align-items:center;gap:8px;min-width:100px"><div class="progress" style="flex:1"><div class="progress-bar" style="width:'+pct+'%"></div></div><span style="font-size:11px;color:var(--text3)">'+payes+"/"+rs2.length+"</span></div>";
      var act=(aVerser&&peut?'<button class="btn btn-primary btn-sm" onclick="envOuvrirVersement(\''+escJs(d.id)+'\')">💸 Verser</button> ':'')+
        '<button class="btn btn-d btn-sm" onclick="delDon(\''+escJs(d.id)+'\')">'+(aVerser?"Annuler":"Suppr.")+'</button>';
      return "<tr"+(aVerser?' style="background:var(--yellow-light,rgba(245,200,66,.08))"':'')+"><td>"+mChip(d.beneficiaire_id)+"</td><td>"+fmt(d.montant)+" "+sym+"</td><td>"+fdD(d.date_don)+(aVerser?'<div style="font-size:11px;color:var(--text3)">prévue</div>':'')+"</td><td>"+esc(d.motif||"--")+"</td><td>"+statut+"</td><td>"+remb+"</td><td style=\"white-space:nowrap\">"+act+"</td></tr>";
    }).join(""):'<tr><td colspan="7"><div class="empty">Aucune enveloppe</div></td></tr>');

    var verses=dons.filter(function(d){return d.statut!=="a_verser";});
    var selDon=E("don-remb-f-don"),selMem=E("don-remb-f-membre");
    if(selDon){
      var curDon=selDon.value;
      selDon.innerHTML='<option value="">Toutes les enveloppes</option>'+verses.map(function(d){
        return '<option value="'+d.id+'"'+(curDon===d.id?" selected":"")+">"+esc(mNm(d.beneficiaire_id))+" — "+fmt(d.montant)+" "+sym+"</option>";
      }).join("");
    }
    if(selMem){
      var curMem=selMem.value;
      var ids=Array.from(new Set(rembs.map(function(r){return r.membre_id;})));
      selMem.innerHTML='<option value="">Tous les membres</option>'+ids.map(function(mid){
        return '<option value="'+mid+'"'+(curMem===mid?" selected":"")+">"+esc(mNm(mid))+"</option>";
      }).join("");
    }
    afficherDonRemb(dons,rembs,sym);
  });
};

// ── Espace membre : enveloppes à confirmer ─────────────────────────────────
function donConfirmerReception(id,lib){
  if(!confirm("Confirmer avoir reçu l'enveloppe de "+lib+" ?\n\nConfirmez seulement si elle vous a bien été remise. Cette confirmation est visible par le bureau."))return;
  sb.rpc("don_confirmer_reception",{p_id:id}).then(function(r){
    if(r.error){toastErr("Erreur : "+r.error.message);return;}
    toastOk(r.data&&r.data.deja?"Déjà confirmé.":"✅ Réception confirmée, merci.");
    document.querySelectorAll('[data-env-conf="'+id+'"]').forEach(function(el){el.remove();});
    document.querySelectorAll(".mb-env-conf").forEach(function(c){if(!c.querySelector("[data-env-conf]"))c.remove();});
  });
}
function envCarteAConfirmer(mid,aid){
  if(!mid||!aid||!window.sb)return;
  sb.from("dons").select("id,montant,motif,date_versement").eq("association_id",aid).eq("beneficiaire_id",mid).eq("statut","verse").eq("confirme_par_beneficiaire",false).then(function(r){
    var l=(r&&r.data)||[];
    document.querySelectorAll(".mb-env-conf").forEach(function(c){c.remove();});
    if(!l.length)return;
    var sym=getSym();
    var html='<div class="card mb-env-conf" style="margin-bottom:14px;border:2px solid var(--orange,#e8913a)">'+
      '<div class="card-title">✉️ Enveloppe à confirmer</div>'+
      '<div style="font-size:13px;color:var(--text2);margin-bottom:8px">Le bureau a enregistré la remise. Confirmez que vous l\'avez bien reçue.</div>'+
      l.map(function(d){
        var lib=fmt(d.montant)+" "+sym;
        return '<div data-env-conf="'+d.id+'" style="display:flex;justify-content:space-between;align-items:center;gap:10px;padding:8px 0;border-top:1px solid var(--border)">'+
          '<div><strong>'+lib+'</strong><div style="font-size:12px;color:var(--text3)">'+(d.date_versement?"remise le "+fdD(d.date_versement):"")+(d.motif?" · "+esc(d.motif):"")+'</div></div>'+
          '<button class="btn btn-primary btn-sm" onclick="donConfirmerReception(\''+escJs(d.id)+'\',\''+escJs(lib)+'\')">J\'ai bien reçu</button></div>';
      }).join("")+'</div>';
    ["mbt-accueil","mbt-finances"].forEach(function(p){
      var z=E(p);if(z)z.insertAdjacentHTML("afterbegin",html);
    });
  });
}
(function(){
  if(typeof renderMembrePortal!=="function")return;
  var _rmpEnv=renderMembrePortal;
  renderMembrePortal=function(m,mid,aid){
    var res=_rmpEnv.apply(this,arguments);
    try{envCarteAConfirmer(mid,aid);}catch(e){}
    return res;
  };
})();
