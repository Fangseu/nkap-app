// Montant du PV : sans décimales s'il est rond (250), sinon 2 décimales (37,46) — jamais 37.459999…
function _pvM(n){n=Math.round((+n||0)*100)/100;return new Intl.NumberFormat("fr-FR",{minimumFractionDigits:n%1===0?0:2,maximumFractionDigits:2}).format(n);}
// ================================================================
// PROCÈS-VERBAL DE RÉUNION — PDF
// ================================================================
function genererPV(reunId,sansAnnexe,retour){
  sb.from("reunions").select("*").eq("id",reunId).eq("association_id",CA.id).single().then(function(r){
    if(!r.data)return;
    var ru=r.data;
    var sym=(CA&&CA.devise)?({EUR:"€",USD:"$",GBP:"£",XAF:"FCFA",XOF:"CFA"}[CA.devise]||CA.devise):"€";
    var aid=CA.id;

    var presents=(ru.presents||[]);
    var absents=(ru.absents||[]);
    var retardsList=(ru.retards_list||[]).filter(function(x){return x.montant>0;});
    var aLheure=presents.filter(function(id){return !retardsList.find(function(x){return x.membreId===id;});});
    var totRetards=retardsList.reduce(function(s,x){return s+x.montant;},0);

    // Charger amendes + données pour calculer les 3 soldes en parallèle.
    // Caisse principale et Fond cotisations sont recalculés en ne retenant que
    // les opérations dont la date est <= date de la réunion, pour que le PV
    // reflète toujours le solde tel qu'il était CE jour-là (pas le solde live
    // au moment où on régénère/relit le PV plus tard) — ainsi on peut toujours
    // retrouver combien il y avait en caisse à une réunion passée, même si le
    // solde a changé depuis.
    Promise.all([
      sb.from("amendes").select("*,membres(prenom,nom)").eq("reunion_id",reunId),
      // Fond caisse = retards payés + amendes payées - sorties caisse, jusqu'à la date du PV
      sb.from("retards").select("montant,statut,date_paiement").eq("association_id",aid).lte("date_paiement",ru.date_reunion),
      sb.from("amendes").select("montant,statut,date_paiement").eq("association_id",aid).lte("date_paiement",ru.date_reunion),
      sb.from("sorties_caisse").select("montant,date_sortie").eq("association_id",aid).lte("date_sortie",ru.date_reunion),
      // Fond cotisations = cotisations payées - virements sortants, jusqu'à la date du PV
      sb.from("cotisations").select("montant,statut,date_paiement").eq("association_id",aid).lte("date_paiement",ru.date_reunion),
      sb.from("virements_cotisation").select("montant,date_virement").eq("association_id",aid).lte("date_virement",ru.date_reunion),
      // Fond adhésion (solde courant — voir note plus bas)
      sb.from("fonds_adhesion").select("solde").eq("association_id",aid),
      sb.from("adhesions").select("montant,statut,date_paiement").eq("association_id",aid).lte("date_paiement",ru.date_reunion),
      // Versements tontine liés à cette réunion
      sb.from("tontine_distributions").select("*").eq("association_id",aid).eq("reunion_id",reunId),
      // Signataires = Bureau enregistré en base (persistant, par association, lisible par les membres)
      sb.from("bureau").select("president_id,secretaire_id").eq("association_id",aid).maybeSingle(),
      // rs[10] Soldes d'ouverture (kit de démarrage), comptés s'ils sont datés au plus tard du jour du PV
      sb.from("soldes_ouverture").select("caisse,montant,date_solde").eq("association_id",aid)
    ]).then(function(rs){
      var amendes=rs[0].data||[];
      var totAmendes=amendes.reduce(function(s,a){return s+(+a.montant);},0);
      var distTontine=rs[8]?rs[8].data||[]:[];

      // Calcul fond caisse
      var retsPayes=(rs[1].data||[]).filter(function(x){return x.statut==='paye';});
      var amsPayes=(rs[2].data||[]).filter(function(x){return x.statut==='paye';});
      var sorties=rs[3].data||[];
      var ouvPV=(rs[10]&&rs[10].data)||[];
      var soldeCaisse=nkOuverture(ouvPV,"principale",ru.date_reunion)+retsPayes.reduce(function(s,x){return s+(+x.montant);},0)
        +amsPayes.reduce(function(s,x){return s+(+x.montant);},0)
        -sorties.reduce(function(s,x){return s+(+x.montant);},0);

      // Calcul fond cotisations
      var cotsPayees=(rs[4].data||[]).filter(function(x){return x.statut==='paye';});
      var virements=rs[5].data||[];
      var soldeCotisations=nkOuverture(ouvPV,"cotisations",ru.date_reunion)+cotsPayees.reduce(function(s,x){return s+(+x.montant);},0)
        -virements.reduce(function(s,x){return s+(+x.montant);},0);

      // Calcul fond adhésion
      // Une ligne fonds_adhesion PAR MEMBRE : somme des soldes (avant : .maybeSingle() échouait dès
      // 2 membres et le PV additionnait les fiches d'adhésion, doublons compris — LE MBOA 4 460 € au lieu de 3 000 €)
      var lignesFond=rs[6].data||[];
      var soldeFondAdhesion=lignesFond.reduce(function(s,x){return s+(+x.solde||0);},0);
      if(!lignesFond.length){
        var adhPayees=(rs[7].data||[]).filter(function(x){return x.statut==='paye'||x.statut==='payé';});
        soldeFondAdhesion=adhPayees.reduce(function(s,x){return s+(+x.montant);},0);
      }

      var dateStr=new Date().toLocaleDateString("fr-FR",{day:"numeric",month:"long",year:"numeric"});
      var dateReun=new Date(ru.date_reunion).toLocaleDateString("fr-FR",{weekday:"long",day:"numeric",month:"long",year:"numeric"});

      // Signatures électroniques
      // Bureau en base d'abord ; sinon ancien choix "Signataires des PV" (navigateur)
      var bur=(rs[9]&&rs[9].data)||{};
      var sigLoc={};try{sigLoc=JSON.parse(localStorage.getItem("mboa-signataires")||"{}")||{};}catch(e){}
      var presId=bur.president_id||sigLoc.president, secId=bur.secretaire_id||sigLoc.secretaire;
      var president=presId?MC.find(function(m){return m.id===presId;}):null;
      var secretaire=secId?MC.find(function(m){return m.id===secId;}):null;

      var html='<!DOCTYPE html><html lang="fr"><head><meta charset="UTF-8">'+
        '<title>PV — '+esc(ru.titre)+'</title>'+
        '<style>'+
        '*{margin:0;padding:0;box-sizing:border-box}'+
        'body{font-family:"Times New Roman",Times,serif;font-size:13px;color:#111;background:#fff;padding:50px;max-width:820px;margin:auto;line-height:1.6}'+
        'h1{font-size:20px;text-align:center;text-transform:uppercase;letter-spacing:2px;margin-bottom:4px}'+
        'h2{font-size:15px;text-align:center;color:#444;margin-bottom:30px;font-weight:normal}'+
        '.asso-header{text-align:center;margin-bottom:30px;border-bottom:2px solid #111;padding-bottom:16px}'+
        '.asso-name{font-size:22px;font-weight:bold;letter-spacing:1px}'+
        '.meta{display:grid;grid-template-columns:1fr 1fr;gap:8px;margin:20px 0;font-size:13px}'+
        '.meta-row{display:flex;gap:6px}<.meta-label{font-weight:bold;min-width:100px}'+
        'section{margin:24px 0}'+
        'section h3{font-size:14px;font-weight:bold;text-transform:uppercase;letter-spacing:1px;border-bottom:1px solid #ddd;padding-bottom:6px;margin-bottom:12px;color:#333}'+
        'table{width:100%;border-collapse:collapse;font-size:12px;margin-bottom:8px}'+
        'th{background:#f0f0f0;text-align:left;padding:7px 10px;font-size:11px;text-transform:uppercase;letter-spacing:.5px;border:1px solid #ddd}'+
        'td{padding:7px 10px;border:1px solid #ddd}'+
        'tr:nth-child(even) td{background:#fafafa}'+
        '.pv-annexe th,.pv-annexe td{padding:4px 5px}.pv-annexe th{font-size:9px;letter-spacing:0}'+
        '.badge{display:inline-block;padding:2px 8px;border-radius:3px;font-size:11px;font-weight:bold}'+
        '.g{background:#d4f7e8;color:#1a7a4a}.r{background:#fde8e8;color:#c0392b}.y{background:#fef9e0;color:#7a5a00}'+
        '.stat-box{display:inline-block;border:1px solid #ddd;padding:12px 20px;border-radius:4px;text-align:center;margin:0 6px 10px}'+
        '.stat-n{font-size:24px;font-weight:bold;color:#111}'+
        '.stat-l{font-size:11px;color:#666;text-transform:uppercase;margin-top:2px}'+
        '.total-row td{font-weight:bold;background:#f9f9f9}'+
        '.signatures{display:grid;grid-template-columns:1fr 1fr;gap:40px;margin-top:40px}'+
        '.sig-box{border-top:1px solid #111;padding-top:12px;text-align:center}'+
        '.sig-name{font-size:13px;font-weight:bold;margin-bottom:4px}'+
        '.sig-role{font-size:11px;color:#666;text-transform:uppercase;letter-spacing:.5px}'+
        '.sig-date{font-size:11px;color:#666;margin-top:8px}'+
        '.stamp{font-size:11px;color:#999;text-align:center;border:1px dashed #ccc;padding:8px;border-radius:4px;margin-top:8px}'+
        '.footer{margin-top:40px;padding-top:12px;border-top:1px solid #ddd;font-size:11px;color:#999;display:flex;justify-content:space-between}'+
        '@media print{body{padding:20px}button{display:none}}'+
        '</style></head><body>'+

        // En-tête association
        '<div class="asso-header">'+
        '<div class="asso-name">'+esc(CA.nom)+'</div>'+
        (CA.slug?'<div style="font-size:12px;color:#666;margin-top:4px">'+CA.slug+'</div>':'')+
        '</div>'+

        // Titre PV
        '<h1>Procès-Verbal de Réunion</h1>'+
        '<h2>'+esc(ru.titre)+'</h2>'+

        // Métadonnées
        '<table style="margin-bottom:20px">'+
        '<tr><td style="font-weight:bold;width:160px">Date</td><td>'+dateReun+'</td>'+
            '<td style="font-weight:bold;width:100px">Lieu</td><td>'+esc(ru.lieu||"Non précisé")+'</td></tr>'+
        '<tr><td style="font-weight:bold">Membres présents</td><td>'+presents.length+' / '+(presents.length+absents.length)+'</td>'+
            '<td style="font-weight:bold">Taux présence</td><td>'+
            (presents.length+absents.length>0?Math.round(presents.length/(presents.length+absents.length)*100):0)+'%</td></tr>'+
        '</table>'+

        // Stats visuelles
        '<div style="text-align:center;margin:20px 0">'+
        '<div class="stat-box"><div class="stat-n" style="color:#1a7a4a">'+aLheure.length+'</div><div class="stat-l">À l\'heure</div></div>'+
        '<div class="stat-box"><div class="stat-n" style="color:#7a5a00">'+retardsList.length+'</div><div class="stat-l">Retards</div></div>'+
        '<div class="stat-box"><div class="stat-n" style="color:#c0392b">'+absents.length+'</div><div class="stat-l">Absents</div></div>'+
        '<div class="stat-box"><div class="stat-n" style="color:#7a5a00">'+_pvM((totRetards+totAmendes))+' '+sym+'</div><div class="stat-l">Total sanctions</div></div>'+
        '</div>'+

        // Présents à l'heure
        '<section><h3>Membres présents à l\'heure ('+aLheure.length+')</h3>'+
        (aLheure.length?
        '<table><thead><tr><th>#</th><th>Nom & Prénom</th><th>Statut</th></tr></thead><tbody>'+
        aLheure.map(function(id,i){var mb=MC.find(function(x){return x.id===id;});return '<tr><td>'+(i+1)+'</td><td>'+(mb?mb.prenom+" "+mb.nom:"—")+'</td><td><span class="badge g">Présent</span></td></tr>';}).join("")+
        '</tbody></table>':'<p style="color:#888;font-size:12px;padding:8px 0">Aucun membre à l\'heure</p>')+
        '</section>'+

        // Retards
        (retardsList.length?
        '<section><h3>Membres en retard ('+retardsList.length+')</h3>'+
        '<table><thead><tr><th>#</th><th>Nom & Prénom</th><th>Heure d\'arrivée</th><th>Tranche</th><th>Montant sanction</th></tr></thead><tbody>'+
        retardsList.map(function(x,i){var mb=MC.find(function(m){return m.id===x.membreId;});return '<tr><td>'+(i+1)+'</td><td>'+(mb?mb.prenom+" "+mb.nom:"—")+'</td><td>'+(x.heure||"—")+'</td><td>'+(x.tranche||"—")+'</td><td style="font-weight:bold;color:#7a5a00">'+_pvM(x.montant)+' '+sym+'</td></tr>';}).join("")+
        '<tr class="total-row"><td colspan="4" style="text-align:right">Total retards</td><td>'+_pvM(totRetards)+' '+sym+'</td></tr>'+
        '</tbody></table></section>':'');

      html+=
        // Absents
        (absents.length?
        '<section><h3>Membres absents ('+absents.length+')</h3>'+
        '<table><thead><tr><th>#</th><th>Nom & Prénom</th><th>Statut</th></tr></thead><tbody>'+
        absents.map(function(id,i){var mb=MC.find(function(x){return x.id===id;});return '<tr><td>'+(i+1)+'</td><td>'+(mb?mb.prenom+" "+mb.nom:"—")+'</td><td><span class="badge r">Absent</span></td></tr>';}).join("")+
        '</tbody></table></section>':'');

      html+=
        // Amendes
        (amendes.length?
        '<section><h3>Amendes générées lors de cette réunion</h3>'+
        '<table><thead><tr><th>Membre</th><th>Motif</th><th>Montant</th><th>Statut</th></tr></thead><tbody>'+
        amendes.map(function(a){var mb=a.membres;return '<tr><td>'+(mb?mb.prenom+" "+mb.nom:"—")+'</td><td>'+(a.motif||"—")+'</td><td style="font-weight:bold">'+_pvM(a.montant)+' '+sym+'</td><td><span class="badge '+(a.statut==="paye"?"g":"r")+'">'+(a.statut==="paye"?"Payé":"Impayé")+'</span></td></tr>';}).join("")+
        '<tr class="total-row"><td colspan="2" style="text-align:right">Total amendes</td><td colspan="2">'+_pvM(totAmendes)+' '+sym+'</td></tr>'+
        '</tbody></table></section>':'');

      html+=
        // Notes / ordre du jour
        '<section><h3>Ordre du jour & Notes</h3>'+
        '<div style="border:1px solid #ddd;border-radius:4px;padding:16px;min-height:80px;font-size:13px;white-space:pre-line">'+
        (ru.notes||'<em style="color:#999">Aucune note enregistrée pour cette réunion.</em>')+
        '</div></section>'+

        // Résumé financier complet
        '<section><h3>Résumé financier</h3>'+
        '<table><tbody>'+
        '<tr><td>Retards collectés lors de cette séance</td><td style="text-align:right;font-weight:bold">'+_pvM(totRetards)+' '+sym+'</td></tr>'+
        '<tr><td>Amendes générées lors de cette séance</td><td style="text-align:right;font-weight:bold">'+_pvM(totAmendes)+' '+sym+'</td></tr>'+
        '<tr class="total-row"><td>Total sanctions séance</td><td style="text-align:right">'+_pvM((totRetards+totAmendes))+' '+sym+'</td></tr>'+
        '<tr><td colspan="2" style="padding:6px 10px;background:#f5f5f5;font-size:11px;text-transform:uppercase;letter-spacing:.5px;color:#666;font-weight:bold">État des caisses à la date de la réunion ('+fdD(ru.date_reunion)+')</td></tr>'+
        '<tr><td>💰 Caisse principale</td><td style="text-align:right;font-weight:bold;color:#1a7a4a">'+_pvM(soldeCaisse)+' '+sym+'</td></tr>'+
        '<tr><td>📋 Fond cotisations</td><td style="text-align:right;font-weight:bold;color:#1a7a4a">'+_pvM(soldeCotisations)+' '+sym+'</td></tr>'+
        '<tr><td>🤝 Fond adhésion <span style="font-weight:normal;color:#999;font-size:10px">(solde actuel)</span></td><td style="text-align:right;font-weight:bold;color:#1a7a4a">'+_pvM(soldeFondAdhesion)+' '+sym+'</td></tr>'+
        '<tr class="total-row"><td>Total général des fonds</td><td style="text-align:right;color:#1a7a4a">'+_pvM((soldeCaisse+soldeCotisations+soldeFondAdhesion))+' '+sym+'</td></tr>'+
        '</tbody></table></section>'+

        // Versements tontine liés à cette réunion
        +(distTontine.length?
        '<section><h3>Versement(s) Tontine</h3>'+
        '<table><thead><tr><th>Bénéficiaire</th><th>Montant</th><th>Date versement</th><th>Confirmation bénéficiaire</th></tr></thead><tbody>'+
        distTontine.map(function(d){
          var mb=MC.find(function(x){return x.id===d.membre_id;});
          var nom=mb?mb.prenom+" "+mb.nom:"—";
          var confirme=d.confirme_par_beneficiaire;
          var dateConf=confirme&&d.date_confirmation?new Date(d.date_confirmation).toLocaleDateString("fr-FR",{day:"numeric",month:"long",year:"numeric",hour:"2-digit",minute:"2-digit"}):"";
          return '<tr>'+
            '<td style="font-weight:600">'+nom+'</td>'+
            '<td style="font-weight:700;color:#1a7a4a">'+_pvM(d.montant)+' '+sym+'</td>'+
            '<td>'+fdD(d.date_versement)+'</td>'+
            '<td>'+(confirme
              ?'<span class="badge g">✅ Confirmé le '+dateConf+'</span>'
              :'<span class="badge r">⚠️ En attente de signature</span>'
            )+'</td>'+
          '</tr>';
        }).join("")+
        '</tbody></table>'+
        // Bloc signature bénéficiaire si au moins un confirmé
        distTontine.filter(function(d){return d.confirme_par_beneficiaire;}).map(function(d){
          var mb=MC.find(function(x){return x.id===d.membre_id;});
          var nom=mb?mb.prenom+" "+mb.nom:"Bénéficiaire";
          var dateConf=new Date(d.date_confirmation).toLocaleDateString("fr-FR",{day:"numeric",month:"long",year:"numeric"});
          return '<div class="sig-box" style="margin-top:20px;max-width:280px">'+
            '<div class="sig-name">'+nom+'</div>'+
            '<div class="sig-role">Bénéficiaire tontine</div>'+
            '<div class="stamp" style="margin-top:12px;height:50px;display:flex;align-items:center;justify-content:center">'+
            '<span style="font-family:\'Times New Roman\',cursive;font-size:18px;color:#334;opacity:0.6">'+nom+'</span>'+
            '</div>'+
            '<div class="sig-date">Signé numériquement le '+dateConf+'</div>'+
          '</div>';
        }).join("")+
        '</section>':'')

        // Signatures électroniques
        +'<div class="signatures">'+
        '<div class="sig-box">'+
        '<div class="sig-name">'+(president?president.prenom+" "+president.nom:"Le Président")+'</div>'+
        '<div class="sig-role">Président</div>'+
        '<div class="stamp" style="margin-top:12px;height:50px;display:flex;align-items:center;justify-content:center">'+
        '<span style="font-family:\'Times New Roman\',cursive;font-size:18px;color:#334;opacity:0.6">'+(president?president.prenom+" "+president.nom:"Signature")+'</span>'+
        '</div>'+
        '<div class="sig-date">Signé le '+dateStr+'</div>'+
        '</div>'+
        '<div class="sig-box">'+
        '<div class="sig-name">'+(secretaire?secretaire.prenom+" "+secretaire.nom:"Le Secrétaire")+'</div>'+
        '<div class="sig-role">Secrétaire</div>'+
        '<div class="stamp" style="margin-top:12px;height:50px;display:flex;align-items:center;justify-content:center">'+
        '<span style="font-family:\'Times New Roman\',cursive;font-size:18px;color:#334;opacity:0.6">'+(secretaire?secretaire.prenom+" "+secretaire.nom:"Signature")+'</span>'+
        '</div>'+
        '<div class="sig-date">Signé le '+dateStr+'</div>'+
        '</div>'+
        '</div>'+

        '@@NK_ANNEXE@@'+
        // Footer
        '<div class="footer">'+
        '<span>'+esc(CA.nom)+' — Procès-verbal officiel</span>'+
        '<span>Généré par Nkap. le '+dateStr+'</span>'+
        '</div>'+

        // Bouton impression
        '<div style="text-align:center;margin-top:20px;display:flex;gap:10px;justify-content:center;flex-wrap:wrap">'+
        '<button onclick="window.print()" style="background:#111;color:#fff;border:none;padding:10px 24px;border-radius:6px;font-size:13px;cursor:pointer;font-family:sans-serif">🖨️ Imprimer / Sauvegarder en PDF</button>'+
        '<button onclick="window.close()" style="background:#fff;color:#111;border:1px solid #ccc;padding:10px 24px;border-radius:6px;font-size:13px;cursor:pointer;font-family:sans-serif">✕ Fermer</button>'+
        '</div>'+
        '';

      // Annexe financière complète : admin (bureau) seulement, jamais depuis l'espace membre
      var avecAnnexe=!sansAnnexe&&typeof isAdmin==="function"&&isAdmin();
      // Mode « copie par mail » : pas de fenêtre, on rend le HTML complet (PV + annexe) au rappel
      if(typeof retour==="function"){
        if(!avecAnnexe){retour(null);return;}
        _pvAnnexe(aid,sym).then(function(a){retour(html.replace('@@NK_ANNEXE@@',a),ru);},function(e){console.warn("[PV] annexe mail",e);retour(null);});
        return;
      }
      var w=window.open("","_blank","width=950,height=800");
      if(!w)return;
      if(!avecAnnexe){w.document.write(html.replace('@@NK_ANNEXE@@',''));w.document.close();return;}
      w.document.write('<p style="font-family:sans-serif;padding:30px">Préparation du procès-verbal…</p>');
      _pvAnnexe(aid,sym).then(function(a){return a;},function(e){console.warn("[PV] annexe",e);return '<section><h3>Annexe</h3><p>Situation financière indisponible : '+esc(e&&e.message||"")+'</p></section>';})
        .then(function(a){w.document.open();w.document.write(html.replace('@@NK_ANNEXE@@',a));w.document.close();});
    });
  });
}

function repondreEchangeMembre(eId, decision, mid, aid){
  sb.from('tontine_echanges').select('*').eq('id',eId).maybeSingle().then(function(r){
    var e=r.data;if(!e)return;
    if(decision==='accepte'){
      // Swap les slots dans tontine_tirage (seulement entre mois de même taille)
      _verifTailleEchange(e.tirage_demandeur,e.tirage_accepteur).then(function(){
      Promise.all([
        sb.from('tontine_tirage').update({membre_id:e.accepteur_id}).eq('id',e.tirage_demandeur),
        sb.from('tontine_tirage').update({membre_id:e.demandeur_id}).eq('id',e.tirage_accepteur),
        sb.from('tontine_echanges').update({statut:'accepte',fait_par:mid}).eq('id',eId)
      ]).then(function(){
        // Email au demandeur (échange accepté)
        var _mbAcc=MC.find(function(x){return x.id===e.accepteur_id;});
        var _nomAcc=_mbAcc?_mbAcc.prenom+' '+_mbAcc.nom:'Un membre';
        sb.from('tontine_tirage').select('mois_calendrier').eq('id',e.tirage_accepteur).maybeSingle().then(function(rt){
          var _nvMois=rt.data?tMoisStr(rt.data.mois_calendrier):'';
          notifierEmailEchangeAccepte(e.demandeur_id,_nomAcc,_nvMois);
        });
        // Notifier le demandeur
        if(window._envoyerNotifLocale){
          window._envoyerNotifLocale(
            '✅ Échange de tour accepté',
            'Votre demande d\'échange de mois a été acceptée.',
            'nkap-echange-ok'
          );
        }
        // Toast
        var toast=document.createElement('div');
        toast.style.cssText='position:fixed;top:24px;left:50%;transform:translateX(-50%);background:#2D7A4F;color:#fff;padding:12px 24px;border-radius:10px;font-size:14px;font-weight:700;z-index:9999';
        toast.textContent='✅ Échange accepté — le calendrier a été mis à jour';
        document.body.appendChild(toast);
        setTimeout(function(){toast.remove();},4000);
        // Recharger la fiche
        chargeMembrePortal({email:CU.email});
      });
      }).catch(function(err){alert(err.message||String(err));});
    } else {
      sb.from('tontine_echanges').update({statut:'refuse',fait_par:mid}).eq('id',eId).then(function(){
        var toast=document.createElement('div');
        toast.style.cssText='position:fixed;top:24px;left:50%;transform:translateX(-50%);background:var(--red);color:#fff;padding:12px 24px;border-radius:10px;font-size:14px;font-weight:700;z-index:9999';
        toast.textContent='✗ Échange refusé';
        document.body.appendChild(toast);
        setTimeout(function(){toast.remove();},3000);
        chargeMembrePortal({email:CU.email});
      });
    }
  });
}


// ================================================================
// ANNEXE « SITUATION FINANCIÈRE COMPLÈTE » (bureau seulement)
// Objectif : avec le seul PV imprimé, pouvoir reconstituer l'association après un problème de
// base de données. Situation à la date d'ÉDITION du PV (soldes courants : le fonds d'adhésion par
// membre n'a pas d'historique daté). Jamais générée depuis l'espace membre (genererPVMembre).
// ================================================================
function _pvAnnexe(aid,sym){
  function q(t,cols,f){var x=sb.from(t).select(cols).eq("association_id",aid);return (f?f(x):x).then(function(r){return r.data||[];},function(){return [];});}
  return Promise.all([
    q("membres","id,prenom,nom,email,tel,statut,date_adhesion"),                              //0
    q("fonds_adhesion","membre_id,solde"),                                                    //1
    q("adhesions","membre_id,montant,annee,note,statut",function(x){return x.in("statut",["impaye","impayé"]);}), //2
    q("cotisations","membre_id,montant,mois",function(x){return x.eq("statut","impaye");}),   //3
    q("retards","membre_id,montant",function(x){return x.eq("statut","impaye");}),            //4
    q("amendes","membre_id,montant",function(x){return x.eq("statut","impaye");}),            //5
    q("remboursements","membre_id,montant,type,echeance",function(x){return x.eq("statut","en attente");}), //6
    q("tontines","id,nom,statut,montant_part,methode_calcul"),                                             //7
    q("tontine_tirage","id,tontine_id,membre_id,mois_calendrier,montant_gain,nb_parts_ce_mois,prime_enchere"), //8
    q("tontine_distributions","tirage_id,montant,statut,date_versement,confirme_par_beneficiaire"), //9
    q("tontine_cotisations","tontine_id,membre_id,mois_calendrier,montant_du,montant_paye,statut"), //10
    q("caisses_perso","id,nom,projet_id"),                                                    //11
    q("caisse_operations","caisse_id,type,montant"),                                          //12
    q("projets","id,nom,statut,montant_total,date_limite"),                                   //13
    q("projets_participants","projet_id,membre_id,quote_part,solde_restant"),                 //14
    q("va_depots","membre_id,montant"),                                                       //15
    q("va_retraits","membre_id,montant"),                                                     //16
    q("va_prets","emprunteur_id,capital,interets,date_octroi,date_echeance,statut,confirme_par_beneficiaire"), //17
    q("tontine_primes_repartition","tontine_id,membre_id,montant,statut,date_versement"),  //18 primes d'enchère réparties
    q("tontine_prets_primes","tontine_id,membre_id,montant,interets,date_pret,date_echeance,statut,date_remboursement")  //19 prêts sur la caisse des primes
  ]).then(function(rs){
    var M=function(n){return _pvM(n)+' '+sym;};
    var membres=rs[0].slice().sort(function(a,b){var sa=a.statut==="actif"?0:1,sb2=b.statut==="actif"?0:1;return sa-sb2||((a.prenom||"")+(a.nom||"")).localeCompare((b.prenom||"")+(b.nom||""));});
    var nomDe={};membres.forEach(function(m){nomDe[m.id]=esc(((m.prenom||"")+" "+(m.nom||"")).trim()||"—");});
    var nm=function(id){return nomDe[id]||"(membre supprimé)";};
    function parMembre(rows,col,val){var o={};rows.forEach(function(r){var k=r[col||"membre_id"];if(!k)return;o[k]=(o[k]||0)+(+(val?val(r):r.montant)||0);});return o;}
    var curYM=new Date().toISOString().slice(0,7);
    var tontOk={};rs[7].forEach(function(t){if(t.statut==="en_negociation"||t.statut==="verrouille"||t.statut==="en_cours")tontOk[t.id]=t;});
    var fonds=parMembre(rs[1],"membre_id",function(r){return r.solde;});
    var vaDep=parMembre(rs[15]),vaRet=parMembre(rs[16]);
    var du={adh:parMembre(rs[2]),cot:parMembre(rs[3]),ret:parMembre(rs[4]),am:parMembre(rs[5]),remb:parMembre(rs[6]),
      tont:parMembre(rs[10].filter(function(c){return tontOk[c.tontine_id]&&c.statut!=="valide"&&c.mois_calendrier&&c.mois_calendrier<=curYM;}),"membre_id",function(c){return Math.max(0,(+c.montant_du||0)-(+c.montant_paye||0));}),
      proj:parMembre(rs[14].filter(function(pp){var p=rs[13].find(function(x){return x.id===pp.projet_id;});return !p||p.statut!=="cloture";}),"membre_id",function(pp){return pp.solde_restant;})};
    var cles=["adh","cot","ret","am","tont","proj","remb"];
    var tot={fonds:0,va:0,du:0};cles.forEach(function(k){tot[k]=0;});
    var lignes=membres.map(function(m){
      var va=(vaDep[m.id]||0)-(vaRet[m.id]||0),f=fonds[m.id]||0,d=0,cells="";
      cles.forEach(function(k){var v=du[k][m.id]||0;d+=v;tot[k]+=v;cells+='<td style="text-align:right">'+(v?M(v):'—')+'</td>';});
      if(m.statut!=="actif"&&!f&&!va&&!d)return "";
      tot.fonds+=f;tot.va+=va;tot.du+=d;
      return '<tr><td>'+nm(m.id)+(m.statut!=="actif"?' <span style="color:#999">('+esc(m.statut||"")+')</span>':'')+'</td>'+
        '<td style="text-align:right">'+M(f)+'</td><td style="text-align:right">'+(va?M(va):'—')+'</td>'+cells+
        '<td style="text-align:right;font-weight:bold;color:'+(d>0?'#c0392b':'#1a7a4a')+'">'+(d?M(d):'0')+'</td></tr>';
    }).join("");
    var h='<section class="pv-annexe" style="page-break-before:always"><h3>Annexe — Situation financière complète</h3>'+
      '<div style="font-size:11px;color:#666;margin-bottom:10px">Situation au '+new Date().toLocaleString("fr-FR",{day:"numeric",month:"long",year:"numeric",hour:"2-digit",minute:"2-digit"})+
      ' (soldes en cours à l\'édition de ce document). Document réservé au bureau : il permet de reconstituer les comptes de l\'association.</div>';
    // 1) Situation par membre
    h+='<h4 style="margin:14px 0 6px">1. Situation par membre</h4>'+
      '<table style="font-size:10px"><thead><tr><th>Membre</th><th>Fonds adhésion</th><th>Vente Argent</th><th>Dû adhésion</th><th>Dû cotisations</th><th>Dû retards</th><th>Dû amendes</th><th>Dû tontine</th><th>Dû projets</th><th>Dû rembours.</th><th>Total dû</th></tr></thead><tbody>'+
      lignes+'<tr class="total-row"><td>Total</td><td style="text-align:right">'+M(tot.fonds)+'</td><td style="text-align:right">'+M(tot.va)+'</td>'+
      cles.map(function(k){return '<td style="text-align:right">'+M(tot[k])+'</td>';}).join("")+'<td style="text-align:right">'+M(tot.du)+'</td></tr></tbody></table>';
    // 2) Tontine
    var cycles=Object.keys(tontOk);
    var verse={};rs[9].forEach(function(d){if(d.tirage_id&&d.statut!=="annule")verse[d.tirage_id]=d;});
    var fondsTont=rs[10].filter(function(c){return c.statut==="valide";}).reduce(function(s,c){return s+(+c.montant_du||0);},0)-rs[9].filter(function(d){return d.statut==="verse";}).reduce(function(s,d){return s+(+d.montant||0);},0)
      -rs[18].filter(function(p){return p.statut==="verse";}).reduce(function(s,p){return s+(+p.montant||0);},0)
      -rs[19].filter(function(p){return p.statut==="en_cours"||p.statut==="retenu";}).reduce(function(s,p){return s+(+p.montant||0);},0)
      +rs[19].filter(function(p){return p.statut==="rembourse";}).reduce(function(s,p){return s+(+p.interets||0);},0);
    h+='<h4 style="margin:18px 0 6px">2. Tontine</h4><div style="font-size:11px;margin-bottom:6px">Fonds tontine (cotisations validées − gains versés − primes d\'enchère reversées − prêts sur primes non rentrés + intérêts reçus, tous cycles) : <strong>'+M(fondsTont)+'</strong></div>';
    if(!cycles.length)h+='<div style="font-size:11px;color:#999">Aucun cycle en cours.</div>';
    cycles.forEach(function(tid){
      var t=tontOk[tid];
      var tir=rs[8].filter(function(x){return x.tontine_id===tid;}).sort(function(a,b){return (a.mois_calendrier||"")<(b.mois_calendrier||"")?-1:1;});
      var cots=rs[10].filter(function(c){return c.tontine_id===tid;});
      var paye=parMembre(cots.filter(function(c){return c.statut==="valide";}),"membre_id",function(c){return c.montant_du;});
      var att=parMembre(cots.filter(function(c){return c.statut!=="valide";}),"membre_id",function(c){return Math.max(0,(+c.montant_du||0)-(+c.montant_paye||0));});
      var ids={};cots.forEach(function(c){ids[c.membre_id]=1;});
      var ench=t.methode_calcul==="enchere";
      var primesC=tir.reduce(function(s,x){return s+(+x.prime_enchere||0);},0);
      var repC=rs[18].filter(function(p){return p.tontine_id===tid;});
      var pretsC=rs[19].filter(function(p){return p.tontine_id===tid;});
      var pretsH=ench&&pretsC.length?'<table style="font-size:10px"><thead><tr><th>Prêt sur la caisse des primes</th><th>Montant</th><th>Intérêts</th><th>Accordé le</th><th>Échéance</th><th>Statut</th></tr></thead><tbody>'+
        pretsC.map(function(p){return '<tr><td>'+nm(p.membre_id)+'</td><td style="text-align:right">'+M(p.montant)+'</td><td style="text-align:right">'+M(p.interets)+'</td><td>'+fdD(p.date_pret)+'</td><td>'+fdD(p.date_echeance)+'</td><td>'+
          (p.statut==="rembourse"?'remboursé le '+fdD(p.date_remboursement):p.statut==="retenu"?'retenu sur sa part':(p.date_echeance<td()?'EN RETARD':'en cours'))+'</td></tr>';}).join("")+'</tbody></table>':"";
      h+='<div style="font-weight:bold;font-size:12px;margin:10px 0 4px">'+esc(t.nom||"Tontine")+' — '+esc(t.statut)+(t.montant_part?' · part '+M(t.montant_part):'')+(ench?' · enchères · primes d\'enchère cumulées '+M(primesC)+(repC.length?' (réparties : '+repC.map(function(p){return nm(p.membre_id)+' '+M(p.montant)+(p.statut==="verse"?' versé':' à verser');}).join(', ')+')':' — non encore réparties'):'')+'</div>'+
        '<table style="font-size:10px"><thead><tr><th>Mois</th><th>Gagnant</th><th>Parts</th><th>Gain</th>'+(ench?'<th>Prime d\'enchère</th>':'')+'<th>Versement</th></tr></thead><tbody>'+
        tir.map(function(x){var v=verse[x.id];return '<tr><td>'+esc(x.mois_calendrier||"")+'</td><td>'+nm(x.membre_id)+'</td><td>'+(x.nb_parts_ce_mois||1)+'</td><td style="text-align:right">'+M(x.montant_gain)+'</td>'+(ench?'<td style="text-align:right">'+M(x.prime_enchere)+'</td>':'')+'<td>'+
          (v?'Versé le '+fdD(v.date_versement)+(v.confirme_par_beneficiaire?' (confirmé)':' (non confirmé)'):'—')+'</td></tr>';}).join("")+
        '</tbody></table>'+pretsH+
        '<table style="font-size:10px"><thead><tr><th>Membre</th><th>Cotisations tontine payées</th><th>Restant à payer (cycle entier)</th></tr></thead><tbody>'+
        Object.keys(ids).sort(function(a,b){return nm(a).localeCompare(nm(b));}).map(function(id){return '<tr><td>'+nm(id)+'</td><td style="text-align:right">'+M(paye[id]||0)+'</td><td style="text-align:right">'+M(att[id]||0)+'</td></tr>';}).join("")+
        '</tbody></table>';
    });
    // 3) Caisses perso et projets
    h+='<h4 style="margin:18px 0 6px">3. Caisses et projets</h4>';
    h+=rs[11].length?'<table style="font-size:10px"><thead><tr><th>Caisse</th><th>Entrées</th><th>Sorties</th><th>Solde</th></tr></thead><tbody>'+
      rs[11].map(function(c){var ops=rs[12].filter(function(o){return o.caisse_id===c.id;});
        var e=ops.filter(function(o){return o.type==="entree";}).reduce(function(s,o){return s+(+o.montant||0);},0),so=ops.filter(function(o){return o.type==="sortie";}).reduce(function(s,o){return s+(+o.montant||0);},0);
        return '<tr><td>'+esc(c.nom||"")+(c.projet_id?' <span style="color:#999">(projet)</span>':'')+'</td><td style="text-align:right">'+M(e)+'</td><td style="text-align:right">'+M(so)+'</td><td style="text-align:right;font-weight:bold">'+M(e-so)+'</td></tr>';}).join("")+
      '</tbody></table>':'<div style="font-size:11px;color:#999">Aucune caisse perso.</div>';
    var projEC=rs[13].filter(function(p){return p.statut!=="cloture";});
    projEC.forEach(function(p){
      var pp=rs[14].filter(function(x){return x.projet_id===p.id;});
      h+='<div style="font-weight:bold;font-size:12px;margin:10px 0 4px">Projet « '+esc(p.nom||"")+' » — '+M(p.montant_total||0)+(p.date_limite?' · date limite '+fdD(p.date_limite):'')+'</div>'+
        '<table style="font-size:10px"><thead><tr><th>Participant</th><th>Quote-part</th><th>Payé</th><th>Reste à payer</th></tr></thead><tbody>'+
        pp.map(function(x){var qp=+x.quote_part||0,r=+x.solde_restant||0;return '<tr><td>'+nm(x.membre_id)+'</td><td style="text-align:right">'+M(qp)+'</td><td style="text-align:right">'+M(Math.max(0,qp-r))+'</td><td style="text-align:right">'+M(r)+'</td></tr>';}).join("")+
        '</tbody></table>';
    });
    // 4) Vente Argent
    var pretsEC=rs[17].filter(function(p){return p.statut==="en cours";});
    var totDep=rs[15].reduce(function(s,d){return s+(+d.montant||0);},0),totRet=rs[16].reduce(function(s,d){return s+(+d.montant||0);},0);
    h+='<h4 style="margin:18px 0 6px">4. Vente Argent</h4>'+
      '<div style="font-size:11px;margin-bottom:6px">Total déposé : <strong>'+M(totDep)+'</strong> · retiré : <strong>'+M(totRet)+'</strong> · solde des membres : <strong>'+M(totDep-totRet)+'</strong> · prêts en cours : <strong>'+M(pretsEC.reduce(function(s,p){return s+(+p.capital||0);},0))+'</strong> (le solde par membre figure au tableau 1)</div>'+
      (pretsEC.length?'<table style="font-size:10px"><thead><tr><th>Emprunteur</th><th>Capital</th><th>Intérêts</th><th>Octroyé le</th><th>Échéance</th><th>Réception</th></tr></thead><tbody>'+
        pretsEC.map(function(p){return '<tr><td>'+nm(p.emprunteur_id)+'</td><td style="text-align:right">'+M(p.capital)+'</td><td style="text-align:right">'+M(p.interets||0)+'</td><td>'+fdD(p.date_octroi)+'</td><td>'+fdD(p.date_echeance)+'</td><td>'+(p.confirme_par_beneficiaire===true?'confirmée':p.confirme_par_beneficiaire===false?'<strong>non confirmée</strong>':'—')+'</td></tr>';}).join("")+
        '</tbody></table>':'<div style="font-size:11px;color:#999">Aucun prêt en cours.</div>');
    // 5) Membres (coordonnées)
    h+='<h4 style="margin:18px 0 6px">5. Membres</h4><table style="font-size:10px"><thead><tr><th>Membre</th><th>E-mail</th><th>Téléphone</th><th>Membre depuis</th><th>Statut</th></tr></thead><tbody>'+
      membres.map(function(m){return '<tr><td>'+nm(m.id)+'</td><td>'+esc(m.email||"")+'</td><td>'+esc(m.tel||"")+'</td><td>'+(m.date_adhesion?fdD(m.date_adhesion):"")+'</td><td>'+esc(m.statut||"")+'</td></tr>';}).join("")+
      '</tbody></table></section>';
    return h;
  });
}
