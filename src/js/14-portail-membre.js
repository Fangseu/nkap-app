function updSBMembre(ud){
  var nom=((ud.prenom||"")+" "+(ud.nom||"")).trim()||CU.email;
  if(E("mb-avatar"))E("mb-avatar").textContent=nom.slice(0,2).toUpperCase();
  if(E("mb-name"))E("mb-name").textContent=nom;
  if(E("mb-nameblock"))E("mb-nameblock").style.display="block";
}
// En-tête de l'espace membre : logo + nom de l'association où l'on se trouve,
// bouton « Changer » si le compte appartient à plusieurs associations (22/12/2026).
function majEnteteAssoMembre(){
  if(!CA)return;
  var nomA=CA.nom||"Mon association";
  var n=E("mb-asso-nom");if(n){n.textContent=nomA;n.title=nomA;}
  var s=E("mb-asso-sous");if(s)s.style.display="";
  var lg=E("mb-asso-logo");
  if(lg){
    var url=String(CA.logo_url||"");
    var ok=/^data:image\//i.test(url)||/^https:\/\//i.test(url);
    var ini=nomA.split(/\s+/).filter(Boolean).slice(0,2).map(function(w){return w.charAt(0);}).join("").toUpperCase();
    lg.innerHTML=ok?'<img src="'+esc(url)+'" alt="" style="width:100%;height:100%;object-fit:cover">':esc(ini||"?");
    if(ok){var im=lg.querySelector("img");if(im)im.onerror=function(){lg.textContent=ini||"?";};}
    lg.style.background=ok?"#fff":"var(--accent)";
    lg.style.display="flex";
  }
  var bt=E("mb-asso-changer");
  if(bt&&CU){
    bt.style.display="none";
    sb.from("utilisateurs").select("association_id,associations(id)").eq("auth_user_id",CU.id).then(function(r){
      var ids={};(r.data||[]).forEach(function(x){if(x.associations)ids[x.association_id]=1;});
      bt.style.display=Object.keys(ids).length>1?"":"none";
    });
  }
}
function chargeMembrePortal(ud){
  showSS("membre");
  majEnteteAssoMembre();
  var aid=CA.id;
  var membreEmail=(ud.email||CU.email||"").toLowerCase();
  return sb.from("membres").select("*").eq("association_id",aid).then(function(r){
    var membres=r.data||[];
    MC=membres; // Peupler MC pour notifications
    var m=membres.find(function(x){return (x.email||"").toLowerCase()===membreEmail;});
    if(!m) m=membres.find(function(x){return ((x.prenom||"")+" "+(x.nom||"")).trim().toLowerCase()===((ud.prenom||"")+" "+(ud.nom||"")).trim().toLowerCase();});
    if(!m){E("mb-loading").style.display="none";E("mb-error").style.display="block";return;}
    var mid=m.id;
    window._mbMid=mid; window._mbAid=aid; window._mbM=m;
    window._mbPortalMembres=membres; // stocker pour affichage échanges
    // Charger toutes les données sans filtre — le filtre se fait en JS
    return Promise.all([
      sb.from("cotisations").select("*").eq("association_id",aid).eq("membre_id",mid).order("mois",{ascending:false}),
      sb.from("retards").select("*").eq("association_id",aid).eq("membre_id",mid).order("date_infraction",{ascending:false}),
      sb.from("amendes").select("*").eq("association_id",aid).eq("membre_id",mid).order("date_infraction",{ascending:false}),
      sb.from("remboursements").select("*").eq("association_id",aid).eq("membre_id",mid).order("echeance",{ascending:true}),
      sb.from("reunions").select("id,titre,date_reunion,date_a_confirmer,presents,absents,pv_valide,lieu,heure_debut,notes,hote_membre_id").eq("association_id",aid).order("date_reunion",{ascending:false}),
      sb.from("dons").select("*").eq("association_id",aid).eq("beneficiaire_id",mid).order("date_don",{ascending:false}),
      sb.from("prets").select("*").eq("association_id",aid).eq("beneficiaire_id",mid).order("date_pret",{ascending:false}),
      sb.from("fonds_adhesion").select("solde").eq("association_id",aid).eq("membre_id",mid).maybeSingle(),
      // Tontine : cotisations dues par ce membre
      sb.from("tontine_cotisations").select("*,tontines(nom,montant_part,statut,annee_debut,mois_debut,methode_calcul,duree_mois)").eq("association_id",aid).eq("membre_id",mid).order("mois_calendrier",{ascending:true}),
      // Tontine : mois où ce membre gagne (tirage)
      sb.from("tontine_tirage").select("*,tontines(nom,montant_part,statut,annee_debut,mois_debut,methode_calcul,duree_mois)").eq("association_id",aid).eq("membre_id",mid).order("mois_num",{ascending:true}),
      // Tontine : distributions déjà versées à ce membre
      sb.from("tontine_distributions").select("*").eq("association_id",aid).eq("membre_id",mid),
      // Tontine : échanges en attente où ce membre est accepteur
      sb.from("tontine_echanges").select("*,tontines(nom),tirage_dem:tontine_tirage!tontine_echanges_tirage_demandeur_fkey(mois_calendrier,montant_gain),tirage_acc:tontine_tirage!tontine_echanges_tirage_accepteur_fkey(mois_calendrier,montant_gain)").eq("association_id",aid).eq("accepteur_id",mid).eq("statut","en_attente"),
      // Tontine : échanges proposés par ce membre
      sb.from("tontine_echanges").select("*").eq("association_id",aid).eq("demandeur_id",mid).order("created_at",{ascending:false}),
      // Tontine : tous les slots du tirage pour les tontines actives (pour proposer un échange)
      sb.from("tontine_tirage").select("*,membres(prenom,nom)").eq("association_id",aid).order("mois_num",{ascending:true}),
      // Votes : tous les votes de l'association
      sb.from("votes").select("*").eq("association_id",aid).order("created_at",{ascending:false}),
      // Votes : les réponses déjà données par ce membre
      sb.from("votes_reponses").select("vote_id,choix").eq("association_id",aid).eq("membre_id",mid),
      // Bilans de saison archivés
      sb.from("bilans_saison").select("id,saison,date_debut,date_fin,date_cloture").eq("association_id",aid).order("saison",{ascending:false}),
      // Solde caisse (Fond Caisse) — même calcul que le dashboard admin : Retards+Amendes payés - Sorties
      sb.from("retards").select("montant").eq("association_id",aid).eq("statut","paye"),
      sb.from("amendes").select("montant").eq("association_id",aid).eq("statut","paye"),
      sb.from("sorties_caisse").select("montant").eq("association_id",aid),
      // Caisses perso — mêmes requêtes que le dashboard admin
      sb.from("caisses_perso").select("id,nom,couleur").eq("association_id",aid).order("created_at"),
      sb.from("caisse_operations").select("caisse_id,type,montant").eq("association_id",aid),
      // Statuts des tontines — pour ne retenir que les cycles en cours/verrouillés
      sb.from("tontines").select("id,statut").eq("association_id",aid),
      // Projets du membre — quote-part / solde restant
      sb.from("projets_participants").select("id,projet_id,quote_part,solde_restant,date_echeance,projets(nom,statut,date_limite)").eq("association_id",aid).eq("membre_id",mid),
      // Sponsors Officiels de la Caisse : retards/amendes PAYÉS de tous les membres (classement)
      sb.from("retards").select("membre_id,montant,date_infraction,date_paiement").eq("association_id",aid).eq("statut","paye"),
      sb.from("amendes").select("membre_id,montant,date_infraction,date_paiement").eq("association_id",aid).eq("statut","paye"),
      // rs[26] Fonds d'adhésion : sommes encore dues par ce membre (augmentation annuelle…)
      sb.from("adhesions").select("id,annee,montant,statut,note").eq("association_id",aid).eq("membre_id",mid).in("statut",["impaye","impayé"]).order("annee",{ascending:true}),
      // rs[27] Tontine aux enchères : ma part des primes d'enchère réparties en fin de cycle
      sb.from("tontine_primes_repartition").select("tontine_id,montant,statut,date_versement").eq("association_id",aid).eq("membre_id",mid),
      // rs[28] Prêts sur la caisse des primes (tous ceux de l'association : les intérêts profitent à tous)
      sb.from("tontine_prets_primes").select("id,tontine_id,membre_id,montant,interets,date_pret,date_echeance,statut,date_remboursement").eq("association_id",aid),
      // rs[29] Solde d'ouverture de la caisse principale (kit de démarrage)
      sb.from("soldes_ouverture").select("caisse,montant,date_solde").eq("association_id",aid).eq("caisse","principale"),
    ]).then(function(rs){
      window._mbData={
        cots:rs[0].data||[],rets:rs[1].data||[],ams:rs[2].data||[],
        rembs:rs[3].data||[],reuns:rs[4].data||[],
        donsB:rs[5].data||[],pretsB:rs[6].data||[],
        soldeAdh:(rs[7].data&&rs[7].data.solde)||0,
        tCots:rs[8].data||[],
        tTirage:rs[9].data||[],
        tDistribs:rs[10].data||[],
        tEchanges:rs[11].data||[],
        tTirageAll:rs[13].data||[],
        votes:rs[14].data||[],
        mesVotesReponses:rs[15].data||[],
        bilansSaison:rs[16].data||[],
        soldeCaisse:nkOuverture((rs[29]&&rs[29].data)||[],"principale")+(rs[17].data||[]).reduce(function(s,r){return s+(+r.montant);},0)+(rs[18].data||[]).reduce(function(s,a){return s+(+a.montant);},0)-(rs[19].data||[]).reduce(function(s,so){return s+(+so.montant);},0),
        caissesPerso:(rs[20].data||[]).map(function(c){
          var ops=(rs[21].data||[]).filter(function(o){return o.caisse_id===c.id;});
          var totE=ops.filter(function(o){return o.type==="entree";}).reduce(function(s,o){return s+(+o.montant);},0);
          var totS=ops.filter(function(o){return o.type==="sortie";}).reduce(function(s,o){return s+(+o.montant);},0);
          return {id:c.id,nom:c.nom,couleur:c.couleur,solde:totE-totS};
        }),
        tontinesStatuts:rs[22].data||[],
        projetsMembre:(rs[23].data||[]).filter(function(pp){return pp.projets&&pp.projets.statut!=="cloture";}),
        retsPayesAsso:rs[24].data||[],
        amsPayesAsso:rs[25].data||[],
        adhImp:rs[26].data||[],
        primesEnch:(rs[27]&&rs[27].data)||[],
        pretsEnch:(rs[28]&&rs[28].data)||[]
      };
      // Fonds d'adhésion négatif = dette du membre envers le groupe, à régulariser (23/12/2026)
      if((+window._mbData.soldeAdh||0)<-0.005)window._mbData.adhImp.push({id:"",montant:+(-window._mbData.soldeAdh).toFixed(2),note:"Solde négatif de votre fonds d'adhésion (à régulariser, en une ou plusieurs fois)",_regul:true});
      // Bénéficiaires tontine — ce mois / mois prochain (même calcul que le dashboard admin)
      (function(){
        var dNow=new Date(),dNext=new Date(dNow.getFullYear(),dNow.getMonth()+1,1);
        var curYM=dNow.getFullYear()+"-"+(dNow.getMonth()<9?"0":"")+(dNow.getMonth()+1);
        var nextYM=dNext.getFullYear()+"-"+(dNext.getMonth()<9?"0":"")+(dNext.getMonth()+1);
        var tontineValidIds={};
        window._mbData.tontinesStatuts.forEach(function(t){if(t.statut==="en_negociation"||t.statut==="verrouille"||t.statut==="en_cours")tontineValidIds[t.id]=true;});
        var gagnantsCur=[],gagnantsNext=[];
        window._mbData.tTirageAll.forEach(function(s){
          if(!tontineValidIds[s.tontine_id])return;
          var nom=s.membres?s.membres.prenom+" "+s.membres.nom:"?";
          var item={nom:nom,membre_id:s.membre_id,montant:s.montant_gain};
          if(s.mois_calendrier===curYM)gagnantsCur.push(item);
          else if(s.mois_calendrier===nextYM)gagnantsNext.push(item);
        });
        window._mbData.tontineBenef={cur:gagnantsCur,next:gagnantsNext};
      })();
      // Construire la liste des saisons disponibles
      var saisonsSet={};
      var saisonCourante=saison();
      window._mbData.cots.forEach(function(c){
        if(c.mois){var yr=parseEntier(c.mois.slice(0,4),{fallback:new Date().getFullYear(),min:2000,max:2100});saisonsSet[yr]=true;saisonsSet[yr+1]=true;}
      });
      window._mbData.reuns.forEach(function(r){
        if(r.date_reunion){var yr=parseEntier(r.date_reunion.slice(0,4),{fallback:new Date().getFullYear(),min:2000,max:2100});saisonsSet[yr]=true;saisonsSet[yr+1]=true;}
      });
      var saisonsDisp=Object.keys(saisonsSet).map(Number).sort(function(a,b){return b-a;});
      if(!saisonsDisp.length)saisonsDisp=[saisonCourante];
      window._mbSaisons=saisonsDisp;
      window._mbSaisonSel=saisonCourante;
      renderMembrePortal(m,mid,aid);
      // Notification touchée : ouvrir l onglet demandé (?onglet=…)
      if(typeof nkOngletDemande==="function")nkOngletDemande();
      // Invite push automatique si pas encore demandée
      afficherInvitePushMembre();
    });
  });
}

// ── Bandeau « Ce que je dois » + « Mon prochain tour » (accueil membre) ──
// Toutes saisons confondues : une dette ne disparaît pas parce que la saison a changé.
function _mbBandeauDu(d,projReste,rembsEn){
  var dNow=new Date(),curYM=dNow.getFullYear()+"-"+(dNow.getMonth()<9?"0":"")+(dNow.getMonth()+1);
  var t=td();
  var tontOk={};(d.tontinesStatuts||[]).forEach(function(x){if(x.statut==="en_negociation"||x.statut==="verrouille"||x.statut==="en_cours")tontOk[x.id]=true;});
  var cotImp=(d.cots||[]).filter(function(c){return c.statut==="impaye";});
  var retImp=(d.rets||[]).filter(function(r){return r.statut==="impaye";});
  var amImp=(d.ams||[]).filter(function(a){return a.statut==="impaye";});
  var tontDues=(d.tCots||[]).filter(function(c){return tontOk[c.tontine_id]&&c.statut!=="valide"&&c.mois_calendrier&&c.mois_calendrier<=curYM;});
  function sum(arr,f){return arr.reduce(function(s,x){return s+(+x[f]||0);},0);}
  var parts=[
    {lbl:"Cotisations",v:sum(cotImp,"montant")},
    {lbl:"Tontine",v:tontDues.reduce(function(s,c){return s+Math.max(0,(+c.montant_du||0)-(+c.montant_paye||0));},0)},
    {lbl:"Retards",v:sum(retImp,"montant")},
    {lbl:"Amendes",v:sum(amImp,"montant")},
    {lbl:"Fonds d'adhésion",v:sum(d.adhImp||[],"montant")},
    {lbl:"Projets",v:+projReste||0},
    {lbl:"Remboursements",v:sum(rembsEn||[],"montant")}
  ].filter(function(p){return p.v>0;});
  var total=parts.reduce(function(s,p){return s+p.v;},0);
  // Prochaine échéance : remboursement, cotisation tontine à venir ou date limite de projet
  var ech=[];
  (rembsEn||[]).forEach(function(r){if(r.echeance)ech.push(r.echeance);});
  (d.tCots||[]).forEach(function(c){if(tontOk[c.tontine_id]&&c.statut!=="valide"&&c.mois_calendrier>curYM)ech.push(c.mois_calendrier+"-01");});
  (d.projetsMembre||[]).forEach(function(pp){var e=pp.date_echeance||(pp.projets&&pp.projets.date_limite);if(e&&(+pp.solde_restant||0)>0&&e>=t)ech.push(e);});
  ech.sort();var proch=ech.filter(function(e){return e>=t;})[0]||null;
  // Mon prochain tour de tontine (non encore versé)
  var verse={};(d.tDistribs||[]).forEach(function(x){if(x.statut==="verse")verse[x.tirage_id]=1;});
  var tours=(d.tTirage||[]).filter(function(x){return tontOk[x.tontine_id]&&x.mois_calendrier&&x.mois_calendrier>=curYM&&!verse[x.id];})
    .sort(function(a,b){return a.mois_calendrier<b.mois_calendrier?-1:1;});
  var tour=tours[0];
  function moisLbl(ym){var p=ym.split("-");var M=["janvier","février","mars","avril","mai","juin","juillet","août","septembre","octobre","novembre","décembre"];return M[(+p[1])-1]+" "+p[0];}
  var h='<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(240px,1fr));gap:10px;margin-bottom:14px">';
  if(total>0){
    h+='<div style="padding:16px 18px;border-radius:var(--radius);background:#fff;border:1px solid var(--border)">'+
      '<div style="font-size:14px;color:var(--text2)">Vous devez actuellement</div>'+
      '<div class="nk-montant" style="font-size:36px;color:var(--text);margin:2px 0 8px">'+fmtM(total)+'</div>'+
      parts.map(function(p){return '<div style="display:flex;justify-content:space-between;gap:10px;padding:7px 0;border-top:1px solid var(--border);font-size:14px"><span style="color:var(--text2)">'+p.lbl+'</span><span class="nk-chiffre">'+fmtM(p.v)+'</span></div>';}).join('')+
      (proch?'<div style="font-size:13px;color:var(--text2);padding-top:8px;border-top:1px solid var(--border)">Prochaine échéance : <strong>'+fdD(proch)+'</strong></div>':'')+
      '<button onclick="switchMbTab(\'finances\')" style="width:100%;margin-top:12px;background:var(--accent);color:var(--on-accent);border:none;border-radius:6px;padding:11px 14px;font-size:15px;font-weight:700;cursor:pointer">Déclarer un paiement</button>'+
    '</div>';
  }else{
    h+='<div style="padding:16px 18px;border-radius:var(--radius);background:#fff;border:1px solid var(--border)">'+
      '<div style="font-size:14px;color:var(--text2)">Votre situation</div>'+
      '<div class="nk-montant" style="font-size:24px;color:var(--green);margin:4px 0">Vous êtes en ordre</div>'+
      (proch?'<div style="font-size:13px;color:var(--text2)">Prochaine échéance : <strong>'+fdD(proch)+'</strong></div>':'<div style="font-size:13px;color:var(--text3)">Rien à payer pour le moment.</div>')+
    '</div>';
  }
  if(tour){
    var estCeMois=tour.mois_calendrier===curYM;
    h+='<div style="padding:14px 16px;border-radius:var(--radius);background:rgba(245,200,66,.1);border:1px solid rgba(245,200,66,.4)">'+
      '<div style="font-size:12px;color:var(--text2)">🎰 Mon prochain tour de tontine'+(tour.tontines&&tour.tontines.nom?' — '+esc(tour.tontines.nom):'')+'</div>'+
      '<div style="font-size:20px;font-weight:800;color:var(--text);margin:4px 0">'+(estCeMois?'C\'est ce mois-ci ! 🎉':moisLbl(tour.mois_calendrier))+'</div>'+
      '<div style="font-size:13px;color:var(--text2)">Montant prévu : <strong>'+fmtM(+tour.montant_gain||0)+'</strong></div>'+
    '</div>';
  }
  return h+'</div>';
}
// Carte « Mes déclarations » : le membre voit enfin si son paiement a été validé ou refusé
function _mbChargerMesDeclarations(aid,mid){
  var el=E("mb-mes-decl");if(!el||!aid||!mid||window._DEMO_MODE)return;
  sb.from("declarations_paiement").select("id,type,montant,date_paiement,statut,created_at,reference")
    .eq("association_id",aid).eq("membre_id",mid).order("created_at",{ascending:false}).limit(5)
    .then(function(r){
      var el2=E("mb-mes-decl");if(!el2)return;
      var L=(r&&!r.error&&r.data)||[];
      if(!L.length){el2.innerHTML="";return;}
      var ST={en_attente:['⏳ En attente de validation','badge-yellow'],validee:['✅ Validée','badge-green'],refusee:['❌ Refusée — contactez le trésorier','badge-red']};
      var TY={cotisation:'Cotisation',tontine_cotisation:'Tontine',projet:'Projet',retard:'Retard',amende:'Amende',remboursement:'Remboursement',pret_tontine:'Prêt tontine',va_remboursement:'Vente Argent'};
      el2.innerHTML='<div class="card" style="margin-bottom:14px"><div class="card-title">🧾 Mes dernières déclarations de paiement</div>'+
        L.map(function(x){
          var s=ST[x.statut]||[esc(x.statut||'—'),'badge-gray'];
          return '<div style="display:flex;justify-content:space-between;align-items:center;gap:8px;padding:8px 0;border-bottom:1px solid var(--border);font-size:13px;flex-wrap:wrap">'+
            '<div><strong>'+fmtM(+x.montant||0)+'</strong> · '+esc(TY[x.type]||x.type||'')+
            '<div style="font-size:11px;color:var(--text3)">Payé le '+fdD(x.date_paiement)+(x.reference?' · '+esc(x.reference):'')+'</div></div>'+
            '<span class="badge '+s[1]+'">'+s[0]+'</span></div>';
        }).join('')+'</div>';
    },function(){});
}
// Carte « Serez-vous à la prochaine réunion ? » (Je viens / Je ne viens pas)
// Table reunion_reponses : chaque membre fixe sa propre réponse (RLS), tous voient les totaux.
function _mbChargerPresence(aid,mid){
  if(!aid||!mid||window._DEMO_MODE)return;
  var t=td();
  // pas de « Je viens / Je ne viens pas » tant que le jour n'est pas fixé
  var proch=((window._mbData&&window._mbData.reuns)||[]).filter(function(r){return r.date_reunion>=t&&!r.date_a_confirmer;})
    .sort(function(a,b){return a.date_reunion<b.date_reunion?-1:1;})[0];
  var elA=E("mb-presence-acc"),elR=E("mb-presence-reu");
  if(!proch){if(elA)elA.innerHTML="";if(elR)elR.innerHTML="";return;}
  sb.from("reunion_reponses").select("membre_id,reponse,remarque").eq("association_id",aid).eq("reunion_id",proch.id).then(function(r){
    if(r&&r.error){return;}
    var L=(r&&r.data)||[];
    var maLigne=L.find(function(x){return x.membre_id===mid;})||{};
    var mien=maLigne.reponse||"";
    var nOui=L.filter(function(x){return x.reponse==="oui";}).length,nNon=L.filter(function(x){return x.reponse==="non";}).length;
    var hote=proch.hote_membre_id===mid;
    var joursAvant=Math.round((new Date(proch.date_reunion)-new Date(t))/86400000);
    var btn=function(rep,lbl,on){
      var col=rep==="oui"?"var(--green)":"var(--red)";
      return '<button onclick="repondrePresence(\''+proch.id+'\',\''+rep+'\')" style="flex:1;min-width:130px;padding:10px 12px;border-radius:8px;font-size:13px;font-weight:700;cursor:pointer;border:1.5px solid '+col+';background:'+(on?col:"transparent")+';color:'+(on?"#fff":col)+'">'+lbl+'</button>';
    };
    var h='<div class="card" style="margin-bottom:14px;border:1.5px solid rgba(37,99,235,.3)">'+
      '<div class="card-title">🙋 '+(hote?"Vous recevez la prochaine réunion":"Serez-vous à la prochaine réunion ?")+'</div>'+
      '<div style="font-size:13px;color:var(--text2);margin-bottom:10px">🗓 '+fdD(proch.date_reunion)+(proch.lieu?" · 📍 "+esc(proch.lieu):"")+'</div>'+
      (hote?"":'<div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:8px">'+btn("oui","✅ Je viens",mien==="oui")+btn("non","❌ Je ne viens pas",mien==="non")+'</div>'+(mien?_mbRemarqueHTML(proch.id,mien,maLigne.remarque||""):""))+
      '<div style="font-size:12px;color:var(--text3)">'+nOui+' personne(s) viennent'+(nNon?" · "+nNon+" excusée(s)":"")+
      (!hote&&!mien?" · Répondez pour aider l\'hôte à s\'organiser":"")+'</div>'+
      _mbQuiVient(L,hote)+'</div>';
    if(elR)elR.innerHTML=h;
    // Accueil : seulement si la réunion approche (2 semaines) ou si on n'a pas encore répondu
    if(elA)elA.innerHTML=(joursAvant<=14&&(!mien||hote||joursAvant<=2))?h:"";
  },function(){});
}
// Noms des réponses : seulement si l'association l'a choisi (associations.presence_nominative) ou pour l'hôte
function _mbQuiVient(L,hote){
  if(!hote&&!(CA&&CA.presence_nominative))return "";
  var mem=(window._mbPortalMembres||[]).filter(function(m){return (m.statut||"actif")==="actif";});
  var nom=function(id){var m=mem.find(function(x){return x.id===id;})||(window._mbPortalMembres||[]).find(function(x){return x.id===id;});return m?((m.prenom||"")+" "+(m.nom||"")).trim():"";};
  var tri=function(a){return a.filter(Boolean).sort(function(x,y){return x.localeCompare(y,"fr");});};
  var rep={};L.forEach(function(x){rep[x.membre_id]=x.reponse;});
  // Nom suivi de sa remarque (« j'arriverai en retard »), le tout échappé
  var nomRq=function(x){var n=nom(x.membre_id);return n?esc(n)+(x.remarque?' <span style="color:var(--text3);font-style:italic">('+esc(x.remarque)+')</span>':''):"";};
  var triRq=function(a){return a.map(function(x){return {n:nom(x.membre_id),h:nomRq(x)};}).filter(function(o){return o.n;})
    .sort(function(p,q){return p.n.localeCompare(q.n,"fr");}).map(function(o){return o.h;});};
  var oui=triRq(L.filter(function(x){return x.reponse==="oui";}));
  var non=triRq(L.filter(function(x){return x.reponse==="non";}));
  var sans=tri(mem.filter(function(m){return !rep[m.id];}).map(function(m){return nom(m.id);})).map(esc);
  var bloc=function(titre,noms,col){
    return '<div style="margin-top:8px"><div style="font-size:12px;font-weight:700;color:'+col+'">'+titre+' ('+noms.length+')</div>'+
      '<div style="font-size:13px;color:var(--text2);line-height:1.5">'+(noms.length?noms.join(", "):"—")+'</div></div>';
  };
  return '<details style="margin-top:8px"><summary style="cursor:pointer;font-size:13px;font-weight:600;color:var(--accent-ink)">Voir qui vient</summary>'+
    bloc("Viennent",oui,"var(--green)")+bloc("Excusés",non,"var(--red)")+bloc("Pas encore répondu",sans,"var(--text3)")+'</details>';
}
// Remarque facultative sur sa réponse (reunion_reponses.remarque, 120 caractères).
// La carte peut être affichée deux fois (Accueil + Réunions) : on lit le champ voisin du bouton, pas un id.
function _mbRemarqueHTML(reunId,rep,rq){
  var puce=function(txt){return '<button type="button" onclick="presenceRemarque(\''+reunId+'\',this,\''+escJs(txt)+'\')" style="background:var(--bg3);border:1px solid var(--border);border-radius:14px;padding:4px 10px;font-size:12px;color:var(--text2);cursor:pointer">'+esc(txt)+'</button>';};
  var puces=rep==="oui"?[puce("J'arriverai en retard"),puce("Je partirai plus tôt")]:[];
  return '<div class="nk-pres-rq" style="margin-bottom:8px">'+
    '<div style="display:flex;gap:6px">'+
      '<input type="text" maxlength="120" value="'+esc(rq)+'" placeholder="Remarque (facultatif), ex. j\'arrive vers 16 h" style="flex:1;min-width:0;padding:8px 10px;font-size:13px">'+
      '<button type="button" class="btn btn-sm" onclick="presenceRemarque(\''+reunId+'\',this)">Enregistrer</button>'+
    '</div>'+
    (puces.length||rq?'<div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:6px">'+puces.join("")+
      (rq?'<button type="button" onclick="presenceRemarque(\''+reunId+'\',this,\'\')" style="background:none;border:none;font-size:12px;color:var(--text3);cursor:pointer;text-decoration:underline">Effacer la remarque</button>':'')+'</div>':'')+
  '</div>';
}
function presenceRemarque(reunId,btn,texte){
  var aid=window._mbAid,mid=window._mbMid;
  if(!aid||!mid||window._DEMO_MODE){toast("Mode démo : remarque non enregistrée");return;}
  var bloc=btn&&btn.closest?btn.closest(".nk-pres-rq"):null,inp=bloc?bloc.querySelector("input"):null;
  var v=(texte!==undefined?texte:(inp?inp.value:"")).trim().slice(0,120);
  sb.from("reunion_reponses").update({remarque:v||null}).eq("reunion_id",reunId).eq("membre_id",mid).select("id").then(function(r){
    if(r&&r.error){toastErr("Remarque non enregistrée : "+r.error.message);return;}
    if(!r||!r.data||!r.data.length){toastErr("Répondez d'abord « Je viens » ou « Je ne viens pas ».");return;}
    toast(v?"Remarque enregistrée":"Remarque effacée");
    _mbChargerPresence(aid,mid);
  });
}
function repondrePresence(reunId,rep){
  var aid=window._mbAid,mid=window._mbMid;
  if(!aid||!mid||window._DEMO_MODE){toast("Mode démo : réponse non enregistrée");return;}
  sb.from("reunion_reponses").upsert({association_id:aid,reunion_id:reunId,membre_id:mid,reponse:rep},{onConflict:"reunion_id,membre_id"}).then(function(r){
    if(r&&r.error){toastErr("Réponse non enregistrée : "+r.error.message);return;}
    toast(rep==="oui"?"✅ Présence confirmée, merci !":"👍 Absence notée, merci d'avoir prévenu");
    _mbChargerPresence(aid,mid);
  });
}
function renderMembrePortal(m,mid,aid){
  var d=window._mbData;
  var saisonSel=window._mbSaisonSel||saison();
  var saisonsDisp=window._mbSaisons||[saison()];
  var sym=(CA&&CA.devise)?({EUR:"€",USD:"$",GBP:"£",XAF:"FCFA",XOF:"CFA"}[CA.devise]||CA.devise):"€";
  // Calcul des bornes de la saison sélectionnée
  var debSai=ds2(saisonSel-1); // début saison = mois_reset de l'année N-1
  var finSai=ds2(saisonSel);   // fin = mois_reset de l'année N

  // Filtrer les données selon la saison sélectionnée
  var cots=d.cots.filter(function(c){return c.mois&&c.mois>=debSai.slice(0,7)&&c.mois<finSai.slice(0,7);});
  var rets=d.rets.filter(function(r){return dInfr(r)&&dInfr(r)>=debSai&&dInfr(r)<finSai;});
  var ams=d.ams.filter(function(a){return dInfr(a)&&dInfr(a)>=debSai&&dInfr(a)<finSai;});
  var reuns=d.reuns.filter(function(r){return r.date_reunion&&r.date_reunion>=debSai&&r.date_reunion<finSai&&r.date_reunion<=td();});
  var rembs=d.rembs; // remboursements : tous (pas de filtre saison)
  var donsB=d.donsB.filter(function(x){return x.statut!=="a_verser"&&x.date_don&&x.date_don>=debSai&&x.date_don<finSai;});
  var pretsB=d.pretsB.filter(function(x){return x.date_pret&&x.date_pret>=debSai&&x.date_pret<finSai;});

  var totC=cots.filter(function(c){return c.statut==="paye";}).reduce(function(s,c){return s+(+c.montant);},0);
  var retImp=d.rets.filter(function(r){return r.statut==="impaye";}).reduce(function(s,r){return s+(+r.montant);},0);
  var amImp=d.ams.filter(function(a){return a.statut==="impaye";}).reduce(function(s,a){return s+(+a.montant);},0);
  var rembsEn=rembs.filter(function(r){return r.statut==="en attente";});
  var rembTot=rembsEn.reduce(function(s,r){return s+(+r.montant);},0);
  var nbP=reuns.filter(function(r){return (r.presents||[]).indexOf(mid)>=0;}).length;
  var pct=reuns.length?Math.round(nbP/reuns.length*100):100;
  var pctC=pct>=80?"var(--green)":pct>=50?"var(--orange)":"var(--red)";
  var t=td();
  // Projets en cours du membre (pas de filtre saison)
  var projetsM=d.projetsMembre||[];
  var projReste=projetsM.reduce(function(s,pp){return s+Math.max(0,+pp.solde_restant||0);},0);

  // ── Helpers ────────────────────────────────────────────────────
  var hasTontine=(d.tCots&&d.tCots.length)||(d.tTirage&&d.tTirage.length)||(d.tEchanges&&d.tEchanges.length);
  var bilansSaison=d.bilansSaison||[];
  var hasBilans=bilansSaison.length>0;
  var retImpNb=d.rets.filter(function(r){return r.statut==="impaye";}).length;
  var amImpNb=d.ams.filter(function(a){return a.statut==="impaye";}).length;
  var nbAlerts=retImpNb+amImpNb+(rembsEn.length?1:0);
  var nbEchanges=(d.tEchanges||[]).length;
  var votes=d.votes||[];
  var mesVotesReponses=d.mesVotesReponses||[];
  var votesRepondusIds=mesVotesReponses.map(function(x){return x.vote_id;});
  var votesOuverts=votes.filter(function(v){return v.statut==='ouvert';});
  var votesClotures=votes.filter(function(v){return v.statut==='valide';});
  var nbVotesEnAttente=votesOuverts.filter(function(v){return votesRepondusIds.indexOf(v.id)<0;}).length;

  var saisonSel_str=
    '<div style="display:flex;align-items:center;gap:8px;margin-bottom:12px;flex-wrap:wrap">'+
    '<span style="font-size:11px;color:var(--text3)">Saison :</span>'+
    saisonsDisp.map(function(s){
      var isActive=s===saisonSel;
      return '<button class="mb-saison-btn" data-saison="'+s+'" '+
        'style="padding:3px 10px;border-radius:20px;font-size:11px;font-weight:600;cursor:pointer;border:1px solid '+(isActive?"var(--accent)":"var(--border)")+';background:'+(isActive?"rgba(26,158,122,.15)":"var(--bg3)")+';color:'+(isActive?"var(--accent-ink)":"var(--text2)")+'">'+(s-1)+'-'+s+'</button>';
    }).join("")+'</div>';

  var h=
    // ── PROFIL (toujours visible) ────────────────────────────────
    '<div style="display:flex;align-items:center;gap:14px;flex-wrap:wrap;margin-bottom:14px;padding:14px;background:var(--card);border-radius:var(--radius);box-shadow:var(--shadow)">'+
    (typeof mbAvatarProfilHTML==="function"?mbAvatarProfilHTML(m):'<div style="width:50px;height:50px;font-size:17px;background:var(--accent);color:var(--on-accent);display:flex;align-items:center;justify-content:center;border-radius:50%;font-weight:700;flex-shrink:0">'+esc((m.prenom||"").slice(0,1)+(m.nom||"").slice(0,1))+'</div>')+
    '<div style="flex:1;min-width:0">'+
    '<div style="font-weight:700;font-size:16px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">'+esc(m.prenom)+" "+esc(m.nom)+'</div>'+
    '<div style="color:var(--accent-ink);font-size:12px;font-weight:600;margin-top:2px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">🏠 Membre de '+esc((CA&&CA.nom)||"mon association")+'</div>'+
    '<div style="color:var(--text2);font-size:12px;margin-top:2px">'+(m.email||CU.email||"")+(m.tel?' · '+m.tel:"")+'</div>'+
    '<div style="margin-top:5px;display:flex;align-items:center;gap:6px;flex-wrap:wrap">'+
    '<span class="badge '+(m.statut==="actif"?"badge-green":"badge-gray")+'">'+(m.statut==="actif"?"Actif":"Inactif")+'</span>'+
    '<span style="font-size:11px;color:var(--text3)">depuis '+fdD(m.date_adhesion)+'</span>'+
    '</div></div>'+
    '<button onclick="exportMembrePDF()" style="background:var(--accent-light);border:1px solid rgba(26,158,122,.3);color:var(--accent-ink);border-radius:8px;padding:6px 10px;font-size:11px;font-weight:600;cursor:pointer;flex-shrink:0">📄 PDF</button>'+
    '</div>'+

    // ── NAVIGATION ONGLETS ────────────────────────────────────────
    '<div id="mb-tabs-nav" style="display:flex;border-bottom:2px solid var(--border);margin-bottom:16px;overflow-x:auto;-webkit-overflow-scrolling:touch;scrollbar-width:none">'+
    _mbTabBtn('accueil','🏠','Accueil',0)+
    _mbTabBtn('finances','💳','Finances',nbAlerts)+
    _mbTabBtn('reunions','📅','Réunions',0)+
    (nkDisc('actif')!==false?_mbTabBtn('messages','💬','Discussion<span id="chat-badge-mb"></span>',0):'')+
    (votes.length?_mbTabBtn('votes','🗳️','Votes',nbVotesEnAttente):'')+
    (hasTontine?_mbTabBtn('tontine','🎰','Tontine',nbEchanges):'')+
    _mbTabBtn('va','💰','Vente Argent',0)+
    (hasBilans?_mbTabBtn('bilans','📊','Bilans',0):'')+
    _mbTabBtn('aide','🎬','Aide',0)+
    '</div>'+

    // ── ONGLET : ACCUEIL ─────────────────────────────────────────
    '<div id="mbt-accueil" class="mb-tab-panel">'+
    _mbBandeauDu(d,projReste,rembsEn)+
    '<div id="mb-presence-acc"></div>'+
    '<div id="mb-mes-decl"></div>'+
    saisonSel_str+
    '<div class="sg" style="margin-bottom:16px">'+
    '<div class="stat-card blue"><div class="stat-label">Fonds adhésion</div><div class="stat-val">'+fmtM(d.soldeAdh)+'</div></div>'+
    '<div class="stat-card green"><div class="stat-label">Cotisations</div><div class="stat-val">'+fmtM(totC)+'</div><div class="stat-sub">'+(saisonSel-1)+'-'+saisonSel+'</div></div>'+
    '<div class="stat-card red"><div class="stat-label">Retards dus</div><div class="stat-val">'+fmtM(retImp)+'</div></div>'+
    '<div class="stat-card red"><div class="stat-label">Amendes dues</div><div class="stat-val">'+fmtM(amImp)+'</div></div>'+
    '<div class="stat-card '+(projReste>0?"red":"green")+'"><div class="stat-label">Projets — reste à payer</div>'+
      (projReste>0?'<div class="stat-val">'+fmtM(projReste)+'</div><div class="stat-sub">'+projetsM.filter(function(pp){return +pp.solde_restant>0;}).length+' projet(s)</div>'
        :'<div class="stat-val" style="color:var(--green)">✓ En ordre</div>')+
    '</div>'+
    '<div class="stat-card yellow"><div class="stat-label">Remb. en cours</div><div class="stat-val">'+fmtM(rembTot)+'</div></div>'+
    '<div class="stat-card" style="border-color:'+pctC+'"><div class="stat-label">Présence</div><div class="stat-val" style="color:'+pctC+'">'+pct+'%</div><div class="stat-sub">'+nbP+'/'+reuns.length+'</div></div>'+
    '<div class="stat-card '+(d.soldeCaisse>=0?"green":"red")+'"><div class="stat-label">Solde caisse</div><div class="stat-val" style="color:'+(d.soldeCaisse>=0?"var(--green)":"var(--red)")+'">'+fmtM(d.soldeCaisse)+'</div></div>'+
    '</div>'+
    (CA&&CA.podium_membres?podiumH(calcPodium(d.retsPayesAsso,d.amsPayesAsso,debSai,finSai),mNm,fmtM,(saisonSel-1)+'-'+saisonSel,mid):'')+
    (projetsM.length?
      '<div class="card" style="margin-bottom:16px"><div class="card-title">🏗 Mes projets</div>'+
      '<div class="table-wrap"><table><thead><tr><th>Projet</th><th>Quote-part</th><th>Payé</th><th>Reste</th><th>Statut</th></tr></thead><tbody>'+
      projetsM.map(function(pp){
        var qp=+pp.quote_part||0,reste=Math.max(0,+pp.solde_restant||0),paye=Math.max(0,qp-reste);
        var ech=pp.date_echeance||(pp.projets&&pp.projets.date_limite)||"";
        var st=reste<=0?'<span class="badge badge-green">✅ En ordre</span>'
          :(ech&&ech<t?'<span class="badge badge-red">🔴 En retard</span>'
          :'<span class="badge badge-yellow">🟠 Reste '+fmtM(reste)+(ech?' (avant le '+fdD(ech)+')':'')+'</span>');
        return '<tr><td>'+esc((pp.projets&&pp.projets.nom)||"Projet")+'</td><td>'+fmtM(qp)+'</td><td style="color:var(--green)">'+fmtM(paye)+'</td>'+
          '<td style="font-weight:600;color:'+(reste>0?"var(--red)":"var(--green)")+'">'+fmtM(reste)+'</td><td>'+st+'</td></tr>';
      }).join('')+
      '</tbody></table></div>'+
      (projReste>0?'<div style="font-size:12px;color:var(--text3);margin-top:8px">💳 Pour payer, utilisez « Déclarer un paiement » dans l\'onglet Finances.</div>':'')+
      '</div>'
    :'')+
    (d.caissesPerso&&d.caissesPerso.length?
      '<div class="card" style="margin-bottom:16px"><div class="card-title">🏦 Caisses perso</div>'+
      d.caissesPerso.map(function(cx){
        var col=cx.couleur||"var(--accent)";
        var sc=cx.solde>=0?"var(--green)":"var(--red)";
        return '<div style="display:flex;justify-content:space-between;align-items:center;padding:7px 0;border-bottom:1px solid var(--border);font-size:13px">'+
          '<span><span style="color:'+col+'">●</span> '+esc(cx.nom)+'</span>'+
          '<span style="font-weight:600;color:'+sc+'">'+fmtM(cx.solde)+'</span></div>';
      }).join('')+
      '</div>'
    :'')+
    '<div style="display:grid;grid-template-columns:repeat(2,1fr);gap:10px">'+
    _mbNavCard('finances','💳','Finances',nbAlerts?nbAlerts+' alerte(s)':'Cotisations, retards, déclarations')+
    _mbNavCard('reunions','📅','Réunions',pct+'% présence · '+nbP+'/'+reuns.length+' réunions')+
    (hasTontine?_mbNavCard('tontine','🎰','Tontine',nbEchanges?nbEchanges+' échange(s) en attente':'Cotisations & gains'):'')+
    _mbNavCard('va','💰','Vente Argent','Dépôts, intérêts, retraits')+
    '</div></div>'+

    // ── ONGLET : FINANCES ─────────────────────────────────────────
    '<div id="mbt-finances" class="mb-tab-panel" style="display:none">'+
    saisonSel_str+
    '<div class="card" style="margin-bottom:14px"><div class="card-title">💳 Cotisations</div>'+
    (cots.length?cots.map(function(c){
      return '<div style="display:flex;justify-content:space-between;align-items:center;padding:7px 0;border-bottom:1px solid var(--border);font-size:13px">'+
        '<span>'+(c.mois||"--")+'</span>'+
        '<div style="display:flex;align-items:center;gap:6px"><span style="font-weight:500">'+fmtM(c.montant)+'</span>'+
        '<span class="badge '+(c.statut==="paye"?"badge-green":"badge-red")+'">'+(c.statut==="paye"?"Payé":"Impayé")+'</span></div></div>';
    }).join(''):'<p style="color:var(--text3);font-size:13px">Aucune cotisation cette saison</p>')+
    '</div>'+
    // Fonds d'adhésion dû (toutes saisons : une dette ne disparaît pas avec la saison)
    ((window._mbData.adhImp||[]).length?'<div class="card" style="margin-bottom:14px"><div class="card-title">🏦 Fonds d\'adhésion à verser</div>'+
      window._mbData.adhImp.map(function(x){
        var motif=x.note||("Fonds d'adhésion "+(x.annee||""));
        return '<div style="display:flex;justify-content:space-between;align-items:center;padding:8px 0;border-bottom:1px solid var(--border);font-size:13px">'+
          '<div style="flex:1">'+esc(motif)+'</div>'+
          '<div style="display:flex;align-items:center;gap:6px"><span style="font-weight:500">'+fmtM(x.montant)+'</span>'+
          '<span class="badge badge-red">Impayé</span>'+
          '<button class="mb-decl-btn" data-id="'+esc(x.id)+'" data-table="'+(x._regul?"fonds_regul":"adhesions")+'" data-montant="'+(+x.montant||0)+'" data-type="adhesion" data-motif="'+esc(motif)+'" style="background:rgba(245,200,66,.12);border:1px solid rgba(26,158,122,.3);color:var(--accent-ink);border-radius:5px;padding:3px 8px;font-size:10px;font-weight:600;cursor:pointer">💳 Payer</button>'+
          '</div></div>';
      }).join('')+'</div>':'')+
    '<div class="card" style="margin-bottom:14px"><div class="card-title">⚠️ Retards & Amendes</div>'+
    (function(){
      var items=[].concat(
        rets.map(function(r){return Object.assign({},r,{_t:"Retard",_table:"retards",_date:dInfr(r)});}),
        ams.map(function(a){return Object.assign({},a,{_t:"Amende",_table:"amendes",_date:dInfr(a)});})
      ).sort(function(a,b){return (b._date||"").localeCompare(a._date||"");});
      if(!items.length)return '<p style="color:var(--text3);font-size:13px">✓ Aucun retard ni amende cette saison</p>';
      return items.map(function(x){
        var imp=x.statut==="impaye";
        return '<div style="display:flex;justify-content:space-between;align-items:center;padding:8px 0;border-bottom:1px solid var(--border);font-size:13px">'+
          '<div style="flex:1"><span class="badge br" style="margin-right:6px">'+x._t+'</span><span>'+(x.motif||"--")+'</span>'+
          '<div style="font-size:11px;color:var(--text3);margin-top:2px">'+fdD(x._date||"")+'</div></div>'+
          '<div style="display:flex;align-items:center;gap:6px"><span style="font-weight:500">'+fmtM(x.montant)+'</span>'+
          '<span class="badge '+(imp?"badge-red":"badge-green")+'">'+(imp?"Impayé":"Payé")+'</span>'+
          (imp?'<button class="mb-decl-btn" data-id="'+x.id+'" data-table="'+x._table+'" data-montant="'+x.montant+'" data-type="'+x._t.toLowerCase()+'" data-motif="'+(x.motif||x._t)+'" style="background:rgba(245,200,66,.12);border:1px solid rgba(26,158,122,.3);color:var(--accent-ink);border-radius:5px;padding:3px 8px;font-size:10px;font-weight:600;cursor:pointer">💳 Payer</button>':'')+
          '</div></div>';
      }).join('');
    })()+
    '</div>'+
    '<div class="card" style="margin-bottom:14px"><div class="card-title">🔄 Remboursements</div>'+
    (rembsEn.length?rembsEn.map(function(r){
      var ov=r.echeance<t;
      return '<div style="display:flex;justify-content:space-between;align-items:center;padding:7px 0;border-bottom:1px solid var(--border);font-size:13px">'+
        '<div><span class="badge '+(r.type==="don"?"badge-purple":"badge-blue")+'" style="margin-right:6px">'+r.type+'</span>'+
        '<span style="font-size:11px;color:var(--text3)">éch. '+fdD(r.echeance)+'</span></div>'+
        '<div style="display:flex;align-items:center;gap:6px"><span style="font-weight:500">'+fmtM(r.montant)+'</span>'+
        '<span class="badge '+(ov?"badge-red":"badge-yellow")+'">'+(ov?"En retard":"En attente")+'</span></div></div>';
    }).join(''):'<p style="color:var(--text3);font-size:13px">Aucun remboursement en cours</p>')+
    '</div>'+
    ((donsB.length||pretsB.length)?'<div class="card" style="margin-bottom:14px"><div class="card-title">✉️ Enveloppes & Prêts reçus</div>'+
    donsB.map(function(d2){return '<div style="display:flex;justify-content:space-between;font-size:13px;padding:6px 0;border-bottom:1px solid var(--border)"><div><span class="badge bp" style="margin-right:6px">Enveloppe</span>'+fdD(d2.date_don)+' · '+(d2.motif||"")+'</div><span style="font-weight:600;color:var(--green)">+'+fmtM(d2.montant)+'</span></div>';}).join("")+
    pretsB.map(function(p){return '<div style="display:flex;justify-content:space-between;font-size:13px;padding:6px 0;border-bottom:1px solid var(--border)"><div><span class="badge bb" style="margin-right:6px">Prêt</span>'+fdD(p.date_pret)+' · '+(p.motif||"")+'</div><span style="font-weight:600;color:var(--blue,#63B3ED)">+'+fmtM(p.montant)+'</span></div>';}).join("")+
    '</div>':'')+
    '<div id="mb-decl-zone"></div>'+
    '</div>'+

    // ── ONGLET : RÉUNIONS ─────────────────────────────────────────
    '<div id="mbt-reunions" class="mb-tab-panel" style="display:none">'+
    // Prochaine réunion (date / heure / lieu + itinéraire)
    (function(){
      var proch=(d.reuns||[]).filter(function(r){return r.date_reunion>=t;})
        .sort(function(a,b){return a.date_reunion<b.date_reunion?-1:1;})[0];
      if(!proch)return '';
      var hm=proch.heure_debut?String(proch.heure_debut).slice(0,5):((proch.notes||"").match(/Heure : (\d{1,2}:\d{2})/)||[])[1]||"";
      var lieu=proch.lieu||"";
      var mapsU=lieuMapsUrl(lieu);
      return '<div class="card" style="margin-bottom:14px;border:1.5px solid rgba(26,158,122,.3)">'+
        '<div class="card-title">📅 Prochaine réunion</div>'+
        '<div style="font-weight:600;font-size:14px;margin-bottom:6px">'+esc(proch.titre||"Réunion")+'</div>'+
        '<div style="font-size:13px;color:var(--text2);line-height:1.8">'+
        '🗓 '+nkDateReu(proch)+(hm&&!proch.date_a_confirmer?' · 🕐 '+hm:'')+'<br>'+
        '📍 '+(lieu?lieuLienH(lieu):'<span style="color:var(--text3)">Lieu à confirmer</span>')+
        '</div>'+
        (mapsU?'<a href="'+mapsU+'" target="_blank" rel="noopener" class="btn btn-secondary btn-sm" style="margin-top:10px;display:inline-flex;text-decoration:none">🧭 Itinéraire</a>':'')+
        '</div>';
    })()+
    '<div id="mb-presence-reu"></div>'+
    // Mon adresse (utilisée quand je reçois une réunion)
    '<div class="card" style="margin-bottom:14px"><div class="card-title">🏠 Mon adresse</div>'+
    '<div style="font-size:12px;color:var(--text3);margin-bottom:8px">Affichée aux membres comme lieu de réunion quand c\'est vous qui recevez.</div>'+
    '<div style="display:flex;gap:8px;flex-wrap:wrap">'+
    '<input type="text" id="mb-adresse" value="'+esc(m.adresse||"")+'" placeholder="Ex: Rue de la Loi 12, 1000 Bruxelles" maxlength="300" style="flex:1;min-width:200px">'+
    '<button class="btn btn-primary btn-sm" style="width:auto" onclick="sauverMonAdresse()">Enregistrer</button>'+
    '</div></div>'+
    saisonSel_str+
    '<div class="card"><div style="margin-bottom:16px">'+
    '<div style="display:flex;justify-content:space-between;font-size:13px;font-weight:600;margin-bottom:8px"><span>Taux de présence</span><span style="color:'+pctC+'">'+pct+'% ('+nbP+'/'+reuns.length+')</span></div>'+
    '<div class="progress" style="height:10px;border-radius:5px"><div class="progress-bar" style="width:'+pct+'%;background:'+pctC+'"></div></div></div>'+
    (reuns.length?reuns.map(function(r){
      var pr=(r.presents||[]).indexOf(mid)>=0;
      return '<div style="display:flex;justify-content:space-between;align-items:center;padding:10px 0;border-bottom:1px solid var(--border);font-size:13px">'+
        '<div style="flex:1;min-width:0">'+
        '<div style="font-weight:500;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">'+esc(r.titre)+'</div>'+
        '<div style="font-size:11px;color:var(--text3)">'+nkDateReu(r)+(r.lieu?' · 📍 '+lieuLienH(r.lieu):'')+'</div>'+
        '</div>'+
        '<div style="display:flex;align-items:center;gap:6px;flex-shrink:0;margin-left:8px">'+
        '<span class="badge '+(pr?"badge-green":"badge-red")+'">'+(pr?"✓ Présent":"✗ Absent")+'</span>'+
        (r.pv_valide?'<button onclick="genererPVMembre(\''+r.id+'\')" style="background:rgba(26,158,122,.1);border:1px solid rgba(26,158,122,.3);color:var(--accent-ink);border-radius:6px;padding:3px 8px;font-size:11px;font-weight:600;cursor:pointer;white-space:nowrap">📄 PV</button>':'')+
        '</div></div>';
    }).join(''):'<p style="color:var(--text3);font-size:13px">Aucune réunion cette saison</p>')+
    '</div></div>'+

    // ── ONGLET : VOTES ─────────────────────────────────────────────
    (votes.length?'<div id="mbt-votes" class="mb-tab-panel" style="display:none">'+
    '<div class="card" style="margin-bottom:14px"><div class="card-title">🗳️ Votes en cours ('+votesOuverts.length+')</div>'+
    (votesOuverts.length?votesOuverts.map(function(v){
      var monChoix=(mesVotesReponses.find(function(x){return x.vote_id===v.id;})||{}).choix;
      var majLabel=v.type_majorite==='absolue'?'Majorité absolue (100%)':'Majorité simple';
      return '<div style="padding:12px 0;border-bottom:1px solid var(--border)">'+
        '<div style="font-weight:600;font-size:14px;margin-bottom:2px">'+esc(v.titre)+'</div>'+
        (v.description?'<div style="font-size:12px;color:var(--text2);margin-bottom:6px;white-space:pre-line">'+esc(v.description)+'</div>':'')+
        '<div style="font-size:11px;color:var(--text3);margin-bottom:8px">'+majLabel+(v.date_limite?' · Date limite : '+fdD(v.date_limite):'')+'</div>'+
        (monChoix?
          '<span class="badge badge-green">✓ Vous avez voté : '+({pour:'Pour',contre:'Contre',abstention:'Abstention'}[monChoix]||monChoix)+'</span>'
          :
          '<div style="display:flex;gap:8px;flex-wrap:wrap">'+
          '<button class="mb-vote-btn" data-voteid="'+v.id+'" data-choix="pour" style="background:rgba(62,207,142,.12);border:1px solid var(--green);color:var(--green);border-radius:7px;padding:7px 16px;font-size:12px;font-weight:700;cursor:pointer">✅ Pour</button>'+
          '<button class="mb-vote-btn" data-voteid="'+v.id+'" data-choix="contre" style="background:rgba(244,100,95,.12);border:1px solid var(--red);color:var(--red);border-radius:7px;padding:7px 16px;font-size:12px;font-weight:700;cursor:pointer">❌ Contre</button>'+
          '<button class="mb-vote-btn" data-voteid="'+v.id+'" data-choix="abstention" style="background:var(--bg3);border:1px solid var(--border);color:var(--text2);border-radius:7px;padding:7px 16px;font-size:12px;font-weight:700;cursor:pointer">⚪ Abstention</button>'+
          '</div>'
        )+
        '</div>';
    }).join(''):'<p style="color:var(--text3);font-size:13px">Aucun vote en cours</p>')+
    '</div>'+
    '<div class="card"><div class="card-title">📊 Résultats des votes clôturés</div>'+
    (votesClotures.length?votesClotures.map(function(v){
      var monChoix=(mesVotesReponses.find(function(x){return x.vote_id===v.id;})||{}).choix;
      return '<div style="display:flex;justify-content:space-between;align-items:center;padding:9px 0;border-bottom:1px solid var(--border);font-size:13px;gap:10px">'+
        '<div style="flex:1;min-width:0">'+
        '<div style="font-weight:500;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">'+esc(v.titre)+'</div>'+
        (monChoix?'<div style="font-size:11px;color:var(--text3)">Votre vote : '+({pour:'Pour',contre:'Contre',abstention:'Abstention'}[monChoix]||monChoix)+'</div>':'')+
        '</div>'+
        '<span class="badge '+(v.resultat==='adopte'?'badge-green':'badge-red')+'">'+(v.resultat==='adopte'?'✅ Adopté':'❌ Rejeté')+'</span>'+
        '</div>';
    }).join(''):'<p style="color:var(--text3);font-size:13px">Aucun résultat pour le moment</p>')+
    '</div></div>':'')+

    // ── ONGLET : TONTINE ─────────────────────────────────────────
    (hasTontine?'<div id="mbt-tontine" class="mb-tab-panel" style="display:none">'+
    (function(){
      var tb=d.tontineBenef||{cur:[],next:[]};
      function _mbBenefListH(list){
        if(!list.length)return '<div class="empty" style="padding:8px 0">Aucun</div>';
        return list.map(function(g){
          return '<div style="display:flex;align-items:center;gap:10px;margin-bottom:10px">'+avEl(g.membre_id)+
            '<div style="flex:1;min-width:0"><div style="font-size:13px;font-weight:600;color:var(--text);white-space:nowrap;overflow:hidden;text-overflow:ellipsis">'+esc(g.nom)+'</div></div>'+
            '<span style="font-size:12px;font-weight:700;color:var(--accent-ink);flex-shrink:0">'+fmtM(g.montant)+'</span></div>';
        }).join("");
      }
      return '<div class="card" style="margin-bottom:14px"><div class="card-title">🎰 Tontine — bénéficiaires</div>'+
        '<div style="margin-bottom:14px"><div style="font-size:11px;text-transform:uppercase;letter-spacing:.5px;color:var(--text3);margin-bottom:8px">🎯 Ce mois-ci</div>'+_mbBenefListH(tb.cur)+'</div>'+
        '<div><div style="font-size:11px;text-transform:uppercase;letter-spacing:.5px;color:var(--text3);margin-bottom:8px">📆 Mois prochain</div>'+_mbBenefListH(tb.next)+'</div>'+
        '</div>';
    })()+
    (function(){
      var tCots2=d.tCots||[],tTirage2=d.tTirage||[],tDistribs2=d.tDistribs||[],tEchanges2=d.tEchanges||[];
      var cycles={};
      function _initCycle(tId,tRef){
        cycles[tId]={
          nom:(tRef&&tRef.nom)||"Tontine",
          statut:(tRef&&tRef.statut)||"",
          anneeDebut:(tRef&&tRef.annee_debut)||0,
          moisDebut:(tRef&&tRef.mois_debut)||0,
          methode:(tRef&&tRef.methode_calcul)||"fixe",
          duree:(tRef&&tRef.duree_mois)||0,
          cots:[],gains:[]
        };
      }
      tCots2.forEach(function(c){
        var tId=c.tontine_id;
        if(!cycles[tId])_initCycle(tId,c.tontines);
        cycles[tId].cots.push(c);
      });
      tTirage2.forEach(function(t2){
        var tId=t2.tontine_id;
        if(!cycles[tId])_initCycle(tId,t2.tontines);
        cycles[tId].gains.push(t2);
      });
      // Tri : cycle le plus récent en premier (année/mois de début), puis
      // par nom de tontine — pour ne pas mélanger les cycles au hasard.
      var cycleIdsTries=Object.keys(cycles).sort(function(a,b){
        var ca=cycles[a],cb=cycles[b];
        var da=ca.anneeDebut*100+ca.moisDebut,db=cb.anneeDebut*100+cb.moisDebut;
        if(db!==da)return db-da;
        return (ca.nom||"").localeCompare(cb.nom||"");
      });
      var html='';
      // ── Versements à confirmer ─────────────────────────────────
      var distNonConf=tDistribs2.filter(function(d){return !d.confirme_par_beneficiaire;});
      if(distNonConf.length){
        html+='<div class="card" style="margin-bottom:14px;border-color:rgba(244,100,95,.4);border-width:2px">';
        html+='<div class="card-title" style="color:var(--red)">✍️ Versement(s) à signer ('+distNonConf.length+')</div>';
        html+='<div class="alert alert-warning" style="font-size:12px;margin-bottom:12px">Le trésorier vous a versé ces montants. Confirmez la réception pour que votre signature apparaisse dans le PV de réunion.</div>';
        distNonConf.forEach(function(d){
          html+='<div style="display:flex;align-items:center;gap:12px;padding:10px;background:var(--bg3);border-radius:8px;margin-bottom:8px">'+
            '<div style="flex:1">'+
              '<div style="font-size:14px;font-weight:700;color:var(--text)">'+fmtM(d.montant)+' '+sym+'</div>'+
              '<div style="font-size:11px;color:var(--text3)">Versé le '+fdD(d.date_versement)+(d.reunion_id?' · Lié à une réunion':' · Hors réunion')+'</div>'+
            '</div>'+
            '<button onclick="confirmerReceptionTontine(\''+d.id+'\',\''+d.montant+'\',\''+sym+'\')" '+
            'style="background:var(--green);color:#fff;border:none;border-radius:8px;padding:9px 16px;font-size:12px;font-weight:700;cursor:pointer;white-space:nowrap">✅ Je confirme avoir reçu</button>'+
          '</div>';
        });
        html+='</div>';
      }
      if(tEchanges2.length){
        html+='<div class="card" style="margin-bottom:14px;border-color:rgba(245,200,66,.4)"><div class="card-title">🔀 Échanges en attente ('+tEchanges2.length+')</div>';
        tEchanges2.forEach(function(e){
          var localMems=window._mbPortalMembres||MC||[];
          var mbD=localMems.find(function(x){return x.id===e.demandeur_id;});
          var nomD=mbD?(mbD.prenom+' '+mbD.nom):'Membre inconnu';
          var moisDem=e.tirage_dem&&e.tirage_dem.mois_calendrier?tMoisStr(e.tirage_dem.mois_calendrier):'?';
          var gainDem=e.tirage_dem&&e.tirage_dem.montant_gain?e.tirage_dem.montant_gain:0;
          var moisAcc=e.tirage_acc&&e.tirage_acc.mois_calendrier?tMoisStr(e.tirage_acc.mois_calendrier):'?';
          var gainAcc=e.tirage_acc&&e.tirage_acc.montant_gain?e.tirage_acc.montant_gain:0;
          html+='<div style="background:var(--bg3);border-radius:8px;padding:12px;margin-bottom:8px">'+
            '<div style="font-size:13px;font-weight:700;margin-bottom:8px">'+nomD+' — '+(e.tontines&&e.tontines.nom||'Tontine')+'</div>'+
            '<div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:8px">'+
            '<div style="background:rgba(244,100,95,.08);border:1px solid rgba(244,100,95,.2);border-radius:8px;padding:6px 12px;text-align:center">'+
            '<div style="font-size:10px;color:var(--text3)">Il cède</div><div style="font-weight:700">'+moisDem+'</div><div style="font-size:11px;color:var(--text3)">'+gainDem+' '+getSym()+'</div></div>'+
            '<div style="font-size:18px;color:var(--text3)">⇄</div>'+
            '<div style="background:rgba(62,207,142,.08);border:1px solid rgba(62,207,142,.2);border-radius:8px;padding:6px 12px;text-align:center">'+
            '<div style="font-size:10px;color:var(--text3)">Vous cédez</div><div style="font-weight:700">'+moisAcc+'</div><div style="font-size:11px;color:var(--text3)">'+gainAcc+' '+getSym()+'</div></div></div>'+
            (e.raison?'<div style="font-size:11px;color:var(--text3);margin-bottom:8px;font-style:italic">Raison : '+esc(e.raison)+'</div>':'')+
            '<div style="display:flex;gap:8px">'+
            '<button class="mb-echange-repondre" data-eid="'+e.id+'" data-decision="accepte" style="background:#2D7A4F;color:#fff;border:none;border-radius:7px;padding:7px 16px;font-size:12px;font-weight:700;cursor:pointer">✓ Accepter</button>'+
            '<button class="mb-echange-repondre" data-eid="'+e.id+'" data-decision="refuse" style="background:none;border:1px solid rgba(244,100,95,.4);color:var(--red);border-radius:7px;padding:7px 12px;font-size:12px;cursor:pointer">✗ Refuser</button>'+
            '</div></div>';
        });
        html+='</div>';
      }
      // Filtre par saison : n'a de sens que s'il y a plus d'un cycle à trier.
      var saisonsCycles=cycleIdsTries.map(function(tId){
        var cy=cycles[tId];
        return cy.anneeDebut?saisonDe(cy.anneeDebut+"-"+(cy.moisDebut<10?"0":"")+(cy.moisDebut||1)+"-01"):"";
      });
      if(cycleIdsTries.length>1){
        var saisonsUniques=Array.from(new Set(saisonsCycles.filter(Boolean))).sort(function(a,b){return b-a;});
        html+='<div style="display:flex;align-items:center;gap:10px;margin-bottom:14px">'+
          '<select id="mbt-tontine-filtre-saison" onchange="filtrerMbTontine()" style="width:auto">'+
          '<option value="toutes">Toutes les saisons</option>'+
          saisonsUniques.map(function(s){return '<option value="'+s+'">Saison '+(s-1)+'-'+s+'</option>';}).join('')+
          '</select></div>';
      }
      cycleIdsTries.forEach(function(tId,idx){
        var cy=cycles[tId];
        var saisonCycle=saisonsCycles[idx];
        var cotImp=cy.cots.filter(function(c){return c.statut==="en_attente"||c.statut==="impaye";});
        var cotPay=cy.cots.filter(function(c){return c.statut==="valide";});
        var totDu=cy.cots.reduce(function(s,c){return s+(+c.montant_du);},0);
        var totPay=cotPay.reduce(function(s,c){return s+(+c.montant_du);},0);
        html+='<div class="card mbt-tontine-cycle" data-saison="'+saisonCycle+'" style="margin-bottom:14px"><div class="card-title">'+(cy.methode==='enchere'?'🔨 ':'🎰 ')+esc(cy.nom)+' '+tStatutBadge(cy.statut)+'</div>';
        if(cy.methode==='enchere'){
          // Tontine aux enchères : primes cumulées du cycle et ma part (au prorata de mes parts)
          var seancesE=(d.tTirageAll||[]).filter(function(x){return x.tontine_id===tId&&x.prime_enchere!=null;});
          var primesE=seancesE.reduce(function(s,x){return s+(+x.prime_enchere||0);},0);
          var mesParts=cy.cots.length?(+cy.cots[0].nb_parts||0):0;
          var maRep=(d.primesEnch||[]).find(function(p){return p.tontine_id===tId;});
          var pretsCy=(d.pretsEnch||[]).filter(function(p){return p.tontine_id===tId;});
          var intCy=pretsCy.filter(function(p){return p.statut==="rembourse"||p.statut==="en_cours";}).reduce(function(s,p){return s+(+p.interets||0);},0);
          var mesPrets=pretsCy.filter(function(p){return p.membre_id===window._mbMid;});
          html+='<div style="background:var(--bg3);border-radius:10px;padding:10px 12px;margin-bottom:12px;font-size:13px;line-height:1.6">'+
            'Tontine aux enchères · séances jouées : <strong>'+seancesE.length+(cy.duree?' / '+cy.duree:'')+'</strong><br>'+
            'Primes d\'enchère cumulées : <strong style="color:var(--green)">'+fmt(primesE)+' '+getSym()+'</strong>'+(intCy?' + intérêts des prêts <strong style="color:var(--green)">'+fmt(intCy)+' '+getSym()+'</strong>':'')+'<br>'+
            (maRep?'Ma part des primes : <strong style="color:var(--accent-ink)">'+fmt(maRep.montant)+' '+getSym()+'</strong> — '+(maRep.statut==='verse'?'✅ versée le '+fdD(maRep.date_versement):'⏳ à verser par le trésorier')
              :'Ma part estimée à ce jour ('+txtParts(mesParts)+') : <strong style="color:var(--accent-ink)">'+fmt(cy.duree?(primesE+intCy)*mesParts/cy.duree:0)+' '+getSym()+'</strong> <span style="color:var(--text3);font-size:11px">— répartie en fin de cycle</span>')+
            (mesPrets.length?'<div style="margin-top:8px;padding-top:8px;border-top:1px solid var(--border)"><strong>🏦 Mes prêts sur la caisse des primes</strong>'+
              mesPrets.map(function(p){
                var du=(+p.montant||0)+(+p.interets||0),retard=p.statut==='en_cours'&&p.date_echeance<td();
                return '<div style="font-size:12px;margin-top:4px">'+fmt(p.montant)+' '+getSym()+' + intérêts '+fmt(p.interets)+' '+getSym()+' = <strong>'+fmt(du)+' '+getSym()+'</strong> · '+
                  (p.statut==='rembourse'?'<span style="color:var(--green)">✅ remboursé'+(p.date_remboursement?' le '+fdD(p.date_remboursement):'')+'</span>'
                  :p.statut==='retenu'?'<span style="color:var(--orange)">retenu sur ma part de fin de cycle</span>'
                  :'à rembourser au plus tard le <strong style="color:'+(retard?'var(--red)':'var(--text)')+'">'+fdD(p.date_echeance)+'</strong>'+(retard?' <span style="color:var(--red);font-weight:600">— en retard</span>':'')+
                    ' <span style="color:var(--text3)">(déclarez le remboursement : « Déclarer un paiement », onglet Finances)</span>')+'</div>';
              }).join('')+'</div>':'')+
            '</div>';
        }
        if(cy.gains.length){
          html+='<div style="font-size:12px;color:var(--text2);text-transform:uppercase;letter-spacing:.5px;margin-bottom:8px">'+(cy.methode==='enchere'?'🏆 Mes enchères gagnées':'🏆 Mes mois de gain')+'</div>'+
            '<div style="display:flex;flex-wrap:wrap;gap:8px;margin-bottom:14px">';
          cy.gains.forEach(function(g){
            var distribue=tDistribs2.find(function(x){return x.tontine_id===tId&&x.mois_calendrier===g.mois_calendrier;});
            var echangeEnCours=(d.tEchanges||[]).find(function(e){return e.tirage_demandeur===g.id&&e.statut==='en_attente';});
            var col=distribue?"var(--green)":"var(--accent-ink)";
            html+='<div style="background:'+(distribue?"rgba(62,207,142,.1)":"rgba(245,200,66,.12)")+';border:1px solid '+col+';border-radius:8px;padding:8px 12px;text-align:center;min-width:110px">'+
              '<div style="font-size:13px;font-weight:700;color:'+col+'">'+tMoisStr(g.mois_calendrier)+'</div>'+
              '<div style="font-size:11px;color:var(--text3);margin-top:2px">'+txtParts(g.nb_parts_ce_mois)+' · '+g.montant_gain+' '+getSym()+'</div>'+
              (g.prime_enchere!=null?'<div style="font-size:10px;color:var(--text3)">prime d\'enchère '+fmt(g.prime_enchere)+' '+getSym()+'</div>':'')+
              '<div style="font-size:10px;margin-top:3px;font-weight:600;color:'+col+'">'+(distribue?'✓ Versé':'⏳ À venir')+'</div>'+
              (!distribue&&cy.statut==='en_negociation'?(echangeEnCours
                ?'<div style="margin-top:6px;font-size:10px;color:#f59e0b;font-weight:600">⏳ Échange en attente</div>'
                :'<button class="mb-echange-btn" data-slotid="'+g.id+'" data-tontid="'+tId+'" data-mois="'+g.mois_calendrier+'" style="margin-top:6px;width:100%;background:rgba(139,92,246,.15);border:1px solid rgba(139,92,246,.4);color:#8b5cf6;border-radius:5px;padding:3px 8px;font-size:10px;font-weight:600;cursor:pointer">🔄 Proposer échange</button>'):'')+
              '</div>';
          });
          html+='</div>';
        }
        if(cy.cots.length){
          html+='<div style="font-size:12px;color:var(--text2);text-transform:uppercase;letter-spacing:.5px;margin-bottom:8px">💳 Mes cotisations</div>'+
            '<div class="table-wrap"><table><thead><tr><th>Mois</th><th>Parts</th><th>Montant</th><th>Statut</th></tr></thead><tbody>';
          cy.cots.forEach(function(c){
            var imp=c.statut==="en_attente"||c.statut==="impaye";
            html+='<tr><td>'+tMoisStr(c.mois_calendrier)+'</td><td style="text-align:center">'+fmtParts(c.nb_parts)+'</td>'+
              '<td style="font-weight:600">'+c.montant_du+' '+getSym()+'</td>'+
              '<td>'+tCotStatutBadge(c.statut)+(imp?'<button class="mb-tontine-pay-btn" data-cotid="'+c.id+'" data-tontid="'+tId+'" data-montant="'+c.montant_du+'" data-mois="'+c.mois_calendrier+'" style="margin-left:8px;background:rgba(245,200,66,.12);border:1px solid rgba(26,158,122,.3);color:var(--accent-ink);border-radius:5px;padding:3px 8px;font-size:10px;font-weight:600;cursor:pointer">💳 Payer</button>':'')+
              '</td></tr>';
          });
          html+='</tbody></table></div>'+
          '<div style="display:flex;gap:12px;margin-top:8px;font-size:12px;color:var(--text2)">'+
          '<span>Payé : <strong style="color:var(--green)">'+totPay+' '+getSym()+'</strong></span>'+
          '<span>Total : <strong>'+totDu+' '+getSym()+'</strong></span>'+
          (cotImp.length?'<span>Impayé : <strong style="color:var(--red)">'+cotImp.reduce(function(s,c){return s+(+c.montant_du);},0)+' '+getSym()+'</strong></span>':'<span style="color:var(--green)">✓ À jour</span>')+
          '</div>';
        }
        html+='</div>';
      });
      return html;
    })()+
    '</div>':'')+

    // ── ONGLET : VENTE ARGENT ─────────────────────────────────────
    '<div id="mbt-va" class="mb-tab-panel" style="display:none">'+
    '<div id="mb-va-zone"></div>'+
    '</div>'+

    // ── ONGLET : DISCUSSION (messagerie de l'association) ─────────
    '<div id="mbt-messages" class="mb-tab-panel" style="display:none"><div id="mb-chat-zone"></div></div>'+

    // ── ONGLET : AIDE (guide vidéo) ───────────────────────────────
    '<div id="mbt-aide" class="mb-tab-panel" style="display:none">'+
    '<div class="card" style="margin-bottom:14px"><div style="font-size:13px;color:var(--text2)">🎬 Des vidéos d’une minute pour utiliser ton espace membre.</div></div>'+
    guideHtml(['membre'])+
    '<p style="font-size:12px;color:var(--text3);text-align:center;margin-top:14px"><a href="/confidentialite.html" target="_blank" rel="noopener" style="color:inherit">Confidentialité et mentions légales</a> · <a href="/cgu.html" target="_blank" rel="noopener" style="color:inherit">CGU</a> · <a href="mailto:nkap@nkap-app.be" style="color:inherit">nkap@nkap-app.be</a></p>'+
    '</div>'+

    // ── ONGLET : BILANS DE SAISON ──────────────────────────────────
    (hasBilans?'<div id="mbt-bilans" class="mb-tab-panel" style="display:none">'+
      bilansSaison.map(function(b){
        return '<div class="card" style="display:flex;align-items:center;justify-content:space-between;gap:12px;margin-bottom:10px;flex-wrap:wrap">'+
          '<div><div style="font-weight:700;font-size:15px">Saison '+(b.saison-1)+'-'+b.saison+'</div>'+
          '<div style="font-size:12px;color:var(--text3)">Du '+fdD(b.date_debut)+' au '+fdD(b.date_fin)+' · clôturé le '+fdD(b.date_cloture)+'</div></div>'+
          '<button class="btn btn-primary btn-sm" onclick="voirBilanSaisonMembre(\''+b.id+'\')">📊 Voir le bilan</button>'+
          '</div>';
      }).join('')+
    '</div>':'')+
    '</div>';

    // Sélecteur saison
    saisonSel_str+

    // Stats saison
    '<div class="sg" style="margin-bottom:18px">'+
    '<div class="stat-card blue"><div class="stat-label">Fonds adhésion</div><div class="stat-val">'+fmtM(d.soldeAdh)+'</div></div>'+
    '<div class="stat-card green"><div class="stat-label">Cotisations payées</div><div class="stat-val">'+fmtM(totC)+'</div><div class="stat-sub">Saison '+(saisonSel-1)+'-'+saisonSel+'</div></div>'+
    '<div class="stat-card red"><div class="stat-label">Retards dus</div><div class="stat-val">'+fmtM(retImp)+'</div></div>'+
    '<div class="stat-card red"><div class="stat-label">Amendes dues</div><div class="stat-val">'+fmtM(amImp)+'</div></div>'+
    '<div class="stat-card yellow"><div class="stat-label">Remb. en cours</div><div class="stat-val">'+fmtM(rembTot)+'</div></div>'+
    '<div class="stat-card" style="border-color:'+pctC+'"><div class="stat-label">Présence</div><div class="stat-val" style="color:'+pctC+'">'+pct+'%</div><div class="stat-sub">'+nbP+"/"+reuns.length+" réunions</div></div>"+
    "</div>"+

    // Grille 2 colonnes
    '<div style="display:grid;grid-template-columns:1fr 1fr;gap:18px">'+

    // Cotisations
    '<div class="card"><div class="card-title">Cotisations</div>'+
    (cots.length?cots.map(function(c){
      return '<div style="display:flex;justify-content:space-between;align-items:center;padding:7px 0;border-bottom:1px solid var(--border);font-size:13px">'+
        '<span>'+(c.mois||"--")+'</span>'+
        '<div style="display:flex;align-items:center;gap:6px">'+
        '<span style="font-weight:500">'+fmtM(c.montant)+'</span>'+
        '<span class="badge '+(c.statut==="paye"?"badge-green":"badge-red")+'">'+(c.statut==="paye"?"Payé":"Impayé")+'</span>'+
        '</div></div>';
    }).join(''):'<p style="color:var(--text3);font-size:13px">Aucune cotisation cette saison</p>')+
    '</div>'+

    // Réunions
    '<div class="card"><div class="card-title">Réunions</div>'+
    '<div style="margin-bottom:12px"><div style="display:flex;justify-content:space-between;font-size:12px;color:var(--text2);margin-bottom:6px"><span>Taux de présence</span><span>'+pct+'%</span></div>'+
    '<div class="progress" style="height:8px"><div class="progress-bar" style="width:'+pct+'%;background:'+pctC+'"></div></div></div>'+
    (reuns.length?reuns.map(function(r){
      var pr=(r.presents||[]).indexOf(mid)>=0;
      return '<div style="display:flex;justify-content:space-between;align-items:center;padding:6px 0;border-bottom:1px solid var(--border);font-size:13px">'+
        '<span>'+esc(r.titre)+'</span>'+
        '<div style="display:flex;align-items:center;gap:6px">'+
        '<span style="font-size:11px;color:var(--text3)">'+fdD(r.date_reunion)+'</span>'+
        '<span class="badge '+(pr?"badge-green":"badge-red")+'">'+(pr?"Présent":"Absent")+'</span>'+
        '</div></div>';
    }).join(''):'<p style="color:var(--text3);font-size:13px">Aucune réunion cette saison</p>')+
    '</div>'+

    // Retards & Amendes
    '<div class="card"><div class="card-title">Retards & Amendes</div>'+
    (function(){
      var items=[].concat(
        rets.map(function(r){return Object.assign({},r,{_t:"Retard",_table:"retards",_date:dInfr(r)});}),
        ams.map(function(a){return Object.assign({},a,{_t:"Amende",_table:"amendes",_date:dInfr(a)});})
      ).sort(function(a,b){return (b._date||"").localeCompare(a._date||"");});
      if(!items.length)return '<p style="color:var(--text3);font-size:13px">Aucun retard ni amende cette saison</p>';
      return items.map(function(x){
        var impaye=x.statut==="impaye";
        var declBtn=impaye?
          '<button class="mb-decl-btn" data-id="'+x.id+'" data-table="'+x._table+'" data-montant="'+x.montant+'" data-type="'+x._t.toLowerCase()+'" data-motif="'+(x.motif||x._t)+'"'+
          ' style="background:rgba(245,200,66,.12);border:1px solid rgba(26,158,122,.3);color:var(--accent-ink);border-radius:5px;padding:3px 8px;font-size:10px;font-weight:600;cursor:pointer">💳 Payer</button>':'';
        return '<div style="display:flex;justify-content:space-between;align-items:center;padding:8px 0;border-bottom:1px solid var(--border);font-size:13px">'+
          '<div style="flex:1"><span class="badge br" style="margin-right:6px">'+x._t+'</span><span>'+(x.motif||"--")+'</span>'+
          '<div style="font-size:11px;color:var(--text3);margin-top:2px">'+fdD(x._date||"")+'</div></div>'+
          '<div style="display:flex;align-items:center;gap:6px">'+
          '<span style="font-weight:500">'+fmtM(x.montant)+'</span>'+
          '<span class="badge '+(impaye?"badge-red":"badge-green")+'">'+(impaye?"Impayé":"Payé")+'</span>'+
          declBtn+
          '</div></div>';
      }).join('');
    })()+
    '</div>'+

    // Remboursements
    '<div class="card"><div class="card-title">Remboursements en cours</div>'+
    (rembsEn.length?rembsEn.map(function(r){
      var ov=r.echeance<t;
      return '<div style="display:flex;justify-content:space-between;align-items:center;padding:7px 0;border-bottom:1px solid var(--border);font-size:13px">'+
        '<div><span class="badge '+(r.type==="don"?"badge-purple":"badge-blue")+'" style="margin-right:6px">'+r.type+'</span>'+
        '<span style="font-size:11px;color:var(--text3)">éch. '+fdD(r.echeance)+'</span></div>'+
        '<div style="display:flex;align-items:center;gap:6px">'+
        '<span style="font-weight:500">'+fmtM(r.montant)+'</span>'+
        '<span class="badge '+(ov?"badge-red":"badge-yellow")+'">'+(ov?"En retard":"En attente")+'</span>'+
        '</div></div>';
    }).join(''):'<p style="color:var(--text3);font-size:13px">Aucun remboursement en cours</p>')+
    '</div>'+

    '</div>'+

    // Dons & Prêts reçus (saison)
    ((donsB.length||pretsB.length)?
    '<div class="card" style="margin-top:18px"><div class="card-title">Enveloppes & Prêts reçus cette saison</div>'+
    donsB.map(function(d){return '<div style="display:flex;justify-content:space-between;font-size:13px;padding:6px 0;border-bottom:1px solid var(--border)"><div><span class="badge bp" style="margin-right:6px">Enveloppe</span>'+fdD(d.date_don)+' · '+(d.motif||"")+'</div><span style="font-weight:600;color:var(--green)">+'+fmtM(d.montant)+'</span></div>';}).join("")+
    pretsB.map(function(p){return '<div style="display:flex;justify-content:space-between;font-size:13px;padding:6px 0;border-bottom:1px solid var(--border)"><div><span class="badge bb" style="margin-right:6px">Prêt</span>'+fdD(p.date_pret)+' · '+(p.motif||"")+'</div><span style="font-weight:600;color:var(--blue,#63B3ED)">+'+fmtM(p.montant)+'</span></div>';}).join("")+
    '</div>':'')+

    // ── SECTION TONTINE ─────────────────────────────────────────
    (function(){
      var tCots=d.tCots||[], tTirage=d.tTirage||[], tDistribs=d.tDistribs||[], tEchanges=d.tEchanges||[];
      if(!tCots.length&&!tTirage.length&&!tEchanges.length)return '';

      // Grouper les cotisations tontine par cycle
      var cycles={};
      function _initCycleAccueil(tId,tRef){
        cycles[tId]={
          nom:(tRef&&tRef.nom)||"Tontine",
          statut:(tRef&&tRef.statut)||"",
          anneeDebut:(tRef&&tRef.annee_debut)||0,
          moisDebut:(tRef&&tRef.mois_debut)||0,
          methode:(tRef&&tRef.methode_calcul)||"fixe",
          duree:(tRef&&tRef.duree_mois)||0,
          cots:[],gains:[]
        };
      }
      tCots.forEach(function(c){
        var tId=c.tontine_id;
        if(!cycles[tId])_initCycleAccueil(tId,c.tontines);
        cycles[tId].cots.push(c);
      });
      tTirage.forEach(function(t){
        var tId=t.tontine_id;
        if(!cycles[tId])_initCycleAccueil(tId,t.tontines);
        cycles[tId].gains.push(t);
      });
      // Tri : cycle le plus récent en premier, puis nom de tontine
      var cycleIdsTries=Object.keys(cycles).sort(function(a,b){
        var ca=cycles[a],cb=cycles[b];
        var da=ca.anneeDebut*100+ca.moisDebut,db=cb.anneeDebut*100+cb.moisDebut;
        if(db!==da)return db-da;
        return (ca.nom||"").localeCompare(cb.nom||"");
      });

      var html='<div class="card" style="margin-top:18px;border-color:rgba(26,158,122,.3)">';
      html+='<div class="card-title" style="color:var(--accent-ink)">🎰 Ma Tontine</div>';

      // ── Échanges en attente (ce membre doit répondre) ──────────
      if(tEchanges.length){
        html+='<div style="background:rgba(245,200,66,.06);border:1px solid rgba(245,200,66,.25);border-radius:10px;padding:14px;margin-bottom:16px">';
        html+='<div style="font-size:13px;font-weight:700;color:var(--accent-ink);margin-bottom:10px">🔀 Demande(s) d\'échange en attente ('+tEchanges.length+')</div>';
        tEchanges.forEach(function(e){
          // Chercher dans MC d'abord, sinon dans les membres chargés pour le portal
          var localMems=window._mbPortalMembres||MC||[];
          var mbD=localMems.find(function(x){return x.id===e.demandeur_id;});
          var nomD=mbD?(mbD.prenom+' '+mbD.nom):'Membre inconnu';
          var nomTontine=e.tontines&&e.tontines.nom||'Tontine';
          // Mois du demandeur (ce qu'il cède) et mois de l'accepteur (ce qu'il cède)
          var moisDem=e.tirage_dem&&e.tirage_dem.mois_calendrier?tMoisStr(e.tirage_dem.mois_calendrier):'?';
          var gainDem=e.tirage_dem&&e.tirage_dem.montant_gain?e.tirage_dem.montant_gain:0;
          var moisAcc=e.tirage_acc&&e.tirage_acc.mois_calendrier?tMoisStr(e.tirage_acc.mois_calendrier):'?';
          var gainAcc=e.tirage_acc&&e.tirage_acc.montant_gain?e.tirage_acc.montant_gain:0;
          var sym2=(CA&&CA.devise)?({EUR:'€',USD:'$',GBP:'£',XAF:'FCFA',XOF:'CFA'}[CA.devise]||CA.devise):'€';
          html+='<div style="background:var(--bg2);border-radius:8px;padding:12px;margin-bottom:8px">'+
            '<div style="font-size:13px;font-weight:700;color:var(--text);margin-bottom:8px">'+nomD+' — '+nomTontine+'</div>'+
            '<div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:8px;font-size:13px">'+
            '<div style="background:rgba(244,100,95,.08);border:1px solid rgba(244,100,95,.2);border-radius:8px;padding:6px 12px;text-align:center">'+
            '<div style="font-size:10px;color:var(--text3);margin-bottom:2px">Il cède</div>'+
            '<div style="font-weight:700;color:var(--text)">'+moisDem+'</div>'+
            '<div style="font-size:11px;color:var(--text3)">'+gainDem+' '+getSym()+'</div>'+
            '</div>'+
            '<div style="font-size:18px;color:var(--text3)">⇄</div>'+
            '<div style="background:rgba(62,207,142,.08);border:1px solid rgba(62,207,142,.2);border-radius:8px;padding:6px 12px;text-align:center">'+
            '<div style="font-size:10px;color:var(--text3);margin-bottom:2px">Vous cédez</div>'+
            '<div style="font-weight:700;color:var(--text)">'+moisAcc+'</div>'+
            '<div style="font-size:11px;color:var(--text3)">'+gainAcc+' '+getSym()+'</div>'+
            '</div>'+
            '</div>'+
            (e.raison?'<div style="font-size:11px;color:var(--text3);margin-bottom:8px;font-style:italic">Raison : '+esc(e.raison)+'</div>':'')+
            '<div style="display:flex;gap:8px">'+
            '<button class="mb-echange-repondre" data-eid="'+e.id+'" data-decision="accepte" '+
            'style="background:#2D7A4F;color:#fff;border:none;border-radius:7px;padding:7px 16px;font-size:12px;font-weight:700;cursor:pointer">✓ Accepter</button>'+
            '<button class="mb-echange-repondre" data-eid="'+e.id+'" data-decision="refuse" '+
            'style="background:none;border:1px solid rgba(244,100,95,.4);color:var(--red);border-radius:7px;padding:7px 12px;font-size:12px;cursor:pointer">✗ Refuser</button>'+
            '</div></div>';
        });
        html+='</div>';
      }

      cycleIdsTries.forEach(function(tId){
        var cy=cycles[tId];
        var sym2=sym;

        // Cotisations tontine
        var cotImp=cy.cots.filter(function(c){return c.statut==="en_attente"||c.statut==="impaye";});
        var cotPay=cy.cots.filter(function(c){return c.statut==="valide";});
        var totDu=cy.cots.reduce(function(s,c){return s+(+c.montant_du);},0);
        var totPay=cotPay.reduce(function(s,c){return s+(+c.montant_du);},0);

        html+='<div style="margin-bottom:18px">';
        html+='<div style="font-size:14px;font-weight:700;color:var(--text);margin-bottom:10px">'+esc(cy.nom)+' '+tStatutBadge(cy.statut)+'</div>';

        // Mois où le membre gagne
        if(cy.gains.length){
          html+='<div style="margin-bottom:12px">';
          html+='<div style="font-size:12px;color:var(--text2);text-transform:uppercase;letter-spacing:.5px;margin-bottom:8px">🏆 Mes mois de gain</div>';
          html+='<div style="display:flex;flex-wrap:wrap;gap:8px">';
          cy.gains.forEach(function(g){
            var distribue=tDistribs.find(function(x){return x.tontine_id===tId&&x.mois_calendrier===g.mois_calendrier;});
            var echangeEnCours=(d.tEchanges||[]).find(function(e){return e.tirage_demandeur===g.id&&e.statut==='en_attente';});
            var col=distribue?"var(--green)":"var(--accent-ink)";
            var bg=distribue?"rgba(62,207,142,.1)":"rgba(245,200,66,.12)";
            html+='<div style="background:'+bg+';border:1px solid '+col+';border-radius:8px;padding:8px 12px;text-align:center;min-width:120px">'+
              '<div style="font-size:13px;font-weight:700;color:'+col+'">'+tMoisStr(g.mois_calendrier)+'</div>'+
              '<div style="font-size:11px;color:var(--text3);margin-top:2px">'+txtParts(g.nb_parts_ce_mois)+' · '+g.montant_gain+' '+getSym()+'</div>'+
              (g.prime_enchere!=null?'<div style="font-size:10px;color:var(--text3)">prime d\'enchère '+fmt(g.prime_enchere)+' '+getSym()+'</div>':'')+
              '<div style="font-size:10px;margin-top:3px;font-weight:600;color:'+col+'">'+(distribue?'✓ Versé':'⏳ À venir')+'</div>'+
              (!distribue&&cy.statut==='en_negociation'?(
                echangeEnCours
                  ?'<div style="margin-top:6px;font-size:10px;color:#f59e0b;font-weight:600">⏳ Échange en attente</div>'
                  :'<button class="mb-echange-btn" data-slotid="'+g.id+'" data-tontid="'+tId+'" data-mois="'+g.mois_calendrier+'" style="margin-top:6px;width:100%;background:rgba(139,92,246,.15);border:1px solid rgba(139,92,246,.4);color:#8b5cf6;border-radius:5px;padding:3px 8px;font-size:10px;font-weight:600;cursor:pointer">🔄 Proposer échange</button>'
              ):'')+
              '</div>';
          });
          html+='</div></div>';

          // Section demandes d'échange en cours
          var mesEchanges=(d.tEchanges||[]).filter(function(e){return cy.gains.some(function(g){return g.id===e.tirage_demandeur;});});
          if(mesEchanges.length){
            html+='<div style="margin-bottom:12px">';
            html+='<div style="font-size:12px;color:var(--text2);text-transform:uppercase;letter-spacing:.5px;margin-bottom:8px">🔄 Mes demandes d\'échange</div>';
            mesEchanges.forEach(function(e){
              var statutColor={en_attente:'#f59e0b',accepte:'var(--green)',refuse:'var(--red)'}[e.statut]||'var(--text3)';
              var statutLabel={en_attente:'⏳ En attente admin',accepte:'✅ Accepté',refuse:'❌ Refusé'}[e.statut]||e.statut;
              html+='<div style="display:flex;align-items:center;gap:10px;padding:8px 10px;background:var(--bg3);border-radius:8px;margin-bottom:6px;font-size:12px">'+
                '<div style="flex:1"><span style="color:var(--text2)">Demande du '+(e.created_at?e.created_at.slice(0,10):'--')+'</span>'+
                (e.raison?'<div style="color:var(--text3);font-size:11px;margin-top:2px">'+esc(e.raison)+'</div>':'')+
                '</div>'+
                '<span style="color:'+statutColor+';font-weight:700;font-size:11px">'+statutLabel+'</span>'+
                (e.statut==='en_attente'?'<button onclick="annulerEchangeMembre(\''+e.id+'\')" style="background:rgba(244,100,95,.1);border:1px solid rgba(244,100,95,.3);color:var(--red);border-radius:5px;padding:2px 7px;font-size:10px;cursor:pointer">✕ Annuler</button>':'')+
                '</div>';
            });
            html+='</div>';
          }
        }

        // Cotisations tontine par mois
        if(cy.cots.length){
          html+='<div style="font-size:12px;color:var(--text2);text-transform:uppercase;letter-spacing:.5px;margin-bottom:8px">💳 Mes cotisations tontine</div>';
          html+='<div class="table-wrap"><table><thead><tr><th>Mois</th><th>Parts</th><th>Montant</th><th>Statut</th></tr></thead><tbody>';
          cy.cots.forEach(function(c){
            var imp=c.statut==="en_attente"||c.statut==="impaye";
            html+='<tr>'+
              '<td>'+tMoisStr(c.mois_calendrier)+'</td>'+
              '<td style="text-align:center">'+fmtParts(c.nb_parts)+'</td>'+
              '<td style="font-weight:600">'+c.montant_du+' '+getSym()+'</td>'+
              '<td>'+tCotStatutBadge(c.statut)+
              (imp?'<button class="mb-tontine-pay-btn" data-cotid="'+c.id+'" data-tontid="'+tId+'" data-montant="'+c.montant_du+'" data-mois="'+c.mois_calendrier+'" '+
              'style="margin-left:8px;background:rgba(245,200,66,.12);border:1px solid rgba(26,158,122,.3);color:var(--accent-ink);border-radius:5px;padding:3px 8px;font-size:10px;font-weight:600;cursor:pointer">💳 Payer</button>':'')+
              '</td></tr>';
          });
          html+='</tbody></table></div>';

          // Résumé
          html+='<div style="display:flex;gap:16px;margin-top:8px;font-size:12px;color:var(--text2)">'+
            '<span>Payé : <strong style="color:var(--green)">'+totPay+' '+getSym()+'</strong></span>'+
            '<span>Total : <strong>'+totDu+' '+getSym()+'</strong></span>'+
            (cotImp.length?'<span>Impayé : <strong style="color:var(--red)">'+cotImp.reduce(function(s,c){return s+(+c.montant_du);},0)+' '+getSym()+'</strong></span>':'<span style="color:var(--green)">✓ À jour</span>')+
            '</div>';
        }

        html+='</div>';
      });

      html+='</div>';
      return html;
    })();


  E("mb-loading").style.display="none";
  E("mb-content").style.display="block";
  E("mb-content").innerHTML=h;
  _mbChargerMesDeclarations(aid,mid);
  _mbChargerPresence(aid,mid);

  // ── Activer l'onglet par défaut ──────────────────────────────
  switchMbTab(window._mbActiveTab||'accueil',true);

  // ── Boutons saison ───────────────────────────────────────────
  E("mb-content").querySelectorAll(".mb-saison-btn").forEach(function(btn){
    btn.addEventListener("click",function(){
      window._mbSaisonSel=parseEntier(this.dataset.saison,{fallback:new Date().getFullYear(),min:2000,max:2100});
      renderMembrePortal(window._mbM,window._mbMid,window._mbAid);
    });
  });

  window._mbDernierChargement=Date.now();

  // ── Délégation d'événements ──────────────────────────────────
  var mbContent=E("mb-content");
  if(mbContent&&!mbContent._listenerSet){
    mbContent._listenerSet=true;
    mbContent.addEventListener("click",function(e){
      var mid2=window._mbMid, aid2=window._mbAid;
      var btn=e.target.closest(".mb-decl-btn");
      if(btn){ouvrirMiniDecl(btn.dataset.id,btn.dataset.table,btn.dataset.montant,btn.dataset.type,btn.dataset.motif,mid2,aid2);return;}
      var tbtn=e.target.closest(".mb-tontine-pay-btn");
      if(tbtn){ouvrirMiniDeclTontine(tbtn.dataset.cotid,tbtn.dataset.tontid,tbtn.dataset.montant,tbtn.dataset.mois,mid2,aid2);return;}
      var ebtn=e.target.closest(".mb-echange-repondre");
      if(ebtn){
        var eid=ebtn.dataset.eid,decision=ebtn.dataset.decision;
        if(decision==='accepte'&&!confirm('Accepter cet échange de mois ?'))return;
        if(decision==='refuse'&&!confirm('Refuser cet échange de mois ?'))return;
        repondreEchangeMembre(eid,decision,mid2,aid2);return;
      }
      var xbtn=e.target.closest(".mb-echange-btn");
      if(xbtn){ouvrirEchangeMembre(xbtn.dataset.slotid,xbtn.dataset.tontid,xbtn.dataset.mois,mid2,aid2);return;}
      var vbtn=e.target.closest(".mb-vote-btn");
      if(vbtn){
        var choixLabels={pour:'Pour',contre:'Contre',abstention:'Abstention'};
        if(!confirm('Confirmer votre vote : '+(choixLabels[vbtn.dataset.choix]||vbtn.dataset.choix)+' ?\n\nVotre choix ne pourra plus être modifié.'))return;
        voterMembre(vbtn.dataset.voteid,vbtn.dataset.choix,mid2,aid2);
      }
    });
  }

  // ── Zone déclaration → injectée dans l'onglet Finances ──────
  var declContainer=E("mb-decl-zone");
  if(declContainer)declContainer.innerHTML=buildDeclZone(mid,aid,sym,d.cots,d.tCots);

  // ── Vente Argent → chargé à la première visite de l'onglet ──
  if(window._mbActiveTab==='va'){chargeVAZoneMembre(mid,aid,sym);}

  // ── Discussion : pastille des messages non lus ───────────────
  chatNonLus(aid);

  // ── Élections : onglet ajouté s'il y a une élection en cours ──
  _mbElectionsInit();
}

