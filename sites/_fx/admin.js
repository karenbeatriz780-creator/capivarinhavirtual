// Painel do dono — demonstração com dados simulados. Configuração em window.PAINEL.
(function(){
var C=window.PAINEL, $=function(s,r){return (r||document).querySelector(s)}, $$=function(s,r){return [].slice.call((r||document).querySelectorAll(s))};
document.documentElement.style.setProperty('--acc',C.acc); document.documentElement.style.setProperty('--sb',C.sb); if(C.sbfg) document.documentElement.style.setProperty('--sbfg',C.sbfg);
var brl=function(v,d){return 'R$ '+v.toLocaleString('pt-BR',{minimumFractionDigits:d==null?2:d,maximumFractionDigits:d==null?2:d})};
var int=function(v){return Math.round(v).toLocaleString('pt-BR')};
var esc=function(s){return String(s).replace(/[&<>"]/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]})};
// números aleatórios previsíveis (mesmo resultado a cada visita)
var seed=0; for(var i=0;i<C.slug.length;i++) seed=(seed*31+C.slug.charCodeAt(i))|0;
function rnd(){ seed|=0; seed=seed+0x6D2B79F5|0; var t=Math.imul(seed^seed>>>15,1|seed); t=t+Math.imul(t^t>>>7,61|t)^t; return ((t^t>>>14)>>>0)/4294967296; }
function pick(a){ return a[Math.floor(rnd()*a.length)]; }
var MES=['janeiro','fevereiro','março','abril','maio','junho','julho','agosto','setembro','outubro','novembro','dezembro'];
var SEM=['domingo','segunda','terça','quarta','quinta','sexta','sábado'];
var hoje=new Date(), ano=hoje.getFullYear(), mes=hoje.getMonth(), diaHoje=hoje.getDate();
if(diaHoje<8){ mes--; if(mes<0){mes=11;ano--;} diaHoje=99; }
var nDias=new Date(ano,mes+1,0).getDate(), ate=Math.min(diaHoje,nDias);
var mesNome=MES[mes], Mes=mesNome[0].toUpperCase()+mesNome.slice(1);

// ---------- dados do mês ----------
var dias=[]; for(var d=1; d<=nDias; d++){
  var dow=new Date(ano,mes,d).getDay(), v=0, q=0;
  if(d<=ate){
    if(C.esparso){ if(rnd()<C.esparso){ v=C.baseDia*(0.6+rnd()*1.2); q=1+Math.floor(rnd()*2); } }
    else { v=C.baseDia*C.semana[dow]*(0.8+rnd()*0.4)*(rnd()<.06?1.35:1); q=v<1?0:Math.max(1,Math.round(v/(C.ticket*(0.9+rnd()*0.2)))); }
  }
  dias.push({d:d,dow:dow,v:v,q:q});
}
var fat=dias.reduce(function(s,x){return s+x.v},0), qtd=dias.reduce(function(s,x){return s+x.q},0);
C.meta=Math.ceil(fat/ate*nDias*1.06/1000)*1000;
var g=C.cresc||0.14, fatAnt=fat/(1+g), qtdAnt=Math.round(qtd/(1+g*0.7)), tk=fat/Math.max(qtd,1), tkAnt=fatAnt/Math.max(qtdAnt,1);
// itens mais vendidos
var pesoT=C.itens.reduce(function(s,x){return s+x[2]},0);
var top=C.itens.map(function(x){ var n=Math.round(qtd*(C.itensPorPedido||1)*x[2]/pesoT*(0.9+rnd()*0.2)); return {n:x[0],q:n,v:n*x[1]}; }); var sT=top.reduce(function(s,x){return s+x.v},0)||1; top.forEach(function(x){ x.v=Math.round(x.v/sT*fat*0.97/10)*10; }); top.sort(function(a,b){return b.v-a.v});
// pedidos recentes
var cores=['#F97316','#0EA5E9','#8B5CF6','#10B981','#EF4444','#EAB308','#EC4899','#14B8A6'];
var peds=[], num=C.numIni||1000+Math.floor(rnd()*400)+qtd;
for(var k=0;k<24;k++){
  var dia=Math.max(1,ate-Math.floor(k/(C.esparso?2:6))), it=[], nIt=1+Math.floor(rnd()*(C.maxItens||3)), val=0;
  var usados={}; for(var j=0;j<nIt;j++){ var p=pick(C.itens); if(usados[p[0]]) continue; usados[p[0]]=1; var qq=C.esparso?1:1+Math.floor(rnd()*3); it.push((qq>1?qq+'× ':'')+p[0]); val+=p[1]*qq; }
  var meio=C.status.slice(1,-1), stt=k<3?meio[k%meio.length]:(rnd()<.08?C.status[C.status.length-1]:C.status[0]);
  var hh=C.horaIni+Math.floor(rnd()*(C.horaFim-C.horaIni)), mm=Math.floor(rnd()*60);
  peds.push({id:'#'+(num-k),cli:pick(C.clientes),it:it.join(', '),v:val,dia:dia,h:(hh<10?'0':'')+hh+':'+(mm<10?'0':'')+mm,st:stt,cor:cores[k%cores.length],canal:C.canais?pick(C.canais.map(function(c){return c[0]})):''});
}

var agoraH=new Date().getHours()*60+new Date().getMinutes();
peds.forEach(function(p){ if(p.dia===ate&&diaHoje<99){ var m2=+p.h.slice(0,2)*60+ +p.h.slice(3); if(m2>agoraH){ var lim2=Math.max(C.horaIni*60,agoraH-5)-C.horaIni*60, m3=C.horaIni*60+Math.floor(rnd()*Math.max(lim2,30)); p.h=('0'+Math.floor(m3/60)).slice(-2)+':'+('0'+m3%60).slice(-2); } } });
peds.sort(function(a,b){ return b.dia-a.dia || (b.h>a.h?1:b.h<a.h?-1:0); }); peds.forEach(function(p,k){ p.id='#'+(num-k); });
// ---------- montagem ----------
var I={
 home:'<path d="M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/>',
 list:'<path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01"/>',
 calc:'<rect x="4" y="2" width="16" height="20" rx="2"/><path d="M8 6h8M8 11h.01M12 11h.01M16 11h.01M8 15h.01M12 15h.01M16 15h.01M8 19h8"/>',
 wallet:'<path d="M20 7H5a2 2 0 0 1 0-4h13v4M3 5v14a2 2 0 0 0 2 2h15V7"/><circle cx="16" cy="14" r="1.5"/>',
 up:'<path d="M3 17l6-6 4 4 8-8M14 7h7v7"/>',
 bag:'<path d="M6 2L3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4zM3 6h18M16 10a4 4 0 0 1-8 0"/>',
 tag:'<path d="M20.6 13.4l-7.2 7.2a2 2 0 0 1-2.8 0L2 12V2h10l8.6 8.6a2 2 0 0 1 0 2.8zM7 7h.01"/>',
 star:'<path d="M12 2l3.1 6.3 6.9 1-5 4.9 1.2 6.8L12 17.8 5.8 21l1.2-6.8-5-4.9 6.9-1z"/>',
 user:'<path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/>',
 cal:'<rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/>',
 bell:'<path d="M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9M13.7 21a2 2 0 0 1-3.4 0"/>'
};
function ic(n){ return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">'+I[n]+'</svg>'; }
function delta(a,b,inv){ var p=(a/b-1)*100, up=p>=0; return '<p class="dl'+((up^!!inv)?'':' dn')+'">'+(up?'▲ ':'▼ ')+Math.abs(p).toFixed(1).replace('.',',')+'% <span>vs. '+MES[(mes+11)%12]+'</span></p>'; }
function kpi(lbl,ico,val,fmt,dl,hl,i){ return '<div class="cd k'+(hl?' hl':'')+'" style="animation-delay:'+(i*.07)+'s"><p class="l"><i>'+ic(ico)+'</i>'+lbl+'</p><p class="v num" data-n="'+val+'" data-f="'+fmt+'">'+(fmt==='brl'?'R$ 0':'0')+'</p>'+dl+'</div>'; }
var ini=function(n){ return n.split(' ').map(function(p){return p[0]}).slice(0,2).join('').toUpperCase(); };

document.body.innerHTML=
'<div class="lg" id="lg"><form class="lg-c" id="lgf"><div class="lg-logo"><i>'+esc(C.sigla)+'</i>'+esc(C.nome)+'</div><h1>Painel do dono</h1><p class="s">Seu negócio inteiro em uma tela.</p>'+
'<label class="fl"><span>E-mail</span><input class="in" value="'+esc(C.email)+'" autocomplete="off"></label><label class="fl"><span>Senha</span><input class="in" type="password" value="12345678"></label>'+
'<button class="bt w" type="submit">Entrar</button><p class="demo">Demonstração com dados de exemplo</p></form></div>'+
'<div class="app"><aside class="sb"><div class="lg-logo"><i>'+esc(C.sigla)+'</i>'+esc(C.nome)+'</div>'+
'<button data-v="geral" class="on">'+ic('home')+'Visão geral</button><button data-v="pedidos">'+ic('list')+esc(C.rot.pedidos)+'</button><button data-v="orc">'+ic('calc')+'Orçamentos</button><button data-v="fin">'+ic('wallet')+'Financeiro</button>'+
'<div class="ft"><b>'+esc(C.dono)+'</b>'+esc(C.cargo)+'</div></aside><main class="mn">'+
'<header class="tp"><div><h2 id="tt">Olá, '+esc(C.dono.split(' ')[C.dono.split(' ').length>1&&/^(Dr|Dra)\.?$/.test(C.dono.split(' ')[0])?1:0])+' 👋</h2><p>'+SEM[new Date().getDay()][0].toUpperCase()+SEM[new Date().getDay()].slice(1)+', '+new Date().getDate()+' de '+MES[new Date().getMonth()]+'</p></div><div class="tp-r"><span class="chip hide-m"><span class="dot"></span>Site no ar</span><span class="chip">'+ic('cal').replace('<svg','<svg width="15" height="15"')+Mes+' '+ano+'</span><span class="av">'+ini(C.dono.replace(/^Dra?\.\s*/,''))+'</span></div></header>'+
'<section class="vw on" id="v-geral"></section><section class="vw" id="v-pedidos"></section><section class="vw" id="v-orc"></section><section class="vw" id="v-fin"></section></main></div><div class="tt" id="tt2"></div><div class="toast" id="toast"></div>';

// ---------- visão geral ----------
function geral(){
  var h='<div class="g g4">'+kpi(C.rot.fat,'up',fat,'brl',delta(fat,fatAnt),1,0)+kpi(C.rot.qtd,'bag',qtd,'int',delta(qtd,qtdAnt),0,1)+kpi(C.rot.ticket,'tag',tk,'brl',delta(tk,tkAnt),0,2)+kpi(C.extra[0],C.extra[3]||'star',C.extra[1],C.extra[2],C.extra[4]?'<p class="dl">'+C.extra[4]+'</p>':'',0,3)+'</div>';
  var mx=Math.max.apply(null,dias.map(function(x){return x.v}))||1, topD=dias.slice().sort(function(a,b){return b.v-a.v}).slice(0,3).map(function(x){return x.d});
  var escala=Math.pow(10,Math.floor(Math.log10(mx))), lim=Math.ceil(mx/escala)*escala, linhas='';
  [0.5,1].forEach(function(f){ linhas+='<div class="gl" style="bottom:'+(f*100*(240-24)/240)+'%"><span>'+brl(lim*f,0)+'</span></div>'; });
  var bars=dias.map(function(x){ var cls=x.d>ate?'fut':(x.d===ate&&diaHoje<99?'hj':(topD.indexOf(x.d)>=0&&x.v>0?'top':'')); return '<div class="b '+cls+'" data-d="'+x.d+'"><i data-h="'+(x.v/lim*100)+'"></i></div>'; }).join('');
  var ax=dias.map(function(x){return '<span>'+x.d+'</span>'}).join('');
  var melhor=dias.slice().sort(function(a,b){return b.v-a.v})[0];
  var pct=Math.min(fat/C.meta,1), falta=Math.max(C.meta-fat,0), restam=Math.max(nDias-ate,0);
  h+='<div class="g g21"><div class="cd" style="animation-delay:.25s"><h3>'+esc(C.rot.grafico)+' <small>melhor dia: '+melhor.d+'/'+(mes+1)+' · '+brl(melhor.v,0)+'</small></h3><div class="ch" id="ch">'+linhas+bars+'</div><div class="ax">'+ax+'</div><div class="lgd"><span><i style="background:var(--acc)"></i>3 melhores dias</span>'+(diaHoje<99?'<span><i style="background:var(--acc);box-shadow:0 0 0 2px color-mix(in srgb,var(--acc) 30%,transparent)"></i>Hoje</span>':'')+'<span><i style="background:repeating-linear-gradient(45deg,#E5E7EB 0 3px,#F7F8FA 3px 6px)"></i>Dias que ainda vão chegar</span></div></div>'+
  '<div class="cd" style="animation-delay:.32s"><h3>Meta do mês <small>'+brl(C.meta,0)+'</small></h3><div class="ring"><svg viewBox="0 0 120 120"><circle cx="60" cy="60" r="50" stroke="#F0F1F4"/><circle class="fg" id="rg" cx="60" cy="60" r="50" stroke-dasharray="314.16" stroke-dashoffset="314.16" data-p="'+pct+'"/></svg><div><p><b class="num" data-n="'+Math.round(pct*100)+'" data-f="pct">0%</b><small>da meta</small></p></div></div>'+
  '<div class="mt-r"><span>Faturado</span><b class="num">'+brl(fat,0)+'</b></div><div class="mt-r"><span>Falta</span><b class="num">'+(falta?brl(falta,0):'Meta batida! 🎉')+'</b></div><div class="mt-r"><span>'+(restam?'Por dia, até o fim do mês':'Média por dia')+'</span><b class="num">'+brl(restam?falta/restam:fat/ate,0)+'</b></div></div></div>';
  // terceira linha: mais vendidos + blocos do negócio
  var mxT=top[0].v, tops=top.slice(0,6).map(function(x){return '<div class="hb"><div class="hb-t"><span>'+esc(x.n)+'</span><b class="num">'+brl(x.v,0)+'</b></div><div class="hb-b"><i data-w="'+(x.v/mxT*100)+'"></i></div></div>'}).join('');
  h+='<div class="g g3"><div class="cd" style="animation-delay:.38s"><h3>'+esc(C.rot.top)+' <small>no mês</small></h3>'+tops+'</div>';
  C.blocos.forEach(function(b,i){ h+='<div class="cd" style="animation-delay:'+(.44+i*.06)+'s"><h3>'+esc(b.t)+(b.s?' <small>'+esc(b.s)+'</small>':'')+'</h3>'+bloco(b)+'</div>'; });
  h+='</div>';
  h+='<div class="cd" style="animation-delay:.55s"><h3>'+esc(C.rot.recentes)+' <small><a href="#" data-ir="pedidos" style="color:var(--acc);font-weight:700">Ver todos →</a></small></h3><div class="tw">'+tabela(peds.slice(0,6))+'</div></div>';
  $('#v-geral').innerHTML=h;
}
function bloco(b){
  if(b.tipo==='funil'){ var m=b.d[0][1]; return '<div class="fn">'+b.d.map(function(x){return '<div><i data-w="'+(x[1]/m*100)+'"></i><span>'+esc(x[0])+'</span><b class="num">'+int(x[1])+'</b></div>'}).join('')+'</div>'+(b.rod?'<p style="margin-top:12px;color:var(--mut);font-size:12.5px">'+b.rod+'</p>':''); }
  if(b.tipo==='canais'){ return b.d.map(function(x){return '<div class="hb"><div class="hb-t"><span>'+esc(x[0])+'</span><b>'+x[1]+'%</b></div><div class="hb-b"><i data-w="'+x[1]+'" style="background:'+(x[2]||'var(--acc)')+'"></i></div></div>'}).join(''); }
  if(b.tipo==='horas'){ var m=Math.max.apply(null,b.d.map(function(x){return x[1]})); return '<div class="hr">'+b.d.map(function(x){return '<div class="'+(x[1]===m?'pk':'')+'"><i data-h="'+(x[1]/m*100)+'"></i>'+x[0]+'</div>'}).join('')+'</div><p style="margin-top:12px;color:var(--mut);font-size:12.5px">'+(b.rod||'')+'</p>'; }
  if(b.tipo==='agenda'){ return '<div class="ag">'+b.d.map(function(x){return '<div><time>'+x[0]+'</time><p>'+esc(x[1])+'<small>'+esc(x[2])+'</small></p><span class="st '+x[4]+'">'+esc(x[3])+'</span></div>'}).join('')+'</div>'; }
  if(b.tipo==='lista'){ return '<div class="ag">'+b.d.map(function(x){return '<div style="grid-template-columns:1fr auto"><p>'+esc(x[0])+'<small>'+esc(x[1])+'</small></p><span class="st '+x[3]+'">'+esc(x[2])+'</span></div>'}).join('')+'</div>'; }
  return '';
}
function tabela(lista){
  if(!lista.length) return '<p class="empty">Nada encontrado.</p>';
  return '<table><thead><tr><th>'+esc(C.rot.col[0])+'</th><th>'+esc(C.rot.col[1])+'</th><th>'+esc(C.rot.col[2])+'</th>'+(C.canais?'<th>Canal</th>':'')+'<th>Quando</th><th>Valor</th><th>Status</th></tr></thead><tbody>'+
  lista.map(function(p){ return '<tr><td style="color:var(--mut);font-weight:600">'+p.id+'</td><td><span class="cl"><i style="background:'+p.cor+'">'+ini(p.cli)+'</i>'+esc(p.cli)+'</span></td><td class="e">'+esc(p.it)+'</td>'+(C.canais?'<td>'+esc(p.canal)+'</td>':'')+'<td>'+(p.dia===ate&&diaHoje<99?'Hoje':p.dia+'/'+(mes+1))+', '+p.h+'</td><td class="num" style="font-weight:700">'+brl(p.v)+'</td><td><span class="st '+p.st[1]+'">'+esc(p.st[0])+'</span></td></tr>'; }).join('')+'</tbody></table>';
}

// ---------- pedidos ----------
function pedidos(){
  var sts=['Todos'].concat(C.status.map(function(s){return s[0]}));
  $('#v-pedidos').innerHTML='<div class="g g4">'+
   kpi('Total no mês','bag',qtd,'int','',0,0)+kpi(C.status[0][0],'star',Math.round(qtd*.86),'int','',0,1)+kpi('Em andamento','list',peds.filter(function(p){return p.st!==C.status[0]&&p.st!==C.status[C.status.length-1]}).length,'int','',0,2)+kpi(C.rot.ticket,'tag',tk,'brl','',0,3)+
   '</div><div class="cd"><div class="flt">'+sts.map(function(s,i){return '<button class="'+(i?'':'on')+'" data-s="'+esc(s)+'">'+esc(s)+'</button>'}).join('')+'<input class="in" id="bus" placeholder="Buscar cliente ou item"></div><div class="tw" id="tb">'+tabela(peds)+'</div></div>';
  var filtro='Todos';
  function ap(){ var q=($('#bus').value||'').toLowerCase(); $('#tb').innerHTML=tabela(peds.filter(function(p){ return (filtro==='Todos'||p.st[0]===filtro)&&(p.cli+' '+p.it+' '+p.id).toLowerCase().indexOf(q)>=0; })); }
  $$('.flt button',$('#v-pedidos')).forEach(function(b){ b.onclick=function(){ $$('.flt button',$('#v-pedidos')).forEach(function(x){x.classList.remove('on')}); b.classList.add('on'); filtro=b.dataset.s; ap(); }; });
  $('#bus').oninput=ap;
}

// ---------- orçamento ----------
var qts={}, desc=0;
function orc(){
  var cat=C.catalogo.map(function(x,i){ return '<div class="it"><p>'+esc(x[0])+'<small>'+brl(x[1])+(x[2]?' · '+esc(x[2]):'')+'</small></p><div class="qt"><button data-i="'+i+'" data-d="-1" aria-label="Menos">−</button><span id="q'+i+'">0</span><button data-i="'+i+'" data-d="1" aria-label="Mais">+</button></div><p class="sub num" id="s'+i+'">—</p></div>'; }).join('');
  var hist=C.orcamentos.map(function(o){return '<div style="grid-template-columns:1fr auto"><p>'+esc(o[0])+'<small>'+esc(o[1])+' · '+brl(o[2])+'</small></p><span class="st '+o[4]+'">'+esc(o[3])+'</span></div>'}).join('');
  $('#v-orc').innerHTML='<div class="g g12"><div class="cd"><h3>'+esc(C.rot.orcTit)+' <small>monte e envie em segundos</small></h3>'+
  '<div class="g" style="grid-template-columns:1fr 1fr;gap:12px;margin-bottom:6px"><label class="fl" style="margin:0"><span>Cliente</span><input class="in" id="ocli" placeholder="Nome do cliente" value="'+esc(C.orcCliente)+'"></label><label class="fl" style="margin:0"><span>WhatsApp</span><input class="in" id="otel" placeholder="(94) 9 0000-0000" inputmode="tel"></label></div>'+cat+
  '<div class="tot"><div><span>Subtotal</span><b class="num" id="osub">R$ 0,00</b></div><div style="align-items:center"><span>Desconto</span><span class="qt"><button id="dm" aria-label="Menos desconto">−</button><span id="dv">0%</span><button id="dp" aria-label="Mais desconto">+</button></span></div><div class="big"><span>Total</span><span class="num" id="otot">R$ 0,00</span></div></div>'+
  '<div style="display:flex;gap:10px;margin-top:14px;flex-wrap:wrap"><button class="bt" id="ogerar" style="flex:1">Gerar orçamento</button><button class="bt gh" id="olimpar">Limpar</button></div></div>'+
  '<div style="display:grid;gap:18px;align-content:start"><div class="cd" id="oprev"><h3>Mensagem pro cliente</h3><p class="empty">Escolha os itens e clique em <b>Gerar orçamento</b>.<br>A mensagem aparece aqui, pronta pro WhatsApp.</p></div><div class="cd"><h3>Últimos orçamentos <small>'+C.orcamentos.length+' no mês</small></h3><div class="ag">'+hist+'</div></div></div></div>';
  C.catalogo.forEach(function(x,i){ qts[i]=0; });
  (C.orcPadrao||[]).forEach(function(p){ qts[p[0]]=p[1]; });
  $$('#v-orc .it .qt button').forEach(function(b){ b.onclick=function(){ var i=+b.dataset.i; qts[i]=Math.max(0,qts[i]+(+b.dataset.d)*(C.catalogo[i][3]||1)); calc(); }; });
  $('#dm').onclick=function(){ desc=Math.max(0,desc-5); calc(); }; $('#dp').onclick=function(){ desc=Math.min(30,desc+5); calc(); };
  $('#olimpar').onclick=function(){ for(var k in qts) qts[k]=0; desc=0; calc(); $('#oprev').innerHTML='<h3>Mensagem pro cliente</h3><p class="empty">Escolha os itens e clique em <b>Gerar orçamento</b>.</p>'; };
  $('#ogerar').onclick=gerar; calc();
}
function soma(){ var s=0; C.catalogo.forEach(function(x,i){ s+=x[1]*qts[i]; }); return s; }
function calc(){ C.catalogo.forEach(function(x,i){ $('#q'+i).textContent=qts[i]; $('#s'+i).textContent=qts[i]?brl(x[1]*qts[i]):'—'; }); var s=soma(); $('#osub').textContent=brl(s); $('#dv').textContent=desc+'%'; $('#otot').textContent=brl(s*(1-desc/100)); }
function gerar(){
  var s=soma(); if(!s){ toast('Escolha pelo menos um item'); return; }
  var cli=($('#ocli').value||'cliente').trim(), linhas=[];
  C.catalogo.forEach(function(x,i){ if(qts[i]) linhas.push('• '+qts[i]+'× '+x[0]+' — '+brl(x[1]*qts[i])); });
  var t='Olá, '+cli.split(' ')[0]+'! Aqui é '+C.assina+'. Segue o seu orçamento:\n\n'+linhas.join('\n')+'\n\n'+(desc?'Subtotal: '+brl(s)+'\nDesconto: '+desc+'%\n':'')+'*Total: '+brl(s*(1-desc/100))+'*\n\n'+C.orcRodape;
  var tel=($('#otel').value||'').replace(/\D/g,''); if(tel&&tel.length<=11) tel='55'+tel;
  $('#oprev').innerHTML='<h3>Mensagem pro cliente <small>pronta</small></h3><div class="msg">'+esc(t).replace(/\*(.+?)\*/g,'<b>$1</b>')+'</div><div style="display:flex;gap:10px;flex-wrap:wrap"><a class="bt zap" target="_blank" rel="noopener" href="https://wa.me/'+tel+'?text='+encodeURIComponent(t)+'" style="flex:1">Enviar no WhatsApp</a><button class="bt gh" id="ocop">Copiar</button></div>';
  $('#ocop').onclick=function(){ (navigator.clipboard?navigator.clipboard.writeText(t):Promise.reject()).then(function(){toast('Orçamento copiado')},function(){toast('Selecione e copie o texto')}); };
  toast('Orçamento gerado ✓');
}
function toast(m){ var t=$('#toast'); t.textContent=m; t.classList.add('on'); clearTimeout(t._t); t._t=setTimeout(function(){t.classList.remove('on')},2200); }

// ---------- financeiro ----------
function fin(){
  var cores2=['var(--acc)','#0EA5E9','#8B5CF6','#10B981','#F59E0B','#EC4899','#64748B'];
  var desp=C.despesas.map(function(x){return [x[0],fat*x[1]]}), tD=desp.reduce(function(s,x){return s+x[1]},0), luc=fat-tD;
  var ac=0, grad=desp.map(function(x,i){ var a=ac; ac+=x[1]/tD*360; return cores2[i%cores2.length]+' '+a+'deg '+ac+'deg'; }).join(',');
  var lanc=[], dd=ate;
  for(var k=0;k<10;k++){ var ent=k%3!==1; if(ent){ var p=peds[k]; lanc.push([p.dia,C.rot.entrada+' '+p.id,p.cli,p.v,1]); } else { var x=pick(desp); lanc.push([Math.max(1,dd-k),x[0],C.fornecedor,x[1]/(2+Math.floor(rnd()*3)),0]); } }
  lanc.sort(function(a,b){return b[0]-a[0]});
  $('#v-fin').innerHTML='<div class="g g4">'+kpi('Entrou','up',fat,'brl',delta(fat,fatAnt),1,0)+kpi('Saiu','wallet',tD,'brl',delta(tD,tD/(1+g*0.6),1),0,1)+kpi('Lucro','star',luc,'brl',delta(luc,fatAnt-tD/(1+g*0.6)),0,2)+kpi('Margem de lucro','tag',luc/fat*100,'pct1','<p class="dl"><span>de cada R$ 100 que entram</span></p>',0,3)+'</div>'+
  '<div class="g g12"><div class="cd"><h3>Para onde foi o dinheiro <small>despesas do mês</small></h3><div class="dn"><div class="pie" id="pie" style="background:conic-gradient('+grad+')"></div><ul>'+desp.map(function(x,i){return '<li><span><i style="background:'+cores2[i%cores2.length]+'"></i>'+esc(x[0])+'</span><b class="num">'+brl(x[1],0)+'</b></li>'}).join('')+'</ul></div></div>'+
  '<div class="cd"><h3>Últimos lançamentos</h3><div class="tw"><table style="min-width:420px"><thead><tr><th>Data</th><th>Descrição</th><th style="text-align:right">Valor</th></tr></thead><tbody>'+
  lanc.map(function(l){return '<tr><td>'+l[0]+'/'+(mes+1)+'</td><td><b style="font-weight:600">'+esc(l[1])+'</b><br><span style="color:var(--mut);font-size:12px">'+esc(l[2])+'</span></td><td class="num" style="text-align:right;font-weight:700;color:'+(l[4]?'var(--ok)':'var(--bad)')+'">'+(l[4]?'+ ':'− ')+brl(l[3])+'</td></tr>'}).join('')+'</tbody></table></div></div></div>';
}

// ---------- animações ----------
function anima(raiz){
  $$('[data-n]',raiz).forEach(function(el){ var fim=+el.dataset.n, f=el.dataset.f, t0=performance.now(), dur=1400;
    (function st(t){ var p=Math.min((t-t0)/dur,1), e=1-Math.pow(1-p,4), v=fim*e;
      el.textContent=f==='brl'?brl(v,fim>=1000?0:2):f==='pct'?Math.round(v)+'%':f==='pct1'?v.toFixed(1).replace('.',',')+'%':f==='txt'?el.dataset.n:int(v);
      if(p<1) requestAnimationFrame(st); })(t0); });
  requestAnimationFrame(function(){ requestAnimationFrame(function(){
    $$('[data-h]',raiz).forEach(function(el,i){ el.style.transitionDelay=(i*0.018)+'s'; el.style.height=Math.max(+el.dataset.h,1.5)+'%'; });
    $$('[data-w]',raiz).forEach(function(el,i){ el.style.transitionDelay=(i*0.05)+'s'; el.style.width=el.dataset.w+'%'; });
    var rg=$('#rg',raiz); if(rg) rg.style.strokeDashoffset=314.16*(1-rg.dataset.p);
    var pie=$('#pie',raiz); if(pie) pie.classList.add('on');
  }); });
}
function tooltip(){
  var tt=$('#tt2');
  $$('#ch .b').forEach(function(b){ var x=dias[b.dataset.d-1];
    b.onmouseenter=function(){ var r=b.getBoundingClientRect(); tt.innerHTML=x.d>ate?'<b>'+x.d+'/'+(mes+1)+'</b><br>ainda vai chegar':'<b>'+brl(x.v,0)+'</b><br>'+SEM[x.dow]+', '+x.d+'/'+(mes+1)+'<br>'+x.q+' '+C.rot.un; tt.style.left=(r.left+r.width/2)+'px'; tt.style.top=(r.top+r.height-(b.firstChild.offsetHeight)-6)+'px'; tt.style.opacity=1; };
    b.onmouseleave=function(){ tt.style.opacity=0; }; });
}
var feito={};
function abre(v){
  $$('.sb button').forEach(function(b){ b.classList.toggle('on',b.dataset.v===v); });
  $$('.vw').forEach(function(s){ s.classList.toggle('on',s.id==='v-'+v); });
  ({geral:geral,pedidos:pedidos,orc:orc,fin:fin})[v](); anima($('#v-'+v)); if(v==='geral') tooltip();
  $$('[data-ir]').forEach(function(a){ a.onclick=function(e){ e.preventDefault(); abre(a.dataset.ir); }; });
  scrollTo(0,0);
}
$$('.sb button').forEach(function(b){ b.onclick=function(){ abre(b.dataset.v); }; });
var jaEntrou=false; try{ jaEntrou=sessionStorage.getItem('painel_ok')==='1'; }catch(e){}
if(jaEntrou){ $('#lg').style.display='none'; abre('geral'); }
$('#lgf').onsubmit=function(e){ e.preventDefault(); try{ sessionStorage.setItem('painel_ok','1'); }catch(e2){} var b=$('#lgf .bt'); b.textContent='Entrando…'; setTimeout(function(){ $('#lg').classList.add('out'); abre('geral'); },550); };
// nav de apresentação
var s=document.createElement('script'); s.src=(document.currentScript&&document.currentScript.src||'').replace(/admin\.js.*$/,'nav.js'); document.body.appendChild(s);
})();
