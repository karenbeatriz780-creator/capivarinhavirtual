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
  // botões e cartões ficam parados (sem seguir o mouse)
})();

(function(){ var s=document.createElement('script'); s.src=(document.currentScript&&document.currentScript.src||'../_fx/fx.js').replace(/fx\.js.*$/,'nav.js'); document.body.appendChild(s); })();
// celular: pontinhos embaixo das listas que passam pro lado
(function(){
  if(innerWidth>820) return;
  document.querySelectorAll('.grid').forEach(function(g){
    if(g.closest('[data-dz]')) return; var n=g.children.length; if(n<3) return;
    var pg=Math.ceil(n/2), d=document.createElement('div'); d.className='gdots';
    for(var i=0;i<pg;i++){ var b=document.createElement('i'); if(!i) b.className='on'; d.appendChild(b); }
    g.parentNode.insertBefore(d,g.nextSibling);
    g.addEventListener('scroll',function(){ var k=Math.round(g.scrollLeft/(g.clientWidth+12)); [].forEach.call(d.children,function(x,i){x.className=i===k?'on':''}); },{passive:true});
  });
})();
// sites de exemplo: os botões de WhatsApp chamam a capivarinha.sites (quem gostou do exemplo já pede o seu)
(function(){
  var m=location.pathname.match(/\/sites\/([^\/]+)\/(?!painel)/); if(!m) return;
  var N={pastelaria:'Pastelaria',imobiliaria:'Imobiliária',odontologia:'Clínica odontológica',advogado:'Advocacia','energia-solar':'Energia solar'}[m[1]]; if(!N) return;
  var url='https://wa.me/5591988039960?text='+encodeURIComponent('Olá! Vi o site de exemplo da '+N+' e quero um site assim pro meu negócio 🚀');
  document.querySelectorAll('a[href="#contato"]').forEach(function(a){ if(a.closest('.nav')) return; a.href=url; a.target='_blank'; a.rel='noopener'; });
  document.querySelectorAll('form').forEach(function(f){ f.addEventListener('submit',function(){ window.open(url,'_blank'); }); });
})();
