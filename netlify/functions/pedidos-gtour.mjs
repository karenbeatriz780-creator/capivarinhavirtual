// Reservas do site da Gusthavo Tour (excursões) com escolha de poltrona.
//  GET  ?assentos=1                           → poltronas já reservadas (pública: só os números)
//  GET  ?protocolo=GT1001&tel=1234            → o cliente acompanha a própria reserva (status)
//  POST {tipo, veiculo, dados:{..., assentos:'3,4'}} → salva o pedido (a poltrona só fica ocupada quando o Gusthavo confirma) e devolve o protocolo
//  GET  ?admin=1&mapa=1 (x-admin-key)         → mapa das poltronas: marcadas à mão, confirmadas e pedidos pendentes
//  POST {acao:'assentos', bloq:[3,4]} (x-admin-key) → poltronas marcadas como ocupadas à mão no painel
//  GET  ?admin=1  (x-admin-key)               → lista de pedidos (mais novos primeiro)
//  POST {acao:'status', id, status} (x-admin-key) → muda o status; "cancelado" libera as poltronas
import { getStore } from '@netlify/blobs';
const json = (o, s) => new Response(JSON.stringify(o), { status: s || 200, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } });
const TIPOS = ['res'];
const TOTAL = 15;
const FIXOS = [1, 2]; // poltronas da organização (ao lado do motorista)
const limpa = (v, n) => String(v == null ? '' : v).replace(/[<>]/g, '').trim().slice(0, n || 200);
const nums = (s) => String(s || '').split(/[^0-9]+/).map(Number).filter((n) => n >= 1 && n <= TOTAL);
// ocupada = da organização, marcada à mão no painel, ou de reserva CONFIRMADA (pedido novo não bloqueia)
const OK = ['confirmado', 'concluido'];
const ocupados = (db) => {
  const o = new Set(FIXOS.concat(db.bloq || []));
  db.lista.forEach((p) => { if (OK.includes(p.status)) nums(p.dados && p.dados.assentos).forEach((n) => o.add(n)); });
  return [...o].sort((a, b) => a - b);
};
export default async (req) => {
  const S = getStore('gtour'), u = new URL(req.url);
  const senha = (process.env.ADMIN_SENHA || '').trim(), adm = senha && (req.headers.get('x-admin-key') || '') === senha;
  const db = (await S.get('pedidos', { type: 'json' }).catch(() => null)) || { seq: 1000, lista: [] };
  if (req.method === 'GET') {
    if (u.searchParams.get('assentos')) return json({ ok: true, total: TOTAL, ocupados: ocupados(db) });
    if (u.searchParams.get('protocolo')) {
      const pr = limpa(u.searchParams.get('protocolo'), 20).toUpperCase().replace(/\s/g, '');
      const fim = String(u.searchParams.get('tel') || '').replace(/\D/g, '').slice(-4);
      const p = db.lista.find((x) => x.id === pr);
      if (!p || !fim || String((p.dados && p.dados.tel) || '').replace(/\D/g, '').slice(-4) !== fim) return json({ erro: 'Reserva não encontrada. Confira o protocolo e o WhatsApp.' }, 404);
      const d = p.dados || {};
      return json({ ok: true, id: p.id, status: p.status, nome: String(d.nome || '').split(' ')[0], assentos: d.assentos || '', emb: d.emb || '', viagem: d.viagem || '', total: d.total || '', sinal: d.sinal || '', pago: d.pago || '', restante: d.restante || '', pessoas: d.pessoas || '', cidade: d.cidade || '', em: p.em });
    }
    if (!u.searchParams.get('admin')) return json({ ok: true });
    if (!adm) return json({ erro: 'Senha incorreta.' }, 401);
    if (u.searchParams.get('mapa')) {
      const conf = {}, pend = {};
      db.lista.forEach((p) => nums(p.dados && p.dados.assentos).forEach((n) => {
        if (OK.includes(p.status)) conf[n] = p.id;
        else if (p.status === 'novo') (pend[n] = pend[n] || []).push(p.id);
      }));
      return json({ ok: true, total: TOTAL, fixos: FIXOS, bloq: db.bloq || [], conf, pend });
    }
    return json(db.lista);
  }
  if (req.method !== 'POST') return json({ erro: 'Método inválido' }, 405);
  let b; try { b = await req.json(); } catch { return json({ erro: 'Dados inválidos' }, 400); }
  if (b.acao === 'assentos') {
    if (!adm) return json({ erro: 'Senha incorreta.' }, 401);
    db.bloq = [...new Set((Array.isArray(b.bloq) ? b.bloq : []).map(Number).filter((n) => n >= 1 && n <= TOTAL && !FIXOS.includes(n)))].sort((a, c) => a - c);
    await S.setJSON('pedidos', db); return json({ ok: true, bloq: db.bloq, ocupados: ocupados(db) });
  }
  if (b.acao === 'criar') { // reserva feita pelo Gusthavo no painel (já confirmada): gera o protocolo e o comprovante
    if (!adm) return json({ erro: 'Senha incorreta.' }, 401);
    const dados = {}; Object.entries(b.dados || {}).slice(0, 20).forEach(([k, v]) => { dados[limpa(k, 20)] = limpa(v, 300); });
    if (!dados.nome || !dados.tel) return json({ erro: 'Preencha o nome e o WhatsApp.' }, 400);
    const quer = [...new Set(nums(dados.assentos))];
    if (!quer.length) return json({ erro: 'Coloque as poltronas.' }, 400);
    // poltrona marcada à mão (preta, sem nome) pode receber os dados: ela sai da lista "marcada à mão" e vira reserva
    const bloq = db.bloq || [], ja = ocupados(Object.assign({}, db, { bloq: [] })), conflito = quer.filter((n) => ja.includes(n));
    if (conflito.length && !b.forcar) return json({ erro: 'A poltrona ' + conflito.join(', ') + ' já está ocupada.', conflito }, 409);
    db.bloq = bloq.filter((n) => !quer.includes(n));
    dados.assentos = quer.sort((a, c) => a - c).join(', ');
    db.seq = (db.seq || 1000) + 1;
    const id = 'GT' + db.seq, status = b.status === 'novo' ? 'novo' : 'confirmado';
    db.lista.unshift({ id, tipo: 'res', veiculo: quer.length + ' poltrona(s)', dados, status, em: new Date().toISOString(), painel: true });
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
  const quer = [...new Set(nums(dados.assentos))];
  if (dados.assentos !== undefined) {
    if (!quer.length) return json({ erro: 'Escolha pelo menos uma poltrona.' }, 400);
    const ja = ocupados(db), conflito = quer.filter((n) => ja.includes(n));
    if (conflito.length) return json({ erro: 'A poltrona ' + conflito.join(', ') + ' acabou de ser reservada. Escolha outra.', ocupados: ja }, 409);
    dados.assentos = quer.sort((a, b2) => a - b2).join(', ');
  }
  db.seq = (db.seq || 1000) + 1;
  const id = 'GT' + db.seq;
  db.lista.unshift({ id, tipo: b.tipo, veiculo: limpa(b.veiculo, 60), dados, status: 'novo', em: new Date().toISOString() });
  db.lista = db.lista.slice(0, 2000);
  await S.setJSON('pedidos', db);
  return json({ ok: true, protocolo: id, ocupados: ocupados(db) });
};
