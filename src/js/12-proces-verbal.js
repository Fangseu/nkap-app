// ================================================================
// PROCÈS-VERBAL DE RÉUNION — PDF
// ================================================================
function genererPV(reunId){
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
      sb.from("fonds_adhesion").select("solde").eq("association_id",aid).maybeSingle(),
      sb.from("adhesions").select("montant,statut,date_paiement").eq("association_id",aid).lte("date_paiement",ru.date_reunion),
      // Versements tontine liés à cette réunion
      sb.from("tontine_distributions").select("*").eq("association_id",aid).eq("reunion_id",reunId),
      // Signataires = Bureau enregistré en base (persistant, par association, lisible par les membres)
      sb.from("bureau").select("president_id,secretaire_id").eq("association_id",aid).maybeSingle()
    ]).then(function(rs){
      var amendes=rs[0].data||[];
      var totAmendes=amendes.reduce(function(s,a){return s+(+a.montant);},0);
      var distTontine=rs[8]?rs[8].data||[]:[];

      // Calcul fond caisse
      var retsPayes=(rs[1].data||[]).filter(function(x){return x.statut==='paye';});
      var amsPayes=(rs[2].data||[]).filter(function(x){return x.statut==='paye';});
      var sorties=rs[3].data||[];
      var soldeCaisse=retsPayes.reduce(function(s,x){return s+(+x.montant);},0)
        +amsPayes.reduce(function(s,x){return s+(+x.montant);},0)
        -sorties.reduce(function(s,x){return s+(+x.montant);},0);

      // Calcul fond cotisations
      var cotsPayees=(rs[4].data||[]).filter(function(x){return x.statut==='paye';});
      var virements=rs[5].data||[];
      var soldeCotisations=cotsPayees.reduce(function(s,x){return s+(+x.montant);},0)
        -virements.reduce(function(s,x){return s+(+x.montant);},0);

      // Calcul fond adhésion
      var soldeFondAdhesion=(rs[6].data&&rs[6].data.solde)||0;
      if(!rs[6].data){
        var adhPayees=(rs[7].data||[]).filter(function(x){return x.statut==='paye';});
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
        '<div class="stat-box"><div class="stat-n" style="color:#7a5a00">'+(totRetards+totAmendes)+' '+sym+'</div><div class="stat-l">Total sanctions</div></div>'+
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
        retardsList.map(function(x,i){var mb=MC.find(function(m){return m.id===x.membreId;});return '<tr><td>'+(i+1)+'</td><td>'+(mb?mb.prenom+" "+mb.nom:"—")+'</td><td>'+(x.heure||"—")+'</td><td>'+(x.tranche||"—")+'</td><td style="font-weight:bold;color:#7a5a00">'+x.montant+' '+sym+'</td></tr>';}).join("")+
        '<tr class="total-row"><td colspan="4" style="text-align:right">Total retards</td><td>'+totRetards+' '+sym+'</td></tr>'+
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
        amendes.map(function(a){var mb=a.membres;return '<tr><td>'+(mb?mb.prenom+" "+mb.nom:"—")+'</td><td>'+(a.motif||"—")+'</td><td style="font-weight:bold">'+a.montant+' '+sym+'</td><td><span class="badge '+(a.statut==="paye"?"g":"r")+'">'+(a.statut==="paye"?"Payé":"Impayé")+'</span></td></tr>';}).join("")+
        '<tr class="total-row"><td colspan="2" style="text-align:right">Total amendes</td><td colspan="2">'+totAmendes+' '+sym+'</td></tr>'+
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
        '<tr><td>Retards collectés lors de cette séance</td><td style="text-align:right;font-weight:bold">'+totRetards+' '+sym+'</td></tr>'+
        '<tr><td>Amendes générées lors de cette séance</td><td style="text-align:right;font-weight:bold">'+totAmendes+' '+sym+'</td></tr>'+
        '<tr class="total-row"><td>Total sanctions séance</td><td style="text-align:right">'+(totRetards+totAmendes)+' '+sym+'</td></tr>'+
        '<tr><td colspan="2" style="padding:6px 10px;background:#f5f5f5;font-size:11px;text-transform:uppercase;letter-spacing:.5px;color:#666;font-weight:bold">État des caisses à la date de la réunion ('+fdD(ru.date_reunion)+')</td></tr>'+
        '<tr><td>💰 Caisse principale</td><td style="text-align:right;font-weight:bold;color:#1a7a4a">'+soldeCaisse+' '+sym+'</td></tr>'+
        '<tr><td>📋 Fond cotisations</td><td style="text-align:right;font-weight:bold;color:#1a7a4a">'+soldeCotisations+' '+sym+'</td></tr>'+
        '<tr><td>🤝 Fond adhésion <span style="font-weight:normal;color:#999;font-size:10px">(solde actuel)</span></td><td style="text-align:right;font-weight:bold;color:#1a7a4a">'+soldeFondAdhesion+' '+sym+'</td></tr>'+
        '<tr class="total-row"><td>Total général des fonds</td><td style="text-align:right;color:#1a7a4a">'+(soldeCaisse+soldeCotisations+soldeFondAdhesion)+' '+sym+'</td></tr>'+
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
            '<td style="font-weight:700;color:#1a7a4a">'+d.montant+' '+sym+'</td>'+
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

      var w=window.open("","_blank","width=950,height=800");
      if(w){w.document.write(html);w.document.close();}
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

