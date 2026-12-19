// detReun est défini plus bas avec la gestion de l'appel réunion
function initCompta(){
  var yr=new Date().getFullYear(),sel=E("compta-annee");
  if(sel&&!sel.options.length){for(var y=yr-3;y<=yr+1;y++){var o=document.createElement("option");o.value=y;o.text=y;if(y===yr)o.selected=true;sel.appendChild(o);}}
  rCompta();
}
function rCompta(){
  if(!CA)return;
  var yr=+(E("compta-annee")?E("compta-annee").value:new Date().getFullYear())||new Date().getFullYear();
  var aid=CA.id,st=yr+"-01-01",en=yr+"-12-31";
  Promise.all([
    sb.from("cotisations").select("*").eq("association_id",aid).eq("statut","paye").gte("date_paiement",st).lte("date_paiement",en),
    sb.from("adhesions").select("*").eq("association_id",aid).eq("statut","paye").gte("date_paiement",st).lte("date_paiement",en),
    sb.from("retards").select("*").eq("association_id",aid).eq("statut","paye").gte("date_paiement",st).lte("date_paiement",en),
    sb.from("amendes").select("*").eq("association_id",aid).eq("statut","paye").gte("date_paiement",st).lte("date_paiement",en),
    sb.from("dons").select("*").eq("association_id",aid).eq("statut","verse").gte("date_don",st).lte("date_don",en),
    sb.from("prets").select("*").eq("association_id",aid).gte("date_pret",st).lte("date_pret",en),
    sb.from("remboursements").select("*").eq("association_id",aid).eq("statut","paye").eq("type","pret").gte("date_paiement",st).lte("date_paiement",en),
    sb.from("sorties_caisse").select("*").eq("association_id",aid).gte("date_sortie",st).lte("date_sortie",en),
    sb.from("virements_cotisation").select("*").eq("association_id",aid).gte("date_virement",st).lte("date_virement",en)
  ]).then(function(rs){
    var entries=[];
    function push(list,type,dF,mF,descF,isC){(list||[]).forEach(function(x){entries.push({date:x[dF],type:type,mid:x[mF]||null,desc:descF(x),cr:isC?+x.montant:0,db:isC?0:+x.montant});});}
    push(rs[0].data,"Cotisation","date_paiement","membre_id",function(x){return "Cotisation "+(x.mois||"");},true);
    push(rs[1].data,"Adhesion","date_paiement","membre_id",function(x){return "Adhesion "+(x.annee||"");},true);
    push(rs[2].data,"Retard","date_paiement","membre_id",function(x){return x.motif||"Retard";},true);
    push(rs[3].data,"Amende","date_paiement","membre_id",function(x){return x.motif||"Amende";},true);
    push(rs[4].data,"Enveloppe","date_don","beneficiaire_id",function(x){return "Enveloppe -- "+(x.motif||"");},false);
    push(rs[5].data,"Pret","date_pret","beneficiaire_id",function(x){return "Pret -- "+(x.motif||"");},false);
    push(rs[6].data,"Remb.pret","date_paiement","membre_id",function(){return "Remboursement pret";},true);
    push(rs[7].data,"Sortie caisse","date_sortie",null,function(x){return x.description;},false);
    push(rs[8].data,"Virement cot.","date_virement","membre_id",function(x){return x.motif||"Virement";},false);
    entries.sort(function(a,b){return (a.date||"").localeCompare(b.date||"");});
    var totC=entries.reduce(function(s,e){return s+e.cr;},0),totD=entries.reduce(function(s,e){return s+e.db;},0);
    sH("compta-stats",'<div class="stat-card green"><div class="stat-label">Entrees '+yr+'</div><div class="stat-val">'+fmt(totC)+' '+getSym()+'</div></div><div class="stat-card red"><div class="stat-label">Sorties '+yr+'</div><div class="stat-val">'+fmt(totD)+' '+getSym()+'</div></div><div class="sc '+(totC-totD>=0?"y":"r")+'"><div class="stat-label">Solde net '+yr+'</div><div class="stat-val">'+fmt(totC-totD)+' '+getSym()+'</div></div>');
    var BADGE={Cotisation:"badge-yellow",Adhesion:"badge-blue",Retard:"badge-red",Amende:"badge-red",Enveloppe:"badge-purple",Pret:"badge-blue","Remb.pret":"badge-green","Sortie caisse":"badge-gray","Virement cot.":"badge-blue"};
    var run=0;
    sH("compta-tbody",entries.length?entries.map(function(en){run+=en.cr-en.db;
      return "<tr><td>"+fdD(en.date)+"</td><td><span class=\"badge "+(BADGE[en.type]||"badge-gray")+'">'+en.type+"</span></td><td>"+(en.mid?mChip(en.mid):"--")+"</td><td>"+en.desc+"</td>"+
        '<td style="color:var(--red)">'+(en.db?fmt(en.db)+' '+getSym():"--")+"</td><td style=\"color:var(--green)\">"+(en.cr?fmt(en.cr)+' '+getSym():"--")+"</td>"+
        '<td style="font-weight:500;color:'+(run>=0?"var(--green)":"var(--red)")+'">'+fmt(run)+' '+getSym()+'</td></tr>';
    }).join(''):'<tr><td colspan="7"><div class="empty">Aucune operation en '+yr+"</div></td></tr>");
  });
}
function exportCSV(){
  var yr=+(E("compta-annee")?E("compta-annee").value:new Date().getFullYear())||new Date().getFullYear();
  var rows=[["Date","Type","Membre","Description","Debit "+getSym(),"Credit "+getSym()]];
  var trs=document.querySelectorAll("#comtb tr");
  for(var i=0;i<trs.length;i++){var tds=trs[i].querySelectorAll("td");if(tds.length>=6)rows.push([tds[0].textContent.trim(),tds[1].textContent.trim(),tds[2].textContent.trim(),tds[3].textContent.trim(),tds[4].textContent.trim(),tds[5].textContent.trim()]);}
  var csv=rows.map(function(r){return r.map(function(v){return '"'+v.replace(/"/g,'""')+'"';}).join(",");}).join("\r\n");
  var a=document.createElement("a");a.href="data:text/csv;charset=utf-8,"+encodeURIComponent(csv);a.download="mboa-comptabilite-"+yr+".csv";a.click();
}
function rAlertes(){
  if(!CA)return;
  var aid=CA.id,t=td(),alertes=[];
  Promise.all([sb.from("remboursements").select("*").eq("association_id",aid).eq("statut","en attente"),sb.from("cotisations").select("*").eq("association_id",aid).eq("statut","impaye"),sb.from("retards").select("*").eq("association_id",aid).eq("statut","impaye"),sb.from("amendes").select("*").eq("association_id",aid).eq("statut","impaye")]).then(function(rs){
    (rs[0].data||[]).forEach(function(r){var j=Math.ceil((new Date(r.echeance)-new Date(t))/(1000*86400));if(j<=7)alertes.push({level:j<0?"danger":"warning",titre:"Remboursement "+(r.type==="don"?"enveloppe":r.type)+(j<0?" EN RETARD":" bientot du"),texte:mNm(r.membre_id)+" -- "+fmt(r.montant)+' '+getSym(),date:r.echeance,jours:j,page:r.type==="don"?"dons":"prets"});});
    (rs[1].data||[]).forEach(function(c){var j=Math.ceil((new Date(t)-new Date(c.created_at||t))/(1000*86400));if(j>=7)alertes.push({level:j>=30?"danger":"warning",titre:"Cotisation impayee",texte:mNm(c.membre_id)+" -- "+(c.mois||"")+" -- "+fmt(c.montant)+' '+getSym(),date:c.created_at,jours:-j,page:"cotisations"});});
    (rs[2].data||[]).forEach(function(r){var j=Math.ceil((new Date(t)-new Date(r.date_infraction||t))/(1000*86400));if(j>=3)alertes.push({level:j>=30?"danger":"warning",titre:"Retard impaye",texte:mNm(r.membre_id)+" -- "+(r.motif||"")+" -- "+fmt(r.montant)+' '+getSym(),date:r.date_infraction,jours:-j,page:"retards"});});
    (rs[3].data||[]).forEach(function(a){var j=Math.ceil((new Date(t)-new Date(a.date_infraction||t))/(1000*86400));if(j>=3)alertes.push({level:j>=30?"danger":"warning",titre:"Amende impayee",texte:mNm(a.membre_id)+" -- "+(a.motif||"")+" -- "+fmt(a.montant)+' '+getSym(),date:a.date_infraction,jours:-j,page:"amendes"});});
    alertes.sort(function(a,b){return a.jours-b.jours;});
    var urgents=alertes.filter(function(a){return a.level==="danger";}).length;
    var badge=E("badge-alertes");if(badge){badge.style.display=urgents>0?"inline":"none";badge.textContent=""+urgents;}
    if(!alertes.length){sH("alertes-container",'<div style="text-align:center;padding:60px 20px"><div style="font-size:48px;margin-bottom:12px">OK</div><div style="font-size:18px;font-weight:500">Tout est a jour!</div><div style="font-size:14px;color:var(--text3)">Aucune alerte en cours.</div></div>');return;}
    var BGCOL={danger:"rgba(244,100,95,.1)",warning:"var(--accent-light)"};
    var BDCOL={danger:"rgba(244,100,95,.3)",warning:"rgba(26,158,122,.3)"};
    var container=E("alertes-container");container.innerHTML="";
    alertes.forEach(function(a){
      var jTxt=a.jours<0?("Il y a "+(-a.jours)+" jour(s)"):a.jours===0?"Aujourd hui !":("Dans "+a.jours+" jour(s)");
      var d=document.createElement("div");
      d.style.cssText="background:"+BGCOL[a.level]+";border:1px solid "+BDCOL[a.level]+";border-radius:var(--rs);padding:14px 16px;margin-bottom:10px;cursor:pointer";
      d.innerHTML='<div style="display:flex;align-items:center;gap:10px">'+
        '<div style="flex:1"><div style="font-weight:500;font-size:14px">'+esc(a.titre)+'</div><div style="font-size:13px;color:var(--text2);margin-top:2px">'+esc(a.texte)+"</div></div>"+
        '<div style="text-align:right;flex-shrink:0"><div style="font-size:11px;color:var(--text3)">'+fdD(a.date)+'</div><div style="font-size:12px;font-weight:500;margin-top:2px">'+jTxt+"</div></div></div>";
      d.addEventListener("click",(function(pg){return function(){G(pg);};})(a.page));
      container.appendChild(d);
    });
  });
}
function rMC(){
  var id=(E("mc-select")||{}).value;
  if(!id){sH("mc-content",'<div class="empty">Selectionnez un membre</div>');return;}
  var m=MC.find(function(x){return x.id===id;});if(!m)return;
  var aid=CA.id,t=td();
  Promise.all([sb.from("cotisations").select("*").eq("association_id",aid).eq("membre_id",id).order("mois",{ascending:false}),sb.from("retards").select("*").eq("association_id",aid).eq("membre_id",id),sb.from("amendes").select("*").eq("association_id",aid).eq("membre_id",id),sb.from("remboursements").select("*").eq("association_id",aid).eq("membre_id",id).eq("statut","en attente"),sb.from("reunions").select("id,titre,date_reunion,presents,absents,retards_list").eq("association_id",aid).order("date_reunion",{ascending:false}),sb.from("dons").select("*").eq("association_id",aid).eq("beneficiaire_id",id).eq("statut","verse"),sb.from("prets").select("*").eq("association_id",aid).eq("beneficiaire_id",id)]).then(function(rs){
    var cots=rs[0].data||[],rets=rs[1].data||[],ams=rs[2].data||[],rembs=rs[3].data||[],reuns=rs[4].data||[],donsB=rs[5].data||[],pretsB=rs[6].data||[];
    var totC=cots.filter(function(c){return c.statut==="paye";}).reduce(function(s,c){return s+(+c.montant);},0);
    var retImp=rets.filter(function(r){return r.statut==="impaye";}).reduce(function(s,r){return s+(+r.montant);},0);
    var amImp=ams.filter(function(a){return a.statut==="impaye";}).reduce(function(s,a){return s+(+a.montant);},0);
    var rembTot=rembs.reduce(function(s,r){return s+(+r.montant);},0);
    var deb=debut(),reunSai=reuns.filter(function(r){return r.date_reunion>=deb;});
    var nbP=reunSai.filter(function(r){return (r.presents||[]).indexOf(id)>=0;}).length;
    var pct=reunSai.length?Math.round(nbP/reunSai.length*100):100;
    var pctC=pct>=80?"var(--green)":pct>=50?"var(--orange)":"var(--red)";
    var h='<div class="card" style="display:flex;align-items:center;gap:20px;flex-wrap:wrap;margin-bottom:0">'+
      '<div class="avatar '+mCol(id)+'" style="width:60px;height:60px;font-size:22px">'+mIn(id)+"</div>"+
      '<div style="flex:1"><div style="font-family:\'DM Serif Display\',serif;font-size:24px">'+esc(m.prenom)+" "+esc(m.nom)+"</div>"+
      '<div style="color:var(--text2);font-size:13px;margin-top:4px">'+(m.email||"")+(m.email&&m.tel?" | ":""+(m.tel||""))+"</div>"+
      '<div style="margin-top:8px"><span class="badge '+(m.statut==="actif"?"badge-green":"badge-gray")+'">'+(m.statut==="actif"?"Actif":"Inactif")+'</span> <span style="font-size:12px;color:var(--text3)">Depuis '+fdD(m.date_adhesion)+"</span></div></div>"+
      '<button onclick="editM(\''+id+'\')" class="btn btn-s btn-sm">Modifier</button></div>'+
      '<div class="sg" style="margin-top:18px">'+
      '<div class="stat-card blue"><div class="stat-label">Fonds adhesion</div><div class="stat-val">'+fmt(FC[id]||0)+' '+getSym()+'</div></div>'+
      '<div class="stat-card green"><div class="stat-label">Cotisations payees</div><div class="stat-val">'+fmt(totC)+' '+getSym()+'</div></div>'+
      '<div class="stat-card red"><div class="stat-label">Retards dus</div><div class="stat-val">'+fmt(retImp)+' '+getSym()+'</div></div>'+
      '<div class="stat-card red"><div class="stat-label">Amendes dues</div><div class="stat-val">'+fmt(amImp)+' '+getSym()+'</div></div>'+
      '<div class="stat-card yellow"><div class="stat-label">Remb. en cours</div><div class="stat-val">'+fmt(rembTot)+' '+getSym()+'</div></div>'+
      '<div class="stat-card" style="border-color:'+pctC+'"><div class="stat-label">Presence reunions</div><div class="stat-val" style="color:'+pctC+'">'+pct+'%</div><div class="stat-sub">'+nbP+"/"+reunSai.length+" saison</div></div>"+
      "</div>"+
      '<div style="display:grid;grid-template-columns:1fr 1fr;gap:18px;margin-top:18px">'+
      '<div class="card"><div class="card-title">Cotisations recentes</div>'+
      (cots.length?cots.slice(0,6).map(function(c){
        return '<div style="display:flex;justify-content:space-between;align-items:center;padding:7px 0;border-bottom:1px solid var(--border);font-size:13px">'+
          '<span>'+(c.mois||"--")+'</span>'+
          '<div style="display:flex;align-items:center;gap:8px">'+
          '<span style="font-weight:500">'+fmt(c.montant)+' '+getSym()+'</span>'+
          '<span class="badge '+(c.statut==="paye"?"badge-green":"badge-red")+'">'+(c.statut==="paye"?"Paye":"Impaye")+'</span>'+
          '</div></div>';
      }).join(''):'<p style="color:var(--text3);font-size:13px">Aucune cotisation</p>')+
      '<div class="card"><div class="card-title">Reunions (saison)</div>'+
      '<div style="margin-bottom:12px"><div style="display:flex;justify-content:space-between;font-size:12px;color:var(--text2);margin-bottom:6px"><span>Taux de presence</span><span>'+pct+'%</span></div><div class="progress" style="height:10px"><div class="progress-bar" style="width:'+pct+"%;background:"+pctC+'"></div></div></div>'+
      (reunSai.slice(0,5).map(function(r){var pr=(r.presents||[]).indexOf(id)>=0;return '<div style="display:flex;justify-content:space-between;align-items:center;padding:6px 0;border-bottom:1px solid var(--border);font-size:13px"><span>'+esc(r.titre)+'</span><div style="display:flex;align-items:center;gap:6px"><span style="font-size:11px;color:var(--text3)">'+fdD(r.date_reunion)+'</span><span class="badge '+(pr?"badge-green":"badge-red")+'">'+(pr?"Present":"Absent")+"</span></div></div>";}).join('')||'<p style="color:var(--text3);font-size:13px">Aucune reunion</p>')+"</div>"+
      '<div class="card"><div class="card-title">Retards et Amendes</div>'+
      ([].concat(
        rets.map(function(r){return Object.assign({},r,{_t:"Retard"});}),
        ams.map(function(a){return Object.assign({},a,{_t:"Amende"});}))
      .slice(0,6).map(function(x){
        return '<div style="display:flex;justify-content:space-between;align-items:center;padding:7px 0;border-bottom:1px solid var(--border);font-size:13px">'+
          '<div><span class="badge br" style="margin-right:6px">'+x._t+'</span><span>'+(x.motif||"--")+'</span></div>'+
          '<div style="display:flex;align-items:center;gap:8px">'+
          '<span style="font-weight:500">'+fmt(x.montant)+' '+getSym()+'</span>'+
          '<span class="badge '+(x.statut==="paye"?"badge-green":"badge-red")+'">'+(x.statut==="paye"?"Paye":"Impaye")+'</span>'+
          '</div></div>';
      }).join('')||'<p style="color:var(--text3);font-size:13px">Aucun retard ni amende</p>')+
      '<div class="card"><div class="card-title">Remboursements en cours</div>'+
      (rembs.length?rembs.map(function(r){
        var ov=r.echeance<t;
        return '<div style="display:flex;justify-content:space-between;align-items:center;padding:7px 0;border-bottom:1px solid var(--border);font-size:13px">'+
          '<div><span class="badge '+(r.type==="don"?"badge-purple":"badge-blue")+'" style="margin-right:6px">'+(r.type==="don"?"enveloppe":r.type)+'</span>'+
          '<span style="font-size:11px;color:var(--text3)">ech.'+fdD(r.echeance)+'</span></div>'+
          '<div style="display:flex;align-items:center;gap:8px">'+
          '<span style="font-weight:500">'+fmt(r.montant)+' '+getSym()+'</span>'+
          '<span class="badge '+(ov?"badge-red":"badge-yellow")+'">'+(ov?"En retard":"En attente")+'</span>'+
          '</div></div>';
      }).join(''):'<p style="color:var(--text3);font-size:13px">Aucun remboursement</p>')+
      (donsB.length||pretsB.length?'<hr style="border:none;border-top:1px solid var(--border);margin:10px 0">'+donsB.map(function(d){return '<div style="font-size:13px;padding:4px 0"><span class="badge bp">Enveloppe reçue</span> '+fmt(d.montant)+" EUR le "+fdD(d.date_don)+"</div>";}).join("")+pretsB.map(function(p){return '<div style="font-size:13px;padding:4px 0"><span class="badge bb">Pret recu</span> '+fmt(p.montant)+" EUR le "+fdD(p.date_pret)+"</div>";}).join(""):"")+"</div>"+
      "</div>";
    sH("mc-content",h);
    // Charger les intérêts VA séparément et les afficher
    sb.from('va_interets_membres').select('*').eq('association_id',aid).eq('membre_id',id).order('annee',{ascending:false}).then(function(ri){
      if(ri.error||!ri.data||!ri.data.length)return;
      var sym2=getSym();
      var totG=ri.data.reduce(function(s,f){return s+(+f.montant_interets);},0);
      var section='<div class="card" style="margin-top:18px">'+
        '<div class="card-title" style="color:#9b72e8">💰 Intérêts Vente Argent — '+ri.data.length+' cycle(s)</div>'+
        '<div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:14px;flex-wrap:wrap;gap:8px">'+
        '<div style="font-size:13px;color:var(--text2)">Total cumulé perçu :</div>'+
        '<div style="font-size:22px;font-weight:700;color:#9b72e8">'+fmt(totG)+' '+sym2+'</div></div>'+
        ri.data.map(function(f){
          return '<div style="display:flex;justify-content:space-between;align-items:center;padding:10px 0;border-top:1px solid var(--border)">'+
            '<div>'+
            '<div style="font-weight:600;font-size:13px">Cycle '+f.annee+'</div>'+
            '<div style="font-size:11px;color:var(--text3)">'+f.cycle_start+' → '+f.cycle_end+'</div>'+
            '<div style="font-size:11px;color:var(--text3)">Déposé : '+fmt(f.montant_depose)+' '+sym2+' · '+f.pct_points+'% des points</div>'+
            '</div>'+
            '<div style="text-align:right">'+
            '<div style="font-size:18px;font-weight:700;color:#9b72e8">+ '+fmt(f.montant_interets)+' '+sym2+'</div>'+
            '<div style="font-size:11px;color:var(--text3)">distribué le '+fdD(f.date_distribution)+'</div>'+
            '</div></div>';
        }).join('')+
        '</div>';
      var mc=E("mc-content");if(mc)mc.innerHTML+=section;
    });
  });
}
