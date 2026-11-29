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
  // contadores
  var cio=new IntersectionObserver(function(es){ es.forEach(function(e){ if(!e.isIntersecting) return; cio.unobserve(e.target);
    var el=e.target, fim=parseFloat(el.dataset.count), dec=(el.dataset.count.split('.')[1]||'').length, t0=null;
    function f(t){ if(!t0) t0=t; var p=Math.min((t-t0)/1800,1), v=fim*(1-Math.pow(1-p,4)); el.textContent=(el.dataset.pre||'')+v.toLocaleString('pt-BR',{minimumFractionDigits:dec,maximumFractionDigits:dec})+(el.dataset.suf||''); if(p<1) requestAnimationFrame(f); }
    requestAnimationFrame(f); }); },{threshold:.5});
  document.querySelectorAll('[data-count]').forEach(function(el){ cio.observe(el); });
  // header, barra de progresso e parallax
  var hd=document.querySelector('.hd'), prog=document.querySelector('.prog'), par=Array.from(document.querySelectorAll('[data-par]'));
  function rolar(){ var y=scrollY, h=document.documentElement.scrollHeight-innerHeight;
    if(hd) hd.classList.toggle('scrolled', y>40);
    if(prog) prog.style.transform='scaleX('+(h>0?y/h:0)+')';
    if(!reduz) par.forEach(function(el){ var r=el.getBoundingClientRect(), c=(r.top+r.height/2-innerHeight/2); el.style.transform='translate3d(0,'+(c*-parseFloat(el.dataset.par)).toFixed(1)+'px,0)'; });
  }
  addEventListener('scroll',function(){ requestAnimationFrame(rolar); },{passive:true}); rolar();
  if(reduz || !matchMedia('(hover:hover) and (pointer:fine)').matches) return;
  // cursor
  var c1=document.createElement('div'), c2=document.createElement('div'); c1.className='cur'; c2.className='cur2'; c1.style.opacity=c2.style.opacity='0'; document.body.append(c1,c2);
  var mx=0,my=0,rx=0,ry=0; addEventListener('mousemove',function(e){ c1.style.opacity=c2.style.opacity='1'; mx=e.clientX; my=e.clientY; c1.style.transform='translate('+mx+'px,'+my+'px) translate(-50%,-50%)'; });
  (function loop(){ rx+=(mx-rx)*.16; ry+=(my-ry)*.16; c2.style.transform='translate('+rx+'px,'+ry+'px) translate(-50%,-50%)'; requestAnimationFrame(loop); })();
  document.querySelectorAll('a,button,.card,.tilt').forEach(function(el){ el.addEventListener('mouseenter',function(){c2.classList.add('big');}); el.addEventListener('mouseleave',function(){c2.classList.remove('big');}); });
  // botões magnéticos
  document.querySelectorAll('.btn').forEach(function(b){ b.addEventListener('mousemove',function(e){ var r=b.getBoundingClientRect(); b.style.transform='translate('+((e.clientX-r.left-r.width/2)*.18)+'px,'+((e.clientY-r.top-r.height/2)*.3)+'px)'; }); b.addEventListener('mouseleave',function(){ b.style.transform=''; }); });
  // cards com inclinação 3D
  document.querySelectorAll('.tilt').forEach(function(el){ el.addEventListener('mousemove',function(e){ var r=el.getBoundingClientRect(), x=(e.clientX-r.left)/r.width-.5, y=(e.clientY-r.top)/r.height-.5; el.style.transform='perspective(900px) rotateY('+(x*8)+'deg) rotateX('+(-y*8)+'deg) translateY(-6px)'; }); el.addEventListener('mouseleave',function(){ el.style.transform=''; }); });
})();
