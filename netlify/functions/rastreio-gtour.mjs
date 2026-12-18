// Rastreio ao vivo da excursão Gusthavo Tour.
//  GET                                  → posição da van (pública)
//  GET                                  → também traz os passageiros que liberaram a localização (todo o grupo vê)
//  POST {tipo:'van', lat, lng, ...} (x-admin-key) → o Gusthavo (na van) manda a posição
//  POST {tipo:'pass', id, nome, lat, lng} → o passageiro manda a própria posição (o grupo todo vê)
//  POST {tipo:'sair', id}               → o passageiro para de compartilhar (apaga a posição)
//  POST {acao:'limpar'} (x-admin-key)   → apaga todas as posições dos passageiros
import { getStore } from '@netlify/blobs';
const json = (o, s) => new Response(JSON.stringify(o), { status: s || 200, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } });
const VALE = 3 * 3600 * 1000; // posição mais velha que 3 h some do mapa
const num = (v, a, b) => { const n = Number(v); return isFinite(n) && n >= a && n <= b ? n : null; };
const idOk = (s) => /^[a-z0-9]{8,32}$/i.test(String(s || ''));
const ponto = (b) => {
  const lat = num(b.lat, -90, 90), lng = num(b.lng, -180, 180);
  if (lat == null || lng == null) return null;
  return { lat, lng, acc: num(b.acc, 0, 100000), vel: num(b.vel, 0, 100), dir: num(b.dir, 0, 360), em: Date.now() };
};

export default async (req) => {
  const S = getStore('gtour_rastreio');
  const senha = (process.env.ADMIN_SENHA || '').trim();
  const adm = !!senha && (req.headers.get('x-admin-key') || '') === senha;
  const u = new URL(req.url);

  if (req.method === 'GET') {
    const van = await S.get('van', { type: 'json' }).catch(() => null);
    const out = { ok: true, van: van && Date.now() - van.em < VALE ? van : null, agora: Date.now() };
    if (u.searchParams.get('admin') && !adm) return json({ erro: 'Senha incorreta.' }, 401);
    // 18/12: os passageiros que liberaram a localização aparecem pra todo mundo do grupo (e pro motorista)
    const { blobs } = await S.list({ prefix: 'p_' });
    const ps = await Promise.all(blobs.map((b) => S.get(b.key, { type: 'json' }).catch(() => null)));
    out.passageiros = ps.filter((p) => p && Date.now() - p.em < VALE).map((p) => ({ id: p.id, nome: p.nome, lat: p.lat, lng: p.lng, em: p.em }));
    return json(out);
  }

  let b = {}; try { b = await req.json(); } catch (e) { return json({ erro: 'pedido inválido' }, 400); }
  if (b.tipo === 'van') {
    if (!adm) return json({ erro: 'Senha incorreta.' }, 401);
    const p = ponto(b); if (!p) return json({ erro: 'posição inválida' }, 400);
    await S.setJSON('van', p); return json({ ok: true });
  }
  if (b.tipo === 'pass') {
    if (!idOk(b.id)) return json({ erro: 'id inválido' }, 400);
    const p = ponto(b); if (!p) return json({ erro: 'posição inválida' }, 400);
    p.id = b.id; p.nome = String(b.nome || 'Passageiro').replace(/[<>]/g, '').trim().slice(0, 40) || 'Passageiro';
    await S.setJSON('p_' + b.id, p); return json({ ok: true });
  }
  if (b.tipo === 'sair') {
    if (!idOk(b.id)) return json({ erro: 'id inválido' }, 400);
    await S.delete('p_' + b.id).catch(() => {}); return json({ ok: true });
  }
  if (b.acao === 'limpar') {
    if (!adm) return json({ erro: 'Senha incorreta.' }, 401);
    const { blobs } = await S.list({ prefix: 'p_' });
    await Promise.all(blobs.map((x) => S.delete(x.key).catch(() => {})));
    return json({ ok: true, apagados: blobs.length });
  }
  return json({ erro: 'ação inválida' }, 400);
};
