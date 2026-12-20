// ================================================================
// MODULE PROJETS
// ================================================================

// Charger liste des projets
function rProjets(){
  if(!CA)return;
  var sym=(typeof getDevSymbol==="function")?getDevSymbol():"€";
  sb.from("projets").select("*").eq("association_id",CA.id).order("date",{ascending:false}).then(function(r){
    var projs=r.data||[];
    var tbody=document.getElementById("proj-tbody");
    if(!tbody)return;
    if(!projs.length){tbody.innerHTML="<tr><td colspan='8'><div class='empty'>Aucun projet</div></td></tr>";return;}
    // Charger les participants pour afficher le statut
    sb.from("projets_participants").select("*").eq("association_id",CA.id).then(function(rp){
      var parts=rp.data||[];
      tbody.innerHTML=projs.map(function(p){
        var pp=parts.filter(function(x){return x.projet_id===p.id;});
        var nb=pp.length;
        var qp=nb?+(pp.reduce(function(s,x){return s+(+x.quote_part||0);},0)/nb).toFixed(2):0;
        var tous_ok=nb&&pp.every(function(x){return x.solde_restant<=0;});
        var cloture=p.statut==="cloture";
        var statut=cloture?"<span class='badge badge-gray'>Clôturé</span>":(tous_ok?"<span class='badge badge-green'>Financé</span>":"<span class='badge badge-yellow'>En cours</span>");
        var actions=cloture?"<span style='color:var(--text3);font-size:12px'>--</span>":
          (p.caisse_id&&hasPerm('caisse-detail')?"<button class='btn btn-secondary btn-sm' onclick=\"voirCaisseProjet('"+p.caisse_id+"','"+escH(p.nom).replace(/'/g,"\\'")+"')\">💰 Caisse</button> ":"")+
          "<button class='btn btn-secondary btn-sm' onclick='ouvrirParticipantsProjet(\""+p.id+"\")'>👥 Participants</button> "+
          "<button class='btn btn-primary btn-sm' onclick='cloturerProjet(\""+p.id+"\")'>Clôturer</button> "+
          "<button class='btn btn-d btn-sm' onclick='delProjet(\""+p.id+"\")'>Suppr.</button>";
        return "<tr>"+
          "<td><strong>"+escH(p.nom)+"</strong>"+(p.description?"<br><small style='color:var(--text3)'>"+escH(p.description.substring(0,40))+"...</small>":"")+"</td>"+
          "<td>"+fmt(p.montant_total)+" "+sym+"</td>"+
          "<td>"+nb+" membre(s)</td>"+
          "<td style='color:var(--accent-ink);font-weight:600'>"+fmt(qp)+" "+sym+"</td>"+
          "<td>"+fdD(p.date)+"</td>"+
          "<td>"+(p.reunion_id?'<span class="badge badge-blue">Lié</span>':"--")+"</td>"+
          "<td>"+statut+"</td>"+
          "<td style='display:flex;gap:5px;flex-wrap:wrap'>"+actions+"</td>"+
          "</tr>";
      }).join("");
    });
  });
}

// ── Gérer les participants d'un projet après sa création ──────────
// Retrait : soit on garde le montant total (les quote-parts des autres sont
// recalculées), soit on baisse le total de la part du membre. S'il avait déjà
// versé : remboursement par une sortie de la caisse du projet, ou le montant
// reste acquis au projet (il diminue alors ce que doivent les autres).
// Ajout : inverse (total gardé → quote-parts baissées ; ou total augmenté).
var _PPG={projet:null,parts:[]};
function ouvrirParticipantsProjet(projId){
  if(!CA)return;
  Promise.all([
    sb.from("projets").select("*").eq("id",projId).eq("association_id",CA.id).single(),
    sb.from("projets_participants").select("*").eq("projet_id",projId).eq("association_id",CA.id)
  ]).then(function(rs){
    if(rs[0].error||!rs[0].data){toastErr("Projet introuvable.");return;}
    _PPG.projet=rs[0].data;_PPG.parts=rs[1].data||[];
    _renderParticipantsProjet();
    openMO("modal-proj-parts");
  });
}
function _ppPaye(x){return Math.max(0,+((+x.quote_part||0)-(+x.solde_restant||0)).toFixed(2));}
function _renderParticipantsProjet(){
  var p=_PPG.projet,parts=_PPG.parts,sym=getSym();
  sH("ppg-titre","👥 Participants — "+escH(p.nom));
  var somme=parts.reduce(function(s,x){return s+(+x.quote_part||0);},0);
  sH("ppg-resume","Montant total : <strong>"+fmt(p.montant_total)+" "+sym+"</strong> · "+parts.length+" participant(s) · Reste à répartir entre eux : "+fmt(somme)+" "+sym);
  sH("ppg-liste",parts.length?parts.map(function(x){
    return "<tr><td>"+mNm(x.membre_id)+"</td><td>"+fmt(x.quote_part)+" "+sym+"</td><td style='color:var(--green)'>"+fmt(_ppPaye(x))+" "+sym+"</td><td>"+fmt(x.solde_restant)+" "+sym+"</td>"+
      "<td><button class='btn btn-d btn-sm' onclick='retirerParticipantProjet(\""+x.id+"\")'>Retirer</button></td></tr>";
  }).join(""):"<tr><td colspan='5'><div class='empty'>Aucun participant</div></td></tr>");
  var dejaIds=parts.map(function(x){return x.membre_id;});
  var dispo=MC.filter(function(m){return m.statut==="actif"&&dejaIds.indexOf(m.id)<0;});
  sH("ppg-ajout-sel",dispo.length?dispo.map(function(m){return '<option value="'+m.id+'">'+escH(m.prenom+" "+m.nom)+'</option>';}).join(""):'<option value="">-- Aucun autre membre actif --</option>');
}
function _ppgMode(){var r=document.querySelector('input[name="ppg-mode"]:checked');return r?r.value:"total";}
// Recalcule quote-part et reste dû de chaque participant restant
function _ppgMajParts(rows,nvQp){
  return Promise.all(rows.map(function(x){
    var nvSolde=+Math.max(0,nvQp-_ppPaye(x)).toFixed(2);
    return sb.from("projets_participants").update({quote_part:nvQp,solde_restant:nvSolde}).eq("id",x.id).eq("association_id",CA.id);
  })).then(function(res){
    var err=res.filter(function(r){return r.error;})[0];
    if(err)throw new Error(err.error.message);
  });
}
function _ppgFin(msg){
  toastOk(msg);
  ouvrirParticipantsProjet(_PPG.projet.id);
  rProjets();
}
function retirerParticipantProjet(ppId){
  var p=_PPG.projet,parts=_PPG.parts,sym=getSym();
  var x=parts.find(function(y){return y.id===ppId;});
  if(!x)return;
  if(parts.length<=1){alert("C'est le dernier participant. Utilisez plutôt « Clôturer » ou « Suppr. » sur le projet.");return;}
  var mode=_ppgMode();
  var paye=_ppPaye(x);
  var rembourser=false;
  if(paye>0){
    var ch=prompt(mNm(x.membre_id)+" a déjà versé "+fmt(paye)+" "+sym+".\n\nTapez :\n\"rembourser\" pour lui rendre ce montant (sortie de la caisse du projet)\n\"garder\" pour que ce montant reste acquis au projet (il diminue ce que doivent les autres)","rembourser");
    if(!ch)return;
    ch=ch.trim().toLowerCase();
    if(ch.indexOf("r")===0)rembourser=true;
    else if(ch.indexOf("g")!==0){alert("Choix invalide.");return;}
  }
  var restants=parts.filter(function(y){return y.id!==ppId;});
  var nb=restants.length;
  var somme=parts.reduce(function(s,y){return s+(+y.quote_part||0);},0);
  var acquis=(paye>0&&!rembourser)?paye:0;
  var nvTotal=+p.montant_total,nvQp=null,detail;
  if(mode==="total"){
    nvQp=+((somme-acquis)/nb).toFixed(2);
    detail="Montant total inchangé ("+fmt(nvTotal)+" "+sym+").\nNouvelle quote-part des "+nb+" autres participants : "+fmt(nvQp)+" "+sym+".";
  }else{
    nvTotal=+(nvTotal-(+x.quote_part)+acquis).toFixed(2);
    detail="Montant total ramené à "+fmt(nvTotal)+" "+sym+".\nQuote-part des autres inchangée.";
  }
  var msg="Retirer "+mNm(x.membre_id)+" du projet « "+p.nom+" » ?\n\n"+detail+
    (paye>0?(rembourser?"\n\nRemboursement de "+fmt(paye)+" "+sym+" par une sortie de la caisse du projet.":"\n\nSes "+fmt(paye)+" "+sym+" déjà versés restent acquis au projet."):"");
  if(!confirm(msg))return;
  var etapeCaisse=Promise.resolve();
  if(rembourser){
    if(!p.caisse_id){alert("Ce projet n'a pas de caisse : remboursement impossible ici. Choisissez « garder » ou remboursez manuellement.");return;}
    etapeCaisse=sb.from("caisse_operations").select("type,montant").eq("caisse_id",p.caisse_id).then(function(rc){
      var solde=(rc.data||[]).reduce(function(s,o){return s+(o.type==="entree"?+o.montant:-o.montant);},0);
      if(solde+0.01<paye)throw new Error("La caisse du projet ne contient que "+fmt(solde)+" "+sym+" : remboursement de "+fmt(paye)+" "+sym+" impossible.");
    });
  }
  etapeCaisse.then(function(){
    return sb.from("projets_participants").delete().eq("id",ppId).eq("association_id",CA.id).select("id");
  }).then(function(rd){
    if(rd.error)throw new Error(rd.error.message);
    if(!rd.data||!rd.data.length)throw new Error("Suppression refusée (droits insuffisants).");
    if(!rembourser)return;
    return sb.from("caisse_operations").insert({
      caisse_id:p.caisse_id,association_id:CA.id,type:"sortie",
      source:"Remboursement projet",membre_id:x.membre_id,montant:paye,
      description:"Remboursement à "+mNm(x.membre_id)+" (retrait du projet « "+p.nom+" »)",
      date_operation:td()
    }).then(function(ri){if(ri.error)throw new Error("Participant retiré mais erreur caisse : "+ri.error.message);alerterCommissaire("Remboursement projet « "+p.nom+" »",paye,x.membre_id,"Retrait du participant du projet");});
  }).then(function(){
    return mode==="total"?_ppgMajParts(restants,nvQp):null;
  }).then(function(){
    var qpMoy=+(restants.reduce(function(s,y){return s+(mode==="total"?nvQp:+y.quote_part);},0)/nb).toFixed(2);
    return sb.from("projets").update({montant_total:nvTotal,nb_participants:nb,quote_part:qpMoy}).eq("id",p.id).eq("association_id",CA.id);
  }).then(function(){
    _ppgFin(mNm(x.membre_id)+" retiré du projet.");
  }).catch(function(e){toastErr(e.message||String(e));ouvrirParticipantsProjet(p.id);});
}
function ajouterParticipantProjet(){
  var p=_PPG.projet,parts=_PPG.parts,sym=getSym();
  var mid=gV("ppg-ajout-sel");
  if(!mid){alert("Aucun membre sélectionné.");return;}
  var mode=_ppgMode();
  var nb=parts.length+1;
  var somme=parts.reduce(function(s,y){return s+(+y.quote_part||0);},0);
  var nvTotal=+p.montant_total,nvQp,detail,trop=[];
  if(mode==="total"){
    nvQp=+(somme/nb).toFixed(2);
    parts.forEach(function(y){var ex=+(_ppPaye(y)-nvQp).toFixed(2);if(ex>0)trop.push(mNm(y.membre_id)+" : excédent "+fmt(ex)+" "+sym);});
    detail="Montant total inchangé ("+fmt(nvTotal)+" "+sym+").\nNouvelle quote-part pour les "+nb+" participants : "+fmt(nvQp)+" "+sym+".";
  }else{
    nvQp=parts.length?+(somme/parts.length).toFixed(2):+p.montant_total;
    nvTotal=+(nvTotal+nvQp).toFixed(2);
    detail="Montant total porté à "+fmt(nvTotal)+" "+sym+".\nQuote-part du nouveau membre : "+fmt(nvQp)+" "+sym+" (celle des autres est inchangée).";
  }
  var ech=(parts[0]&&parts[0].date_echeance)||p.date_limite||td();
  if(!confirm("Ajouter "+mNm(mid)+" au projet « "+p.nom+" » ?\n\n"+detail+
    (trop.length?"\n\n⚠ Ont déjà versé plus que la nouvelle quote-part (à leur rendre via la caisse si besoin) :\n"+trop.join("\n"):"")))return;
  sb.from("projets_participants").insert({
    association_id:CA.id,projet_id:p.id,membre_id:mid,quote_part:nvQp,solde_restant:nvQp,date_echeance:ech,mode:"caisse"
  }).then(function(ri){
    if(ri.error)throw new Error(ri.error.message);
    return mode==="total"?_ppgMajParts(parts,nvQp):null;
  }).then(function(){
    return sb.from("projets").update({montant_total:nvTotal,nb_participants:nb,quote_part:nvQp}).eq("id",p.id).eq("association_id",CA.id);
  }).then(function(){
    _ppgFin(mNm(mid)+" ajouté au projet.");
  }).catch(function(e){toastErr(e.message||String(e));ouvrirParticipantsProjet(p.id);});
}

// Charger remboursements des projets
function rProjRemb(){
  if(!CA)return;
  var sym=(typeof getDevSymbol==="function")?getDevSymbol():"€";
  Promise.all([
    sb.from("projets").select("*").eq("association_id",CA.id).order("date",{ascending:false}),
    sb.from("projets_participants").select("*").eq("association_id",CA.id)
  ]).then(function(rs){
    var projs=rs[0].data||[];
    var parts=rs[1].data||[];

    // Remplir le filtre projets
    var sel=document.getElementById("proj-remb-filter");
    if(sel){
      var cur=sel.value;
      sel.innerHTML='<option value="">Tous les projets</option>'+projs.map(function(p){
        return '<option value="'+p.id+'"'+(cur===p.id?' selected':'')+'>'+escH(p.nom)+'</option>';
      }).join("");
    }

    var filtreId=sel?sel.value:"";
    var filtParts=filtreId?parts.filter(function(x){return x.projet_id===filtreId;}):parts;

    var filtreStatut=gV("proj-remb-statut-filter");
    if(filtreStatut){
      var today0=new Date(td());
      filtParts=filtParts.filter(function(x){
        if(x.solde_restant<=0)return filtreStatut==="solde";
        var enRetard0=today0>new Date(x.date_echeance);
        return filtreStatut==="retard"?enRetard0:(filtreStatut==="encours"?!enRetard0:true);
      });
    }

    var tbody=document.getElementById("proj-remb-tbody");
    if(!tbody)return;
    if(!filtParts.length){tbody.innerHTML="<tr><td colspan='8'><div class='empty'>Aucun remboursement</div></td></tr>";return;}

    var projMap={};projs.forEach(function(p){projMap[p.id]=p;});

    tbody.innerHTML=filtParts.map(function(pp){
      var proj=projMap[pp.projet_id]||{};
      var ech=new Date(pp.date_echeance);
      var today=new Date(td());
      var enRetard=pp.solde_restant>0&&today>ech;
      var statut=pp.solde_restant<=0
        ?"<span class='badge badge-green'>Soldé ✓</span>"
        :(enRetard?"<span class='badge badge-red'>En retard</span>":"<span class='badge badge-yellow'>En cours</span>");
      var projNomEsc=escH(proj.nom||"").replace(/'/g,"\\'");
      return "<tr>"+
        "<td><strong>"+escH(proj.nom||"--")+"</strong></td>"+
        "<td>"+mChip(pp.membre_id)+"</td>"+
        "<td>"+fmt(pp.quote_part)+" "+sym+"</td>"+
        "<td style='color:var(--green)'>"+fmt(+(pp.quote_part-pp.solde_restant).toFixed(2))+" "+sym+"</td>"+
        "<td style='color:"+(pp.solde_restant>0?(enRetard?"var(--red)":"var(--accent-ink)"):"var(--text3)")+"'>"+fmt(pp.solde_restant)+" "+sym+"</td>"+
        "<td style='color:"+(enRetard?"var(--red)":"var(--text)")+";'>"+fdD(pp.date_echeance)+(enRetard?" <span style='font-size:10px;background:var(--red);color:#fff;padding:1px 5px;border-radius:4px'>retard</span>":"")+"</td>"+
        "<td>"+statut+"</td>"+
        "<td style='display:flex;gap:5px'>"+(pp.solde_restant>0?
          "<button class='btn btn-secondary btn-sm' style='color:var(--green)' onclick='acomptePP(\""+pp.id+"\","+pp.solde_restant+",\""+pp.membre_id+"\",\""+pp.projet_id+"\",\""+(proj.caisse_id||"")+"\",\""+projNomEsc+"\")'>Acompte</button>"+
          "<button class='btn btn-primary btn-sm' onclick='soldeTotalPP(\""+pp.id+"\","+pp.solde_restant+",\""+pp.membre_id+"\",\""+pp.projet_id+"\",\""+(proj.caisse_id||"")+"\",\""+projNomEsc+"\")'>Solde total</button>"
          :"--")+"</td>"+
        "</tr>";
    }).join("");
  });
}

// Versement d'un membre sur son projet (acompte partiel ou solde total) —
// l'argent entre réellement dans la caisse dédiée du projet.
function acomptePP(ppId, soldeRestant, membreId, projetId, caisseId, projNom){
  var sym=(typeof getDevSymbol==="function")?getDevSymbol():"€";
  var montantStr=prompt("Montant du versement (max "+fmt(soldeRestant)+" "+sym+") :");
  if(!montantStr)return;
  var montant=parseMontant(montantStr);
  if(isNaN(montant)||montant<=0){alert("Montant invalide.");return;}
  if(montant>soldeRestant+0.01){alert("Le montant dépasse le solde restant ("+fmt(soldeRestant)+" "+sym+").");return;}
  _enregistrerVersementProjet(ppId,montant,soldeRestant,membreId,projetId,caisseId,projNom);
}

// Solde le compte en une fois (paiement de la totalité du restant dû)
function soldeTotalPP(ppId, soldeRestant, membreId, projetId, caisseId, projNom){
  var sym=(typeof getDevSymbol==="function")?getDevSymbol():"€";
  if(!confirm("Enregistrer le paiement du solde total : "+fmt(soldeRestant)+" "+sym+" ?"))return;
  _enregistrerVersementProjet(ppId,soldeRestant,soldeRestant,membreId,projetId,caisseId,projNom);
}

function _enregistrerVersementProjet(ppId,montant,soldeRestant,membreId,projetId,caisseId,projNom){
  var nvSolde=+(Math.max(0,soldeRestant-montant)).toFixed(2);
  sb.from("projets_participants").update({solde_restant:nvSolde}).eq("id",ppId).then(function(r){
    if(r.error){toastErr("Erreur: "+r.error.message);return;}
    if(!caisseId){toastOk("Versement enregistré.");rProjRemb();return;}
    sb.from("caisse_operations").insert({
      caisse_id:caisseId,association_id:CA.id,type:"entree",
      source:"Contribution projet",membre_id:membreId,montant:montant,
      description:"Versement projet « "+(projNom||"")+" »"+(nvSolde<=0?" (solde soldé)":""),
      date_operation:td()
    }).then(function(rc){
      if(rc.error){toastErr("Versement enregistré mais erreur caisse: "+rc.error.message);}
      else toastOk("Versement de "+fmt(montant)+" enregistré dans la caisse « "+(projNom||"")+" ».");
      rProjRemb();
    });
  });
}

// Initialiser le formulaire nouveau projet
function initNouveauProjet(){
  if(!CA)return;
  // Remplir membres actifs avec cases à cocher
  var actifs=MC.filter(function(m){return m.statut==="actif";});
  sH("proj-membres",actifs.map(function(m){
    return '<label style="display:flex;align-items:center;gap:8px;padding:8px 12px;background:var(--card);border:1px solid var(--border);border-radius:8px;cursor:pointer">'+
      '<input type="checkbox" class="proj-cb" value="'+m.id+'" onchange="previewProjet()" style="width:16px;height:16px;accent-color:var(--accent)">'+
      '<span>'+mNm(m.id)+'</span>'+
      '</label>';
  }).join(""));
  // Remplir réunions
  sb.from("reunions").select("id,titre,date").eq("association_id",CA.id).order("date",{ascending:false}).then(function(r){
    var sel=document.getElementById("proj-reun");
    if(sel){
      sel.innerHTML='<option value="">-- Aucune --</option>'+(r.data||[]).map(function(ru){
        return '<option value="'+ru.id+'">'+fdD(ru.date)+" — "+escH(ru.titre)+'</option>';
      }).join("");
    }
  });
  // Date par défaut
  var dt=document.getElementById("proj-dt");
  if(dt&&!dt.value)dt.value=td();
  // Délai de paiement par défaut : +3 mois
  var delai=document.getElementById("proj-delai");
  if(delai&&!delai.value){
    var d=new Date((dt&&dt.value)||td());d.setMonth(d.getMonth()+3);
    delai.value=d.toISOString().slice(0,10);
  }
}

// Preview aperçu projet
function previewProjet(){
  var mt=+(document.getElementById("proj-mt")||{value:0}).value||0;
  var cbs=document.querySelectorAll(".proj-cb:checked");
  var nb=cbs.length;
  var sym=(typeof getDevSymbol==="function")?getDevSymbol():"€";
  var prev=document.getElementById("proj-preview");
  if(!prev)return;
  if(!mt||!nb){prev.innerHTML="";return;}
  var qp=+(mt/nb).toFixed(2);
  prev.innerHTML='<div class="alert alert-info">'+
    '<strong>Aperçu :</strong> '+nb+' participant(s) · Quote-part : <strong>'+fmt(qp)+' '+sym+'</strong> · Une caisse « '+escH((document.getElementById("proj-nom")||{}).value||"...")+' » sera créée pour recevoir les versements'+
    '</div>';
}

// Créer un projet — crée aussi une caisse dédiée du même nom, alimentée par
// les versements réels des membres (acompte ou solde total), utilisée pour
// les dépenses du projet, et supprimée à la clôture.
function addProjetP(){
  if(!CA)return;
  var nom=(document.getElementById("proj-nom")||{}).value||"";
  var mt=+(document.getElementById("proj-mt")||{value:0}).value||0;
  var dt=(document.getElementById("proj-dt")||{}).value||td();
  var desc=(document.getElementById("proj-desc")||{}).value||"";
  var reunId=(document.getElementById("proj-reun")||{}).value||null;
  var delaiEl=document.getElementById("proj-delai");
  var echStr=(delaiEl&&delaiEl.value)||"";
  var cbs=document.querySelectorAll(".proj-cb:checked");
  var memIds=Array.from(cbs).map(function(cb){return cb.value;});
  if(!nom){alert("Saisissez un nom de projet.");return;}
  if(!mt||mt<=0){alert("Saisissez un montant valide.");return;}
  if(!memIds.length){alert("Sélectionnez au moins un participant.");return;}
  if(!echStr){alert("Saisissez le délai de paiement.");return;}
  var qp=+(mt/memIds.length).toFixed(2);
  var sym=(typeof getDevSymbol==="function")?getDevSymbol():"€";
  if(!confirm("Créer le projet \""+nom+"\" ?\n"+memIds.length+" participant(s) · "+fmt(qp)+" "+sym+" chacun · Délai de paiement : "+fdD(echStr)+"\n\nUne caisse \""+nom+"\" sera créée automatiquement pour recevoir les versements.")){return;}
  var btn=document.querySelector('[onclick="addProjetP()"]');
  if(btn){btn.disabled=true;btn.textContent="Création…";}
  sb.from("projets").insert({
    association_id:CA.id,
    nom:nom,
    montant_total:mt,
    date:dt,
    description:desc||null,
    reunion_id:reunId||null,
    nb_participants:memIds.length,
    quote_part:qp,
    date_limite:echStr,
    statut:"ouvert"
  }).select().single().then(function(r){
    if(r.error){if(btn){btn.disabled=false;btn.textContent="Créer le projet";}toastErr("Erreur: "+r.error.message);return;}
    var projId=r.data.id;
    // Créer la caisse dédiée au projet
    sb.from("caisses_perso").insert({
      association_id:CA.id,nom:nom,
      description:"Caisse dédiée au projet « "+nom+" »",
      couleur:"#1a9e7a",sources_json:JSON.stringify(["Contribution projet"]),
      projet_id:projId
    }).select().single().then(function(rc){
      if(rc.error){if(btn){btn.disabled=false;btn.textContent="Créer le projet";}toastErr("Erreur caisse: "+rc.error.message);return;}
      var caisseId=rc.data.id;
      sb.from("projets").update({caisse_id:caisseId}).eq("id",projId).then(function(){
        var inserts=memIds.map(function(mid){
          return {
            association_id:CA.id,
            projet_id:projId,
            membre_id:mid,
            quote_part:qp,
            solde_restant:qp,
            date_echeance:echStr,
            mode:"caisse"
          };
        });
        sb.from("projets_participants").insert(inserts).then(function(ri){
          if(btn){btn.disabled=false;btn.textContent="Créer le projet";}
          if(ri.error){alert("Erreur participants: "+ri.error.message);return;}
          toastOk("Projet \""+nom+"\" créé avec sa caisse dédiée.");
          G(hasPerm("projets-liste")?"projets-liste":"dashboard");
        });
      });
    });
  });
}

// Supprimer un projet (abandon complet — à ne pas confondre avec Clôturer,
// qui solde proprement la caisse). Bloqué si la caisse contient encore de
// l'argent, pour éviter de perdre la trace d'un solde non traité.
function delProjet(projId){
  sb.from("projets").select("*").eq("id",projId).eq("association_id",CA.id).single().then(function(r){
    if(!r.data)return;
    var p=r.data;
    var checkSolde=p.caisse_id?sb.from("caisse_operations").select("type,montant").eq("caisse_id",p.caisse_id):Promise.resolve({data:[]});
    checkSolde.then(function(rc){
      var ops=rc.data||[];
      var solde=ops.reduce(function(s,o){return s+(o.type==="entree"?+o.montant:-o.montant);},0);
      if(solde>0.01){
        alert("Cette caisse contient encore "+fmt(solde)+" "+getSym()+". Utilisez plutôt \"Clôturer\" pour rembourser les membres ou transférer ce solde avant suppression.");
        return;
      }
      if(!confirm("Supprimer définitivement le projet \""+p.nom+"\" et sa caisse ?\nCette action est irréversible."))return;
      sb.from("projets").delete().eq("id",projId).then(function(){
        alerterCommissaire("Suppression du projet « "+p.nom+" »",p.montant_total,null,"");
        refreshCache(true);
        rProjets();
      }).catch(sbErr("delete"));
    });
  });
}

// Clôturer un projet : si un solde subsiste dans sa caisse, propose de le
// rembourser aux membres (au prorata de leurs versements) ou de le transférer
// vers une autre caisse, puis supprime la caisse (qui n'a plus lieu d'être
// une fois le projet terminé) tout en conservant l'historique du projet.
function cloturerProjet(projId){
  sb.from("projets").select("*").eq("id",projId).eq("association_id",CA.id).single().then(function(r){
    if(!r.data)return;
    var p=r.data;
    var sym=getSym();
    if(p.statut==="cloture"){alert("Ce projet est déjà clôturé.");return;}
    if(!p.caisse_id){
      if(!confirm("Clôturer le projet \""+p.nom+"\" ?"))return;
      sb.from("projets").update({statut:"cloture",date_cloture:td()}).eq("id",projId).then(function(){rProjets();});
      return;
    }
    sb.from("caisse_operations").select("*").eq("caisse_id",p.caisse_id).then(function(rc){
      var ops=rc.data||[];
      var totE=ops.filter(function(o){return o.type==="entree";}).reduce(function(s,o){return s+(+o.montant);},0);
      var totS=ops.filter(function(o){return o.type==="sortie";}).reduce(function(s,o){return s+(+o.montant);},0);
      var solde=+(totE-totS).toFixed(2);

      function finaliser(details){
        sb.from("projets").update({statut:"cloture",date_cloture:td(),cloture_details:details}).eq("id",projId).then(function(){
          sb.from("caisses_perso").delete().eq("id",p.caisse_id).then(function(){
            toastOk("Projet \""+p.nom+"\" clôturé.");
            rProjets();
          });
        });
      }

      if(solde<=0.01){
        if(!confirm("Clôturer le projet \""+p.nom+"\" ?\nSolde de la caisse : "+fmt(solde)+" "+sym+" (rien à répartir).\n\nLa caisse sera supprimée."))return;
        finaliser("Aucun solde à la clôture.");
        return;
      }

      var choix=prompt(
        "Clôture du projet \""+p.nom+"\"\nSolde restant dans la caisse : "+fmt(solde)+" "+sym+"\n\n"+
        "Tapez :\n\"rembourser\" pour répartir ce solde entre les membres, au prorata de leurs versements\n\"transfert\" pour le transférer vers une autre caisse",
        "rembourser"
      );
      if(!choix)return;
      choix=choix.trim().toLowerCase();

      if(choix.indexOf("t")===0){
        sb.from("caisses_perso").select("id,nom").eq("association_id",CA.id).neq("id",p.caisse_id).then(function(rcx){
          var autres=rcx.data||[];
          if(!autres.length){alert("Aucune autre caisse disponible pour le transfert.");return;}
          var liste=autres.map(function(c,i){return (i+1)+". "+c.nom;}).join("\n");
          var choixNum=prompt("Vers quelle caisse transférer les "+fmt(solde)+" "+sym+" ?\n\n"+liste,"1");
          if(!choixNum)return;
          var idx=parseInt(choixNum,10)-1;
          var cible=autres[idx];
          if(!cible){alert("Choix invalide.");return;}
          sb.from("caisse_operations").insert({
            caisse_id:cible.id,association_id:CA.id,type:"entree",
            source:"Transfert clôture projet",membre_id:null,montant:solde,
            description:"Transfert du solde de clôture du projet « "+p.nom+" »",
            date_operation:td()
          }).then(function(ri){
            if(ri.error){toastErr("Erreur transfert: "+ri.error.message);return;}
            finaliser("Solde de "+fmt(solde)+" "+sym+" transféré vers la caisse « "+cible.nom+" » le "+fdD(td())+".");
          });
        });
        return;
      }

      // Remboursement proportionnel aux versements de chaque membre
      var parMembre={};
      ops.filter(function(o){return o.type==="entree"&&o.membre_id;}).forEach(function(o){
        parMembre[o.membre_id]=(parMembre[o.membre_id]||0)+(+o.montant);
      });
      var membreIds=Object.keys(parMembre);
      if(!membreIds.length){alert("Aucun versement de membre identifiable pour calculer un remboursement proportionnel. Utilisez le transfert vers une autre caisse.");return;}
      var totContrib=membreIds.reduce(function(s,mid){return s+parMembre[mid];},0);
      var reparti=0,details=[];
      membreIds.forEach(function(mid,i){
        var part=(i===membreIds.length-1)?+(solde-reparti).toFixed(2):+((parMembre[mid]/totContrib)*solde).toFixed(2);
        reparti+=part;
        var mb=MC.find(function(x){return x.id===mid;});
        details.push((mb?mb.prenom+" "+mb.nom:mid)+" : "+fmt(part)+" "+sym);
      });
      if(!confirm("Remboursement proposé (au prorata des versements) :\n\n"+details.join("\n")+"\n\nConfirmer et clôturer le projet ?"))return;
      finaliser("Solde de "+fmt(solde)+" "+sym+" remboursé aux membres le "+fdD(td())+" : "+details.join(", ")+".");
    });
  });
}

function escH(s){return String(s||"").replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;");}


function exportData(){
  if(!CA)return;
  var aid=CA.id;
  var tables=[
    "membres","cotisations","adhesions","retards","amendes",
    "reunions","dons","remboursements","sorties_caisse","virements_cotisation",
    "fonds_adhesion","projets","projets_participants","acomptes_projets",
    "prets","prets_interets","declarations_paiement",
    "tontines","tontine_membres","tontine_cotisations",
    "tontine_tirage","tontine_distributions","tontine_echanges"
  ];
  var btn=E("backup-export-btn");
  if(btn){btn.disabled=true;btn.textContent="⏳ Export en cours…";}
  var result={
    _nkap_backup:true,
    _version:"2.0",
    _date:new Date().toISOString(),
    _association_nom:CA.nom||"",
    association:CA
  };
  var ps=tables.map(function(tb){
    return sb.from(tb).select("*").eq("association_id",aid)
      .then(function(r){result[tb]=r.data||[];})
      .catch(function(){result[tb]=[];});
  });
  Promise.all(ps).then(function(){
    var json=JSON.stringify(result,null,2);
    var a=document.createElement("a");
    a.href="data:application/json;charset=utf-8,"+encodeURIComponent(json);
    var dateStr=new Date().toISOString().slice(0,10);
    a.download="nkap-sauvegarde-"+(CA.nom||"assoc").replace(/\s+/g,"-").toLowerCase()+"-"+dateStr+".json";
    a.click();
    if(btn){btn.disabled=false;btn.textContent="📤 Exporter la sauvegarde";}
    // Log dans l'UI
    var log=E("backup-log");
    if(log){
      var total=tables.reduce(function(s,t){return s+(result[t]?result[t].length:0);},0);
      log.innerHTML='<div class="alert alert-success" style="font-size:12px">✅ Export réussi le '+new Date().toLocaleString('fr-FR')+' — '+total+' enregistrements exportés sur '+tables.length+' tables.</div>';
    }
  });
}

function importData(){
  var input=document.createElement("input");
  input.type="file";input.accept=".json";
  input.onchange=function(ev){
    var file=ev.target.files[0];
    if(!file)return;
    var reader=new FileReader();
    reader.onload=function(e){
      var txt=e.target.result;
      var data;
      try{data=JSON.parse(txt);}
      catch(err){alert("❌ Fichier JSON invalide.");return;}
      if(!data._nkap_backup&&!data._mboa_backup){
        if(!confirm("⚠️ Ce fichier ne semble pas être une sauvegarde Nkap. standard.\nContinuer quand même ?"))return;
      }
      // Aperçu avant import
      var tables=[
        "membres","cotisations","adhesions","retards","amendes",
        "reunions","dons","remboursements","sorties_caisse","virements_cotisation",
        "fonds_adhesion","projets","projets_participants","acomptes_projets",
        "prets","prets_interets","declarations_paiement",
        "tontines","tontine_membres","tontine_cotisations",
        "tontine_tirage","tontine_distributions","tontine_echanges"
      ];
      var apercu=tables.map(function(t){return t+": "+(data[t]?data[t].length+" enreg.":"absent");}).join("\n");
      var dateBackup=data._date?new Date(data._date).toLocaleString('fr-FR'):"inconnue";
      var msg="📦 Sauvegarde du : "+dateBackup+"\n"
        +"Association : "+(data._association_nom||"?")+"\n\n"
        +"Données trouvées :\n"+apercu+"\n\n"
        +"⚠️ ATTENTION : cette opération va AJOUTER les données manquantes.\n"
        +"Les données existantes ne seront PAS supprimées.\n\n"
        +"Confirmer la restauration ?";
      if(!confirm(msg))return;
      lancerImport(data,tables);
    };
    reader.readAsText(file);
  };
  input.click();
}

async function lancerImport(data, tables){
  var btn=E("backup-import-btn");
  var log=E("backup-log");
  if(btn){btn.disabled=true;btn.textContent="⏳ Restauration…";}
  if(log)log.innerHTML='<div class="alert alert-info" style="font-size:12px">⏳ Restauration en cours…</div>';
  var aid=CA.id;
  var total=0,erreurs=0;
  for(var i=0;i<tables.length;i++){
    var tb=tables[i];
    var rows=data[tb];
    if(!rows||!rows.length)continue;
    // Forcer l'association_id courant sur chaque ligne
    var rowsFixed=rows.map(function(r){return Object.assign({},r,{association_id:aid});});
    // Upsert par batch de 50
    for(var j=0;j<rowsFixed.length;j+=50){
      var batch=rowsFixed.slice(j,j+50);
      var r=await sb.from(tb).upsert(batch,{onConflict:"id",ignoreDuplicates:true});
      if(r.error){erreurs++;console.warn("Import "+tb+" erreur:",r.error.message);}
      else total+=batch.length;
    }
  }
  if(btn){btn.disabled=false;btn.textContent="📥 Importer une sauvegarde";}
  if(log){
    if(erreurs>0){
      log.innerHTML='<div class="alert alert-error" style="font-size:12px">⚠️ Restauration partielle : '+total+' enreg. restaurés, '+erreurs+' erreurs. Vérifiez la console.</div>';
    } else {
      log.innerHTML='<div class="alert alert-success" style="font-size:12px">✅ Restauration réussie : '+total+' enregistrements restaurés le '+new Date().toLocaleString('fr-FR')+'.</div>';
    }
  }
  setTimeout(function(){G('dashboard');},1500);
}




