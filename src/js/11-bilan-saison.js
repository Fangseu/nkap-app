// ================================================================
// BILAN DE SAISON — clôture, agrégation, rapport, archive
// ================================================================

// Affiche/masque le bouton de clôture selon le rôle (président/trésorier
// uniquement — le bouton vit dans le module Réunions mais son contenu est
// surtout financier) et charge la liste des bilans déjà archivés.
function initCloturerSaison(){
  if(!CA)return;
  var role=window._roleInBureau;
  var peut=!role||role==='president'||role==='tresorier';
  var btnWrap=E('reun-cloturer-wrap');
  if(btnWrap)btnWrap.style.display=peut?'':'none';
  sb.from('bilans_saison').select('id,saison,date_debut,date_fin,date_cloture').eq('association_id',CA.id).order('saison',{ascending:false}).then(function(r){
    var bilans=r.data||[];
    var el=E('reun-bilans-liste');
    if(!el)return;
    if(!bilans.length){el.innerHTML='';return;}
    el.innerHTML='<div style="font-size:12px;color:var(--text3);margin:14px 0 6px">Bilans de saison archivés</div>'+
      bilans.map(function(b){
        return '<button class="btn btn-secondary btn-sm" style="margin:0 6px 6px 0" onclick="voirBilanSaisonAdmin(\''+b.id+'\')">📊 Saison '+(b.saison-1)+'-'+b.saison+'</button>';
      }).join('');
  });
}

function voirBilanSaisonAdmin(bilanId){
  sb.from('bilans_saison').select('*').eq('id',bilanId).eq('association_id',CA.id).single().then(function(r){
    if(!r.data){toastErr('Bilan introuvable.');return;}
    _afficherBilanSaisonHTML(r.data);
  });
}

function voirBilanSaisonMembre(bilanId){
  sb.from('bilans_saison').select('*').eq('id',bilanId).eq('association_id',window._mbAid||CA.id).single().then(function(r){
    if(!r.data){toastErr('Bilan introuvable.');return;}
    _afficherBilanSaisonHTML(r.data);
  });
}

function _afficherBilanSaisonHTML(bilanRow){
  var html=_construireBilanSaisonHTML(bilanRow.saison,bilanRow.date_debut,bilanRow.date_fin,bilanRow.date_cloture,bilanRow.donnees_json);
  var w=window.open("","_blank","width=950,height=800");
  if(w){w.document.write(html);w.document.close();}
}

function cloturerSaison(){
  if(!CA||!isAdmin())return;
  var role=window._roleInBureau;
  if(role&&role!=='president'&&role!=='tresorier'){toastErr('Permission refusée.');return;}
  var sai=saison();
  var deb=debut();
  var fin=td();
  if(!confirm("Clôturer la saison "+(sai-1)+"-"+sai+" ?\n\nDu "+fdD(deb)+" au "+fdD(fin)+".\n\nUn bilan complet sera généré et envoyé par email à tous les membres actifs. Cette action ne peut être faite qu'une fois par saison."))return;

  sb.from('bilans_saison').select('id').eq('association_id',CA.id).eq('saison',sai).maybeSingle().then(function(rExist){
    if(rExist.data){alert('La saison '+(sai-1)+'-'+sai+' a déjà été clôturée.');return;}

    var aid=CA.id;
    Promise.all([
      sb.from('reunions').select('id,titre,date_reunion,presents,absents').eq('association_id',aid).gte('date_reunion',deb).lte('date_reunion',fin),
      sb.from('projets').select('id,nom,montant_total,nb_participants,statut,date').eq('association_id',aid).gte('date',deb).lte('date',fin),
      sb.from('dons').select('motif,montant,date_don,beneficiaire_id').eq('association_id',aid).eq('statut','verse').gte('date_don',deb).lte('date_don',fin),
      sb.from('retards').select('montant').eq('association_id',aid).eq('statut','paye').gte('date_paiement',deb).lte('date_paiement',fin),
      sb.from('amendes').select('montant').eq('association_id',aid).eq('statut','paye').gte('date_paiement',deb).lte('date_paiement',fin),
      sb.from('sorties_caisse').select('montant').eq('association_id',aid).gte('date_sortie',deb).lte('date_sortie',fin),
      sb.from('cotisations').select('montant').eq('association_id',aid).eq('statut','paye').gte('date_paiement',deb).lte('date_paiement',fin),
      sb.from('virements_cotisation').select('montant').eq('association_id',aid).gte('date_virement',deb).lte('date_virement',fin),
      sb.from('caisses_perso').select('id,nom').eq('association_id',aid),
      sb.from('caisse_operations').select('caisse_id,type,montant').eq('association_id',aid).gte('date_operation',deb).lte('date_operation',fin),
      sb.from('fonds_adhesion').select('solde').eq('association_id',aid),
      sb.from('va_depots').select('montant').eq('association_id',aid).gte('date_depot',deb).lte('date_depot',fin),
      sb.from('va_retraits').select('montant').eq('association_id',aid).gte('date_retrait',deb).lte('date_retrait',fin),
      sb.from('va_interets_membres').select('montant_interets').eq('association_id',aid).gte('date_distribution',deb).lte('date_distribution',fin),
    ]).then(function(rs){
      var reunionsSaison=rs[0].data||[];
      var projetsSaison=rs[1].data||[];
      var donsSaison=(rs[2].data||[]).map(function(d){
        var mb=MC.find(function(x){return x.id===d.beneficiaire_id;});
        return {motif:d.motif,montant:d.montant,date:d.date_don,beneficiaire:mb?mb.prenom+' '+mb.nom:'—'};
      });

      var presCount={};
      reunionsSaison.forEach(function(r){(r.presents||[]).forEach(function(id){presCount[id]=(presCount[id]||0)+1;});});
      var topPresences=MC.filter(function(m){return m.statut==='actif';})
        .map(function(m){return {nom:m.prenom+' '+m.nom,count:presCount[m.id]||0};})
        .sort(function(a,b){return b.count-a.count;}).slice(0,3);
      var totPresents=reunionsSaison.reduce(function(s,r){return s+(r.presents||[]).length;},0);
      var totPossible=reunionsSaison.reduce(function(s,r){return s+(r.presents||[]).length+(r.absents||[]).length;},0);

      var entreesCaisse=(rs[3].data||[]).reduce(function(s,x){return s+(+x.montant);},0)+(rs[4].data||[]).reduce(function(s,x){return s+(+x.montant);},0);
      var sortiesCaisse=(rs[5].data||[]).reduce(function(s,x){return s+(+x.montant);},0);
      var cotisationsSaison=(rs[6].data||[]).reduce(function(s,x){return s+(+x.montant);},0);
      var virementsSaison=(rs[7].data||[]).reduce(function(s,x){return s+(+x.montant);},0);

      var caissesPerso=rs[8].data||[];
      var ops=rs[9].data||[];
      var caissesBilan=caissesPerso.map(function(c){
        var cOps=ops.filter(function(o){return o.caisse_id===c.id;});
        var e=cOps.filter(function(o){return o.type==='entree';}).reduce(function(s,o){return s+(+o.montant);},0);
        var s2=cOps.filter(function(o){return o.type==='sortie';}).reduce(function(s,o){return s+(+o.montant);},0);
        return {nom:c.nom,entrees:e,sorties:s2,solde:e-s2};
      });

      var soldeAdhesionTotal=(rs[10].data||[]).reduce(function(s,x){return s+(+x.solde);},0);
      var vaDepots=(rs[11].data||[]).reduce(function(s,x){return s+(+x.montant);},0);
      var vaRetraits=(rs[12].data||[]).reduce(function(s,x){return s+(+x.montant);},0);
      var vaInterets=(rs[13].data||[]).reduce(function(s,x){return s+(+x.montant_interets);},0);

      var donnees={
        reunions:{nb:reunionsSaison.length,tauxPresence:totPossible?Math.round(totPresents/totPossible*100):null,topPresences:topPresences},
        projets:projetsSaison,
        dons:donsSaison,
        caissePrincipale:{entrees:entreesCaisse,sorties:sortiesCaisse,mouvementNet:entreesCaisse-sortiesCaisse},
        fondCotisation:{cotisations:cotisationsSaison,virements:virementsSaison,mouvementNet:cotisationsSaison-virementsSaison},
        caissesPerso:caissesBilan,
        fondAdhesion:{soldeTotal:soldeAdhesionTotal},
        venteArgent:{depots:vaDepots,retraits:vaRetraits,interets:vaInterets}
      };

      sb.from('bilans_saison').insert({
        association_id:aid,saison:sai,date_debut:deb,date_fin:fin,date_cloture:fin,
        cree_par:window._monMembreId||null,donnees_json:donnees
      }).select().single().then(function(rIns){
        if(rIns.error){toastErr('Erreur: '+rIns.error.message);return;}
        toastOk('Saison '+(sai-1)+'-'+sai+' clôturée — bilan généré.');
        _afficherBilanSaisonHTML(rIns.data);
        initCloturerSaison();
        // Notifier tous les membres actifs par email
        var sym=getSym();
        MC.filter(function(m){return m.statut==='actif'&&m.email;}).forEach(function(m){
          envoyerEmail(m.email,'📊 Bilan de la saison '+(sai-1)+'-'+sai+' — '+CA.nom,'bilan_saison',{
            assoc:CA.nom,saison:(sai-1)+'-'+sai,
            reunions:String(donnees.reunions.nb),
            caisse:fmt(donnees.caissePrincipale.mouvementNet)+' '+sym
          });
        });
      });
    });
  });
}

function _construireBilanSaisonHTML(sai,deb,fin,dateCloture,dd){
  var sym=getSym();
  var dateStr=new Date().toLocaleDateString("fr-FR",{day:"numeric",month:"long",year:"numeric"});
  var ligne=function(label,valeur){return '<tr><td>'+label+'</td><td style="text-align:right;font-weight:bold">'+valeur+'</td></tr>';};

  var html='<!DOCTYPE html><html lang="fr"><head><meta charset="UTF-8">'+
    '<title>Bilan de saison '+(sai-1)+'-'+sai+' — '+esc(CA.nom)+'</title>'+
    '<style>'+
    '*{margin:0;padding:0;box-sizing:border-box}'+
    'body{font-family:"Times New Roman",Times,serif;font-size:13px;color:#111;background:#fff;padding:50px;max-width:820px;margin:auto;line-height:1.6}'+
    'h1{font-size:20px;text-align:center;text-transform:uppercase;letter-spacing:2px;margin-bottom:4px}'+
    'h2{font-size:15px;text-align:center;color:#444;margin-bottom:30px;font-weight:normal}'+
    '.asso-header{text-align:center;margin-bottom:30px;border-bottom:2px solid #111;padding-bottom:16px}'+
    '.asso-name{font-size:22px;font-weight:bold;letter-spacing:1px}'+
    'section{margin:24px 0}'+
    'section h3{font-size:14px;font-weight:bold;text-transform:uppercase;letter-spacing:1px;border-bottom:1px solid #ddd;padding-bottom:6px;margin-bottom:12px;color:#333}'+
    'table{width:100%;border-collapse:collapse;font-size:12px;margin-bottom:8px}'+
    'th{background:#f0f0f0;text-align:left;padding:7px 10px;font-size:11px;text-transform:uppercase;letter-spacing:.5px;border:1px solid #ddd}'+
    'td{padding:7px 10px;border:1px solid #ddd}'+
    'tr:nth-child(even) td{background:#fafafa}'+
    '.stat-box{display:inline-block;border:1px solid #ddd;padding:12px 20px;border-radius:4px;text-align:center;margin:0 6px 10px}'+
    '.stat-n{font-size:24px;font-weight:bold;color:#111}'+
    '.stat-l{font-size:11px;color:#666;text-transform:uppercase;margin-top:2px}'+
    '.total-row td{font-weight:bold;background:#f9f9f9}'+
    '.note{font-size:11px;color:#999;font-style:italic;margin-top:4px}'+
    '.footer{margin-top:40px;padding-top:12px;border-top:1px solid #ddd;font-size:11px;color:#999;display:flex;justify-content:space-between}'+
    '@media print{body{padding:20px}button{display:none}}'+
    '</style></head><body>'+

    '<div class="asso-header">'+
    '<div class="asso-name">'+esc(CA.nom)+'</div>'+
    (CA.slug?'<div style="font-size:12px;color:#666;margin-top:4px">'+CA.slug+'</div>':'')+
    '</div>'+

    '<h1>Bilan de saison '+(sai-1)+'-'+sai+'</h1>'+
    '<h2>Du '+fdD(deb)+' au '+fdD(fin)+'</h2>'+

    '<div style="text-align:center;margin:20px 0">'+
    '<div class="stat-box"><div class="stat-n">'+dd.reunions.nb+'</div><div class="stat-l">Réunions</div></div>'+
    '<div class="stat-box"><div class="stat-n">'+(dd.reunions.tauxPresence!==null?dd.reunions.tauxPresence+'%':'—')+'</div><div class="stat-l">Présence moyenne</div></div>'+
    '<div class="stat-box"><div class="stat-n">'+dd.projets.length+'</div><div class="stat-l">Projets initiés</div></div>'+
    '<div class="stat-box"><div class="stat-n">'+dd.dons.length+'</div><div class="stat-l">Enveloppes remises</div></div>'+
    '</div>'+

    (dd.reunions.topPresences&&dd.reunions.topPresences.length?
    '<section><h3>Top présences de la saison</h3><table><thead><tr><th>Membre</th><th>Réunions</th></tr></thead><tbody>'+
    dd.reunions.topPresences.map(function(p){return '<tr><td>'+esc(p.nom)+'</td><td>'+p.count+' / '+dd.reunions.nb+'</td></tr>';}).join('')+
    '</tbody></table></section>':'')+

    (dd.projets.length?
    '<section><h3>Projets initiés ('+dd.projets.length+')</h3><table><thead><tr><th>Projet</th><th>Montant total</th><th>Participants</th><th>Statut</th></tr></thead><tbody>'+
    dd.projets.map(function(p){return '<tr><td>'+esc(p.nom)+'</td><td>'+fmt(p.montant_total)+' '+sym+'</td><td>'+p.nb_participants+'</td><td>'+(p.statut==='cloture'?'Clôturé':'Ouvert')+'</td></tr>';}).join('')+
    '</tbody></table></section>':'<section><h3>Projets initiés</h3><p style="color:#888;font-size:12px">Aucun projet initié cette saison.</p></section>')+

    (dd.dons.length?
    '<section><h3>Enveloppes remises ('+dd.dons.length+')</h3><table><thead><tr><th>Bénéficiaire</th><th>Motif</th><th>Montant</th><th>Date</th></tr></thead><tbody>'+
    dd.dons.map(function(d){return '<tr><td>'+esc(d.beneficiaire)+'</td><td>'+esc(d.motif||'—')+'</td><td>'+fmt(d.montant)+' '+sym+'</td><td>'+fdD(d.date)+'</td></tr>';}).join('')+
    '</tbody></table></section>':'<section><h3>Enveloppes remises</h3><p style="color:#888;font-size:12px">Aucune enveloppe remise cette saison.</p></section>')+

    '<section><h3>Bilan des caisses (mouvements de la saison)</h3><table><tbody>'+
    ligne('💰 Caisse principale — entrées (retards + amendes payés)',fmt(dd.caissePrincipale.entrees)+' '+sym)+
    ligne('💰 Caisse principale — sorties',fmt(dd.caissePrincipale.sorties)+' '+sym)+
    '<tr class="total-row">'+ligne('Mouvement net caisse principale',fmt(dd.caissePrincipale.mouvementNet)+' '+sym).replace('<tr>','').replace('</tr>','')+'</tr>'+
    ligne('📋 Fond cotisations — cotisations payées',fmt(dd.fondCotisation.cotisations)+' '+sym)+
    ligne('📋 Fond cotisations — virements sortants',fmt(dd.fondCotisation.virements)+' '+sym)+
    '<tr class="total-row">'+ligne('Mouvement net fond cotisations',fmt(dd.fondCotisation.mouvementNet)+' '+sym).replace('<tr>','').replace('</tr>','')+'</tr>'+
    '</tbody></table>'+
    (dd.caissesPerso.length?
      '<table><thead><tr><th>Caisse personnalisée</th><th>Entrées</th><th>Sorties</th><th>Solde (saison)</th></tr></thead><tbody>'+
      dd.caissesPerso.map(function(c){return '<tr><td>'+esc(c.nom)+'</td><td>'+fmt(c.entrees)+' '+sym+'</td><td>'+fmt(c.sorties)+' '+sym+'</td><td style="font-weight:bold">'+fmt(c.solde)+' '+sym+'</td></tr>';}).join('')+
      '</tbody></table>':'')+
    '</section>'+

    '<section><h3>Fond adhésion</h3><table><tbody>'+
    ligne('Solde total (tous membres, à ce jour)',fmt(dd.fondAdhesion.soldeTotal)+' '+sym)+
    '</tbody></table><div class="note">Le fond adhésion est un solde courant — il ne peut pas être décomposé rétroactivement par saison.</div></section>'+

    '<section><h3>Vente Argent</h3><table><tbody>'+
    ligne('Dépôts reçus sur la saison',fmt(dd.venteArgent.depots)+' '+sym)+
    ligne('Retraits sur la saison',fmt(dd.venteArgent.retraits)+' '+sym)+
    ligne('Intérêts distribués sur la saison',fmt(dd.venteArgent.interets)+' '+sym)+
    '</tbody></table></section>'+

    '<div class="footer">'+
    '<span>'+esc(CA.nom)+' — Bilan de saison</span>'+
    '<span>Généré par Nkap. le '+dateStr+' · Clôturé le '+fdD(dateCloture)+'</span>'+
    '</div>'+

    '<div style="text-align:center;margin-top:20px;display:flex;gap:10px;justify-content:center;flex-wrap:wrap">'+
    '<button onclick="window.print()" style="background:#111;color:#fff;border:none;padding:10px 24px;border-radius:6px;font-size:13px;cursor:pointer;font-family:sans-serif">🖨️ Imprimer / Sauvegarder en PDF</button>'+
    '<button onclick="window.close()" style="background:#fff;color:#111;border:1px solid #ccc;padding:10px 24px;border-radius:6px;font-size:13px;cursor:pointer;font-family:sans-serif">✕ Fermer</button>'+
    '</div>'+
    '</body></html>';
  return html;
}

