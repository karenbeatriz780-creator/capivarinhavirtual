// Reservas do site da Gusthavo Tour (excursões) com escolha de poltrona — agora com mais de uma van na mesma viagem.
//  Cada reserva tem dados.van ('1' = van de 15 lugares, '2' e '3' = vans de 20 lugares). Sem van = van 1 (reservas antigas).
//  GET  ?assentos=1&van=2                     → poltronas já ocupadas daquela van (pública: só os números)
//  GET  ?vans=1                               → resumo das vans (livres por van)
//  GET  ?protocolo=GT1001&tel=1234            → o cliente acompanha a própria reserva (status)
//  POST {tipo, veiculo, dados:{..., van:'2', assentos:'3,4'}} → salva o pedido (só ocupa quando o Gusthavo confirma)
//  GET  ?admin=1&mapa=1&van=2 (x-admin-key)   → mapa das poltronas da van
//  POST {acao:'assentos', van, bloq:[3,4]} (x-admin-key) → poltronas marcadas como ocupadas à mão
//  POST {acao:'criar', dados:{van,...}} (x-admin-key)   → reserva feita no painel (confirmada)
//  GET  ?admin=1  (x-admin-key)               → lista de pedidos
//  POST {acao:'status', id, status} (x-admin-key)
//  POST {acao:'mover', van, de, para} (x-admin-key) → troca/move poltrona (reserva ↔ reserva, reserva ↔ organização, ou para uma livre)
//  POST {acao:'assentos', van, bloq, fixos} → também dá para liberar/mudar as poltronas fixas da organização
import { getStore } from '@netlify/blobs';
import { brcode } from './_pixmanual.mjs';
import { cobGT, cobANT, conferirGT, avisoGT, avisoGTbg } from './_gtpix.mjs';
const PIX_GT = { chave: 'e3a554e8-5274-4e3b-9f08-48772164cac2', nome: 'GUSTHAVO TOUR', cidade: 'PARAUAPEBAS' }; // chave Pix da conta Nubank CNPJ (passada pelo Gusthavo em 08/12)
const json = (o, s) => new Response(JSON.stringify(o), { status: s || 200, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } });
const TIPOS = ['res'];
const VANS = { '1': { total: 15, fixos: [1, 2], nome: 'Van 1 · 15 lugares', data: '18/12' }, '2': { total: 20, fixos: [1, 2], nome: 'Van 2 · 20 lugares', inicio: [13], data: '18/12' }, '3': { total: 20, fixos: [], nome: 'Van 3 · 20 lugares', data: '18/12' }, '4': { total: 18, fixos: [], nome: 'Van 4 VIP · 18 lugares', vip: 339, data: '18/12' },
  // 2ª saída: 26/12 → 27/12 (confirmada em 12/12)
  '5': { total: 20, fixos: [1, 2], nome: 'Van 1 · 20 lugares · 26/12', data: '26/12' } /* 24/12: era de 15, virou de 20 com a mesma numeração */, '6': { total: 20, fixos: [], nome: 'Van 2 · 20 lugares · 26/12', data: '26/12' }, '7': { total: 20, fixos: [], nome: 'Van 3 · 20 lugares · 26/12', data: '26/12' },
  // Carolina · Poço Azul 08/01 (sexta 19h → sábado no complexo): 4 vans de 20; organização nas poltronas 1 e 2 da Van 1
  '12': { total: 20, fixos: [1, 2], nome: 'Van 1 · 20 lugares · 08/01', data: '08/01' }, '13': { total: 20, fixos: [], nome: 'Van 2 · 20 lugares · 08/01', data: '08/01' }, '14': { total: 20, fixos: [], nome: 'Van 3 · 20 lugares · 08/01', data: '08/01' }, '15': { total: 20, fixos: [], nome: 'Van Canaã · 20 lugares · 08/01', data: '08/01' }, '16': { total: 18, fixos: [], nome: 'Van Executiva · 18 lugares · 08/01', vip: 349, vipCanaa: 399, data: '08/01' },
  '23': { total: 36, fixos: [], nome: 'Micro-ônibus · 36 lugares · 08/01', data: '08/01' } /* 31/12: micro de 36 (2+2) p/ Parauapebas, Marabá, Curionópolis e Eldorado — começa vazio */,
  // 30/12 Carnaval 2027: Poço Azul bate e volta 05/02 (sex→sáb) e 07/02 (dom→seg) · Lagoa do Japonês 06/02 (sáb → volta seg à noite)
  '17': { total: 20, fixos: [1, 2], nome: 'Van 1 · 20 lugares · 05/02', data: '05/02' }, '18': { total: 20, fixos: [], nome: 'Van 2 · 20 lugares · 05/02', data: '05/02' },
  '19': { total: 20, fixos: [1, 2], nome: 'Van 1 · 20 lugares · 07/02', data: '07/02' }, '20': { total: 20, fixos: [], nome: 'Van 2 · 20 lugares · 07/02', data: '07/02' },
  '21': { total: 20, fixos: [1, 2], nome: 'Lagoa · Van 1 · 20 lugares · 06/02', data: '06/02' }, '22': { total: 20, fixos: [], nome: 'Lagoa · Van 2 · 20 lugares · 06/02', data: '06/02' },
  // Lagoa do Japonês · Semana Santa: 25/03 → 28/03 (4 vans de 20; organização: 1 e 2 da Van 1 e 1 da Van 2)
  '8': { total: 20, fixos: [1, 2], nome: 'Lagoa · Van 1 · 20 lugares · 25/03', data: '25/03' }, '9': { total: 20, fixos: [1], nome: 'Lagoa · Van 2 · 20 lugares · 25/03', data: '25/03' }, '10': { total: 20, fixos: [], nome: 'Lagoa · Van 3 · 20 lugares · 25/03', data: '25/03' }, '11': { total: 20, fixos: [], nome: 'Lagoa · Van 4 · 20 lugares · 25/03', data: '25/03' } }; // 23/12: a VIP de 18 não vai mais; no lugar dela vai uma van convencional de 20 (mesmo layout da van 2)
const vanDe = (v) => (VANS[String(v || '1')] ? String(v || '1') : '1');
const limpa = (v, n) => String(v == null ? '' : v).replace(/[<>]/g, '').trim().slice(0, n || 200);
const nums = (s, van) => String(s || '').split(/[^0-9]+/).map(Number).filter((n) => n >= 1 && n <= VANS[van].total);
const OK = ['confirmado', 'concluido'];
const bloqDe = (db, van) => {
  db.bloqs = db.bloqs || {};
  if (van === '1' && db.bloqs['1'] === undefined && db.bloq) db.bloqs['1'] = db.bloq; // dado antigo
  if (db.bloqs[van] === undefined) db.bloqs[van] = (VANS[van].inicio || []).slice();
  return db.bloqs[van];
};
const fixosDe = (db, van) => (db.fixos && Array.isArray(db.fixos[van]) ? db.fixos[van] : VANS[van].fixos);
// nome de quem senta em cada poltrona da reserva: titular na 1ª, acompanhantes nas outras (ou o que o Gusthavo escreveu no painel em dados.pnomes "4=Ana;5=João")
const pn = (p, van) => {
  const d = p.dados || {}, s = nums(d.assentos, van).sort((a, c) => a - c), m = {};
  String(d.pnomes || '').split(';').forEach((x) => { const k = x.indexOf('='); if (k > 0) { const n = Number(x.slice(0, k)), v = x.slice(k + 1).trim(); if (s.includes(n) && v) m[n] = v; } });
  const tit = String(d.nome || '').trim().split(/\s+/)[0] || 'Reservada';
  const ac = String(d.acomp || '').split(/\s*[,;+\/]\s*|\s+e\s+/i).map((x) => x.trim().split(/\s+/)[0]).filter(Boolean);
  const usados = new Set(Object.values(m).map((v) => v.toLowerCase()));
  const fila = [tit].concat(ac).filter((x) => !usados.has(x.toLowerCase()));
  s.forEach((n) => { if (!m[n]) m[n] = fila.shift() || 'Acomp. de ' + tit; });
  return m;
};
const pnStr = (m) => Object.keys(m).map((k) => k + '=' + String(m[k]).replace(/[;=<>]/g, ' ').trim().slice(0, 30)).join(';');
const numBR = (v) => { const x = String(v == null ? '' : v).replace(/[^0-9.,]/g, ''); if (x.indexOf(',') < 0 && /\.\d{1,2}$/.test(x)) return Number(x) || 0; return Number(x.replace(/\./g, '').replace(',', '.')) || 0; }; // 137.50 e 137,50 = cento e trinta e sete e cinquenta
const brl = (v) => 'R$ ' + Number(v || 0).toLocaleString('pt-BR', { minimumFractionDigits: Number(v) % 1 ? 2 : 0, maximumFractionDigits: 2 });
const daVan = (p, van) => vanDe(p.dados && p.dados.van) === van;
const mapaDe = (db, van) => { // dono de cada poltrona = o mesmo que aparece no painel; dup = poltrona em 2+ reservas confirmadas
  const conf = {}, pend = {}, nomes = {}, cont = {};
  db.lista.forEach((p) => { if (!daVan(p, van)) return; const m = OK.includes(p.status) ? pn(p, van) : null; nums(p.dados && p.dados.assentos, van).forEach((n) => {
    if (m) { conf[n] = p.id; nomes[n] = m[n]; (cont[n] = cont[n] || []).push(p.id); }
    else if (p.status === 'novo') (pend[n] = pend[n] || []).push(p.id);
  }); });
  const dup = Object.keys(cont).filter((n) => cont[n].length > 1).map((n) => ({ n: Number(n), ids: cont[n] }));
  return { conf, pend, nomes, dup };
};
const cupomOk = (c) => { const m = String(c || '').toUpperCase().replace(/\s+/g, '').match(/^GUST(?:H)?AVO([1-9]\d?|100)$/); return m ? 'GUSTHAVO' + m[1] : ''; }; // 29/12: GUSTHAVO1 … GUSTHAVO100, cada um vale uma vez
const cupomUsado = (db, c, menos, tel) => { const t = String(tel || '').replace(/\D/g, '').slice(-8); return db.lista.some((p) => p.id !== menos && (OK.includes(p.status) || (segura(p) && !(t.length === 8 && String((p.dados || {}).tel || '').replace(/\D/g, '').slice(-8) === t))) && String((p.dados || {}).cupom || '') === c); }; // 31/12: pedido que gerou Pix e não pagou (vencido) não queima o cupom
// 02/01 (Gusthavo): vans excluídas (o painel exclui só se estiver vazia) e limite de vagas saindo de Canaã (vai de van até Parauapebas e faz o traslado)
// 02/01 (Gusthavo): veículos extras criados no painel ("➕ adicionar micro/van" = duplica o modelo, vazio)
const vx = (db) => { ((db && db.vansExtra) || []).forEach((e) => { if (!VANS[e.id] && VANS[e.base]) VANS[e.id] = { total: VANS[e.base].total, fixos: [], nome: e.nome, data: e.data, base: e.base }; }); return db; };
const vOff = (db) => new Set(['14'].concat((db && db.vansOff) || []));
const CANAA_MAX = { '08/01': 18 };
const ehCanaa = (d) => /^cana/i.test(String((d && (d.cidade || d.emb)) || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim());
const canaaUsadas = (db, dt) => db.lista.reduce((a, p) => { const d = p.dados || {}, v = vanDe(d.van); if (!VANS[v] || VANS[v].data !== dt || !ehCanaa(d) || !(OK.includes(p.status) || segura(p))) return a; return a + (nums(d.assentos, v).length || Number(d.pessoas) || 1); }, 0);
const canaaInfo = (db) => { const o = {}; Object.keys(CANAA_MAX).forEach((dt) => { const u = canaaUsadas(db, dt); o[dt] = { max: CANAA_MAX[dt], usadas: u, restam: Math.max(0, CANAA_MAX[dt] - u) }; }); return o; };
const segura = (p) => p.status === 'novo' && (Date.now() - new Date(p.em).getTime() < 2 * 3600000 || (p.dados && (p.dados.jaPagou || (p.dados.pagosEfi || []).length))); // 29/12: pedido do site segura a poltrona por 2 h
const ocupados = (db, van, semBloq, comNovos) => {
  const o = new Set(fixosDe(db, van).concat(semBloq ? [] : bloqDe(db, van)));
  db.lista.forEach((p) => { if ((OK.includes(p.status) || (comNovos && segura(p))) && daVan(p, van)) nums(p.dados && p.dados.assentos, van).forEach((n) => o.add(n)); });
  return [...o].sort((a, b) => a - b);
};
// 30/12 (Gusthavo): Van Executiva sem sessão de fotos no preço. Ganha a sessão (bônus): quem já tinha comprado a Executiva até agora e quem sai de Canaã.
const EXEC_CORTE = Date.UTC(2026, 11, 30, 20, 0);
export function fotoBonus(p) { const d = (p && p.dados) || {}; if (d.bonusFoto) return true; if (vanDe(d.van) !== '16') return false; return new Date(p.em).getTime() < EXEC_CORTE || /^cana/i.test(String(d.cidade || d.emb || '')); }
// 30/12 (Gusthavo): lotação por viagem — pessoas reservadas, restantes, % e por cidade de embarque
export function lotacaoGT(db) { vx(db);
  const por = {};
  Object.keys(VANS).forEach((v) => {
    const dt = VANS[v].data; if (!dt) return; if (vOff(db).has(v) && !db.lista.some((p) => daVan(p, v) && OK.includes(p.status))) return; // 02/01: van excluída não conta
    const x = por[dt] = por[dt] || { data: dt, lagoa: /lagoa/i.test(VANS[v].nome), cap: 0, conf: 0, mao: 0, pend: 0, livres: 0, cid: {}, vans: 0 };
    const fx = fixosDe(db, v), bq = bloqDe(db, v).filter((n) => !fx.includes(n));
    x.vans++; x.cap += VANS[v].total - fx.length; x.mao += bq.length;
    x.livres += VANS[v].total - ocupados(db, v, false, true).length;
    db.lista.forEach((p) => {
      if (!daVan(p, v)) return; const n = nums(p.dados && p.dados.assentos, v).length; if (!n) return;
      if (OK.includes(p.status)) { x.conf += n; const c = String((p.dados && (p.dados.cidade || p.dados.emb)) || 'Sem cidade').split('·')[0].trim() || 'Sem cidade'; x.cid[c] = (x.cid[c] || 0) + n; }
      else if (segura(p)) x.pend += n;
    });
  });
  return Object.values(por).map((x) => Object.assign(x, { pct: x.cap ? Math.round((x.conf + x.mao) / x.cap * 100) : 0 }));
}
export function textoLotacao(db, so) {
  const NM = { '08/01': '🌊 Poço Azul · 08/01', '05/02': '🌊 Poço Azul · Carnaval 05/02', '07/02': '🌊 Poço Azul · Carnaval 07/02', '06/02': '🏕️ Lagoa do Japonês · Carnaval 06/02', '25/03': '🏕️ Lagoa do Japonês · Semana Santa 25/03' };
  const ORD = ['08/01', '05/02', '06/02', '07/02', '25/03'];
  return lotacaoGT(db).filter((x) => NM[x.data] && (!so || so === x.data)).sort((a, b) => ORD.indexOf(a.data) - ORD.indexOf(b.data)).map((x) => {
    const barra = '🟩'.repeat(Math.round(x.pct / 10)) + '⬜'.repeat(10 - Math.round(x.pct / 10));
    const cid = Object.entries(x.cid).sort((a, b) => b[1] - a[1]).map(([c, n]) => '   • ' + c + ': ' + n).join('\n');
    return NM[x.data] + '\n👥 Reservadas: ' + (x.conf + x.mao) + ' de ' + x.cap + ' pessoas' + (x.mao ? ' (' + x.mao + ' marcadas à mão)' : '') + '\n🪑 Restam: ' + x.livres + ' vagas' + (x.pend ? ' · ⏳ ' + x.pend + ' aguardando Pix' : '') + '\n📊 Lotação: ' + barra + ' ' + x.pct + '%' + (cid ? '\n📍 Por cidade:\n' + cid : '');
  }).join('\n\n');
}
// 31/12 (Gusthavo): resumo do dia → compras novas confirmadas hoje, por van e por poltrona, + lotação geral
export function compraEm(p) { const d = p.dados || {}; const t = Date.parse(d.confirmadoPix || d.confirmadoEm || p.em || ''); return isNaN(t) ? 0 : t; }
// 01/01 (Gusthavo): cobranças programadas — reservas no cartão/dinheiro (ou com data pra cobrar) que ainda têm valor em aberto
export function dtCob(ddmm, agora) { const m = String(ddmm || '').match(/(\d{1,2})\/(\d{1,2})/); if (!m) return 0; const h = new Date((agora || Date.now()) - 3 * 3600e3); let y = h.getUTCFullYear(); const mm = +m[2]; if (mm <= 6 && h.getUTCMonth() + 1 >= 8) y++; if (mm >= 8 && h.getUTCMonth() + 1 <= 3) y--; return Date.UTC(y, mm - 1, +m[1]); }
export function cobrancasGT(db, agora) { vx(db);
  const h = new Date((agora || Date.now()) - 3 * 3600e3), hoje = Date.UTC(h.getUTCFullYear(), h.getUTCMonth(), h.getUTCDate());
  return (db.lista || []).filter((p) => p.tipo === 'res' && p.status !== 'cancelado' && p.status !== 'concluido').map((p) => {
    const d = p.dados || {}, forma = String(d.forma || ''), quando = dtCob(d.cobrarEm, agora);
    if (!(forma === 'cartao' || forma === 'dinheiro' || quando)) return null;
    const falta = Math.round(Math.max(0, numBR(d.total) - numBR(d.pago)) * 100) / 100; if (falta < 1) return null;
    const v = vanDe(d.van);
    return { id: p.id, nome: d.nome || '', tel: d.tel || '', forma, cobrarEm: d.cobrarEm || '', quando, atraso: quando && quando < hoje, hoje: quando === hoje, van: String((VANS[v] && VANS[v].nome) || '').replace(/ · \d\d\/\d\d$/, '').replace(/^[^A-Za-zÀ-ú]+/, ''), data: (VANS[v] && VANS[v].data) || '', assentos: d.assentos || '', falta };
  }).filter(Boolean).sort((a, b) => (a.quando || 9e15) - (b.quando || 9e15));
}
export function textoCobrancas(db, agora, so) {
  const L = cobrancasGT(db, agora).filter((c) => !so || c.atraso || c.hoje); if (!L.length) return '';
  const F = { cartao: '💳 cartão', dinheiro: '💵 dinheiro' }, R = (n) => 'R$ ' + n.toLocaleString('pt-BR', { minimumFractionDigits: n % 1 ? 2 : 0, maximumFractionDigits: 2 });
  const linha = (c) => '• ' + c.nome + ' · ' + (F[c.forma] || 'Pix') + ' · falta ' + R(c.falta) + '\n   🚐 ' + c.van + (c.data ? ' (' + c.data + ')' : '') + ' · poltrona ' + (c.assentos || '—') + '\n   📱 ' + c.tel + ' · ' + c.id;
  const at = L.filter((c) => c.atraso), hj = L.filter((c) => c.hoje), pr = L.filter((c) => !c.atraso && !c.hoje);
  let t = ''; if (hj.length) t += '📌 COBRAR HOJE (' + hj.length + ')\n' + hj.map(linha).join('\n') + '\n\n';
  if (at.length) t += '⚠️ JÁ PASSOU DA DATA (' + at.length + ')\n' + at.map((c) => linha(c) + ' · era ' + c.cobrarEm).join('\n') + '\n\n';
  if (pr.length && !so) t += '🗓️ PRÓXIMAS\n' + pr.map((c) => linha(c) + (c.cobrarEm ? ' · dia ' + c.cobrarEm : '')).join('\n') + '\n\n';
  return t.trim() + '\n\nTotal a receber: ' + R(L.reduce((a, c) => a + c.falta, 0));
}
export function textoResumoDia(db, desde, ate) { vx(db);
  const NM = { '08/01': '🌊 Poço Azul · 08/01', '05/02': '🌊 Poço Azul · Carnaval 05/02', '07/02': '🌊 Poço Azul · Carnaval 07/02', '06/02': '🏕️ Lagoa do Japonês · Carnaval 06/02', '25/03': '🏕️ Lagoa do Japonês · Semana Santa 25/03' };
  const ORD = ['08/01', '05/02', '06/02', '07/02', '25/03'];
  let tc = 0, tp = 0, pend = 0; const blocos = [];
  ORD.forEach((dt) => {
    const vs = Object.keys(VANS).filter((v) => VANS[v].data === dt); const lin = []; let c = 0, n = 0; const cid = {};
    vs.forEach((v) => {
      const ps = db.lista.filter((p) => daVan(p, v) && OK.includes(p.status) && compraEm(p) >= desde && compraEm(p) < ate);
      db.lista.forEach((p) => { if (daVan(p, v) && p.status === 'novo' && compraEm(p) >= desde && compraEm(p) < ate) pend++; });
      if (!ps.length) return;
      const pol = []; const nomes = [];
      ps.forEach((p) => { const a = nums(p.dados && p.dados.assentos, v); pol.push(...a); nomes.push(String((p.dados && p.dados.nome) || '').trim().split(/\s+/)[0] || p.id);
        const ci = String((p.dados && (p.dados.cidade || p.dados.emb)) || 'Sem cidade').split('·')[0].trim() || 'Sem cidade'; cid[ci] = (cid[ci] || 0) + a.length; });
      pol.sort((a, b) => a - b); c += ps.length; n += pol.length;
      const nm = String(VANS[v].nome).split(' · ')[0];
      lin.push((v === '16' ? '⭐ ' : v === '23' ? '🚌 ' : '🚐 ') + nm + ': ' + ps.length + (ps.length > 1 ? ' compras' : ' compra') + ' · ' + pol.length + (pol.length > 1 ? ' poltronas' : ' poltrona') + (pol.length ? ' (nº ' + pol.join(', ') + ')' : '') + '\n      ' + nomes.join(', '));
    });
    if (!lin.length) return;
    tc += c; tp += n;
    const ct = Object.entries(cid).sort((a, b) => b[1] - a[1]).map(([k, x]) => k + ' ' + x).join(' · ');
    blocos.push(NM[dt] + '\n' + lin.join('\n') + '\n   ➜ ' + c + (c > 1 ? ' compras' : ' compra') + ' · ' + n + (n > 1 ? ' poltronas' : ' poltrona') + (ct ? '\n   📍 ' + ct : ''));
  });
  const cab = '🛒 Hoje: ' + tc + (tc === 1 ? ' compra' : ' compras') + ' · ' + tp + (tp === 1 ? ' poltrona vendida' : ' poltronas vendidas') + (pend ? '\n⏳ ' + pend + (pend === 1 ? ' pedido gerou Pix e ainda não pagou' : ' pedidos geraram Pix e ainda não pagaram') : '');
  return cab + '\n\n' + (blocos.length ? blocos.join('\n\n') : 'Nenhuma compra nova confirmada hoje.') + '\n\n📊 Lotação total\n\n' + textoLotacao(db);
}
// 31/12 → 01/01: passageiros + entrada antecipada de cada um (usado no Minha reserva e no comprovante)
const DE = { '08/01': '09/01', '05/02': '06/02', '07/02': '08/02' };
const nz = (t) => String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim().split(/\s+/)[0] || '';
export const paxEntrada = (A, x, v, bate) => { const dE = DE[VANS[v].data]; if (!dE || /lagoa/i.test(VANS[v].nome)) return { dE: '', pax: [] };
const m = pn(x, v), es = A.lista.filter((y) => (y.dia || '') === dE && y.status !== 'cancelado' && (String(y.reserva || '').split(/[, ]+/).includes(x.id) || bate(y.tel))), usa = new Set();
const pax = Object.keys(m).map(Number).sort((a2, c) => a2 - c).map((n) => { const nm = String(m[n] || '').trim();
let y = es.find((z) => !usa.has(z) && z.status === 'pago' && nz(z.nome) === nz(nm)) || es.find((z) => !usa.has(z) && nz(z.nome) === nz(nm)) || es.find((z) => !usa.has(z) && String(z.poltrona || '').split(/[^0-9]+/).filter(Boolean).length === 1 && Number(z.poltrona) === n);
if (y) usa.add(y); return { n, nome: nm.split(/\s+/).slice(0, 2).join(' ').slice(0, 24), ent: y ? (y.status === 'pago' ? 'ok' : 'pix') : '' }; });
return { dE, pax }; };
export default async (req) => {
  const S = getStore({ name: 'gtour', consistency: 'strong' }), u = new URL(req.url); // strong: sem isso, logo depois de salvar o painel lia a versão antiga (a troca parecia não acontecer)
  const senha = (process.env.ADMIN_SENHA || '').trim(), adm = senha && (req.headers.get('x-admin-key') || '') === senha;
  const db = vx((await S.get('pedidos', { type: 'json' }).catch(() => null)) || { seq: 1000, lista: [] });
  if (!db.mig2412b) { // 24/12 (pedido do Gusthavo): van 5 virou de 20 → cada grupo na mesma posição física; o trio da 2ª fileira vai para a 1ª fileira de 3 e o casal da 1ª vai para trás
    const M = { 1: 1, 2: 2, 3: 6, 4: 7, 5: 10, 6: 3, 7: 4, 8: 5, 9: 8, 10: 9, 11: 12, 12: 17, 13: 18, 14: 19, 15: 20 };
    const mapa = (L) => (Array.isArray(L) ? L.map((n) => M[n] || n) : L);
    db.lista.forEach((p) => { if (!daVan(p, '5')) return; const d = p.dados || {}, m = pn(p, '5'), m2 = {};
      if (!Object.keys(m).length) return; Object.keys(m).forEach((k) => { m2[M[Number(k)] || Number(k)] = m[k]; });
      (db.migLog = db.migLog || []).push({ id: p.id, van5: { antes: d.assentos, pnomes: d.pnomes || '' }, em: Date.now() });
      d.assentos = Object.keys(m2).map(Number).sort((a2, c) => a2 - c).join(', '); d.pnomes = pnStr(m2); p.veiculo = VANS['5'].nome; });
    if (db.bloqs && Array.isArray(db.bloqs['5'])) db.bloqs['5'] = mapa(db.bloqs['5']);
    if (db.fixos && Array.isArray(db.fixos['5'])) db.fixos['5'] = mapa(db.fixos['5']);
    db.mig2412b = 1; await S.setJSON('pedidos', db);
  }
  if (!db.mig2412) { // 24/12: van 5 (dia 26) passou de 15 para 20 lugares; cada passageiro continua na MESMA poltrona (só atualiza o nome do veículo)
    db.lista.forEach((p) => { if (daVan(p, '5')) p.veiculo = VANS['5'].nome; });
    db.mig2412 = 1; await S.setJSON('pedidos', db);
  }
  if (!db.mig2312) { // 23/12: van 7 (VIP de 18) virou van de 20 → cada passageiro vai para a poltrona no mesmo lugar físico do layout novo
    const M = { 1: 1, 2: 2, 3: 3, 4: 4, 5: 5, 6: 6, 7: 7, 8: 14, 9: 8, 10: 9, 11: 10, 12: 11, 13: 12, 14: 13, 15: 17, 16: 18, 17: 19, 18: 20 };
    const mapa = (L) => (Array.isArray(L) ? L.map((n) => M[n] || n) : L);
    db.lista.forEach((p) => { if (!daVan(p, '7')) return; const d = p.dados || {}, m = pn(p, '7'), m2 = {};
      if (!Object.keys(m).length) return; Object.keys(m).forEach((k) => { m2[M[Number(k)] || Number(k)] = m[k]; });
      (db.migLog = db.migLog || []).push({ id: p.id, van7: { antes: d.assentos, pnomes: d.pnomes || '' }, em: Date.now() });
      d.assentos = Object.keys(m2).map(Number).sort((a2, c) => a2 - c).join(', '); d.pnomes = pnStr(m2); p.veiculo = VANS['7'].nome; });
    if (db.bloqs && Array.isArray(db.bloqs['7'])) db.bloqs['7'] = mapa(db.bloqs['7']);
    if (db.fixos && Array.isArray(db.fixos['7'])) db.fixos['7'] = mapa(db.fixos['7']);
    db.mig2312 = 1; await S.setJSON('pedidos', db);
  }
  if (!db.mig1912) { // 19/12 (pedido do Gusthavo): Jamille (GT1018) e João (GT1019) = R$ 550 os dois → R$ 275 cada, metade (R$ 137,50) já paga
    const ajusta = (id, nome) => { const x = db.lista.find((y) => y.id === id); if (!x || !x.dados || !new RegExp(nome, 'i').test(String(x.dados.nome || ''))) return;
      (db.migLog = db.migLog || []).push({ id, antes: { total: x.dados.total, pago: x.dados.pago, restante: x.dados.restante, sinal: x.dados.sinal }, em: Date.now() });
      x.dados.total = 'R$ 275'; x.dados.pago = 'R$ 137,50'; x.dados.restante = 'R$ 137,50'; x.dados.sinal = 'R$ 137,50'; };
    ajusta('GT1018', 'jamille'); ajusta('GT1019', 'jo[aã]o'); db.mig1912 = 1; await S.setJSON('pedidos', db);
  }
  // 💙 16/12: AÇÃO SOLIDÁRIA IZAMARA — inscrição GRATUITA no sorteio (nome + telefone; doar NÃO é obrigatório), meta/arrecadado e sorteio
  if (u.searchParams.get('solidario')) {
    const X = (await S.get('solidario-izamara', { type: 'json' }).catch(() => null)) || { meta: 33000, arrecadado: 15000, lista: [] };
    if (u.searchParams.get('solidario') === 'lista') { if (!adm) return json({ erro: 'Senha incorreta.' }, 401); return json({ ok: true, ...X }); }
    const O = (X.oracoes || []).filter((o) => !o.oculto);
    return json({ ok: true, meta: X.meta, arrecadado: X.arrecadado, inscritos: X.lista.length, ganhador: X.ganhador ? X.ganhador.nome.split(' ')[0] : null,
      oracoesTotal: 899 + O.length, cidadesTotal: 26 + new Set(O.map((o) => o.cidade + '/' + o.uf).filter((c) => c !== '/')).size, // 16/12: base de 899 orações e 26 cidades recebidas antes pelo WhatsApp (pedido do Gusthavo); as do site somam em cima
      oracoes: O.slice(-300).reverse().map((o) => ({ nome: o.nome, cidade: o.cidade, uf: o.uf, lat: o.lat, lng: o.lng, msg: o.msg, em: o.em })) });
  }
  // 🎟️ 15/12: COMPRA ANTECIPADA (R$ 90) — a pessoa põe nome e CPF e paga no Pix do Nubank CNPJ; o Gusthavo confere no banco e marca como pago
  const ANT_VALOR = 90;
  // 📸 26/12: FOTOS DO PASSEIO — fotos profissionais R$ 15 por pessoa · casal R$ 30 (juntos e individuais) · drone R$ 50 (8 fotos aéreas na Cachoeira Santa Bárbara + vídeo de até 50 s, vagas limitadas)
  const FT_PAC = { solo: { nome: 'Sessão de fotos ilimitadas (1 pessoa)', valor: 25 }, casal: { nome: 'Sessão de fotos do casal (juntos e individuais)', valor: 40 }, drone: { nome: 'Drone: vídeo de 1 minuto + 10 fotos (Poço Azul e Santa Bárbara)', valor: 50 } };
  const FT_DRONE_VAGAS = 10;
  const ftLoad = async () => (await S.get('fotos-passeio', { type: 'json' }).catch(() => null)) || { seq: 0, lista: [] };
  const ftDrone = (F, dt) => F.lista.filter((y) => y.pacote === 'drone' && y.dt === dt && y.status !== 'cancelado').length;
  if (req.method === 'GET' && u.searchParams.get('fotosPasseio')) {
    const dt = String(u.searchParams.get('dt') || '26/12'); const F = await ftLoad();
    const vans = Object.keys(VANS).filter((v) => VANS[v].data === dt).map((v) => ({ van: v, nome: VANS[v].nome, total: VANS[v].total }));
    return json({ ok: true, dt, pacotes: FT_PAC, drone: { vagas: FT_DRONE_VAGAS, usadas: ftDrone(F, dt) }, vans });
  }
  if (req.method === 'GET' && u.searchParams.get('fotosPed')) {
    if (!adm) return json({ erro: 'Senha incorreta.' }, 401);
    const F = await ftLoad(); return json({ ok: true, lista: F.lista, droneVagas: FT_DRONE_VAGAS });
  }
  if (req.method === 'GET' && u.searchParams.get('antecipadas')) {
    if (!adm) return json({ erro: 'Senha incorreta.' }, 401);
    const A = (await S.get('antecipadas', { type: 'json' }).catch(() => null)) || { seq: 0, lista: [] };
    return json({ ok: true, valor: ANT_VALOR, lista: A.lista });
  }
  if (req.method === 'GET') {
    const van = vanDe(u.searchParams.get('van'));
    if (u.searchParams.get('cfg')) return json({ ok: true, off: [...vOff(db)], canaa: canaaInfo(db), extra: (db.vansExtra || []).map((e) => ({ id: e.id, base: e.base, data: e.data, nome: e.nome, total: (VANS[e.base] || {}).total })), lot: lotacaoGT(db).map((x) => ({ data: x.data, cap: x.cap, livres: x.livres, mao: x.mao })) }); // 02/01
    if (u.searchParams.get('vans')) return json({ ok: true, vans: Object.keys(VANS).map((k) => ({ van: k, data: VANS[k].data, nome: VANS[k].nome, total: VANS[k].total, livres: VANS[k].total - ocupados(db, k, false, true).length })) });
    if (u.searchParams.get('assentos')) { // + primeiro nome de quem já tem a poltrona confirmada (o Gusthavo pediu para aparecer no mapa)
      const nomes = {}; fixosDe(db, van).concat(bloqDe(db, van)).forEach((n) => { nomes[n] = 'Organização'; });
      const info = {}; // 25/12: ao tocar na poltrona o site mostra primeiro + último nome, telefone mascarado (só 2 últimos dígitos) e o ponto de embarque
      const pu = (s) => { const w = String(s || '').trim().split(/\s+/).filter(Boolean); return (w.length > 1 ? w[0] + ' ' + w[w.length - 1] : w[0] || '').slice(0, 40); };
      const tm = (s) => { const g = String(s || '').replace(/\D/g, '').replace(/^55(?=\d{10,11}$)/, ''); if (g.length < 4) return ''; return (g.length >= 10 ? '(' + g.slice(0, 2) + ') ' : '') + '9 ****-**' + g.slice(-2); };
      const eb = (s) => { const e = String(s || ''); if (/marab/i.test(e)) return 'Marabá · no posto do KM 6, próximo à rotatória'; if (/parauapebas/i.test(e)) return 'Parauapebas · em frente à loja Marcovel'; return e.split('·').map((x) => x.trim()).filter(Boolean).slice(0, 1).concat(e.split('·').slice(2).map((x) => x.trim())).join(' · ').slice(0, 80); };
      db.lista.forEach((p) => { if (OK.includes(p.status) && daVan(p, van)) { const m = pn(p, van), d = p.dados || {}; const cheios = [String(d.nome || '').trim()].concat(String(d.acomp || '').split(/\s*[,;+\/]\s*|\s+e\s+/i).map((x) => x.trim())).filter(Boolean); const cheio = (v) => { const v1 = String(v).trim(); if (/\s/.test(v1)) return v1; return cheios.find((c) => c.split(/\s+/)[0].toLowerCase() === v1.toLowerCase()) || v1; };
        // 26/12: quem não quitou ganha o botão "Pagamento" no site (abre a página /pagar com o link gerado no painel; sem link, o Pix do que falta)
        const tD = numBR(d.total), rD = (String(d.pago || '').trim() ? numBR(d.pago) : (numBR(String(d.sinal || '').replace(/\(.*\)/, '')) || tD / 2)), fD = p.status === 'concluido' ? 0 : Math.round(Math.max(0, tD - rD) * 100) / 100;
        const lk = (p.links || []).slice(-1)[0], pg = fD >= 1 ? (lk && lk.k && numBR(lk.valor) <= fD + 0.5 ? lk.k : 'R' + p.id) : '';
        Object.keys(m).forEach((n) => { nomes[n] = String(m[n]).split(/\s+/)[0].slice(0, 12); info[n] = { nome: pu(cheio(m[n])), tel: tm(d.tel), emb: eb(d.emb), ...(pg ? { pg } : {}) }; }); } });
      return json({ ok: true, van, total: VANS[van].total, ocupados: ocupados(db, van, false, true), nomes, info });
    }
    if (u.searchParams.get('minhas')) { // 28/12: consultar as reservas pelo WhatsApp (o número completo do titular ou de um passageiro)
      const tq = String(u.searchParams.get('tel') || '').replace(/\D/g, '').replace(/^55(?=\d{10,11}$)/, '');
      if (tq.length < 10) return json({ erro: 'Digite o WhatsApp completo, com DDD.' }, 400);
      const fim = (s) => String(s || '').replace(/\D/g, '').replace(/^55(?=\d{10,11}$)/, '');
      const bate = (s) => { const x = fim(s); return x.length >= 10 && (x === tq || x.slice(-8) === tq.slice(-8) && x.slice(0, 2) === tq.slice(0, 2)); };
      const faltaDe = (x) => { const dx = x.dados || {}, tt = numBR(dx.total), r = (String(dx.pago || '').trim() ? numBR(dx.pago) : (OK.includes(x.status) ? (numBR(String(dx.sinal || '').replace(/\(.*\)/, '')) || tt / 2) : 0)); return x.status === 'concluido' ? 0 : Math.round(Math.max(0, tt - r) * 100) / 100; };
      const L = db.lista.filter((x) => x.status !== 'cancelado' && x.status !== 'recusado' && (bate(x.dados && x.dados.tel) || String((x.dados && x.dados.telAcomp) || '').split(',').some(bate))).slice(0, 20);
      // 31/12 (Gusthavo): passageiros de cada reserva + se a entrada antecipada do Poço Azul de cada um já está garantida
      const A = (await S.get('antecipadas', { type: 'json' }).catch(() => null)) || { lista: [] };
      const paxDe = (x, v) => paxEntrada(A, x, v, bate);
      return json({ ok: true, reservas: L.map((x) => { const d = x.dados || {}, v = vanDe(d.van), px = paxDe(x, v); return { id: x.id, status: x.status, viagem: d.viagem || '', data: VANS[v].data || '', van: String(VANS[v].nome || '').split('·')[0].trim(), assentos: d.assentos || '', total: d.total || '', falta: faltaDe(x), titular: bate(d.tel), tel4: String(d.tel || '').replace(/\D/g, '').slice(-4), diaEnt: px.dE, pax: px.pax }; }) });
    }
    if (u.searchParams.get('protocolo')) {
      const pr = limpa(u.searchParams.get('protocolo'), 20).toUpperCase().replace(/\s/g, '');
      const fim = String(u.searchParams.get('tel') || '').replace(/\D/g, '').slice(-4);
      const p = db.lista.find((x) => x.id === pr);
      if (!p || !fim || String((p.dados && p.dados.tel) || '').replace(/\D/g, '').slice(-4) !== fim) return json({ erro: 'Reserva não encontrada. Confira o protocolo e o WhatsApp.' }, 404);
      const d = p.dados || {};
      const faltaDe = (x) => { const dx = x.dados || {}, t = numBR(dx.total), r = (String(dx.pago || '').trim() ? numBR(dx.pago) : (OK.includes(x.status) ? (numBR(String(dx.sinal || '').replace(/\(.*\)/, '')) || t / 2) : 0)); return x.status === 'concluido' ? 0 : Math.round(Math.max(0, t - r) * 100) / 100; };
      // 13/12: deixa claro as 2 parcelas — 1ª (50%) é na hora da reserva, 2ª (50%) até o dia da viagem
      const tP = numBR(d.total), pgX = numBR(d.pago), p1v = Math.round(tP / 2 * 100) / 100, p2v = Math.round((tP - p1v) * 100) / 100;
      const nadaPago = !pgX && String(d.restante || '').trim() !== '' && numBR(d.restante) >= tP - 0.5;
      const p1paga = pgX ? pgX >= p1v - 0.5 : !nadaPago;
      const falta0 = faltaDe(p);
      const falta = p1paga ? falta0 : Math.round(Math.max(0, p1v - pgX) * 100) / 100; // o que pagar AGORA + Pix do Nubank CNPJ com esse valor
      let pixF = null;
      const mv = mapaDe(db, vanDe(d.van)), aP = nums(d.assentos, vanDe(d.van)), pVis = aP.length ? aP.some((n) => mv.conf[n] === p.id) : !/\d/.test(String(d.assentos || '')); // poltrona que não existe nessa van = reserva antiga
      if (OK.includes(p.status) && falta >= 1 && pVis) { // opções: só a minha passagem · minha reserva (eu + acompanhantes) · tudo que está no meu WhatsApp (conta compartilhada)
        const tk = String(d.tel || '').replace(/\D/g, '').slice(-8), pes = Math.max(1, Number(d.pessoas) || nums(d.assentos, vanDe(d.van)).length || 1);
        const MPs = {}, visivel = (x) => { const v = vanDe(x.dados && x.dados.van); MPs[v] = MPs[v] || mapaDe(db, v); const a2 = nums(x.dados && x.dados.assentos, v); return a2.length ? a2.some((n) => MPs[v].conf[n] === x.id) : !/\d/.test(String((x.dados && x.dados.assentos) || '')); }; // reserva antiga (a poltrona está com outra pessoa no mapa) não é cobrada
        const grupo = tk.length === 8 ? db.lista.filter((x) => x === p || (OK.includes(x.status) && String((x.dados && x.dados.tel) || '').replace(/\D/g, '').slice(-8) === tk && faltaDe(x) >= 1 && visivel(x))) : [p];
        const op = [];
        if (pes > 1) op.push({ rot: 'Só a minha passagem', det: '1 de ' + pes + ' pessoas', valor: Math.round(falta / pes * 100) / 100, ref: p.id + 'R1', cheio: !p1paga ? Math.round(Math.max(0, tP - pgX) / pes * 100) / 100 : 0 }); // 21/12: quem ainda não pagou nada pode escolher 50% ou o valor cheio
        op.push({ rot: pes > 1 ? 'Minha passagem e dos meus acompanhantes' : 'A minha passagem', det: (d.assentos ? 'poltronas ' + d.assentos : ''), valor: falta, ref: p.id + 'R', cheio: !p1paga && tP - pgX > falta + 0.5 ? Math.round((tP - pgX) * 100) / 100 : 0 }); // 21/12: valor cheio = total − o que já pagou de verdade (o faltaDe supõe a 1ª parcela paga)
        if (grupo.length > 1) { const tot = Math.round(grupo.reduce((a2, x) => a2 + faltaDe(x), 0) * 100) / 100; op.push({ rot: 'Todas as reservas no meu WhatsApp', det: 'o que falta de cada uma: ' + grupo.map((x) => String((x.dados && x.dados.nome) || '').split(' ')[0] + ' ' + faltaDe(x).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })).join(' + '), valor: tot, ref: p.id + 'RG', grupo: true }); } // 19/12: mostra o valor de cada um, pra não parecer que a 2ª parcela é o total
        pixF = { valor: falta, prazo: VANS[vanDe(d.van)].data || '18/12', parcelas: tP ? { p1: p1v, p2: p2v, p1paga, faltaTudo: p1paga ? falta0 : Math.round((tP - pgX) * 100) / 100 } : null, pix: brcode(falta, p.id + 'R', PIX_GT), opcoes: op.map((o) => ({ rot: o.rot, det: o.det, valor: o.valor, pix: brcode(o.valor, o.ref, PIX_GT), ...(o.grupo ? { grupo: true } : {}), ...(o.cheio ? { cheio: { valor: o.cheio, pix: brcode(o.cheio, o.ref + 'T', PIX_GT) } } : {}) })) };
        // 01/01 (Gusthavo): o comprovante também cobra pela Efí (cai sozinho e confirma), nunca pelo Nubank. Reaproveita a cobrança por até 100 min.
        { const ce = (p.efiK = p.efiK || {}); let mudou = false, falhou = false; const gIds = grupo.map((x) => x.id);
          const ef = async (ref, valor, ids) => { if (!(valor >= 1)) return ''; const ca = ce['C' + ref]; if (ca && Math.abs(ca.valor - valor) < 0.01 && Date.now() - ca.em < 100 * 60000) return ca.payload; try { const c = await cobGT(ids, valor, 'Gusthavo Tour ' + p.id, { parte: 'C' + ref }); ce['C' + ref] = { txid: c.txid, payload: c.payload, valor, em: Date.now() }; mudou = true; return c.payload; } catch (e) { falhou = true; return ''; } };
          pixF.pix = await ef(p.id + 'R', falta, [p.id]);
          await Promise.all(pixF.opcoes.map(async (o, i) => { const src = op[i]; o.pix = src.ref === p.id + 'R' ? pixF.pix : await ef(src.ref, o.valor, src.grupo ? gIds : [p.id]); if (o.cheio) o.cheio.pix = await ef(src.ref + 'T', o.cheio.valor, src.grupo ? gIds : [p.id]); }));
          pixF.efi = !falhou; if (falhou) pixF.efiErro = true; if (mudou) await S.setJSON('pedidos', db).catch(() => {}); }
      }
      return json({ ok: true, falta: pixF, id: p.id, status: p.status, nome: String(d.nome || '').split(' ')[0], assentos: d.assentos || '', van: VANS[vanDe(d.van)].nome, emb: d.emb || '', viagem: d.viagem || '', total: d.total || '', sinal: d.sinal || '', pago: d.pago || '', restante: d.restante || '', pessoas: d.pessoas || '', cidade: d.cidade || '', acomp: d.acomp || '', em: p.em, /* 30/12: página Minha reserva */ ent: await (async () => { try { const A = (await S.get('antecipadas', { type: 'json' }).catch(() => null)) || { lista: [] }; const t8 = String(d.tel || '').replace(/\D/g, '').slice(-8); return paxEntrada(A, p, vanDe(d.van), (tl) => t8.length === 8 && String(tl || '').replace(/\D/g, '').slice(-8) === t8); } catch (e) { return null; } })(), dataV: VANS[vanDe(d.van)].data || '', lagoa: /lagoa/i.test(VANS[vanDe(d.van)].nome), exec: !!(VANS[vanDe(d.van)].vip || /executiva/i.test(VANS[vanDe(d.van)].nome)), faltaN: faltaDe(p), totalN: numBR(d.total), fotoBonus: fotoBonus(p), pagoN: Math.round(Math.max(0, numBR(d.total) - faltaDe(p)) * 100) / 100, fx: d.extras || '', cupom: d.cupom || '' });
    }
    if (u.searchParams.get('cupom')) { // o site confere o cupom antes de aplicar
      const c = cupomOk(u.searchParams.get('cupom'));
      if (!c) return json({ ok: false, erro: 'Cupom inválido.' });
      if (cupomUsado(db, c, null, u.searchParams.get('tel'))) return json({ ok: false, erro: 'Esse cupom já foi usado.' });
      return json({ ok: true, cupom: c, porPoltrona: 10 });
    }
    if (u.searchParams.get('efist')) { // 29/12: o site pergunta se o Pix da Efí já caiu
      const tx = String(u.searchParams.get('efist')).replace(/[^a-z0-9]/gi, '').slice(0, 40);
      const r = await conferirGT(tx); return json({ ok: true, pago: !!r.pago, achou: !!r.achou });
    }
    if (u.searchParams.get('pix')) { // página de pagamento do cliente (link mandado no WhatsApp)
      const k = String(u.searchParams.get('pix')).slice(0, 30); let achou = null, dono = null;
      db.lista.forEach((p) => (p.links || []).forEach((l) => { if (l.k === k) { achou = l; dono = p; } }));
      if (!achou && /^RGT\d+$/i.test(k)) { // 26/12: botão "Pagamento" da poltrona sem link gerado no painel → Pix do que falta
        const p = db.lista.find((x) => x.id === k.slice(1).toUpperCase() && (OK.includes(x.status) || x.status === 'novo')), dx = (p && p.dados) || {}; // 30/12: pedido do site ainda não pago também pode receber o link
        const tD = numBR(dx.total), rD = (String(dx.pago || '').trim() ? numBR(dx.pago) : p && p.status === 'novo' ? 0 : (numBR(String(dx.sinal || '').replace(/\(.*\)/, '')) || tD / 2)), fD = !p || p.status === 'concluido' ? 0 : Math.round(Math.max(0, tD - rD) * 100) / 100;
        if (fD >= 1) { achou = { valor: fD, pix: brcode(fD, p.id + 'R', PIX_GT), cartao: '' }; dono = p; }
      }
      if (!achou && /^HGT\d+$/i.test(k)) { // 29/12: cliente não pagou nada → Pix da 1ª metade (50%)
        const p = db.lista.find((x) => x.id === k.slice(1).toUpperCase() && (OK.includes(x.status) || x.status === 'novo')), dx = (p && p.dados) || {};
        const tD = numBR(dx.total), rD = String(dx.pago || '').trim() ? numBR(dx.pago) : 0, hD = !p || p.status === 'concluido' ? 0 : Math.round(Math.max(0, tD / 2 - rD) * 100) / 100;
        if (hD >= 1) { achou = { valor: hD, pix: brcode(hD, p.id + 'H', PIX_GT), cartao: '', rot: '1ª metade (50%)', totG: tD, bruto: tD, desc: 0 }; dono = p; }
      }
      if (!achou && /^GGT\d+$/i.test(k)) { // 28/12: cobrança do grupo (mesmo WhatsApp / vinculadas) → 1 Pix com tudo que falta das reservas da mesma viagem
        const p0 = db.lista.find((x) => x.id === k.slice(1).toUpperCase() && OK.includes(x.status));
        if (p0) {
          const tk = (d) => String((d && (d.telFin || d.tel)) || '').replace(/\D/g, '').slice(-8), k0 = tk(p0.dados), dt0 = VANS[vanDe(p0.dados && p0.dados.van)].data;
          const fl = (x) => { const d = x.dados || {}, t = numBR(d.total), r = (String(d.pago || '').trim() ? numBR(d.pago) : (numBR(String(d.sinal || '').replace(/\(.*\)/, '')) || t / 2)); return x.status === 'concluido' ? 0 : Math.max(0, t - r); };
          const g = k0.length >= 8 ? db.lista.filter((x) => OK.includes(x.status) && tk(x.dados) === k0 && VANS[vanDe(x.dados && x.dados.van)].data === dt0 && fl(x) >= 1) : [];
          const tot = Math.round(g.reduce((a2, x) => a2 + fl(x), 0) * 100) / 100;
          if (tot >= 1) {
            const pv = {}; g.forEach((x) => { const v = vanDe(x.dados.van); (pv[v] = pv[v] || []).push(...nums(x.dados.assentos, v)); });
            const vk = Object.keys(pv), qtd = vk.reduce((a2, v) => a2 + pv[v].length, 0) || g.length;
            const ass = vk.length === 1 ? pv[vk[0]].sort((a2, b2) => a2 - b2).join(', ') : vk.map((v) => VANS[v].nome.split(' · ')[0] + ': ' + pv[v].sort((a2, b2) => a2 - b2).join(', ')).join(' · ');
            achou = { valor: tot, pix: brcode(tot, p0.id + 'G', PIX_GT), cartao: '', grupo: g.map((x) => x.id), qtd, assentos: ass, bruto: tot, desc: 0 }; dono = p0;
          }
        }
      }
      if (!achou && /^[RHG]GT\d+$/i.test(k)) { // 30/12: o cliente já pagou (nada a cobrar nesse link) → mostra a reserva confirmada em vez de "não encontrado"
        const p = db.lista.find((x) => x.id === k.slice(1).toUpperCase() && x.status !== 'cancelado');
        if (p) { const dq = p.dados || {}; return json({ ok: true, quitado: true, id: p.id, status: p.status, nome: String(dq.nome || '').split(' ')[0], tel4: String(dq.tel || '').replace(/\D/g, '').slice(-4), data: VANS[vanDe(dq.van)].data || '' }); }
      }
      if (!achou) return json({ erro: 'Link não encontrado.' }, 404);
      const d = dono.dados || {};
      let efi = null; // 29/12: Pix automático pela Efí (cai sozinho); se a Efí falhar fica o Pix do Nubank
      try {
        const ce = (dono.efiK = dono.efiK || {}), ca = ce[k];
        if (ca && Math.abs(ca.valor - achou.valor) < 0.01 && Date.now() - ca.em < 100 * 60000) efi = ca;
        else { const c = await cobGT(achou.grupo || [dono.id], achou.valor, 'Gusthavo Tour ' + dono.id, { parte: k }); efi = { txid: c.txid, payload: c.payload, valor: achou.valor, em: Date.now() }; ce[k] = efi; Object.keys(ce).forEach((x) => { if (Date.now() - ce[x].em > 6 * 3600000) delete ce[x]; }); await S.setJSON('pedidos', db); }
      } catch (e) { efi = null; }
      if (efi) achou = Object.assign({}, achou, { pix: efi.payload, txid: efi.txid });
      else return json({ erro: 'Não consegui gerar o Pix agora. Espere alguns segundos e toque em tentar de novo.', efiErro: true }, 503); // 01/01: nunca mais Nubank
      return json({ ok: true, id: dono.id, data: VANS[vanDe(d.van)].data || '18/12', viagem: d.viagem || '', nome: String(d.nome || '').split(' ')[0], valor: achou.valor, pix: achou.pix, cartao: achou.cartao || '', assentos: achou.grupo ? (achou.assentos || d.assentos || '') : (d.assentos || ''), qtd: achou.qtd || 0, bruto: achou.bruto || 0, desc: achou.desc || 0, bonus: achou.bonus || '', rot: achou.rot || '', totG: achou.totG || 0, pagoG: achou.pagoG || 0, grupo: achou.grupo ? achou.grupo.length : 0, txid: achou.txid || '', efi: !!achou.txid, recebedor: achou.txid ? 'Gusthavo Tour (Efí)' : 'Gusthavo Tour (Nubank)' });
    }
    if (!u.searchParams.get('admin')) return json({ ok: true });
    if (!adm) return json({ erro: 'Senha incorreta.' }, 401);
    if (u.searchParams.get('mapa')) {
      return json(Object.assign({ ok: true, van, total: VANS[van].total, fixos: fixosDe(db, van), bloq: bloqDe(db, van) }, mapaDe(db, van)));
    }
    return json(db.lista.map((p) => (fotoBonus(p) && !(p.dados || {}).bonusFoto ? Object.assign({}, p, { dados: Object.assign({}, p.dados, { bonusFoto: 'Sim · comprou a Van Executiva antes da mudança' }) }) : p))); // 30/12
  }
  if (req.method !== 'POST') return json({ erro: 'Método inválido' }, 405);
  let b; try { b = await req.json(); } catch { return json({ erro: 'Dados inválidos' }, 400); }
  if (b.acao === 'solidario' || b.acao === 'solidarioCfg' || b.acao === 'solidarioSortear' || b.acao === 'oracao' || b.acao === 'oracaoOcultar') {
    const X = (await S.get('solidario-izamara', { type: 'json' }).catch(() => null)) || { meta: 33000, arrecadado: 15000, lista: [] };
    if (b.acao === 'solidario') {
      const nome = String(b.nome || '').trim().replace(/\s+/g, ' ').slice(0, 80), tel = String(b.tel || '').replace(/\D/g, '').replace(/^55(?=\d{10,11}$)/, '');
      if (nome.split(' ').length < 2) return json({ erro: 'Coloque o nome completo.' }, 400);
      if (!/^\d{10,11}$/.test(tel)) return json({ erro: 'Coloque o WhatsApp com DDD.' }, 400);
      let x = X.lista.find((y) => y.tel === tel);
      if (!x) { x = { n: X.lista.length + 1, nome, tel, em: Date.now() }; X.lista.push(x); await S.setJSON('solidario-izamara', X); }
      return json({ ok: true, numero: x.n, nome: x.nome, ja: x.nome !== nome ? true : undefined });
    }
    if (b.acao === 'oracao') { // 🙏 16/12: mural "de onde Deus tocou o seu coração" — nome + cidade (opcional) + mensagem curta (opcional)
      const nome = String(b.nome || '').trim().replace(/\s+/g, ' ').slice(0, 40), cidade = String(b.cidade || '').trim().slice(0, 50), uf = String(b.uf || '').trim().toUpperCase().slice(0, 2);
      const msg = String(b.msg || '').trim().replace(/\s+/g, ' ').slice(0, 160), lat = Number(b.lat), lng = Number(b.lng);
      if (nome.length < 2) return json({ erro: 'Coloque o seu nome.' }, 400);
      if (/https?:|www\./i.test(nome + ' ' + msg)) return json({ erro: 'Não é permitido link na mensagem.' }, 400);
      X.oracoes = X.oracoes || [];
      if (X.oracoes.length >= 5000) return json({ erro: 'Mural cheio. Obrigado!' }, 400);
      const o = { nome, cidade, uf, msg, em: Date.now() };
      if (isFinite(lat) && isFinite(lng) && lat > -35 && lat < 6 && lng > -75 && lng < -30) { o.lat = Math.round(lat * 1000) / 1000; o.lng = Math.round(lng * 1000) / 1000; }
      X.oracoes.push(o); await S.setJSON('solidario-izamara', X);
      return json({ ok: true, total: X.oracoes.filter((y) => !y.oculto).length });
    }
    if (!adm) return json({ erro: 'Senha incorreta.' }, 401);
    if (b.acao === 'oracaoOcultar') { const o = (X.oracoes || []).find((y) => y.em === Number(b.em)); if (o) o.oculto = !o.oculto; }
    if (b.acao === 'solidarioCfg') { if (b.arrecadado != null) X.arrecadado = Math.max(0, Number(b.arrecadado) || 0); if (b.meta) X.meta = Math.max(1, Number(b.meta) || X.meta); }
    if (b.acao === 'solidarioSortear') { if (!X.lista.length) return json({ erro: 'Ninguém inscrito ainda.' }, 400); const i = (await import('node:crypto')).randomInt(X.lista.length); X.ganhador = { ...X.lista[i], sorteadoEm: Date.now() }; }
    await S.setJSON('solidario-izamara', X); return json({ ok: true, ...X });
  }
  if (b.acao === 'antecipada' || b.acao === 'antecipadaStatus') {
    const A = (await S.get('antecipadas', { type: 'json' }).catch(() => null)) || { seq: 0, lista: [] };
    if (b.acao === 'antecipadaStatus') {
      if (!adm) return json({ erro: 'Senha incorreta.' }, 401);
      const x = A.lista.find((y) => y.id === b.id); if (!x) return json({ erro: 'Não achei essa compra.' }, 404);
      if (b.status) x.status = ['pago', 'pendente', 'cancelado'].includes(b.status) ? b.status : x.status;
      if ('lancado' in b) { x.lancado = !!b.lancado; x.lancadoEm = b.lancado ? Date.now() : null; } // 15/12: já lancei no sistema do Poço Azul
      x.alterado = Date.now();
      await S.setJSON('antecipadas', A); return json({ ok: true, lista: A.lista });
    }
    // 30/12 (Gusthavo): várias entradas numa compra (nome completo + CPF de cada), WhatsApp, poltrona; liga na reserva; Pix automático Efí
    const cpfOk = (c) => { if (c.length !== 11 || /^(\d)\1{10}$/.test(c)) return false; for (let t = 9; t < 11; t++) { let sm = 0; for (let i = 0; i < t; i++) sm += +c[i] * (t + 1 - i); if (((sm * 10) % 11) % 10 !== +c[t]) return false; } return true; };
    const DIAS = { '19/12': '18/12', '27/12': '26/12', '09/01': '08/01', '06/02': '05/02', '08/02': '07/02' };
    const dia = DIAS[b.dia] ? b.dia : '09/01';
    const pes = (Array.isArray(b.pessoas) && b.pessoas.length ? b.pessoas : [{ nome: b.nome, cpf: b.cpf }]).slice(0, 8).map((x) => ({ nome: String((x && x.nome) || '').trim().replace(/\s+/g, ' ').slice(0, 80), cpf: String((x && x.cpf) || '').replace(/\D/g, '') }));
    for (let k = 0; k < pes.length; k++) {
      if (pes[k].nome.split(' ').length < 2) return json({ erro: 'Coloque o nome completo da entrada ' + (k + 1) + '.' }, 400);
      if (!cpfOk(pes[k].cpf)) return json({ erro: 'CPF inválido na entrada ' + (k + 1) + ' (' + pes[k].nome.split(' ')[0] + '). Confira os números.' }, 400);
    }
    if (new Set(pes.map((x) => x.cpf)).size < pes.length) return json({ erro: 'Tem CPF repetido. Cada entrada é de uma pessoa diferente.' }, 400);
    const tel = String(b.tel || '').replace(/\D/g, '').replace(/^55(?=\d{10,11}$)/, '');
    if (b.pessoas && tel.length < 10) return json({ erro: 'Coloque o seu WhatsApp com DDD.' }, 400);
    const pol = String(b.poltrona || '').replace(/[^0-9, ]/g, '').trim().slice(0, 30);
    // reserva da mesma pessoa na viagem (pelo WhatsApp)
    const k8 = tel.slice(0, 2) + tel.slice(-8), dtV = DIAS[dia];
    const rs = tel.length >= 10 ? db.lista.filter((x) => x.status !== 'cancelado' && x.dados && (VANS[vanDe(x.dados.van)].data === dtV) && (() => { const t = String(x.dados.tel || '').replace(/\D/g, '').replace(/^55(?=\d{10,11}$)/, ''); return t.length >= 10 && t.slice(0, 2) + t.slice(-8) === k8; })()) : [];
    const reserva = rs.map((x) => x.id).join(', '), assRes = rs.map((x) => x.dados.assentos).filter(Boolean).join(', ');
    const ja = [], novos = [];
    A.grp = (A.grp || 0) + 1; const grp = 'EC' + String(A.grp).padStart(3, '0');
    for (const pp of pes) {
      let x = A.lista.find((y) => y.cpf === pp.cpf && (y.dia || '19/12') === dia && y.status !== 'cancelado');
      if (x && x.status === 'pago') { ja.push(x); continue; }
      if (!x) { A.seq = (A.seq || 0) + 1; x = { id: 'AC' + String(A.seq).padStart(3, '0'), cpf: pp.cpf, valor: ANT_VALOR, item: 'Entrada Complexo Poço Azul', dia, status: 'pendente', criado: Date.now() }; A.lista.push(x); }
      Object.assign(x, { nome: pp.nome, tel: tel || x.tel || '', poltrona: pol || x.poltrona || assRes || '', reserva: reserva || x.reserva || '', grp, viagem: dtV, van: rs[0] ? String(VANS[vanDe(rs[0].dados.van)].nome || '').replace(/ · \d\d\/\d\d$/, '') : (x.van || '') });
      novos.push(x);
    }
    await S.setJSON('antecipadas', A);
    if (!novos.length) return json({ ok: true, jaPago: true, nomes: ja.map((x) => x.nome), dia });
    const valor = novos.length * ANT_VALOR;
    let pix = '', txid = '', efi = false, er0;
    for (let t = 0; t < 3 && !efi; t++) { try { const c = await cobANT(novos.map((x) => x.id), valor, 'Entrada Poço Azul ' + dia + ' · ' + grp); pix = c.payload; txid = c.txid; efi = true; } catch (e) { er0 = e; await new Promise((r) => setTimeout(r, t ? 1600 : 700)); } }
    if (!efi) { console.error('Efí entrada:', er0 && er0.message); return json({ erro: 'Não consegui gerar o Pix agora. Espere alguns segundos e toque de novo.', efiErro: true }, 503); } // 01/01: entrada só pela Efí
    return json({ ok: true, grp, ids: novos.map((x) => x.id), nomes: novos.map((x) => x.nome), jaPagos: ja.map((x) => x.nome), qtd: novos.length, valor, dia, pix, txid, efi, reserva, poltrona: pol || assRes, id: novos[0].id, nome: novos[0].nome, status: 'pendente' });
  }
  if (b.acao === 'fotoPedido' || b.acao === 'fotoStatus') {
    const F = await ftLoad();
    if (b.acao === 'fotoStatus') {
      if (!adm) return json({ erro: 'Senha incorreta.' }, 401);
      const x = F.lista.find((y) => y.id === b.id); if (!x) return json({ erro: 'Não achei esse pedido.' }, 404);
      if (['pago', 'pendente', 'cancelado'].includes(b.status)) x.status = b.status; x.alterado = Date.now();
      await S.setJSON('fotos-passeio', F); return json({ ok: true, lista: F.lista });
    }
    const van = String(b.van || ''), n = Number(b.n), pac = FT_PAC[b.pacote] ? b.pacote : '';
    const nome = String(b.nome || '').trim().replace(/\s+/g, ' ').slice(0, 80), tel = String(b.tel || '').replace(/\D/g, '').slice(-11);
    if (!VANS[van] || !(n >= 1 && n <= VANS[van].total)) return json({ erro: 'Escolha a sua van e a sua poltrona.' }, 400);
    if (!pac) return json({ erro: 'Escolha o pacote de fotos.' }, 400);
    if (nome.length < 2) return json({ erro: 'Coloque o seu nome.' }, 400);
    if (tel.length < 10) return json({ erro: 'Coloque o seu WhatsApp com DDD.' }, 400);
    const dt = VANS[van].data;
    let x = F.lista.find((y) => y.van === van && y.n === n && y.pacote === pac && y.status !== 'cancelado');
    if (!x) {
      if (pac === 'drone' && ftDrone(F, dt) >= FT_DRONE_VAGAS) return json({ erro: 'As vagas do drone esgotaram. Escolha outro pacote.' }, 409);
      F.seq = (F.seq || 0) + 1; x = { id: 'FT' + String(F.seq).padStart(3, '0'), van, n, dt, nome, tel, pacote: pac, item: FT_PAC[pac].nome, valor: FT_PAC[pac].valor, status: 'pendente', criado: Date.now() };
      F.lista.push(x); await S.setJSON('fotos-passeio', F);
    }
    return json({ ok: true, id: x.id, item: x.item, valor: x.valor, status: x.status, pix: brcode(x.valor, x.id, PIX_GT), drone: { vagas: FT_DRONE_VAGAS, usadas: ftDrone(F, dt) } });
  }
  if (b.acao === 'jaPaguei') { // 29/12: o cliente tocou em "Já paguei" no site → fica marcado no pedido para o Gusthavo conferir
    const x = db.lista.find((y) => y.id === String(b.id || '').toUpperCase());
    const t4 = String(b.t || '').replace(/\D/g, '').slice(-4), d = (x && x.dados) || {};
    if (!x || !t4 || String(d.tel || '').replace(/\D/g, '').slice(-4) !== t4) return json({ erro: 'Reserva não encontrada.' }, 404);
    if (!d.jaPagou) { d.jaPagou = new Date().toISOString(); x.dados = d; await S.setJSON('pedidos', db); }
    return json({ ok: true, id: x.id, status: x.status });
  }
  if (b.acao === 'assentos') {
    if (!adm) return json({ erro: 'Senha incorreta.' }, 401);
    const van = vanDe(b.van); bloqDe(db, van);
    if (Array.isArray(b.fixos)) { db.fixos = db.fixos || {}; db.fixos[van] = [...new Set(b.fixos.map(Number).filter((n) => n >= 1 && n <= VANS[van].total))].sort((a, c) => a - c); }
    const fx = fixosDe(db, van);
    db.bloqs[van] = [...new Set((Array.isArray(b.bloq) ? b.bloq : []).map(Number).filter((n) => n >= 1 && n <= VANS[van].total && !fx.includes(n)))].sort((a, c) => a - c);
    if (van === '1') db.bloq = db.bloqs['1'];
    await S.setJSON('pedidos', db); return json({ ok: true, van, bloq: db.bloqs[van], fixos: fixosDe(db, van), ocupados: ocupados(db, van) });
  }
  if (b.acao === 'tirarPoltrona') { // 🗑️ tira a pessoa desta poltrona (se era a única poltrona da reserva, a reserva fica cancelada)
    if (!adm) return json({ erro: 'Senha incorreta.' }, 401);
    const p = db.lista.find((x) => x.id === b.id); if (!p) return json({ erro: 'Reserva não encontrada' }, 404);
    const d = p.dados = p.dados || {}, van = vanDe(d.van), n = Number(b.n), m = pn(p, van);
    if (m[n] === undefined) { if (!nums(d.assentos, van).length) { p.status = 'cancelado'; } } else { delete m[n]; d.assentos = Object.keys(m).map(Number).sort((a2, c) => a2 - c).join(', '); d.pnomes = pnStr(m); if (Number(d.pessoas) > 1) d.pessoas = String(Number(d.pessoas) - 1); }
    if (!nums(d.assentos, van).length) p.status = 'cancelado';
    await S.setJSON('pedidos', db);
    return json(Object.assign({ ok: true, id: p.id, status: p.status, dados: d, lista: db.lista }, mapaDe(db, van)));
  }
  if (b.acao === 'moverVan') { // 🚐 passa um passageiro para outra van (se a poltrona de destino tiver gente, os dois trocam)
    if (!adm) return json({ erro: 'Senha incorreta.' }, 401);
    const vA = vanDe(b.van), vB = vanDe(b.vanPara), de = Number(b.de), para = Number(b.para);
    if (vA === vB) return json({ erro: 'Escolha outra van.' }, 400);
    if (!(de >= 1 && de <= VANS[vA].total && para >= 1 && para <= VANS[vB].total)) return json({ erro: 'Poltrona inválida.' }, 400);
    const MA = mapaDe(db, vA), MB = mapaDe(db, vB);
    const dono = (M, v, n) => { const id = M.conf[n] || (M.pend[n] && M.pend[n][0]); return id ? db.lista.find((x) => x.id === id) : null; };
    const A = dono(MA, vA, de); if (!A) return json({ erro: 'A poltrona ' + de + ' da ' + VANS[vA].nome + ' está sem passageiro.' }, 400);
    if (fixosDe(db, vB).includes(para) || bloqDe(db, vB).includes(para)) return json({ erro: 'A poltrona ' + para + ' da ' + VANS[vB].nome + ' é da organização/bloqueada. Libere ela antes.' }, 409);
    const B = dono(MB, vB, para);
    const tira = (X, v, n) => { // se a reserva tem mais de uma poltrona, separa esse passageiro numa reserva própria (com a parte dele do valor)
      const d = X.dados, seats = nums(d.assentos, v), m = pn(X, v);
      if (seats.length <= 1) return X;
      const pes = Math.max(seats.length, Number(d.pessoas) || seats.length), fr = (k) => Math.round(numBR(d[k]) / pes * 100) / 100;
      db.seq = (db.seq || 1000) + 1;
      const Y = { id: 'GT' + db.seq, tipo: 'res', status: X.status, em: X.em, painel: true, de: X.id, dados: Object.assign({}, d, { nome: m[n] || d.nome, acomp: '', pnomes: '', pessoas: '1', assentos: String(n) }) };
      ['total', 'pago', 'restante'].forEach((k) => { if (d[k]) Y.dados[k] = fr(k) ? brl(fr(k)) : ''; });
      ['total', 'pago'].forEach((k) => { if (d[k]) d[k] = brl(Math.max(0, numBR(d[k]) - fr(k))); });
      if (d.restante) d.restante = brl(Math.max(0, numBR(d.total) - numBR(d.pago)));
      delete m[n]; d.assentos = Object.keys(m).map(Number).sort((a2, c) => a2 - c).join(', '); d.pnomes = pnStr(m); d.pessoas = String(Math.max(1, pes - 1));
      const ac = String(d.acomp || '').split(/\s*[,;+\/]\s*|\s+e\s+/i).filter((x) => x && x.trim().split(/\s+/)[0].toLowerCase() !== String(Y.dados.nome).split(/\s+/)[0].toLowerCase()); d.acomp = ac.join(', ');
      db.lista.unshift(Y); return Y;
    };
    const poe = (X, v, n, nome) => { X.dados.van = v; X.dados.assentos = String(n); X.dados.pnomes = nome ? n + '=' + String(nome).replace(/[;=<>]/g, ' ').slice(0, 30) : ''; X.veiculo = VANS[v].nome + ' · 1 poltrona(s)'; };
    const nA = pn(A, vA)[de], PA = tira(A, vA, de), nB = B ? pn(B, vB)[para] : '', PB = B ? tira(B, vB, para) : null;
    poe(PA, vB, para, nA); if (PB) poe(PB, vA, de, nB);
    await S.setJSON('pedidos', db);
    return json({ ok: true, lista: db.lista, msg: (nA || PA.id) + ' foi para a ' + VANS[vB].nome + ', poltrona ' + para + (PB ? ' e ' + (nB || PB.id) + ' veio para a ' + VANS[vA].nome + ', poltrona ' + de : '') + '.' });
  }
  if (b.acao === 'mover') { // segurar e arrastar no painel: troca o que está em "de" com o que está em "para"
    if (!adm) return json({ erro: 'Senha incorreta.' }, 401);
    const van = vanDe(b.van), de = Number(b.de), para = Number(b.para), T = VANS[van].total;
    if (!(de >= 1 && de <= T && para >= 1 && para <= T) || de === para) return json({ erro: 'Poltronas inválidas.' }, 400);
    bloqDe(db, van); db.fixos = db.fixos || {}; if (!Array.isArray(db.fixos[van])) db.fixos[van] = VANS[van].fixos.slice();
    const tem = (x, n) => daVan(x, van) && nums(x.dados && x.dados.assentos, van).includes(n);
    const occ = (n, nao) => { let r = null; db.lista.forEach((x) => { if (x !== nao && OK.includes(x.status) && tem(x, n)) r = x; }); // mesmo dono que o painel mostra
      if (!r) db.lista.forEach((x) => { if (x !== nao && !r && x.status === 'novo' && tem(x, n)) r = x; }); if (r) return r;
      if (db.fixos[van].includes(n)) return 'f'; if (db.bloqs[van].includes(n)) return 'b'; return null; };
    const A = occ(de); if (!A) return json({ erro: 'A poltrona ' + de + ' está livre: não tem o que mover.' }, 400);
    let B = occ(para, typeof A === 'object' ? A : null);
    if (typeof A === 'object' && tem(A, para)) { // a pessoa já tem a outra poltrona na mesma reserva: só troca entre os dois dela (a não ser que outra reserva confirmada também esteja lá)
      let outra = null; db.lista.forEach((x) => { if (x !== A && OK.includes(x.status) && tem(x, para)) outra = x; }); B = outra;
    }
    if (B && typeof B === 'object' && typeof A === 'object' && tem(A, para) && OK.includes(B.status)) { // a mesma poltrona estava em 2 reservas: vale a que aparece no painel
      const m = pn(A, van); delete m[para]; A.dados.assentos = Object.keys(m).map(Number).sort((a, c) => a - c).join(', '); A.dados.pnomes = pnStr(m);
    }
    if (B === A) B = null;
    const sw = (x) => (x === de ? para : x === para ? de : x), ord = (l) => [...new Set(l)].sort((a, c) => a - c);
    [...new Set([A, B].filter(Boolean))].forEach((c) => {
      if (c === 'f') db.fixos[van] = ord(db.fixos[van].map(sw));
      else if (c === 'b') db.bloqs[van] = ord(db.bloqs[van].map(sw));
      else { const m = pn(c, van), m2 = {}; Object.keys(m).forEach((k) => { m2[sw(Number(k))] = m[k]; }); c.dados.assentos = Object.keys(m2).map(Number).sort((a, c2) => a - c2).join(', '); c.dados.pnomes = pnStr(m2); }
    });
    if (van === '1') db.bloq = db.bloqs['1'];
    await S.setJSON('pedidos', db);
    return json(Object.assign({ ok: true, van, total: T, fixos: db.fixos[van], bloq: db.bloqs[van], lista: db.lista }, mapaDe(db, van)));
  }
  if (b.acao === 'confirmar') { // pedido do site (laranja) → confirmado com os dados revisados no painel
    if (!adm) return json({ erro: 'Senha incorreta.' }, 401);
    const p = db.lista.find((x) => x.id === b.id); if (!p) return json({ erro: 'Pedido não encontrado' }, 404);
    const novos = {}; Object.entries(b.dados || {}).slice(0, 20).forEach(([k, v]) => { novos[limpa(k, 20)] = limpa(v, 300); });
    const dados = Object.assign({}, p.dados || {}, Object.fromEntries(Object.entries(novos).filter(([, v]) => v !== '')));
    const van = vanDe(dados.van); dados.van = van;
    const quer = [...new Set(nums(dados.assentos, van))];
    if (!quer.length) return json({ erro: 'Coloque as poltronas.' }, 400);
    const outros = new Set(fixosDe(db, van)); db.lista.forEach((x) => { if (x !== p && OK.includes(x.status) && daVan(x, van)) nums(x.dados && x.dados.assentos, van).forEach((n) => outros.add(n)); });
    const conflito = quer.filter((n) => outros.has(n));
    if (conflito.length && !b.forcar) return json({ erro: 'A poltrona ' + conflito.join(', ') + ' já está ocupada.', conflito }, 409);
    bloqDe(db, van); db.bloqs[van] = db.bloqs[van].filter((n) => !quer.includes(n)); if (van === '1') db.bloq = db.bloqs['1'];
    dados.assentos = quer.sort((a, c) => a - c).join(', ');
    if (!dados.confirmadoEm && !dados.confirmadoPix) dados.confirmadoEm = new Date().toISOString(); // 31/12: hora da compra p/ o resumo do dia
    p.dados = dados; p.status = 'confirmado'; p.veiculo = VANS[van].nome + ' · ' + quer.length + ' poltrona(s)';
    await S.setJSON('pedidos', db);
    return json({ ok: true, protocolo: p.id, status: p.status, dados });
  }
  if (b.acao === 'addVan') { // 02/01: duplica o modelo de um veículo (micro, van ou executiva) — novo, vazio, na mesma viagem
    if (!adm) return json({ erro: 'Senha incorreta.' }, 401);
    const bs = String(b.base || ''), B = VANS[bs]; if (!B || !B.data) return json({ erro: 'Modelo não encontrado.' }, 404);
    const base = B.base || bs, M = VANS[base] || B, off = vOff(db);
    const id = String(Math.max(...Object.keys(VANS).map(Number).filter((n) => n < 900)) + 1);
    const tipo = base === '23' || /micro/i.test(M.nome) ? 'micro' : base === '16' || /execut/i.test(M.nome) ? 'exec' : 'van';
    const mesmos = Object.keys(VANS).filter((v) => VANS[v].data === B.data && !off.has(v) && (tipo === 'micro' ? /micro/i.test(VANS[v].nome) : tipo === 'exec' ? /execut/i.test(VANS[v].nome) : !/micro|execut|cana/i.test(VANS[v].nome))).length;
    const nome = (tipo === 'micro' ? 'Micro-ônibus ' + (mesmos + 1) + ' · ' + M.total + ' lugares' : tipo === 'exec' ? 'Van Executiva ' + (mesmos + 1) + ' · ' + M.total + ' lugares' : 'Van ' + (mesmos + 1) + ' · ' + M.total + ' lugares') + ' · ' + B.data;
    db.vansExtra = (db.vansExtra || []).concat([{ id, base, data: B.data, nome, em: Date.now() }]); vx(db);
    await S.setJSON('pedidos', db); return json({ ok: true, id, nome, off: [...vOff(db)] });
  }
  if (b.acao === 'excluirVan' || b.acao === 'restaurarVan') { // 02/01: excluir van só se estiver totalmente vazia (dupla confirmação no painel)
    if (!adm) return json({ erro: 'Senha incorreta.' }, 401);
    const v = String(b.van || ''); if (!VANS[v]) return json({ erro: 'Van não encontrada.' }, 404);
    db.vansOff = (db.vansOff || []).filter((x) => x !== v);
    if (b.acao === 'excluirVan') {
      if (b.conf !== 'EXCLUIR') return json({ erro: 'Confirmação inválida.' }, 400);
      const tem = db.lista.filter((p) => daVan(p, v) && p.status !== 'cancelado'), fx = fixosDe(db, v), bq = bloqDe(db, v).filter((n) => !fx.includes(n));
      if (tem.length || bq.length) return json({ erro: 'Não excluí: essa van ainda tem ' + (tem.length ? tem.length + (tem.length > 1 ? ' reservas/pedidos' : ' reserva/pedido') + ' (' + tem.map((p) => p.id).slice(0, 6).join(', ') + ')' : '') + (tem.length && bq.length ? ' e ' : '') + (bq.length ? bq.length + ' poltrona(s) marcada(s) à mão' : '') + '. Tire todo mundo antes.' }, 409);
      db.vansOff.push(v);
    } else if (v === '14') return json({ erro: 'Essa van já foi retirada de vez.' }, 400);
    await S.setJSON('pedidos', db); return json({ ok: true, off: [...vOff(db)] });
  }
  if (b.acao === 'criar') {
    if (!adm) return json({ erro: 'Senha incorreta.' }, 401);
    const dados = {}; Object.entries(b.dados || {}).slice(0, 20).forEach(([k, v]) => { dados[limpa(k, 20)] = limpa(v, 300); });
    if (vanDe(dados.van) === '16' && /^cana/i.test(String(dados.cidade || dados.emb || ''))) dados.bonusFoto = 'Sim · bônus da Van Executiva (sai de Canaã)'; // 30/12
    if (!dados.nome || !dados.tel) return json({ erro: 'Preencha o nome e o WhatsApp.' }, 400);
    const van = vanDe(dados.van); dados.van = van;
    const quer = [...new Set(nums(dados.assentos, van))];
    if (!quer.length) return json({ erro: 'Coloque as poltronas.' }, 400);
    const bloq = bloqDe(db, van), ja = ocupados(db, van, true), conflito = quer.filter((n) => ja.includes(n));
    if (conflito.length && !b.forcar) return json({ erro: 'A poltrona ' + conflito.join(', ') + ' já está ocupada.', conflito }, 409);
    db.bloqs[van] = bloq.filter((n) => !quer.includes(n)); if (van === '1') db.bloq = db.bloqs['1'];
    dados.assentos = quer.sort((a, c) => a - c).join(', ');
    db.seq = (db.seq || 1000) + 1;
    const id = 'GT' + db.seq, status = b.status === 'novo' ? 'novo' : 'confirmado';
    db.lista.unshift({ id, tipo: 'res', veiculo: VANS[van].nome + ' · ' + quer.length + ' poltrona(s)', dados, status, em: new Date().toISOString(), painel: true });
    db.lista = db.lista.slice(0, 2000);
    await S.setJSON('pedidos', db);
    return json({ ok: true, protocolo: id, status });
  }
  if (b.acao === 'status') {
    if (!adm) return json({ erro: 'Senha incorreta.' }, 401);
    const p = db.lista.find((x) => x.id === b.id); if (!p) return json({ erro: 'Pedido não encontrado' }, 404);
    const novo = limpa(b.status, 30);
    if (OK.includes(novo) && !OK.includes(p.status) && !b.forcar) { // não deixa confirmar em cima de poltrona de outra pessoa
      const van = vanDe(p.dados && p.dados.van), outros = new Set(fixosDe(db, van));
      db.lista.forEach((x) => { if (x !== p && OK.includes(x.status) && daVan(x, van)) nums(x.dados && x.dados.assentos, van).forEach((n) => outros.add(n)); });
      const conflito = nums(p.dados && p.dados.assentos, van).filter((n) => outros.has(n));
      if (conflito.length) return json({ erro: 'A poltrona ' + conflito.join(', ') + ' já é de outra pessoa. Use “📝 Preencher com os dados enviados” e escolha outra poltrona.', conflito }, 409);
    }
    if (OK.includes(novo) && !OK.includes(p.status)) { p.dados = p.dados || {}; if (!p.dados.confirmadoEm && !p.dados.confirmadoPix) p.dados.confirmadoEm = new Date().toISOString(); }
    p.status = novo; await S.setJSON('pedidos', db); return json({ ok: true });
  }
  if (b.acao === 'link') { // 🔗 Pix copia e cola + QR Code (Nubank CNPJ) com o valor que falta — NÃO dá baixa sozinho: o Gusthavo confere no banco e lança no financeiro
    if (!adm) return json({ erro: 'Senha incorreta.' }, 401);
    const p = db.lista.find((x) => x.id === b.id); if (!p) return json({ erro: 'Pedido não encontrado' }, 404);
    const valor = Math.round(numBR(b.valor) * 100) / 100;
    if (!(valor >= 1)) return json({ erro: 'Coloque o valor do link.' }, 400);
    const k = Math.random().toString(36).slice(2, 8) + Date.now().toString(36).slice(-4);
    let pix = '', efi = false;
    try { const c = await cobGT([p.id], valor, 'Gusthavo Tour ' + p.id, { parte: k }); pix = c.payload; efi = true; p.efiK = Object.assign(p.efiK || {}, { [k]: { txid: c.txid, payload: c.payload, valor, em: Date.now() } }); } catch (e) { return json({ erro: 'A Efí não respondeu agora. Tente de novo em alguns segundos.' }, 503); } // 01/01: só Efí // 29/12: Pix automático da Efí
    const cartao = /^https:\/\/[^\s<>"]+$/.test(String(b.cartao || '').trim()) ? String(b.cartao).trim().slice(0, 300) : '';
    p.links = (p.links || []).concat([{ k, valor, pix, cartao, em: new Date().toISOString() }]).slice(-10);
    await S.setJSON('pedidos', db);
    return json({ ok: true, id: p.id, url: 'https://capivarinhalove.com.br/sites/gusthavotour/pagar/?k=' + k, pix, valor, cartao, efi });
  }
  if (b.acao === 'vincular') { // 🔗 28/12: o Gusthavo seleciona várias poltronas no painel → um financeiro (número principal), um link só, com desconto
    if (!adm) return json({ erro: 'Senha incorreta.' }, 401);
    const ps = [...new Set(Array.isArray(b.ids) ? b.ids : [])].map((id) => db.lista.find((x) => x.id === id)).filter(Boolean);
    if (ps.length < 1) return json({ erro: 'Reservas não encontradas' }, 404);
    const pf = ps.find((x) => x.id === b.fin) || ps[0], df = pf.dados || {};
    const valor = Math.round(numBR(b.valor) * 100) / 100, bruto = Math.round(numBR(b.bruto) * 100) / 100, desc = b.fixo ? Math.max(0, Math.round(numBR(b.desc) * 100) / 100) : Math.max(0, Math.round((bruto - valor) * 100) / 100);
    if (!(valor >= 1)) return json({ erro: 'Coloque o valor do link.' }, 400);
    const fal = ps.map((p) => { const d = p.dados || {}, t = numBR(d.total), r = (String(d.pago || '').trim() ? numBR(d.pago) : (OK.includes(p.status) ? (numBR(String(d.sinal || '').replace(/\(.*\)/, '')) || t / 2) : 0)); return Math.max(0, t - r); }), F = fal.reduce((a2, c) => a2 + c, 0);
    let resto = Math.round(desc * 100);
    ps.forEach((p, i) => { const d = p.dados = p.dados || {}; d.finId = pf.id; d.telFin = df.tel || ''; d.nomeFin = df.nome || '';
      if (!b.fixo && desc > 0 && F > 0) { const c = i === ps.length - 1 ? resto : Math.round(desc * 100 * fal[i] / F); resto -= c; if (!d.totalOrig) d.totalOrig = d.total || ''; d.descVinc = brl(numBR(d.descVinc) + c / 100); d.total = brl(Math.max(0, numBR(d.total) - c / 100)); const rr = Math.max(0, numBR(d.total) - (numBR(d.pago) || 0)); if (d.restante) d.restante = rr > 0 ? brl(rr) : ''; } });
    const k = Math.random().toString(36).slice(2, 8) + Date.now().toString(36).slice(-4);
    let pix = '';
    try { const c = await cobGT(ps.map((x) => x.id), valor, 'Gusthavo Tour ' + pf.id, { parte: k }); pix = c.payload; pf.efiK = Object.assign(pf.efiK || {}, { [k]: { txid: c.txid, payload: c.payload, valor, em: Date.now() } }); } catch (e) { return json({ erro: 'A Efí não respondeu agora. Tente de novo em alguns segundos.' }, 503); } // 01/01: só Efí
    const qtd = ps.reduce((a2, p) => a2 + Math.max(1, nums(p.dados && p.dados.assentos, vanDe(p.dados && p.dados.van)).length || Number(p.dados && p.dados.pessoas) || 1), 0);
    const assentos = String(b.assentos || '').replace(/[<>"]/g, '').slice(0, 200);
    pf.links = (pf.links || []).concat([{ k, valor, pix, cartao: '', em: new Date().toISOString(), grupo: ps.map((p) => p.id), qtd: Number(b.qtd) || qtd, assentos, bruto: bruto || valor, desc, bonus: String(b.bonus || '').replace(/[<>]/g, '').trim().slice(0, 80), rot: String(b.rot || '').replace(/[<>]/g, '').slice(0, 60), totG: Math.round(numBR(b.totG) * 100) / 100 || 0, pagoG: Math.round(numBR(b.pagoG) * 100) / 100 || 0 }]).slice(-10);
    await S.setJSON('pedidos', db);
    return json({ ok: true, id: pf.id, url: 'https://capivarinhalove.com.br/sites/gusthavotour/pagar/?k=' + k, k, pix, valor, bruto: bruto || valor, desc, qtd: Number(b.qtd) || qtd, lista: ps.map((p) => ({ id: p.id, dados: p.dados, links: p.links })) });
  }
  if (b.acao === 'grupo') { // 💰 conta compartilhada: o Gusthavo lança o total e o recebido do grupo; divide entre as reservas pelo nº de pessoas
    if (!adm) return json({ erro: 'Senha incorreta.' }, 401);
    const ps = (Array.isArray(b.ids) ? b.ids : []).map((id) => db.lista.find((x) => x.id === id)).filter(Boolean);
    if (!ps.length) return json({ erro: 'Reservas não encontradas' }, 404);
    const pes = ps.map((p) => Math.max(1, Number(p.dados && p.dados.pessoas) || nums(p.dados && p.dados.assentos, vanDe(p.dados && p.dados.van)).length || 1)), P = pes.reduce((a2, c) => a2 + c, 0);
    const reparte = (v) => { let resto = Math.round(v * 100); return ps.map((p, i) => { if (i === ps.length - 1) return resto / 100; const c = Math.round(v * 100 * pes[i] / P); resto -= c; return c / 100; }); };
    const T = String(b.total == null ? '' : b.total).trim() !== '' ? reparte(numBR(b.total)) : null, G = reparte(numBR(b.pago));
    ps.forEach((p, i) => { const d = p.dados = p.dados || {}; if (T) d.total = brl(T[i]); d.pago = G[i] || b.pagoFixo ? brl(G[i]) : ''; const t = numBR(d.total); d.restante = t - G[i] > 0 ? brl(t - G[i]) : ''; });
    await S.setJSON('pedidos', db);
    return json({ ok: true, lista: ps.map((p) => ({ id: p.id, dados: p.dados })) });
  }
  if (b.acao === 'editar') { // 💰 financeiro do cliente (total com desconto, quanto recebeu) e nome de quem senta em cada poltrona
    if (!adm) return json({ erro: 'Senha incorreta.' }, 401);
    const p = db.lista.find((x) => x.id === b.id); if (!p) return json({ erro: 'Pedido não encontrado' }, 404);
    const d = p.dados = p.dados || {}, van = vanDe(d.van);
    Object.entries(b.dados || {}).forEach(([k, v]) => { if (['total', 'pago', 'acomp', 'nome', 'tel', 'obs', 'parc', 'forma', 'cobrarEm'].includes(k)) d[k] = limpa(v, 300); });
    if (b.dados && ('total' in b.dados || 'pago' in b.dados)) { const t = numBR(d.total), g = numBR(d.pago); d.restante = t - g > 0 ? brl(t - g) : ''; }
    if (b.assento) { const n = Number(b.assento.n), m = pn(p, van); if (m[n] !== undefined) { m[n] = limpa(b.assento.nome, 30) || m[n]; d.pnomes = pnStr(m); } }
    await S.setJSON('pedidos', db);
    return json(Object.assign({ ok: true, id: p.id, dados: d }, mapaDe(db, van)));
  }
  if (!TIPOS.includes(b.tipo)) return json({ erro: 'Tipo inválido' }, 400);
  const dados = {}; Object.entries(b.dados || {}).slice(0, 20).forEach(([k, v]) => { dados[limpa(k, 20)] = limpa(v, 300); });
  if (vanDe(dados.van) === '16' && /^cana/i.test(String(dados.cidade || dados.emb || ''))) dados.bonusFoto = 'Sim · bônus da Van Executiva (sai de Canaã)'; // 30/12
  const filled = Object.values(dados).filter(Boolean).length; if (filled < 2) return json({ erro: 'Preencha os dados.' }, 400);
  { // 30/12 (Gusthavo): Van Canaã (15) só pra quem embarca em Canaã; quem embarca em Canaã vai na Van Canaã ou na Executiva; Executiva só Canaã, Parauapebas e Marabá
    const vv = vanDe(dados.van), ce = String(dados.cidade || dados.emb || ''), ca = /^cana/i.test(ce);
    if (VANS[vv] && VANS[vv].data === '08/01') {
      if (vv === '15' && !ca) return json({ erro: 'A Van Canaã é só para quem embarca em Canaã dos Carajás. Escolha outra van.' }, 400);
      if (ca && vv !== '15' && vv !== '16') return json({ erro: 'Quem embarca em Canaã vai na Van Canaã ou na Van Executiva.' }, 400);
      if (vv === '16' && ce && !ca && !/^(parauapebas|marab)/i.test(ce)) return json({ erro: 'A Van Executiva sai de Canaã, Parauapebas e Marabá.' }, 400);
    }
  }
  // 30/12: o site manda de novo a mesma reserva (internet caiu / demorou) → devolve a que já foi criada, com o Pix, sem duplicar
  if (dados.ck) {
    const ja = db.lista.find((x) => x.status === 'novo' && x.dados && x.dados.ck === dados.ck && Date.now() - new Date(x.em).getTime() < 3600000);
    if (ja) {
      const v0 = Math.round(numBR(String(ja.dados.sinal || '').replace(/\(.*\)/, '')) * 100) / 100; let ex0 = {};
      if (v0 >= 1) { ex0 = { valor: v0, efiErro: true }; try { const c = await cobGT([ja.id], v0, 'Gusthavo Tour ' + ja.id, { parte: 'reserva' }); ex0 = { valor: v0, pix: c.payload, txid: c.txid, efi: true }; } catch (e) {} } // 01/01: só Efí
      return json({ ok: true, protocolo: ja.id, ocupados: ocupados(db, vanDe(ja.dados.van), false, true), repetido: true, ...ex0 });
    }
  }
  if (dados.cupom) { const c = cupomOk(dados.cupom); if (!c) return json({ erro: 'Cupom inválido. Tire o cupom ou confira o código.' }, 400); if (cupomUsado(db, c, null, dados.tel)) return json({ erro: 'O cupom ' + c + ' já foi usado. Tire o cupom para continuar.' }, 409); dados.cupom = c; }
  const van = vanDe(dados.van); dados.van = van;
  const quer = [...new Set(nums(dados.assentos, van))];
  if (vOff(db).has(van)) return json({ erro: 'Essa van não está mais disponível nesta viagem. Escolha outro veículo.' }, 409); // 02/01
  { const dt0 = VANS[van] && VANS[van].data, mx = CANAA_MAX[dt0]; if (mx && ehCanaa(dados)) { const rs = mx - canaaUsadas(db, dt0); if ((quer.length || 1) > rs) return json({ erro: rs > 0 ? 'Saindo de Canaã dos Carajás só restam ' + rs + (rs === 1 ? ' vaga' : ' vagas') + ' nesta viagem.' : 'As vagas saindo de Canaã dos Carajás acabaram para esta viagem. Fale com a gente no WhatsApp.', canaa: canaaInfo(db) }, 409); } }
  if (dados.assentos !== undefined) {
    if (!quer.length) return json({ erro: 'Escolha pelo menos uma poltrona.' }, 400);
    const ja = ocupados(db, van, false, true), conflito = quer.filter((n) => ja.includes(n));
    if (conflito.length) return json({ erro: 'A poltrona ' + conflito.join(', ') + ' acabou de ser reservada. Escolha outra.', ocupados: ja }, 409);
    dados.assentos = quer.sort((a, b2) => a - b2).join(', ');
  }
  db.seq = (db.seq || 1000) + 1;
  const id = 'GT' + db.seq;
  db.lista.unshift({ id, tipo: b.tipo, veiculo: VANS[van].nome + (b.veiculo ? ' · ' + limpa(b.veiculo, 40) : ''), dados, status: 'novo', em: new Date().toISOString() });
  db.lista = db.lista.slice(0, 2000);
  await S.setJSON('pedidos', db);
  // 27/12: o site já mostra o Pix da reserva (valor da 1ª parcela ou do total que o cliente escolheu)
  const vPix = Math.round(numBR(String(dados.sinal || '').replace(/\(.*\)/, '')) * 100) / 100;
  let extra = vPix >= 1 && vPix <= 20000 ? { valor: vPix, pix: 'x' } : {}; // 01/01: só Pix da Efí (sem Nubank)
  if (extra.pix) { extra = { valor: vPix, efiErro: true }; try { const c = await cobGT([id], vPix, 'Gusthavo Tour ' + id, { parte: 'reserva' }); extra = { valor: vPix, pix: c.payload, txid: c.txid, efi: true }; const p0 = db.lista.find((x) => x.id === id); if (p0) { p0.dados.efiTx = c.txid; await S.setJSON('pedidos', db); } } catch (e) { console.error('gtour efi:', e && e.message); } }
  { const pN = db.lista.find((x) => x.id === id); if (pN) await avisoGTbg('🆕 NOVA RESERVA pelo site (aguardando o Pix)', pN, extra.valor ? '💵 Pix gerado: ' + brl(extra.valor) : ''); }
  return json({ ok: true, protocolo: id, ocupados: ocupados(db, van, false, true), ...extra });
};
