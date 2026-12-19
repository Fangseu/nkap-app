// ================================================================
// Vente Argent : demandes depuis l'espace membre, caisse visible des membres,
// frais de garantie (depuis le 19/12/2026, sql/2026-12-19_vente_argent_membres.sql)
// Règle de l'association : CA.regle_va = {type,taux,duree_max,frais_pct,demandes_membres}
// Accorder une vente (demande ou saisie du trésorier) = RPC va_octroyer_pret (une transaction :
// contrôle du disponible, prêt, intérêts au fonds, frais dans la caisse « Frais Vente Argent »).
// Les membres ne voient que des totaux de la caisse, jamais qui a emprunté combien.
// ================================================================
var VA_FORMULES={precompte:"Intérêt précompté",annuel:"Taux annuel",mensuel:"Taux mensuel",fixe:"Montant fixe"};

// Même calcul que la base (va_calcul) et que calcInt
function vaCalcul(cap,type,taux,dur){
  cap=+cap||0;taux=+taux||0;dur=Math.max(1,+dur||1);
  var i=type==="annuel"||type==="precompte"?cap*taux/100*dur/12:type==="mensuel"?cap*taux/100*dur:taux;
  i=Math.round(i*100)/100;
  var pre=type==="precompte";
  return {interets:i,net:pre?Math.round((cap-i)*100)/100:cap,aRendre:pre?cap:Math.round((cap+i)*100)/100,
    mensualite:pre?Math.round(cap/dur*100)/100:Math.round((cap+i)/dur*100)/100};
}
function vaFrais(interets,regle){
  var p=Math.min(100,Math.max(0,+((regle||{}).frais_pct)||0));
  var f=Math.round(interets*p)/100;
  return {pct:p,frais:f,fonds:Math.round((interets-f)*100)/100};
}
function vaRegleOk(r){return !!(r&&VA_FORMULES[r.type]&&r.taux!==null&&r.taux!==undefined&&r.taux!==""&&+r.taux>=0);}
function _vaLibTaux(r,sym){return r.type==="fixe"?fmt(+r.taux)+" "+sym+" d'intérêts":(+r.taux)+" % "+(r.type==="mensuel"?"par mois":"par an");}

// ── Configuration (onglet Règles d'argent)
function chargerConfVA(r){
  if(!E("conf-va-type"))return;
  r=r||{};
  E("conf-va-type").value=VA_FORMULES[r.type]?r.type:"";
  E("conf-va-taux").value=r.taux!=null?r.taux:"";
  E("conf-va-duree-max").value=r.duree_max||12;
  E("conf-va-frais").value=r.frais_pct!=null?r.frais_pct:0;
  E("conf-va-demandes").checked=!!r.demandes_membres;
  majConfVA();
}
// undefined = pas de formulaire ; false = invalide ; null = pas de règle ; sinon l'objet
function lireConfVA(){
  if(!E("conf-va-type"))return undefined;
  var type=E("conf-va-type").value;
  var dem=E("conf-va-demandes").checked;
  if(!type){if(dem)return false;return null;}
  var taux=E("conf-va-taux").value,dmax=+E("conf-va-duree-max").value,frais=+(E("conf-va-frais").value||0);
  if(taux===""||+taux<0||!(dmax>=1&&dmax<=120)||frais<0||frais>100)return false;
  return {type:type,taux:+taux,duree_max:Math.round(dmax),frais_pct:frais,demandes_membres:dem};
}
function majConfVA(){
  if(!E("conf-va-type"))return;
  var type=E("conf-va-type").value,sym=getSym();
  var lb=E("conf-va-taux-label");
  if(lb)lb.textContent=type==="fixe"?"Montant des intérêts ("+sym+")":type==="mensuel"?"Taux mensuel (%)":"Taux annuel (%)";
  ["conf-va-taux","conf-va-duree-max","conf-va-frais"].forEach(function(id){var x=E(id);if(x)x.disabled=!type;});
  var ex=E("conf-va-exemple");if(!ex)return;
  var r=lireConfVA();
  if(r===null){ex.innerHTML="Sans conditions fixées, le trésorier choisit la formule à chaque vente et les membres ne peuvent pas faire de demande.";return;}
  if(r===false){ex.innerHTML='<span style="color:var(--red)">'+(E("conf-va-demandes").checked&&!type?"Choisissez une formule pour ouvrir les demandes aux membres.":"Vérifiez le taux, la durée (1 à 120 mois) et les frais (0 à 100 %).")+'</span>';return;}
  var d=Math.min(6,r.duree_max),c=vaCalcul(1000,r.type,r.taux,d),f=vaFrais(c.interets,r);
  ex.innerHTML="Exemple : 1 000 "+sym+" sur "+d+" mois → intérêts <b>"+fmt(c.interets)+" "+sym+"</b>"+
    (f.frais>0?" (dont <b>"+fmt(f.frais)+" "+sym+"</b> de frais de garantie pour l'association, "+fmt(f.fonds)+" "+sym+" pour les déposants)":"")+
    ". Le membre reçoit <b>"+fmt(c.net)+" "+sym+"</b> et rend <b>"+fmt(c.aRendre)+" "+sym+"</b>.";
}

// ── Espace membre : caisse (totaux seulement), ma vente d'argent, mes demandes
function vaZoneMembreExtra(mid,aid,sym){
  var zc=E("mb-va-caisse"),zv=E("mb-va-vente");if(!zc&&!zv)return;
  var regleP=(typeof CA!=="undefined"&&CA&&CA.id===aid&&("regle_va" in CA))?Promise.resolve(CA.regle_va):
    sb.from("associations").select("regle_va").eq("id",aid).maybeSingle().then(function(r){return r&&r.data?r.data.regle_va:null;});
  Promise.all([
    sb.from("va_depots").select("montant").eq("association_id",aid),
    sb.from("va_retraits").select("montant").eq("association_id",aid),
    sb.from("va_prets").select("id,capital,statut,emprunteur_id,interets,net_recu,mensualite,date_octroi,date_echeance,type_taux,confirme_par_beneficiaire,date_confirmation").eq("association_id",aid),
    sb.from("va_fond_interets").select("montant,cloture").eq("association_id",aid),
    sb.from("va_demandes_pret").select("*").eq("association_id",aid).eq("membre_id",mid).order("created_at",{ascending:false}).limit(10),
    sb.from("va_retraits").select("id,montant,date_retrait,confirme_par_beneficiaire").eq("association_id",aid).eq("membre_id",mid).eq("confirme_par_beneficiaire",false),
    regleP
  ]).then(function(rs){
    window._vaZoneCtx={mid:mid,aid:aid,sym:sym};
    var som=function(l,k){return (l||[]).reduce(function(s,x){return s+(+x[k]||0);},0);};
    var dep=som(rs[0].data,"montant"),ret=som(rs[1].data,"montant"),prets=rs[2].data||[];
    var enCours=prets.filter(function(p){return p.statut==="en cours";});
    var encours=som(enCours,"capital"),dispo=Math.round((dep-ret-encours)*100)/100;
    var intCycle=som((rs[3].data||[]).filter(function(f){return !f.cloture;}),"montant");
    var demandes=rs[4].error?[]:(rs[4].data||[]);
    var regle=rs[6]||null;
    var retAConf=rs[5].error?[]:(rs[5].data||[]);
    var mesPrets=prets.filter(function(p){return p.emprunteur_id===mid;}).sort(function(a,b){return (b.date_octroi||"").localeCompare(a.date_octroi||"");});
    var BOX=function(lib,val,coul,fond){return '<div style="background:'+fond+';border-radius:10px;padding:11px;text-align:center"><div style="font-size:10px;color:var(--text3);text-transform:uppercase">'+lib+'</div><div style="font-size:16px;font-weight:700;color:'+coul+';margin-top:3px">'+val+'</div></div>';};
    // Sommes remises à confirmer (ventes accordées + retraits)
    var aConf=mesPrets.filter(function(p){return p.confirme_par_beneficiaire===false;}).map(function(p){return {t:"va_prets",id:p.id,m:(p.net_recu!=null?p.net_recu:p.capital),d:p.date_octroi,lib:"Vente d'argent accordée"};})
      .concat(retAConf.map(function(r){return {t:"va_retraits",id:r.id,m:r.montant,d:r.date_retrait,lib:"Retrait de votre épargne"};}));
    var confH="";
    if(aConf.length){
      confH='<div style="border:2px solid rgba(244,100,95,.45);border-radius:12px;padding:12px 14px;margin-bottom:16px;background:rgba(244,100,95,.04)">'+
        '<div style="font-size:13px;font-weight:700;color:var(--red);margin-bottom:4px">✍️ Somme(s) à confirmer ('+aConf.length+')</div>'+
        '<div style="font-size:11.5px;color:var(--text2);margin-bottom:10px">Le trésorier a enregistré vous avoir remis ces montants. Confirmez seulement si vous les avez bien reçus ; sinon, signalez-le au bureau.</div>'+
        aConf.map(function(x){
          return '<div style="display:flex;align-items:center;gap:10px;padding:9px 10px;background:var(--bg3);border-radius:8px;margin-bottom:6px">'+
            '<div style="flex:1"><div style="font-size:14px;font-weight:700">'+fmt(x.m)+' '+sym+'</div><div style="font-size:11px;color:var(--text3)">'+x.lib+' · '+fdD(x.d)+'</div></div>'+
            '<button type="button" onclick="vaConfirmerReception(\''+x.t+'\',\''+escJs(x.id)+'\',\''+escJs(fmt(x.m)+' '+sym)+'\')" style="background:var(--green);color:#fff;border:none;border-radius:8px;padding:8px 14px;font-size:12px;font-weight:700;cursor:pointer;white-space:nowrap">✅ Je confirme avoir reçu</button></div>';
        }).join("")+'</div>';
    }
    if(zc){
      zc.innerHTML=confH+'<div style="font-size:12px;font-weight:700;color:var(--text2);text-transform:uppercase;letter-spacing:.5px;margin-bottom:8px">🏦 Caisse de l\'association</div>'+
        '<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(120px,1fr));gap:8px;margin-bottom:6px">'+
        BOX("Épargne des membres",fmt(dep-ret)+" "+sym,"#9b72e8","rgba(155,114,232,.08)")+
        BOX("Ventes en cours",fmt(encours)+" "+sym,"var(--orange)","rgba(245,158,11,.08)")+
        BOX("Disponible",fmt(dispo)+" "+sym,dispo>=0?"var(--green)":"var(--red)","rgba(26,158,122,.08)")+
        BOX("Intérêts du cycle",fmt(intCycle)+" "+sym,"var(--blue)","rgba(59,130,246,.08)")+
        '</div><div style="font-size:11px;color:var(--text3);margin-bottom:18px">Totaux de l\'association. Les intérêts du cycle seront partagés entre les déposants à la clôture.</div>';
    }
    if(!zc&&zv&&confH)zv.insertAdjacentHTML("beforebegin",confH);
    if(!zv)return;
    var h="";
    // Mes ventes d'argent
    if(mesPrets.length){
      h+='<div style="border-top:1px solid var(--border);padding-top:14px;margin-bottom:18px"><div style="font-size:12px;font-weight:700;color:var(--text2);text-transform:uppercase;letter-spacing:.5px;margin-bottom:8px">💸 Mes ventes d\'argent</div>';
      mesPrets.slice(0,6).forEach(function(p){
        var aRendre=p.type_taux==="precompte"?+p.capital:(+p.capital)+(+p.interets||0);
        var retard=p.statut==="en cours"&&p.date_echeance&&p.date_echeance<td();
        var lb=p.statut==="rembourse"?'<span style="color:var(--green)">✅ Remboursée</span>':retard?'<span style="color:var(--red)">⚠️ Échéance dépassée</span>':'<span style="color:var(--orange)">⏳ En cours</span>';
        var recu=p.confirme_par_beneficiaire===true?'<br><span style="color:var(--green);font-size:11px">✍️ Réception confirmée le '+fdD(String(p.date_confirmation||"").slice(0,10))+'</span>':p.confirme_par_beneficiaire===false?'<br><span style="color:var(--red);font-size:11px">✍️ Réception à confirmer (ci-dessus)</span>':'';
        h+='<div style="display:flex;justify-content:space-between;gap:8px;padding:8px 0;border-bottom:1px solid var(--border);font-size:12.5px"><span><strong>'+fmt(p.capital)+' '+sym+'</strong> · reçu '+fmt(p.net_recu)+' '+sym+' · à rendre '+fmt(aRendre)+' '+sym+(p.mensualite?' ('+fmt(p.mensualite)+' '+sym+'/mois)':'')+' · échéance '+fdD(p.date_echeance)+recu+'</span><span style="font-weight:600;font-size:11.5px;white-space:nowrap">'+lb+'</span></div>';
      });
      h+='</div>';
    }
    // Mes demandes
    if(demandes.length){
      h+='<div style="border-top:1px solid var(--border);padding-top:14px;margin-bottom:18px"><div style="font-size:12px;font-weight:700;color:var(--text2);text-transform:uppercase;letter-spacing:.5px;margin-bottom:8px">📨 Mes demandes de vente</div>';
      demandes.slice(0,5).forEach(function(d){
        var st={en_attente:['⏳ En attente','#f59e0b'],accepte:['✅ Accordée','var(--green)'],refuse:['❌ Refusée','var(--red)'],annule:['Annulée','var(--text3)']}[d.statut]||[d.statut,'var(--text3)'];
        h+='<div style="display:flex;justify-content:space-between;align-items:center;gap:8px;padding:7px 0;border-bottom:1px solid var(--border);font-size:12.5px"><span><strong>'+fmt(d.montant)+' '+sym+'</strong> · '+d.duree_mois+' mois · '+fdD((d.created_at||"").slice(0,10))+(d.motif?' · <em>'+esc(d.motif)+'</em>':'')+(d.statut==="refuse"&&d.reponse?'<br><span style="color:var(--red);font-size:11.5px">'+esc(d.reponse)+'</span>':'')+'</span>'+
          '<span style="display:flex;align-items:center;gap:8px;white-space:nowrap"><span style="color:'+st[1]+';font-weight:600;font-size:11.5px">'+st[0]+'</span>'+
          (d.statut==="en_attente"?'<button type="button" onclick="vaAnnulerDemande(\''+escJs(d.id)+'\')" style="background:none;border:1px solid var(--border);border-radius:6px;padding:3px 8px;font-size:11px;cursor:pointer">Annuler</button>':'')+'</span></div>';
      });
      h+='</div>';
    }
    // Formulaire
    h+='<div style="border-top:1px solid var(--border);padding-top:14px;margin-bottom:20px"><div style="font-size:12px;font-weight:700;color:var(--text2);text-transform:uppercase;letter-spacing:.5px;margin-bottom:8px">💸 Demander une vente d\'argent</div>';
    if(!regle||!regle.demandes_membres||!vaRegleOk(regle)){
      h+='<div style="font-size:12px;color:var(--text3);padding:10px;background:var(--bg3);border-radius:8px">Les demandes depuis l\'espace membre ne sont pas ouvertes dans votre association. Adressez-vous au trésorier.</div>';
    }else if(demandes.some(function(d){return d.statut==="en_attente";})){
      h+='<div style="font-size:12px;color:var(--text2);padding:10px;background:var(--bg3);border-radius:8px">Vous avez déjà une demande en attente. Le trésorier va y répondre ; vous pouvez l\'annuler pour en faire une autre.</div>';
    }else if(dispo<=0){
      h+='<div style="font-size:12px;color:var(--text3);padding:10px;background:var(--bg3);border-radius:8px">La caisse n\'a pas de disponible pour le moment.</div>';
    }else{
      var dmax=+regle.duree_max||12,opts="";
      for(var m=1;m<=dmax;m++)opts+='<option value="'+m+'"'+(m===Math.min(6,dmax)?' selected':'')+'>'+m+' mois</option>';
      var ST='width:100%;padding:8px 10px;border-radius:8px;border:1px solid var(--border);background:var(--bg3);font-size:13px;margin-top:3px';
      h+='<div style="font-size:12px;color:var(--text2);margin-bottom:8px">Conditions : <strong>'+esc(VA_FORMULES[regle.type])+'</strong>, '+esc(_vaLibTaux(regle,sym))+', jusqu\'à '+dmax+' mois. Disponible : <strong style="color:var(--green)">'+fmt(dispo)+' '+sym+'</strong>.</div>'+
        '<div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-bottom:8px">'+
        '<div><label style="font-size:11px;color:var(--text3)">Montant *</label><input type="number" id="mb-vap-mt" min="1" max="'+dispo+'" step="0.01" placeholder="1000" style="'+ST+'"></div>'+
        '<div><label style="font-size:11px;color:var(--text3)">Durée *</label><select id="mb-vap-dur" style="'+ST+'">'+opts+'</select></div>'+
        '<div style="grid-column:1/-1"><label style="font-size:11px;color:var(--text3)">Motif</label><input type="text" id="mb-vap-motif" maxlength="300" placeholder="Ex : scolarité, commerce, santé…" style="'+ST+'"></div>'+
        '</div><div id="mb-vap-simu" style="margin-bottom:8px"></div><div id="mb-vap-msg" style="margin-bottom:6px"></div>'+
        '<button type="button" id="mb-vap-btn" style="background:#9b72e8;color:#fff;border:none;border-radius:8px;padding:9px 18px;font-size:13px;font-weight:700;cursor:pointer;width:100%">📨 Envoyer la demande au trésorier</button>';
    }
    h+='</div>';
    zv.innerHTML=h;
    var maj=function(){
      var s=E("mb-vap-simu");if(!s)return;
      var mt=+(E("mb-vap-mt")||{}).value||0,du=+(E("mb-vap-dur")||{}).value||1;
      if(!mt){s.innerHTML="";return;}
      var c=vaCalcul(mt,regle.type,regle.taux,du),f=vaFrais(c.interets,regle);
      s.innerHTML='<div style="background:rgba(155,114,232,.08);border:1px solid rgba(155,114,232,.25);border-radius:10px;padding:10px 12px;font-size:12.5px;line-height:1.6">'+
        'Vous recevez <strong>'+fmt(c.net)+' '+sym+'</strong> · vous rendez <strong>'+fmt(c.aRendre)+' '+sym+'</strong> ('+fmt(c.mensualite)+' '+sym+'/mois sur '+du+' mois)<br>'+
        'Intérêts : '+fmt(c.interets)+' '+sym+(f.frais>0?' — dont '+fmt(f.frais)+' '+sym+' de frais de garantie pour l\'association ('+f.pct+' %), le reste pour les déposants':' — pour les déposants')+
        (mt>dispo?'<br><span style="color:var(--red)">Montant supérieur au disponible ('+fmt(dispo)+' '+sym+').</span>':'')+'</div>';
    };
    ["mb-vap-mt","mb-vap-dur"].forEach(function(id){var x=E(id);if(x){x.oninput=maj;x.onchange=maj;}});
    var b=E("mb-vap-btn");if(b)b.onclick=function(){vaEnvoyerDemande(mid,aid,dispo,regle);};
  }).catch(function(e){console.warn("[VA membre]",e);});
}
function vaEnvoyerDemande(mid,aid,dispo,regle){
  var mt=+(E("mb-vap-mt")||{}).value||0,du=+(E("mb-vap-dur")||{}).value||0,motif=((E("mb-vap-motif")||{}).value||"").trim();
  var msg=E("mb-vap-msg"),show=function(t,ok){if(msg)msg.innerHTML='<div style="padding:8px 12px;border-radius:8px;font-size:13px;background:'+(ok?"rgba(26,158,122,.1)":"rgba(244,100,95,.1)")+';color:'+(ok?"var(--green)":"var(--red)")+'">'+t+'</div>';};
  if(!(mt>0)){show("Indiquez le montant.");return;}
  if(mt>dispo){show("Le montant dépasse le disponible de la caisse ("+fmt(dispo)+" "+getSym()+").");return;}
  if(!(du>=1&&du<=(+regle.duree_max||12))){show("Durée invalide.");return;}
  var b=E("mb-vap-btn");if(b){b.disabled=true;b.textContent="Envoi…";}
  sb.from("va_demandes_pret").insert({association_id:aid,membre_id:mid,montant:Math.round(mt*100)/100,duree_mois:du,motif:motif||null}).then(function(r){
    if(b){b.disabled=false;b.textContent="📨 Envoyer la demande au trésorier";}
    if(r.error){show(/row-level security/.test(r.error.message)?"Les demandes ne sont pas ouvertes dans votre association.":"Erreur : "+r.error.message);return;}
    show("✅ Demande envoyée ! Le trésorier est prévenu.",true);
    setTimeout(function(){chargeVAZoneMembre(mid,aid,getSym());},900);
  });
}
function vaAnnulerDemande(id){
  if(!confirm("Annuler cette demande de vente d'argent ?"))return;
  sb.from("va_demandes_pret").update({statut:"annule"}).eq("id",id).eq("statut","en_attente").select("id").then(function(r){
    if(r.error||!(r.data||[]).length){toastWarn("Impossible d'annuler : la demande a peut-être déjà été traitée.");}
    else toastOk("Demande annulée.");
    chargeVAZoneMembre(window._mbMid,window._mbAid,getSym());
  });
}

// ── Bureau : demandes à traiter (page Prêts Vente Argent)
function rVADemandesPret(){
  var z=E("va-demandes-pret");if(!z||!CA)return;
  sb.from("va_demandes_pret").select("*").eq("association_id",CA.id).eq("statut","en_attente").order("created_at").then(function(r){
    var l=(r&&!r.error&&r.data)||[];
    if(!l.length){z.innerHTML="";return;}
    var regle=CA.regle_va,ok=vaRegleOk(regle),sym=getSym();
    var h='<div class="card" style="border:1.5px solid rgba(155,114,232,.45);margin-bottom:18px"><div class="card-title">📨 Demandes de vente d\'argent <span class="badge badge-yellow">'+l.length+'</span></div>';
    if(!ok)h+='<div class="alert alert-warning" style="font-size:13px;margin-bottom:10px">Fixez d\'abord les conditions dans Configuration → Règles d\'argent → « Vente Argent : conditions des ventes ».</div>';
    l.forEach(function(d){
      var cond="";
      if(ok){var c=vaCalcul(d.montant,regle.type,regle.taux,d.duree_mois),f=vaFrais(c.interets,regle);
        cond='Intérêts '+fmt(c.interets)+' '+sym+(f.frais>0?' (frais '+fmt(f.frais)+' '+sym+')':'')+' · remis '+fmt(c.net)+' '+sym+' · à rendre '+fmt(c.aRendre)+' '+sym;}
      h+='<div style="display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:10px;padding:10px 0;border-bottom:1px solid var(--border)">'+
        '<div style="font-size:13px">'+mChip(d.membre_id)+' <strong>'+fmt(d.montant)+' '+sym+'</strong> sur '+d.duree_mois+' mois · '+fdD((d.created_at||"").slice(0,10))+
        (d.motif?'<div style="font-size:12px;color:var(--text2);margin-top:3px">Motif : '+esc(d.motif)+'</div>':'')+
        (cond?'<div style="font-size:12px;color:#9b72e8;margin-top:3px">'+cond+'</div>':'')+'</div>'+
        '<div style="display:flex;gap:6px">'+
        '<button type="button" class="btn btn-sm" style="background:var(--green);color:#fff" '+(ok?'':'disabled ')+'onclick="vaAccorderDemande(\''+escJs(d.id)+'\',this)">✅ Accorder</button>'+
        '<button type="button" class="btn btn-sm btn-danger" onclick="vaRefuserDemande(\''+escJs(d.id)+'\')">Refuser</button></div></div>';
    });
    z.innerHTML=h+'</div>';
  });
}
function vaAccorderDemande(id,btn){
  sb.from("va_demandes_pret").select("membre_id,montant,duree_mois").eq("id",id).maybeSingle().then(function(r0){
    var d=r0&&r0.data;if(!d)return;
    var regle=CA.regle_va,c=vaCalcul(d.montant,regle.type,regle.taux,d.duree_mois),f=vaFrais(c.interets,regle),sym=getSym();
    if(!confirm("Accorder "+fmt(d.montant)+" "+sym+" à "+mNm(d.membre_id)+" sur "+d.duree_mois+" mois ?\n\n"+
      "• Remis au membre : "+fmt(c.net)+" "+sym+"\n• À rendre : "+fmt(c.aRendre)+" "+sym+" ("+fmt(c.mensualite)+" "+sym+"/mois)\n"+
      "• Intérêts : "+fmt(c.interets)+" "+sym+(f.frais>0?" dont "+fmt(f.frais)+" "+sym+" de frais de garantie":"")+"\n\nPensez à remettre l'argent au membre."))return;
    if(btn)btn.disabled=true;
    sb.rpc("va_octroyer_pret",{p_assoc:CA.id,p_demande:id}).then(function(r){
      if(r.error){if(btn)btn.disabled=false;toastErr(r.error.message);return;}
      toastOk("✅ Vente accordée à "+mNm(d.membre_id)+(r.data&&+r.data.frais>0?" · frais "+fmt(r.data.frais)+" "+sym+" dans la caisse Frais Vente Argent":"")+".");
      rVADemandesPret();rVAPrets();
    });
  });
}
function vaRefuserDemande(id){
  var motif=prompt("Refuser cette demande ? Indiquez la raison (le membre la verra) :","");
  if(motif===null)return;
  sb.from("va_demandes_pret").update({statut:"refuse",reponse:(motif||"").trim().slice(0,300)||null,traite_le:new Date().toISOString()}).eq("id",id).eq("statut","en_attente").select("id").then(function(r){
    if(r.error){toastErr(r.error.message);return;}
    if(!(r.data||[]).length){toastWarn("Demande déjà traitée ou annulée.");}
    else toastOk("Demande refusée, le membre est prévenu.");
    rVADemandesPret();
  });
}

// ── Saisie d'une vente par le trésorier : même RPC (frais appliqués), conditions proposées par défaut
function addVAPret(){
  if(!CA)return;
  var benId=gV("va-p-benef"),cap=+(E("va-p-cap")||{}).value,taux=+(E("va-p-taux")||{}).value,dur=+(E("va-p-dur")||{}).value;
  var type=(E("va-p-type")||{}).value||"annuel",dt=(E("va-p-dt")||{}).value||td(),motif=gV("va-p-mo");
  if(!benId||!cap||!dur){alert("Tous les champs sont requis.");return;}
  sb.rpc("va_octroyer_pret",{p_assoc:CA.id,p_membre:benId,p_capital:cap,p_duree:dur,p_type:type,p_taux:taux,p_date:dt,p_motif:motif||null}).then(function(r){
    if(r.error){toastErr(r.error.message);return;}
    var sym=getSym();
    toastOk("Vente accordée"+(r.data&&+r.data.frais>0?" · frais de garantie "+fmt(r.data.frais)+" "+sym:"")+".");
    sH("va-p-preview","");G("vente-prets");
  });
}
(function(){
  // Aperçu : ajoute la part des frais de garantie
  if(typeof prvVAPret==="function"){
    var _p0=prvVAPret;
    prvVAPret=function(){
      _p0.apply(this,arguments);
      var r=CA&&CA.regle_va,pct=r?+r.frais_pct||0:0,z=E("va-p-preview");
      if(!pct||!z||!z.firstChild)return;
      var cap=+(E("va-p-cap")||{}).value||0,type=(E("va-p-type")||{}).value||"annuel";
      if(!cap)return;
      var c=vaCalcul(cap,type,+(E("va-p-taux")||{}).value||0,+(E("va-p-dur")||{}).value||1),f=vaFrais(c.interets,r),sym=getSym();
      z.firstChild.insertAdjacentHTML("beforeend",'<div style="margin-top:10px;font-size:12.5px;color:var(--text2)">Dont <b>'+fmt(f.frais)+' '+sym+'</b> de frais de garantie ('+f.pct+' %) → caisse « Frais Vente Argent » ; '+fmt(f.fonds)+' '+sym+' au fonds des déposants.</div>');
    };
  }
  // Pages : demandes en haut des prêts ; formulaire pré-rempli avec les conditions
  if(typeof rVAPrets==="function"){
    var _r0=rVAPrets;
    rVAPrets=function(){var x=_r0.apply(this,arguments);rVADemandesPret();return x;};
  }
  if(typeof G==="function"){
    var _g0=G;
    G=function(p){
      var x=_g0.apply(this,arguments);
      if(p==="vente-pret-new"&&CA&&vaRegleOk(CA.regle_va)){
        var r=CA.regle_va,t=E("va-p-type"),ta=E("va-p-taux"),du=E("va-p-dur");
        if(t)t.value=r.type;if(ta&&!ta.value)ta.value=r.taux;if(du&&r.duree_max&&+du.value>r.duree_max)du.value=r.duree_max;
        if(typeof prvVAPret==="function")prvVAPret();
      }
      return x;
    };
  }
})();

// ── Confirmation de réception par le membre (comme les gains de tontine) ─────────
// Seul le membre concerné peut confirmer (fonction SQL va_confirmer_reception) ; le bureau voit l'état.
function vaConfirmerReception(table,id,libMontant){
  if(!confirm("Confirmer avoir reçu "+libMontant+" ?\n\nConfirmez seulement si l'argent vous a bien été remis. Cette confirmation est enregistrée et visible par le bureau."))return;
  sb.rpc("va_confirmer_reception",{p_table:table,p_id:id}).then(function(r){
    if(r.error){toastErr("Erreur : "+r.error.message);return;}
    toastOk(r.data&&r.data.deja?"Déjà confirmé.":"✅ Réception confirmée, merci.");
    var c=window._vaZoneCtx;
    if(c&&typeof chargeVAZoneMembre==="function")chargeVAZoneMembre(c.mid,c.aid,c.sym);
  });
}

// Bureau : remises pas encore confirmées par les membres (page des ventes)
function rVAReceptions(){
  var z=E("va-receptions");if(!z||!CA)return;
  var sym=getDevSymbol();
  Promise.all([
    sb.from("va_prets").select("id,emprunteur_id,net_recu,capital,date_octroi").eq("association_id",CA.id).eq("confirme_par_beneficiaire",false),
    sb.from("va_retraits").select("id,membre_id,montant,date_retrait").eq("association_id",CA.id).eq("confirme_par_beneficiaire",false)
  ]).then(function(rs){
    if(rs[0].error||rs[1].error){z.innerHTML="";return;}
    var l=(rs[0].data||[]).map(function(p){return {mid:p.emprunteur_id,m:(p.net_recu!=null?p.net_recu:p.capital),d:p.date_octroi,lib:"Vente accordée"};})
      .concat((rs[1].data||[]).map(function(r){return {mid:r.membre_id,m:r.montant,d:r.date_retrait,lib:"Retrait"};}))
      .sort(function(a,b){return (a.d||"").localeCompare(b.d||"");});
    if(!l.length){z.innerHTML="";return;}
    var auj=td();
    z.innerHTML='<div class="card" style="margin-bottom:16px;border-color:rgba(245,158,11,.45)"><div class="card-title">✍️ Remises en attente de confirmation du membre ('+l.length+')</div>'+
      '<div style="font-size:12px;color:var(--text3);margin-bottom:10px">Le membre reçoit une notification chaque jour jusqu\'à ce qu\'il confirme depuis son espace. Une remise non confirmée depuis longtemps mérite une vérification.</div>'+
      l.map(function(x){
        var j=x.d?Math.max(0,Math.round((Date.parse(auj)-Date.parse(x.d))/86400000)):0;
        return '<div style="display:flex;justify-content:space-between;align-items:center;gap:8px;padding:7px 0;border-bottom:1px solid var(--border);font-size:12.5px"><span>'+mChip(x.mid)+' · '+x.lib+' du '+fdD(x.d)+'</span>'+
          '<span style="white-space:nowrap"><strong>'+fmt(x.m)+' '+sym+'</strong> <span style="color:'+(j>7?'var(--red)':'var(--orange)')+';font-size:11.5px">· '+(j?'depuis '+j+' j':'aujourd\'hui')+'</span></span></div>';
      }).join("")+'</div>';
  });
}
(function(){
  var _r0=typeof rVAPrets==="function"?rVAPrets:null;
  if(!_r0)return;
  rVAPrets=function(){var x=_r0.apply(this,arguments);try{rVAReceptions();}catch(e){}return x;};
})();
