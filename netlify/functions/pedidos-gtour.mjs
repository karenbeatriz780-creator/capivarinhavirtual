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
import { getStore } from '@netlify/blobs';
const json = (o, s) => new Response(JSON.stringify(o), { status: s || 200, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } });
const TIPOS = ['res'];
const VANS = { '1': { total: 15, fixos: [1, 2], nome: 'Van 1 · 15 lugares' }, '2': { total: 20, fixos: [1, 2], nome: 'Van 2 · 20 lugares', inicio: [13] }, '3': { total: 20, fixos: [], nome: 'Van 3 · 20 lugares' } };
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
const daVan = (p, van) => vanDe(p.dados && p.dados.van) === van;
const ocupados = (db, van, semBloq) => {
  const o = new Set(VANS[van].fixos.concat(semBloq ? [] : bloqDe(db, van)));
  db.lista.forEach((p) => { if (OK.includes(p.status) && daVan(p, van)) nums(p.dados && p.dados.assentos, van).forEach((n) => o.add(n)); });
  return [...o].sort((a, b) => a - b);
};
export default async (req) => {
  const S = getStore('gtour'), u = new URL(req.url);
  const senha = (process.env.ADMIN_SENHA || '').trim(), adm = senha && (req.headers.get('x-admin-key') || '') === senha;
  const db = (await S.get('pedidos', { type: 'json' }).catch(() => null)) || { seq: 1000, lista: [] };
  if (req.method === 'GET') {
    const van = vanDe(u.searchParams.get('van'));
    if (u.searchParams.get('vans')) return json({ ok: true, vans: Object.keys(VANS).map((k) => ({ van: k, nome: VANS[k].nome, total: VANS[k].total, livres: VANS[k].total - ocupados(db, k).length })) });
    if (u.searchParams.get('assentos')) { // + primeiro nome de quem já tem a poltrona confirmada (o Gusthavo pediu para aparecer no mapa)
      const nomes = {}; VANS[van].fixos.concat(bloqDe(db, van)).forEach((n) => { nomes[n] = 'Organização'; });
      db.lista.forEach((p) => { if (OK.includes(p.status) && daVan(p, van)) { const nm = String((p.dados && p.dados.nome) || '').trim().split(/\s+/)[0] || 'Reservada'; nums(p.dados && p.dados.assentos, van).forEach((n) => { nomes[n] = nm.slice(0, 12); }); } });
      return json({ ok: true, van, total: VANS[van].total, ocupados: ocupados(db, van), nomes });
    }
    if (u.searchParams.get('protocolo')) {
      const pr = limpa(u.searchParams.get('protocolo'), 20).toUpperCase().replace(/\s/g, '');
      const fim = String(u.searchParams.get('tel') || '').replace(/\D/g, '').slice(-4);
      const p = db.lista.find((x) => x.id === pr);
      if (!p || !fim || String((p.dados && p.dados.tel) || '').replace(/\D/g, '').slice(-4) !== fim) return json({ erro: 'Reserva não encontrada. Confira o protocolo e o WhatsApp.' }, 404);
      const d = p.dados || {};
      return json({ ok: true, id: p.id, status: p.status, nome: String(d.nome || '').split(' ')[0], assentos: d.assentos || '', van: VANS[vanDe(d.van)].nome, emb: d.emb || '', viagem: d.viagem || '', total: d.total || '', sinal: d.sinal || '', pago: d.pago || '', restante: d.restante || '', pessoas: d.pessoas || '', cidade: d.cidade || '', em: p.em });
    }
    if (!u.searchParams.get('admin')) return json({ ok: true });
    if (!adm) return json({ erro: 'Senha incorreta.' }, 401);
    if (u.searchParams.get('mapa')) {
      const conf = {}, pend = {};
      db.lista.forEach((p) => { if (!daVan(p, van)) return; nums(p.dados && p.dados.assentos, van).forEach((n) => {
        if (OK.includes(p.status)) conf[n] = p.id;
        else if (p.status === 'novo') (pend[n] = pend[n] || []).push(p.id);
      }); });
      return json({ ok: true, van, total: VANS[van].total, fixos: VANS[van].fixos, bloq: bloqDe(db, van), conf, pend });
    }
    return json(db.lista);
  }
  if (req.method !== 'POST') return json({ erro: 'Método inválido' }, 405);
  let b; try { b = await req.json(); } catch { return json({ erro: 'Dados inválidos' }, 400); }
  if (b.acao === 'assentos') {
    if (!adm) return json({ erro: 'Senha incorreta.' }, 401);
    const van = vanDe(b.van); bloqDe(db, van);
    db.bloqs[van] = [...new Set((Array.isArray(b.bloq) ? b.bloq : []).map(Number).filter((n) => n >= 1 && n <= VANS[van].total && !VANS[van].fixos.includes(n)))].sort((a, c) => a - c);
    if (van === '1') db.bloq = db.bloqs['1'];
    await S.setJSON('pedidos', db); return json({ ok: true, van, bloq: db.bloqs[van], ocupados: ocupados(db, van) });
  }
  if (b.acao === 'criar') {
    if (!adm) return json({ erro: 'Senha incorreta.' }, 401);
    const dados = {}; Object.entries(b.dados || {}).slice(0, 20).forEach(([k, v]) => { dados[limpa(k, 20)] = limpa(v, 300); });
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
    p.status = limpa(b.status, 30); await S.setJSON('pedidos', db); return json({ ok: true });
  }
  if (!TIPOS.includes(b.tipo)) return json({ erro: 'Tipo inválido' }, 400);
  const dados = {}; Object.entries(b.dados || {}).slice(0, 20).forEach(([k, v]) => { dados[limpa(k, 20)] = limpa(v, 300); });
  const filled = Object.values(dados).filter(Boolean).length; if (filled < 2) return json({ erro: 'Preencha os dados.' }, 400);
  const van = vanDe(dados.van); dados.van = van;
  const quer = [...new Set(nums(dados.assentos, van))];
  if (dados.assentos !== undefined) {
    if (!quer.length) return json({ erro: 'Escolha pelo menos uma poltrona.' }, 400);
    const ja = ocupados(db, van), conflito = quer.filter((n) => ja.includes(n));
    if (conflito.length) return json({ erro: 'A poltrona ' + conflito.join(', ') + ' acabou de ser reservada. Escolha outra.', ocupados: ja }, 409);
    dados.assentos = quer.sort((a, b2) => a - b2).join(', ');
  }
  db.seq = (db.seq || 1000) + 1;
  const id = 'GT' + db.seq;
  db.lista.unshift({ id, tipo: b.tipo, veiculo: VANS[van].nome + (b.veiculo ? ' · ' + limpa(b.veiculo, 40) : ''), dados, status: 'novo', em: new Date().toISOString() });
  db.lista = db.lista.slice(0, 2000);
  await S.setJSON('pedidos', db);
  return json({ ok: true, protocolo: id, ocupados: ocupados(db, van) });
};
