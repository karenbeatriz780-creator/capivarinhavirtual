// Navegação de apresentação: bolinhas + seta + botão do painel no canto direito.
// Teclado: → próximo site, ← anterior, P alterna site/painel.
(function(){
  if(document.querySelector('.pnav')||innerWidth<760) return;
  var S=[['imobiliaria','Imobiliária'],['advogado','Advocacia'],['odontologia','Odontologia'],['energia-solar','Energia solar'],['pastelaria','Pastelaria']];
  var m=location.pathname.match(/\/sites\/([^\/]+)\/(painel\/)?/); if(!m) return;
  var at=-1; S.forEach(function(s,i){ if(s[0]===m[1]) at=i; }); if(at<0) return;
  var painel=!!m[2], base=location.pathname.slice(0,location.pathname.indexOf('/sites/')+7);
  function url(i,p){ return base+S[i][0]+'/'+(p?'painel/':''); }
  var st=document.createElement('style');
  st.textContent='.pnav{position:fixed;right:14px;top:50%;transform:translateY(-50%);z-index:9999;display:flex;flex-direction:column;align-items:center;gap:10px;padding:12px 8px;border-radius:999px;background:rgba(20,20,20,.28);backdrop-filter:blur(8px);-webkit-backdrop-filter:blur(8px);opacity:.45;transition:opacity .3s}.pnav:hover{opacity:1}.pnav a{display:block;width:9px;height:9px;border-radius:50%;background:rgba(255,255,255,.55);transition:transform .25s,background .25s}.pnav a:hover{transform:scale(1.4)}.pnav a.on{background:#fff;transform:scale(1.35)}.pnav .nx,.pnav .pa{width:auto;height:auto;background:none;color:#fff;font:700 18px/1 system-ui,sans-serif;margin-top:2px;display:grid;place-items:center}.pnav .nx:hover{transform:translateX(2px)}.pnav .pa:hover{transform:scale(1.15)}.pnav .pa svg{width:15px;height:15px}.pfade{position:fixed;inset:0;background:#000;z-index:10000;opacity:0;pointer-events:none;transition:opacity .35s}.pfade.on{opacity:1}@media (max-width:760px){.pnav{right:6px;gap:8px;padding:10px 6px}}';
  document.head.appendChild(st);
  var fd=document.createElement('div'); fd.className='pfade'; document.body.appendChild(fd);
  function vai(u){ fd.classList.add('on'); setTimeout(function(){ location.href=u; },350); }
  var nv=document.createElement('nav'); nv.className='pnav'; nv.setAttribute('aria-label','Outros sites de exemplo');
  S.forEach(function(s,i){ var a=document.createElement('a'); a.href=url(i,painel); a.title=s[1]; a.setAttribute('aria-label',s[1]); if(i===at) a.className='on';
    a.addEventListener('click',function(e){ e.preventDefault(); if(i!==at) vai(url(i,painel)); }); nv.appendChild(a); });
  var nx=document.createElement('a'); nx.className='nx'; nx.href=url((at+1)%S.length,painel); nx.textContent='›'; nx.title='Próximo site'; nx.setAttribute('aria-label','Próximo site');
  nx.addEventListener('click',function(e){ e.preventDefault(); vai(url((at+1)%S.length,painel)); }); nv.appendChild(nx);
  var pa=document.createElement('a'); pa.className='pa'; pa.href=url(at,!painel); pa.title=painel?'Voltar ao site':'Painel do dono'; pa.setAttribute('aria-label',pa.title);
  pa.innerHTML=painel?'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/></svg>':'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><rect x="3" y="3" width="7" height="9" rx="1.5"/><rect x="14" y="3" width="7" height="5" rx="1.5"/><rect x="14" y="12" width="7" height="9" rx="1.5"/><rect x="3" y="16" width="7" height="5" rx="1.5"/></svg>';
  pa.addEventListener('click',function(e){ e.preventDefault(); vai(url(at,!painel)); }); nv.appendChild(pa);
  document.body.appendChild(nv);
  addEventListener('keydown',function(e){ if(/input|select|textarea/i.test(e.target.tagName)||e.ctrlKey||e.metaKey||e.altKey) return;
    if(e.key==='ArrowRight') vai(url((at+1)%S.length,painel));
    else if(e.key==='ArrowLeft') vai(url((at+S.length-1)%S.length,painel));
    else if(e.key==='p'||e.key==='P') vai(url(at,!painel)); });
  addEventListener('pageshow',function(e){ if(e.persisted) fd.classList.remove('on'); });
})();
