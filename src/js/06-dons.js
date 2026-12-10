// Cache global pour les remboursements de dons
var _donRembData = {dons:[], rembs:[]};

function rDons(){
  if(!CA)return;
  var sym=(typeof getDevSymbol==="function")?getDevSymbol():"€";
  Promise.all([
    sb.from("dons").select("*").eq("association_id",CA.id).limit(500).order("date_don",{ascending:false}),
    sb.from("remboursements").select("*").eq("association_id",CA.id).eq("type","don")
  ]).then(function(rs){
    var dons=rs[0].data||[], rembs=rs[1].data||[];
    _donRembData={dons:dons, rembs:rembs};

    // Remplir tableau liste des dons
    var rMap={};rembs.forEach(function(r){if(!rMap[r.reference_id])rMap[r.reference_id]=[];rMap[r.reference_id].push(r);});
    sH("don-tbody",dons.length?dons.map(function(d){
      var rs2=rMap[d.id]||[],payes=rs2.filter(function(r){return r.statut==="paye";}).length;
      var pct=rs2.length?Math.round(payes/rs2.length*100):0;
      return "<tr><td>"+mChip(d.beneficiaire_id)+"</td><td>"+fmt(d.montant)+" "+sym+"</td><td>"+fdD(d.date_don)+"</td><td>"+(d.motif||"--")+"</td>"+
        '<td><div style="display:flex;align-items:center;gap:8px;min-width:100px"><div class="progress" style="flex:1"><div class="progress-bar" style="width:'+pct+'%"></div></div><span style="font-size:11px;color:var(--text3)">'+payes+"/"+rs2.length+"</span></div></td>"+
        '<td><button class="btn btn-d btn-sm" onclick="delDon(\''+d.id+'\')">Suppr.</button></td></tr>';
    }).join(''):'<tr><td colspan="6"><div class="empty">Aucune enveloppe</div></td></tr>');

    // Peupler les selects du filtre
    var selDon=document.getElementById("don-remb-f-don");
    var selMem=document.getElementById("don-remb-f-membre");
    if(selDon){
      var curDon=selDon.value;
      selDon.innerHTML='<option value="">Toutes les enveloppes</option>'+dons.map(function(d){
        return '<option value="'+d.id+'"'+(curDon===d.id?' selected':'')+'>'+mNm(d.beneficiaire_id)+' — '+fmt(d.montant)+' '+sym+'</option>';
      }).join("");
    }
    if(selMem){
      var curMem=selMem.value;
      var memIds=[...new Set(rembs.map(function(r){return r.membre_id;}))];
      selMem.innerHTML='<option value="">Tous les membres</option>'+memIds.map(function(mid){
        return '<option value="'+mid+'"'+(curMem===mid?' selected':'')+'>'+mNm(mid)+'</option>';
      }).join("");
    }

    // Afficher les remboursements filtrés
    afficherDonRemb(dons, rembs, sym);
  });
}

function filtrerDonRemb(){
  if(!_donRembData)return;
  var sym=(typeof getDevSymbol==="function")?getDevSymbol():"€";
  afficherDonRemb(_donRembData.dons, _donRembData.rembs, sym);
}

function resetFiltresDonRemb(){
  var fs=["don-remb-f-statut","don-remb-f-don","don-remb-f-membre"];
  fs.forEach(function(id){var e=document.getElementById(id);if(e)e.value="";});
  filtrerDonRemb();
}

function afficherDonRemb(dons, rembs, sym){
  sym=sym||(typeof getDevSymbol==="function"?getDevSymbol():"€");
  var fStatut=(document.getElementById("don-remb-f-statut")||{}).value||"";
  var fDon=(document.getElementById("don-remb-f-don")||{}).value||"";
  var fMem=(document.getElementById("don-remb-f-membre")||{}).value||"";
  var today=td();

  var filtered=rembs.filter(function(r){
    if(fDon&&r.reference_id!==fDon)return false;
    if(fMem&&r.membre_id!==fMem)return false;
    var ov=r.statut==="en attente"&&r.echeance<today;
    if(fStatut==="en attente"&&(r.statut!=="en attente"||ov))return false;
    if(fStatut==="retard"&&!ov)return false;
    if(fStatut==="paye"&&r.statut!=="paye")return false;
    return true;
  });

  // Stats
  var total=filtered.length;
  var payes=filtered.filter(function(r){return r.statut==="paye";}).length;
  var enRetard=filtered.filter(function(r){return r.statut==="en attente"&&r.echeance<today;}).length;
  var enAttente=filtered.filter(function(r){return r.statut==="en attente"&&r.echeance>=today;}).length;
  var montantDu=filtered.filter(function(r){return r.statut==="en attente";}).reduce(function(s,r){return s+(+r.montant);},0);
  var montantPaye=filtered.filter(function(r){return r.statut==="paye";}).reduce(function(s,r){return s+(+r.montant);},0);

  sH("don-remb-stats",
    '<div class="stat-card yellow"><div class="stat-label">Total affiché</div><div class="stat-val">'+total+'</div></div>'+
    '<div class="stat-card green"><div class="stat-label">Payés</div><div class="stat-val">'+payes+'</div><div class="stat-sub">'+fmt(montantPaye)+' '+sym+'</div></div>'+
    '<div class="stat-card blue"><div class="stat-label">En attente</div><div class="stat-val">'+enAttente+'</div></div>'+
    '<div class="stat-card red"><div class="stat-label">En retard</div><div class="stat-val">'+enRetard+'</div><div class="stat-sub">'+fmt(montantDu)+' '+sym+' restant</div></div>'
  );

  var tbody=document.getElementById("don-remb-tbody");
  if(!tbody)return;
  if(!filtered.length){
    tbody.innerHTML="<tr><td colspan='6'><div class='empty'>Aucun remboursement"+(fStatut||fDon||fMem?" pour ces filtres":"")+"</div></td></tr>";
    return;
  }

  tbody.innerHTML=filtered.map(function(r){
    var don=dons.find(function(d){return d.id===r.reference_id;});
    var ov=r.statut==="en attente"&&r.echeance<today;
    var badge=r.statut==="paye"
      ?"<span class='badge badge-green'>✓ Payé</span>"
      :(ov?"<span class='badge badge-red'>⚠ En retard</span>":"<span class='badge badge-yellow'>En attente</span>");
    return "<tr style='"+(r.statut==="paye"?"opacity:0.65":"")+"'>"+
      "<td>"+(don?mChip(don.beneficiaire_id)+"<small style='color:var(--text3);display:block;font-size:11px'>"+fmt(don.montant)+" "+sym+(don.motif?" · "+don.motif:"")+"</small>":"--")+"</td>"+
      "<td>"+mChip(r.membre_id)+"</td>"+
      "<td style='font-weight:600'>"+fmt(r.montant)+" "+sym+"</td>"+
      "<td style='color:"+(ov?"var(--red)":"var(--text)")+";font-weight:"+(ov?"600":"400")+"'>"+fdD(r.echeance)+"</td>"+
      "<td>"+badge+"</td>"+
      "<td>"+(r.statut==="en attente"?'<button class="btn btn-s btn-sm" style="color:var(--green)" onclick="payRemb(\''+r.id+'\')">✓ Marquer payé</button>':"—")+"</td>"+
      "</tr>";
  }).join("");
}
// Règle (décision 09/12/2026) : un don ou un prêt est financé par le fonds d'adhésion de chaque membre.
// Si un seul membre n'a pas assez pour sa part, on BLOQUE (« solde insuffisant ») — jamais de solde
// négatif, et plus de plafonnement silencieux à 0 (qui faisait ensuite rembourser plus que retiré).
// Les soldes sont relus en base (pas le cache FC, qui peut être périmé).
function _soldesFondsAdhesion(){
  return sb.from("fonds_adhesion").select("membre_id,solde").eq("association_id",CA.id).then(function(r){
    if(r.error)throw r.error;
    var s={};(r.data||[]).forEach(function(f){s[f.membre_id]=+f.solde||0;});
    return s;
  });
}
function _controleSoldes(membres,part,soldes,quoi){
  var manque=membres.filter(function(m){return (soldes[m.id]||0)+0.004<part;});
  if(!manque.length)return true;
  var sym=getSym();
  alert("Solde insuffisant — "+quoi+" impossible.\n\n"+
    "Chaque membre doit avoir au moins "+fmt(part)+" "+sym+" sur son fonds d'adhésion.\n"+
    manque.length+" membre(s) n'ont pas assez :\n\n"+
    manque.slice(0,15).map(function(m){return "• "+m.prenom+" "+m.nom+" : "+fmt(soldes[m.id]||0)+" "+sym;}).join("\n")+
    (manque.length>15?"\n… et "+(manque.length-15)+" autre(s)":"")+
    "\n\nRien n'a été enregistré.");
  return false;
}
var _addDonEnCours=false;
function addDon(){
  var benefId=gV("don-benef"),montant=+E("don-mt").value,date=E("don-dt").value,motif=gV("don-mo");
  if(!benefId||!montant||!date){alert("Remplissez tous les champs.");return;}
  var actifs=MC.filter(function(m){return m.statut==="actif";});
  var contrib=actifs.filter(function(m){return m.id!==benefId;});
  if(!contrib.length){alert("Pas assez de membres actifs.");return;}
  var part=+(montant/contrib.length).toFixed(2),echeance=addM(date,dRemb());
  if(_addDonEnCours)return;
  _addDonEnCours=true;
  _soldesFondsAdhesion().then(function(soldes){
    if(!_controleSoldes(contrib,part,soldes,"enveloppe")){_addDonEnCours=false;return;}
    sb.from("dons").insert({association_id:CA.id,beneficiaire_id:benefId,montant:montant,date_don:date,motif:motif||null}).select().single().then(function(r){
      if(r.error){_addDonEnCours=false;toastErr("Erreur: "+r.error.message);return;}
      var rembs=contrib.map(function(m){return{association_id:CA.id,membre_id:m.id,type:"don",reference_id:r.data.id,montant:part,echeance:echeance,statut:"en attente"};});
      sb.from("remboursements").insert(rembs).then(function(r2){
        if(r2.error){_addDonEnCours=false;toastErr("Enveloppe créée mais erreur sur les remboursements : "+r2.error.message+". Supprimez cette enveloppe et recommencez.");rDons();return;}
        var ps=contrib.map(function(m){var nv=+((soldes[m.id]||0)-part).toFixed(2);FC[m.id]=nv;return sb.from("fonds_adhesion").upsert({association_id:CA.id,membre_id:m.id,solde:nv},{onConflict:"association_id,membre_id"});});
        Promise.all(ps).then(function(res){
          _addDonEnCours=false;
          var ko=res.filter(function(x){return x&&x.error;}).length;
          if(ko){toastErr("Enveloppe créée, mais "+ko+" fonds d'adhésion n'ont pas pu être débités.");rDons();}
          sH("don-preview","");if(!ko)apresSaisie(null,"dons-liste","✅ Enveloppe enregistrée",["don-benef","don-mt","don-mo"]);
        });
      });
    });
  }).catch(function(e){_addDonEnCours=false;toastErr("Impossible de lire les soldes : "+((e&&e.message)||e)+". Rien n'a été enregistré.");});
}
// Suppression d'un don. Ordre important (incident NGO NDE 09/12/2026) : on SUPPRIME d'abord, on vérifie
// que la suppression a réussi, et seulement ensuite on recrédite les fonds d'adhésion (solde relu en base).
// Avant : recrédit d'abord → chaque tentative ratée recréditait les membres une fois de plus.
var _delDonEnCours={};
function delDon(id){
  if(!confirm("Supprimer cette enveloppe ?"))return;
  if(_delDonEnCours[id])return;
  _delDonEnCours[id]=true;
  function fin(){delete _delDonEnCours[id];}
  sb.from("remboursements").select("*").eq("reference_id",id).eq("association_id",CA.id).then(function(r){
    if(r.error){fin();toastErr("Erreur : "+r.error.message);return;}
    var aRecrediter=(r.data||[]).filter(function(rem){return rem.statut==="en attente";});
    sb.from("remboursements").delete().eq("reference_id",id).eq("association_id",CA.id).select("id").then(function(rr){
      if(rr.error||(rr.data||[]).length!==(r.data||[]).length){
        fin();toastErr("Suppression refusée : rien n'a été modifié"+(rr.error?" ("+rr.error.message+")":" (droits insuffisants)")+".");rDons();return;
      }
      sb.from("dons").delete().eq("id",id).eq("association_id",CA.id).select("id").then(function(rd){
        if(rd.error||!(rd.data||[]).length){
          fin();toastErr("Les remboursements ont été supprimés mais pas l'enveloppe"+(rd.error?" : "+rd.error.message:"")+". Contactez le support.");rDons();return;
        }
        // Don supprimé : on rend aux membres la part encore non remboursée, à partir du solde réel en base
        Promise.all(aRecrediter.map(function(rem){
          return sb.from("fonds_adhesion").select("solde").eq("association_id",CA.id).eq("membre_id",rem.membre_id).maybeSingle().then(function(rf){
            var nv=+(((rf&&rf.data&&+rf.data.solde)||0)+(+rem.montant||0)).toFixed(2);
            return sb.from("fonds_adhesion").upsert({association_id:CA.id,membre_id:rem.membre_id,solde:nv},{onConflict:"association_id,membre_id"}).then(function(ru){if(!ru.error)FC[rem.membre_id]=nv;return ru;});
          });
        })).then(function(res){
          fin();
          var ko=res.filter(function(x){return x&&x.error;}).length;
          if(ko)toastErr("Enveloppe supprimée, mais "+ko+" fonds d'adhésion n'ont pas pu être recrédités.");
          else toastOk("Enveloppe supprimée.");
          rDons();
        });
      });
    });
  });
}
function payRemb(id){
  sb.from("remboursements").update({statut:"paye",date_paiement:td()}).eq("id",id).then(function(){
    sb.from("remboursements").select("*").eq("id",id).eq("association_id",CA.id).single().then(function(r){
      if(!r.data)return;
      var rem=r.data;
      var mt=+rem.montant,mid=rem.membre_id;
      if(mt>0&&mid){
        var nv=(FC[mid]||0)+mt;
        FC[mid]=nv;
        sb.from("fonds_adhesion").upsert(
          {association_id:CA.id,membre_id:mid,solde:nv},
          {onConflict:"association_id,membre_id"}
        ).then(function(){}).catch(function(){});
      }
      // Mettre à jour le cache local et réafficher sans recharger
      var idx=_donRembData.rembs.findIndex(function(x){return x.id===id;});
      if(idx>=0){_donRembData.rembs[idx]=Object.assign({},_donRembData.rembs[idx],{statut:"paye",date_paiement:td()});}
      filtrerDonRemb();
    });
  });
}
function calcInt(cap,type,taux,dur){
  var c=+cap,t=+taux,d=+dur;
  if(type==="annuel")return +(c*(t/100)*(d/12)).toFixed(2);
  if(type==="mensuel")return +(c*(t/100)*d).toFixed(2);
  return +t.toFixed(2);
}
