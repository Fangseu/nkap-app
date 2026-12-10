
// ================================================================
// ROUTING ETENDU - Pages séparées
// ================================================================
var TITLES2 = {
  'dashboard':'Tableau de bord','membres':'Membres',
  'reunions-liste':'Réunions','reunions-suivi':'Réunions · Suivi absences','reunions-nouvelle':'Réunions · Nouvelle',
  'cotisations-liste':'Cotisations','cotisations-nouvelle':'Cotisations · Nouvelle',
  'adhesion-fonds':'Adhésion · Fonds','adhesion-paiements':'Adhésion · Paiements','adhesion-nouveau':'Adhésion · Nouveau',
  'retards-liste':'Retards','retards-nouveau':'Retards · Nouveau',
  'amendes-liste':'Amendes','amendes-nouvelle':'Amendes · Nouvelle',
  'dons-liste':'Enveloppes','dons-remboursements':'Enveloppes · Remboursements','dons-nouveau':'Enveloppes · Nouvelle',
  'projets-liste':'Projets','projets-remboursements':'Projets · Versements','projets-nouveau':'Projets · Nouveau',
  'fond-caisse-journal':'Fond Caisse','fond-caisse-sortie':'Fond Caisse · Nouvelle sortie',
  'caisses-liste':'Mes Caisses','caisses-nouvelle':'Mes Caisses · Nouvelle caisse',
  'caisse-detail':'Caisse · Journal','caisse-entree':'Caisse · Nouvelle entrée','caisse-sortie':'Caisse · Nouvelle sortie',
  'fond-cotisation-journal':'Fond Cotisation','fond-cotisation-virement':'Fond Cotisation · Virement',
  'comptabilite':'Comptabilité','alertes':'Alertes','mon-compte':'Mon Compte','configuration':'Configuration',
  'sa-dashboard':'Super Admin · Vue globale','sa-associations':'Super Admin · Associations',
  'sa-creer':'Super Admin · Créer association','sa-modifier':'Super Admin · Modifier plan',
  'sa-alertes':'Super Admin · Alertes système'
};

// Override de G() pour gérer les nouvelles pages
/* G unified */
window.goto = G; window.G = G;

// Wrappers pour pages séparées (redirigent après save vers la liste)
function addCotP() {
  var d = {association_id:CA.id, membre_id:gV('cot-m'), mois:E('cot-mo').value, montant:+E('cot-mt').value, date_paiement:E('cot-dt').value||null, statut:E('cot-st').value, note:gV('cot-no')||null};
  if (!d.membre_id || !d.mois || !d.montant) { alert('Membre, mois et montant requis.'); return; }
  sb.from('cotisations').insert(d).then(function(){ G('cotisations-liste'); });
}
function addAdhP() {
  var ids=_membresChoisis('adh-m'), mt=+E('adh-mt').value, st=E('adh-st').value;
  if (!ids.length || !mt) { alert(_multiActif('adh-m')?'Cochez au moins un membre et saisissez le montant.':'Membre et montant requis.'); return; }
  if (!_confirmerGroupe(ids,mt,'paiements d\'adhésion')) return;
  var an=+E('adh-an').value, dt=E('adh-dt').value||null;
  var btn=document.querySelector('[onclick="addAdhP()"]');
  if(btn){if(btn.disabled)return;btn.disabled=true;}
  sb.from('adhesions').insert(ids.map(function(mid){return {association_id:CA.id,membre_id:mid,annee:an,montant:mt,date_paiement:dt,statut:st};})).then(function(r){
    if(btn)btn.disabled=false;
    if(r.error){toastErr('Erreur : '+r.error.message);return;}
    if (st !== 'paye') { if(ids.length>1)toastOk(ids.length+' paiements enregistrés.'); G('adhesion-paiements'); return; }
    var rows=ids.map(function(mid){return {association_id:CA.id,membre_id:mid,solde:+((FC[mid]||0)+mt).toFixed(2)};});
    sb.from('fonds_adhesion').upsert(rows,{onConflict:'association_id,membre_id'}).then(function(ru){
      if(ru.error){toastErr('Paiements enregistrés mais erreur fonds adhésion : '+ru.error.message);}
      else rows.forEach(function(x){FC[x.membre_id]=x.solde;});
      if(ids.length>1)toastOk(ids.length+' paiements enregistrés.');
      G('adhesion-paiements');
    });
  });
}
// Après une saisie : confirmation, formulaire vidé, et la liste seulement si le rôle y a accès
// (la secrétaire crée retards/amendes/dons mais ne voit pas ces listes — sinon « Accès non autorisé » et risque de doublon)
function apresSaisie(r, liste, msg, champs){
  if(r&&r.error){toastErr('Erreur : '+r.error.message);return;}
  toastOk(msg);
  (champs||[]).forEach(function(id){var el=E(id);if(el)el.value='';});
  if(hasPerm(liste))G(liste);
}
function addRetP() {
  var d = {association_id:CA.id, membre_id:gV('ret-m'), motif:gV('ret-mo')||null, montant:+E('ret-mt').value, date_infraction:E('ret-dt').value||null, statut:'impaye', reunion_id:gV('ret-reun')||null};
  if (!d.membre_id || !d.montant) { alert('Membre et montant requis.'); return; }
  sb.from('retards').insert(d).then(function(r){ apresSaisie(r,'retards-liste','✅ Retard enregistré',['ret-m','ret-mo','ret-mt','ret-reun']); });
}
function addAmP() {
  var d = {association_id:CA.id, membre_id:gV('am-m'), motif:gV('am-mo')||null, montant:+E('am-mt').value, date_infraction:E('am-dt').value||null, statut:'impaye', reunion_id:gV('am-reun')||null};
  if (!d.membre_id || !d.montant) { alert('Membre et montant requis.'); return; }
  sb.from('amendes').insert(d).then(function(r){ apresSaisie(r,'amendes-liste','✅ Amende enregistrée',['am-m','am-mo','am-mt','am-reun']); });
}
function addDonP() {
  var benefId=gV('don-benef'), montant=+E('don-mt').value, date=E('don-dt').value, motif=gV('don-mo');
  if (!benefId || !montant || !date) { alert('Remplissez tous les champs.'); return; }
  addDon(); // reuse existing
}
function addFCP() {
  var d = {association_id:CA.id, description:gV('caisse-desc'), montant:+E('caisse-mt').value, date_sortie:E('caisse-dt').value||td()};
  if (!d.description || !d.montant) { alert('Description et montant requis.'); return; }
  sb.from('sorties_caisse').insert(d).then(function(r){ if(!r.error)alerterCommissaire('Sortie du fond de caisse',d.montant,null,d.description); G('fond-caisse-journal'); });
}
function addVirP() { addVir(); }

