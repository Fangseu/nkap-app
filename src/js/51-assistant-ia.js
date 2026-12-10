// ================================================================
// ASSISTANT IA — Alimenté par GPT-4o (Anthropic)
// ================================================================
var IA_HISTORY = [];

function switchIATab(tab){
  ['chat','suggestions','resume'].forEach(function(t){
    var el=document.getElementById('ia-tab-'+t);
    if(el)el.style.display=(t===tab?'block':'none');
  });
  document.querySelectorAll('#ia-tabs .tab').forEach(function(t,i){
    t.classList.toggle('active',['chat','suggestions','resume'][i]===tab);
  });
  if(tab==='resume') chargerReunionsIA();
}

function iaQuestion(q){
  var inp=document.getElementById('ia-input');
  if(inp){inp.value=q;envoyerIA();}
}

async function getContexteAssociation(){
  if(!CA)return "Association non chargée.";
  var sym=getSym();
  var ctx="=== CONTEXTE ASSOCIATION ===\n";
  ctx+="Nom: "+CA.nom+"\n";
  ctx+="Plan: "+(CA.plan||"gratuit")+" | Devise: "+(CA.devise||"EUR")+" ("+sym+")\n";
  ctx+="Cotisation mensuelle: "+(CA.cotisation_mensuelle||0)+" "+sym+"\n";
  ctx+="Montant amende absence: "+(CA.montant_amende_absence||0)+" "+sym+"\n";

  // Membres
  var actifs=MC.filter(function(m){return m.statut==="actif";});
  ctx+="\n=== MEMBRES ("+actifs.length+" actifs) ===\n";
  actifs.forEach(function(m){
    ctx+="- "+m.prenom+" "+m.nom+(m.email?" <"+m.email+">":"")+"\n";
  });

  try {
    var aid=CA.id;
    var mois=new Date().toISOString().slice(0,7);

    // Cotisations impayées
    var rCot=await sb.from('cotisations').select('membre_id,mois,montant')
      .eq('association_id',aid).eq('statut','impaye').limit(100);
    if(rCot.data&&rCot.data.length){
      ctx+="\n=== COTISATIONS IMPAYÉES ("+rCot.data.length+") ===\n";
      rCot.data.forEach(function(c2){
        var mb=MC.find(function(x){return x.id===c2.membre_id;});
        var nom=mb?mb.prenom+" "+mb.nom:"Membre inconnu";
        ctx+="- "+nom+" | Mois: "+c2.mois+" | "+c2.montant+" "+sym+"\n";
      });
    } else {
      ctx+="\n=== COTISATIONS === Toutes à jour ✅\n";
    }

    // Retards impayés
    var rRet=await sb.from('retards').select('membre_id,montant,motif,date_infraction')
      .eq('association_id',aid).eq('statut','impaye').order('montant',{ascending:false}).limit(50);
    if(rRet.data&&rRet.data.length){
      ctx+="\n=== RETARDS IMPAYÉS ("+rRet.data.length+") ===\n";
      // Grouper par membre
      var retParMembre={};
      rRet.data.forEach(function(r){
        if(!retParMembre[r.membre_id])retParMembre[r.membre_id]={total:0,nb:0,nom:''};
        retParMembre[r.membre_id].total+=r.montant;
        retParMembre[r.membre_id].nb++;
        var mb=MC.find(function(x){return x.id===r.membre_id;});
        retParMembre[r.membre_id].nom=mb?mb.prenom+" "+mb.nom:"Inconnu";
      });
      Object.values(retParMembre)
        .sort(function(a,b){return b.total-a.total;})
        .forEach(function(v){
          ctx+="- "+v.nom+" | "+v.nb+" retard(s) | Total: "+v.total+" "+sym+"\n";
        });
    } else {
      ctx+="\n=== RETARDS === Aucun retard impayé ✅\n";
    }

    // Amendes impayées
    var rAm=await sb.from('amendes').select('membre_id,montant,motif')
      .eq('association_id',aid).eq('statut','impaye').order('montant',{ascending:false}).limit(50);
    if(rAm.data&&rAm.data.length){
      ctx+="\n=== AMENDES IMPAYÉES ("+rAm.data.length+") ===\n";
      var amParMembre={};
      rAm.data.forEach(function(a){
        if(!amParMembre[a.membre_id])amParMembre[a.membre_id]={total:0,nb:0,nom:''};
        amParMembre[a.membre_id].total+=a.montant;
        amParMembre[a.membre_id].nb++;
        var mb=MC.find(function(x){return x.id===a.membre_id;});
        amParMembre[a.membre_id].nom=mb?mb.prenom+" "+mb.nom:"Inconnu";
      });
      Object.values(amParMembre)
        .sort(function(a,b){return b.total-a.total;})
        .forEach(function(v){
          ctx+="- "+v.nom+" | "+v.nb+" amende(s) | Total: "+v.total+" "+sym+"\n";
        });
    }

    // Prochaine réunion
    var rReun=await sb.from('reunions').select('titre,date_reunion,lieu')
      .eq('association_id',aid).gte('date_reunion',new Date().toISOString().slice(0,10))
      .order('date_reunion',{ascending:true}).limit(1);
    if(rReun.data&&rReun.data.length){
      var nr=rReun.data[0];
      ctx+="\n=== PROCHAINE RÉUNION ===\n";
      ctx+="Titre: "+nr.titre+" | Date: "+new Date(nr.date_reunion).toLocaleDateString('fr-FR')+(nr.lieu?" | Lieu: "+nr.lieu:"")+"\n";
    }

    // Fonds caisse
    var rFonds=await sb.from('fonds_adhesion').select('membre_id,solde')
      .eq('association_id',aid).order('solde',{ascending:false}).limit(20);
    if(rFonds.data&&rFonds.data.length){
      var totalFonds=rFonds.data.reduce(function(s,f){return s+(f.solde||0);},0);
      ctx+="\n=== FONDS MEMBRES (Total: "+totalFonds+" "+sym+") ===\n";
      rFonds.data.forEach(function(f){
        if(f.solde>0){
          var mb=MC.find(function(x){return x.id===f.membre_id;});
          if(mb)ctx+="- "+mb.prenom+" "+mb.nom+": "+f.solde+" "+sym+"\n";
        }
      });
    }

    // Tontine active
    var rTont=await sb.from('tontines').select('nom,statut,montant_part,mois_debut')
      .eq('association_id',aid).neq('statut','termine').limit(1);
    if(rTont.data&&rTont.data.length){
      var t=rTont.data[0];
      ctx+="\n=== TONTINE ACTIVE ===\n";
      ctx+="Nom: "+t.nom+" | Statut: "+t.statut+" | Part: "+t.montant_part+" "+sym+"\n";
    }

  } catch(e){
    ctx+="\n(Erreur chargement données: "+e.message+")\n";
  }

  ctx+="\nDate actuelle: "+new Date().toLocaleDateString('fr-FR')+"\n";
  return ctx;
}

function ajouterMessageIA(role, texte){
  var box=document.getElementById('ia-messages');
  if(!box)return;
  var div=document.createElement('div');
  div.style.cssText='max-width:85%;padding:10px 14px;border-radius:12px;font-size:13px;line-height:1.6;white-space:pre-wrap;word-break:break-word;'
    +(role==='user'
      ?'align-self:flex-end;background:linear-gradient(135deg,#8b5cf6,#6d28d9);color:#fff;border-bottom-right-radius:3px'
      :'align-self:flex-start;background:var(--bg2);border:1px solid var(--border);color:var(--text);border-bottom-left-radius:3px');
  div.textContent=texte;
  box.appendChild(div);
  box.scrollTop=box.scrollHeight;
}

async function envoyerIA(){
  var inp=document.getElementById('ia-input');
  var btn=document.getElementById('ia-send-btn');
  var msg=(inp?inp.value.trim():'');
  if(!msg)return;
  inp.value='';
  btn.disabled=true;

  ajouterMessageIA('user',msg);
  IA_HISTORY.push({role:'user',content:msg});

  // Message "en train d'écrire..."
  var box=document.getElementById('ia-messages');
  var typing=document.createElement('div');
  typing.id='ia-typing';
  typing.style.cssText='align-self:flex-start;background:var(--bg2);border:1px solid var(--border);border-radius:12px;border-bottom-left-radius:3px;padding:10px 14px;font-size:13px;color:var(--text3)';
  typing.textContent='✦ En train de réfléchir…';
  box.appendChild(typing);
  box.scrollTop=box.scrollHeight;

  var systemPrompt="Tu es l'assistant IA intégré à Nkap., une application de gestion d'association. "
    +"Tu as accès au contexte suivant sur l'association :\n"+(await getContexteAssociation())+"\n"
    +"Réponds en français, de façon concise et utile. Si tu n'as pas assez de données, dis-le clairement. "
    +"Utilise des emojis avec parcimonie pour rendre la réponse lisible.";

  try{
    var resp=await fetch("https://api.openai.com/v1/chat/completions",{
      method:"POST",
      headers:{"Content-Type":"application/json","Authorization":"Bearer "+getOpenAIKey()},
      body:JSON.stringify({
        model:"gpt-4o",
        max_tokens:1000,
        messages:[{role:"system",content:systemPrompt}].concat(IA_HISTORY)
      })
    });
    var data=await resp.json();
    var reponse=(data.choices&&data.choices[0]&&data.choices[0].message&&data.choices[0].message.content)||"Désolé, je n'ai pas pu répondre.";
    typing.remove();
    ajouterMessageIA('assistant',reponse);
    IA_HISTORY.push({role:'assistant',content:reponse});
    // Garder historique limité à 10 échanges
    if(IA_HISTORY.length>20)IA_HISTORY=IA_HISTORY.slice(-20);
  }catch(e){
    typing.remove();
    ajouterMessageIA('assistant','❌ Erreur de connexion à l\'IA. Vérifiez votre connexion.');
  }
  btn.disabled=false;
}

async function genererSuggestions(){
  var btn=document.getElementById('ia-sug-btn');
  var res=document.getElementById('ia-sug-result');
  btn.disabled=true;btn.textContent='⏳ Analyse en cours…';
  res.innerHTML='<div class="alert alert-info">L\'IA analyse vos données…</div>';

  var prompt="Analyse les données de cette association et génère 5 suggestions concrètes et actionnables pour améliorer sa gestion. "
    +"Contexte :\n"+(await getContexteAssociation())+"\n"
    +"Format : pour chaque suggestion, une ligne avec emoji, titre court, et explication en 1-2 phrases. "
    +"Sois précis et pratique. Réponds en JSON : [{\"emoji\":\"...\",\"titre\":\"...\",\"detail\":\"...\",\"priorite\":\"haute|moyenne|basse\"}]";

  try{
    var resp=await fetch("https://api.openai.com/v1/chat/completions",{
      method:"POST",
      headers:{"Content-Type":"application/json","Authorization":"Bearer "+getOpenAIKey()},
      body:JSON.stringify({model:"gpt-4o",max_tokens:1000,messages:[{role:"system",content:"Réponds UNIQUEMENT en JSON valide, sans markdown."},{role:"user",content:prompt}]})
    });
    var data=await resp.json();
    var txt=(data.choices&&data.choices[0]&&data.choices[0].message&&data.choices[0].message.content)||"[]";
    var suggestions=JSON.parse(txt.replace(/```json|```/g,'').trim());
    var couleurs={haute:'var(--red)',moyenne:'var(--orange)',basse:'var(--accent)'};
    res.innerHTML=suggestions.map(function(s){
      return '<div style="display:flex;gap:12px;align-items:flex-start;padding:14px;background:var(--bg2);border:1px solid var(--border);border-radius:12px;margin-bottom:10px;border-left:3px solid '+(couleurs[s.priorite]||'var(--accent)')+'">'+
        '<div style="font-size:24px;flex-shrink:0">'+esc(s.emoji)+'</div>'+
        '<div><div style="font-weight:700;font-size:14px;margin-bottom:4px">'+esc(s.titre)+'</div>'+
        '<div style="font-size:13px;color:var(--text2)">'+esc(s.detail)+'</div>'+
        '<div style="margin-top:6px"><span style="font-size:10px;padding:2px 8px;border-radius:10px;background:'+(couleurs[s.priorite]||'var(--accent)')+'22;color:'+(couleurs[s.priorite]||'var(--accent)')+'">Priorité '+s.priorite+'</span></div></div></div>';
    }).join('');
  }catch(e){
    res.innerHTML='<div class="alert alert-error">Erreur lors de la génération des suggestions.</div>';
  }
  btn.disabled=false;btn.textContent='✨ Régénérer';
}

async function chargerReunionsIA(){
  if(!CA)return;
  var sel=document.getElementById('ia-select-reunion');
  if(!sel||sel.options.length>1)return;
  var r=await sb.from('reunions').select('id,titre,date_reunion,presents,absents,retards_list,notes').eq('association_id',CA.id).order('date_reunion',{ascending:false}).limit(20);
  (r.data||[]).forEach(function(re){
    var opt=document.createElement('option');
    opt.value=re.id;
    opt.textContent=(re.titre||'Réunion')+' — '+re.date_reunion;
    opt.dataset.json=JSON.stringify(re);
    sel.appendChild(opt);
  });
}

async function genererResumeReunion(){
  var sel=document.getElementById('ia-select-reunion');
  var btn=document.getElementById('ia-resum-btn');
  var res=document.getElementById('ia-resum-result');
  if(!sel||!sel.value){res.innerHTML='<div class="alert alert-error">Choisissez une réunion.</div>';return;}
  var opt=sel.options[sel.selectedIndex];
  var reun=JSON.parse(opt.dataset.json||'{}');
  btn.disabled=true;btn.textContent='⏳ Génération…';
  res.innerHTML='<div class="alert alert-info">Rédaction du résumé…</div>';

  var prompt="Rédige un procès-verbal professionnel et un résumé exécutif pour cette réunion d'association.\n"
    +"Association : "+CA.nom+"\n"
    +"Réunion : "+(reun.titre||'Réunion')+" du "+reun.date_reunion+"\n"
    +"Présents : "+(Array.isArray(reun.presents)?reun.presents.length+" membres":reun.presents||"?")+"\n"
    +"Absents : "+(Array.isArray(reun.absents)?reun.absents.length+" membres":reun.absents||"?")+"\n"
    +"Retards : "+(reun.retards_list&&reun.retards_list.length||0)+"\n"
    +"Notes : "+(reun.notes||"Aucune note enregistrée")+"\n\n"
    +"Génère : 1) Un résumé exécutif en 3-4 phrases, 2) Les points clés de la séance, 3) Les recommandations pour la prochaine réunion.";

  try{
    var resp=await fetch("https://api.openai.com/v1/chat/completions",{
      method:"POST",
      headers:{"Content-Type":"application/json","Authorization":"Bearer "+getOpenAIKey()},
      body:JSON.stringify({model:"gpt-4o",max_tokens:1000,messages:[{role:"system",content:"Tu es un assistant de gestion d'association francophone. Rédige des PV clairs et professionnels."},{role:"user",content:prompt}]})
    });
    var data=await resp.json();
    var txt=(data.choices&&data.choices[0]&&data.choices[0].message&&data.choices[0].message.content)||"";
    res.innerHTML='<div style="background:var(--bg2);border:1px solid var(--border);border-radius:12px;padding:18px">'
      +'<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:14px">'
      +'<div style="font-weight:700;font-size:14px">📝 '+(reun.titre||'Réunion')+' — '+reun.date_reunion+'</div>'
      +'<button onclick="copierResume()" style="background:var(--accent);color:var(--on-accent);border:none;border-radius:8px;padding:6px 14px;font-size:12px;font-weight:600;cursor:pointer">📋 Copier</button>'
      +'</div>'
      +'<div id="ia-resum-txt" style="font-size:13px;color:var(--text2);line-height:1.8;white-space:pre-wrap">'+txt+'</div></div>';
  }catch(e){
    res.innerHTML='<div class="alert alert-error">Erreur lors de la génération du résumé.</div>';
  }
  btn.disabled=false;btn.textContent='📝 Régénérer';
}

function copierResume(){
  var el=document.getElementById('ia-resum-txt');
  if(!el)return;
  navigator.clipboard.writeText(el.textContent).then(function(){
    toastOk('✅ Résumé copié dans le presse-papier !');
  });
}

