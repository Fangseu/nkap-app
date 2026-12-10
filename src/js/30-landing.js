

function goToApp(){
  var lp=document.getElementById('landing-page');
  if(lp)lp.style.display='none';
  window.location.hash='app';
  initSB(SB_URL,SB_KEY);
}
document.addEventListener('DOMContentLoaded',function(){
  var lp=document.getElementById('landing-page');
  var sa=document.getElementById('screen-app');
  var sau=document.getElementById('screen-auth');
  var ssu=document.getElementById('screen-setup');
  // Cacher les écrans app uniquement, pas auth/setup (showSS s'en charge)
  if(sa)sa.style.display='none';
  if(sau)sau.classList.add('hidden');
  if(ssu)ssu.classList.add('hidden');
  if(lp)lp.style.display='block';
  // Only intercept links that should go to app
  document.querySelectorAll('#landing-page a').forEach(function(a){
    var href = a.getAttribute('href') || '';
    if(href === '#' || href.indexOf('app') >= 0 || href.indexOf('register') >= 0 || href.indexOf('login') >= 0) {
      a.addEventListener('click',function(e){
        e.preventDefault();
        goToApp();
      });
    }
  });
  // Intercept CTA buttons only (not nav, not FAQ, not social)
  document.querySelectorAll('#landing-page .btn-primary, #landing-page .cta-btn, #landing-page [class*="cta"]').forEach(function(btn){
    btn.addEventListener('click',function(e){
      e.preventDefault();
      e.stopPropagation();
      goToApp();
    });
  });
  if(window.location.hash==='#app'){
    if(lp)lp.style.display='none';
    initSB(SB_URL,SB_KEY);
  }else if(typeof _nkRetourAuth==='function'&&_nkRetourAuth()){
    // Retour d'un lien email (mot de passe oublié) : la connexion est lancée par 01-noyau
    if(lp)lp.style.display='none';
  }
});
// showSS override removed - landing handled in showSS directly

