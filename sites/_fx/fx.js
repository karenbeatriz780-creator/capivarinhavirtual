/* Efeitos dos sites de exemplo */
(function(){
  var reduz = matchMedia('(prefers-reduced-motion: reduce)').matches;
  // título palavra por palavra
  document.querySelectorAll('.split').forEach(function(el){
    var i=0; (function walk(n){ Array.from(n.childNodes).forEach(function(c){
      if(c.nodeType===3){ var f=document.createDocumentFragment(); c.textContent.split(/(\s+)/).forEach(function(t){
        if(!t) return; if(/^\s+$/.test(t)){ f.appendChild(document.createTextNode(t)); return; }
        var w=document.createElement('span'); w.className='w'; var s=document.createElement('span'); s.textContent=t; s.style.transitionDelay=(i++*0.07)+'s'; w.appendChild(s); f.appendChild(w); });
        c.replaceWith(f);
      } else if(c.nodeType===1) walk(c); }); })(el);
  });
  // aparecer ao rolar (com escalonamento entre irmãos)
  var io=new IntersectionObserver(function(es){ es.forEach(function(e){ if(e.isIntersecting){ e.target.classList.add('in'); io.unobserve(e.target);} }); },{threshold:.14,rootMargin:'0px 0px -6% 0px'});
  // máscara: observa o pai (o recorte deixa o próprio elemento "invisível" para o observador)
  var mio=new IntersectionObserver(function(es){ es.forEach(function(e){ if(e.isIntersecting){ e.target.querySelectorAll(':scope > .mask').forEach(function(m){ m.classList.add('in'); }); mio.unobserve(e.target);} }); },{threshold:.1});
  document.querySelectorAll('.mask').forEach(function(m){ mio.observe(m.parentElement); });
  document.querySelectorAll('[data-r],.split').forEach(function(el){
    var irmaos=el.parentElement?Array.from(el.parentElement.children).filter(function(x){return x.hasAttribute('data-r');}):[];
    var k=irmaos.indexOf(el); if(k>0 && !el.style.transitionDelay) el.style.transitionDelay=Math.min(k*0.09,0.5)+'s';
    io.observe(el);
  });
  // contadores estilo placar: cada dígito roda até o número final
  var cio=new IntersectionObserver(function(es){ es.forEach(function(e){ if(!e.isIntersecting) return; cio.unobserve(e.target);
    var el=e.target, fim=parseFloat(el.dataset.count), dec=(el.dataset.count.split('.')[1]||'').length;
    var txt=(el.dataset.pre||'')+fim.toLocaleString('pt-BR',{minimumFractionDigits:dec,maximumFractionDigits:dec})+(el.dataset.suf||'');
    el.textContent=''; var cols=[], k=0;
    txt.split('').forEach(function(ch){ if(/\d/.test(ch)){ var o=document.createElement('span'); o.className='odo'; var c=document.createElement('span');
        for(var r=0;r<2;r++) for(var d=0;d<10;d++){ var i=document.createElement('i'); i.textContent=d; c.appendChild(i); }
        o.appendChild(c); el.appendChild(o); cols.push([c,+ch,k++]); }
      else el.appendChild(document.createTextNode(ch)); });
    requestAnimationFrame(function(){ requestAnimationFrame(function(){ cols.forEach(function(x){ x[0].style.transitionDelay=(x[2]*0.12)+'s'; x[0].style.transform='translateY(-'+((10+x[1])*5)+'%)'; }); }); });
  }); },{threshold:.5});
  document.querySelectorAll('[data-count]').forEach(function(el){ el.textContent=(el.dataset.pre||'')+'0'+(el.dataset.suf||''); cio.observe(el); });
  // header, barra de progresso e parallax
  var hd=document.querySelector('.hd'), prog=document.querySelector('.prog'), par=Array.from(document.querySelectorAll('[data-par]'));
  function rolar(){ var y=scrollY, h=document.documentElement.scrollHeight-innerHeight;
    if(hd) hd.classList.toggle('scrolled', y>40);
    if(prog) prog.style.transform='scaleX('+(h>0?y/h:0)+')';
    if(!reduz) par.forEach(function(el){ var r=el.getBoundingClientRect(), c=(r.top+r.height/2-innerHeight/2); el.style.transform='translate3d(0,'+(c*-parseFloat(el.dataset.par)).toFixed(1)+'px,0)'; });
  }
  var tk=false; addEventListener('scroll',function(){ if(tk) return; tk=true; requestAnimationFrame(function(){ rolar(); tk=false; }); },{passive:true}); rolar();
  if(reduz || !matchMedia('(hover:hover) and (pointer:fine)').matches) return;
  // botões magnéticos
  document.querySelectorAll('.btn').forEach(function(b){ b.addEventListener('mousemove',function(e){ var r=b.getBoundingClientRect(); b.style.transform='translate('+((e.clientX-r.left-r.width/2)*.18)+'px,'+((e.clientY-r.top-r.height/2)*.3)+'px)'; }); b.addEventListener('mouseleave',function(){ b.style.transform=''; }); });
  // cards com inclinação 3D
  document.querySelectorAll('.tilt').forEach(function(el){ el.addEventListener('mousemove',function(e){ var r=el.getBoundingClientRect(), x=(e.clientX-r.left)/r.width-.5, y=(e.clientY-r.top)/r.height-.5; el.style.transform='perspective(900px) rotateY('+(x*8)+'deg) rotateX('+(-y*8)+'deg) translateY(-6px)'; }); el.addEventListener('mouseleave',function(){ el.style.transform=''; }); });
})();

// navegação de apresentação: bolinhas + seta no canto direito (e seta → do teclado)
(function(){
  var S=[['imobiliaria','Imobiliária'],['advogado','Advocacia'],['odontologia','Odontologia'],['energia-solar','Energia solar'],['pastelaria','Pastelaria']];
  var m=location.pathname.match(/\/sites\/([^\/]+)\//); if(!m) return;
  var at=-1; S.forEach(function(s,i){ if(s[0]===m[1]) at=i; }); if(at<0) return;
  var st=document.createElement('style');
  st.textContent='.pnav{position:fixed;right:14px;top:50%;transform:translateY(-50%);z-index:9999;display:flex;flex-direction:column;align-items:center;gap:10px;padding:12px 8px;border-radius:999px;background:rgba(20,20,20,.28);backdrop-filter:blur(8px);-webkit-backdrop-filter:blur(8px);opacity:.45;transition:opacity .3s}.pnav:hover{opacity:1}.pnav a{display:block;width:9px;height:9px;border-radius:50%;background:rgba(255,255,255,.55);transition:transform .25s,background .25s}.pnav a:hover{transform:scale(1.4)}.pnav a.on{background:#fff;transform:scale(1.35)}.pnav .nx{width:auto;height:auto;background:none;color:#fff;font:700 18px/1 system-ui,sans-serif;margin-top:2px}.pnav .nx:hover{transform:translateX(2px)}.pfade{position:fixed;inset:0;background:#000;z-index:10000;opacity:0;pointer-events:none;transition:opacity .35s}.pfade.on{opacity:1}@media (max-width:760px){.pnav{right:6px;gap:8px;padding:10px 6px}}';
  document.head.appendChild(st);
  var fd=document.createElement('div'); fd.className='pfade'; document.body.appendChild(fd);
  function ir(i){ fd.classList.add('on'); setTimeout(function(){ location.href='../'+S[i][0]+'/'; },350); }
  var nv=document.createElement('nav'); nv.className='pnav'; nv.setAttribute('aria-label','Outros sites de exemplo');
  S.forEach(function(s,i){ var a=document.createElement('a'); a.href='../'+s[0]+'/'; a.title=s[1]; a.setAttribute('aria-label',s[1]); if(i===at) a.className='on';
    a.addEventListener('click',function(e){ e.preventDefault(); if(i!==at) ir(i); }); nv.appendChild(a); });
  var nx=document.createElement('a'); nx.className='nx'; nx.href='#'; nx.textContent='›'; nx.title='Próximo site'; nx.setAttribute('aria-label','Próximo site');
  nx.addEventListener('click',function(e){ e.preventDefault(); ir((at+1)%S.length); }); nv.appendChild(nx);
  document.body.appendChild(nv);
  addEventListener('keydown',function(e){ if(/input|select|textarea/i.test(e.target.tagName)) return;
    if(e.key==='ArrowRight') ir((at+1)%S.length); if(e.key==='ArrowLeft') ir((at+S.length-1)%S.length); });
  addEventListener('pageshow',function(e){ if(e.persisted) fd.classList.remove('on'); });
})();
