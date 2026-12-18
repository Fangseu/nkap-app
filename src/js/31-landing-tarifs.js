
var _pricingMode='month';
function togglePricing(mode){
  _pricingMode=mode;
  var tM=document.getElementById('tog-month'),tY=document.getElementById('tog-year');
  var pd=document.getElementById('price-display'),ps=document.getElementById('price-sub');
  var on='var(--lp-green)',off='var(--lp-muted)';
  if(mode==='year'){
    tM.style.background='none';tM.style.color=off;tY.style.background=on;tY.style.color='#fff';
    pd.innerHTML='100 <span style="font-size:14px">€ / an</span>';ps.textContent='soit 8,33 €/mois — 2 mois offerts';
  } else {
    tY.style.background='none';tY.style.color=off;tM.style.background=on;tM.style.color='#fff';
    pd.innerHTML='10 <span style="font-size:14px">€ / mois</span>';ps.textContent='facturation mensuelle';
  }
}
// Le paiement se fait depuis l'espace de l'association (Configuration → Abonnement), qui sait
// quelle association paie : depuis la page d'accueil, on commence par créer l'association (essai).
function payerStripe(type){
  lpVersApp(function(){
    if(typeof aTab==='function')aTab(1);
    if(typeof toastOk==='function')toastOk("Créez d'abord votre association : 30 jours offerts. Vous choisirez ensuite votre offre dans Configuration → Abonnement, sans perdre vos jours d'essai.");
  });
}
// Ouvre l'application (comme goToApp), puis lance l'action quand la connexion à la base est prête
function lpVersApp(action){
  goToApp();
  var n=0,t=setInterval(function(){
    n++;
    if(window.sb&&document.getElementById('screen-auth')){clearInterval(t);if(action)setTimeout(action,150);}
    else if(n>100)clearInterval(t);
  },100);
}
// Connexion directement depuis la page d'accueil : on remplit le vrai formulaire puis on se connecte
function lpConnexion(){
  var em=(document.getElementById('lp-email').value||'').trim(),pw=document.getElementById('lp-pwd').value||'';
  var er=document.getElementById('lp-err');
  if(!em||!pw){er.textContent='Indiquez votre email et votre mot de passe.';er.style.display='block';return;}
  er.style.display='none';
  var bt=document.querySelector('#lp-login-form .lp-go');if(bt){bt.disabled=true;bt.textContent='Connexion…';}
  window.location.hash='app';
  if(window.sb&&window.sb.auth){lpSignIn({email:em,pwd:pw});return;}
  window._lpLogin={email:em,pwd:pw};
  initSB(SB_URL,SB_KEY);
}
function lpSignIn(c){
  sb.auth.signInWithPassword({email:c.email,password:c.pwd}).then(function(r){
    if(r.error)lpEchec(r.error.message.indexOf("Invalid")>=0?"Email ou mot de passe incorrect.":r.error.message);
  }).catch(function(){lpEchec("Connexion impossible. Vérifiez votre réseau.");});
}
function lpEchec(msg){
  var bt=document.querySelector('#lp-login-form .lp-go');if(bt){bt.disabled=false;bt.textContent='Se connecter';}
  var er=document.getElementById('lp-err');if(er){er.textContent=msg;er.style.display='block';}
  try{history.replaceState(null,'',window.location.pathname);}catch(e){}
}
function lpFocusLogin(){
  window.scrollTo({top:0,behavior:'smooth'});
  setTimeout(function(){var e=document.getElementById('lp-email');if(e&&document.getElementById('lp-login-form').style.display!=='none')e.focus();},400);
}
// Déjà connecté sur cet appareil ? (session Supabase gardée par le navigateur) → bouton « Ouvrir mon espace »
(function(){
  try{
    for(var i=0;i<localStorage.length;i++){
      var k=localStorage.key(i);
      if(/^sb-.*-auth-token$/.test(k)&&localStorage.getItem(k)){
        document.getElementById('lp-login-form').style.display='none';
        document.getElementById('lp-login-deja').style.display='block';
        break;
      }
    }
  }catch(_){}
})();
