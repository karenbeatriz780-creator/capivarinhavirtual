// Vídeo controlado pela rolagem: quadros em f/001.webp… desenhados num canvas.
(function(){
  var sec=document.getElementById('sv'); if(!sec) return; var cv=document.getElementById('svc'), cx=cv.getContext('2d'), b1=document.getElementById('svb1'), b2=document.getElementById('svb2'), hint=document.getElementById('svh'), selo=sec.querySelector('.selo');
  var N=+sec.dataset.n||95, fy=sec.dataset.fy?+sec.dataset.fy:0.45, fr=new Array(N), alvo=0, atual=0, desenhado=-1;
  function src(i){ return (sec.dataset.dir||'f/')+('00'+(i+1)).slice(-3)+'.webp'; }
  function carrega(i){ var im=new Image(); im.decoding='async'; im.onload=function(){ fr[i]=im; desenhado=-1; }; im.src=src(i); }
  carrega(0); var ordem=[]; for(var st=16; st>=1; st=st>>1) for(var i=0;i<N;i+=st) if(ordem.indexOf(i)<0) ordem.push(i);
  var fila=0; (function prox(){ var lote=ordem.slice(fila,fila+6); fila+=6; lote.forEach(carrega); if(fila<ordem.length) setTimeout(prox,120); })();
  function tam(){ var r=cv.getBoundingClientRect(), d=Math.min(devicePixelRatio||1,2); cv.width=Math.round(r.width*d); cv.height=Math.round(r.height*d); desenhado=-1; }
  function perto(i){ for(var k=0;k<N;k++){ if(fr[i-k]) return fr[i-k]; if(fr[i+k]) return fr[i+k]; } return null; }
  function desenha(i){ var im=fr[i]||perto(i); if(!im) return; var W=cv.width,H=cv.height,s=Math.max(W/im.width,H/im.height),w=im.width*s,h=im.height*s; cx.drawImage(im,(W-w)/2,(H-h)*fy,w,h); cv.style.opacity=1; }
  function suave(a,b,x){ x=Math.min(Math.max((x-a)/(b-a),0),1); return x*x*(3-2*x); }
  function prog(){ var r=sec.getBoundingClientRect(), pin=sec.querySelector('.sv-pin'), pr=pin?pin.getBoundingClientRect().height:innerHeight, tot=r.height-pr; return tot>0?Math.min(Math.max(-r.top/tot,0),1):0; }
  function loop(){
    var p=prog(); alvo=p*(N-1); atual+=(alvo-atual)*0.3; if(Math.abs(alvo-atual)<0.05) atual=alvo;
    var i=Math.round(atual); if(i!==desenhado){ desenha(i); if(fr[i]) desenhado=i; }
    var o1=1-suave(.1,.32,p), o2=suave(.4,.62,p); if(selo) selo.style.opacity=o1;
    b1.style.opacity=o1; b1.style.transform='translateY('+(-40*(1-o1))+'px)'; b1.style.pointerEvents=o1<.2?'none':'';
    b2.style.opacity=o2; b2.style.transform='translateY('+(30*(1-o2))+'px)'; b2.style.pointerEvents=o2<.5?'none':''; b2.setAttribute('aria-hidden',o2<.5);
    if(hint) hint.style.opacity=1-suave(0,.06,p);
    requestAnimationFrame(loop);
  }
  addEventListener('resize',tam); tam(); requestAnimationFrame(loop);
})();
