// Agenda de aulas do Cleilson Fernandes (Instrutor de Direção) — exemplo da capivarinha.sites.
//  GET                      → horários ocupados e dias bloqueados (próximos 45 dias)
//  POST {nome,tel,cat,data,hora}  → reserva o horário (fica guardado) → o site abre o WhatsApp pra confirmar
//  GET  ?admin=1  (x-admin-key)  → todas as reservas
//  POST {acao:'cancelar'|'bloquear'|'liberar', data, hora?} (x-admin-key)
import { getStore } from '@netlify/blobs';
const json = (o, s) => new Response(JSON.stringify(o), { status: s || 200, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } });
const SEMANA = { 1: ['07:00', '08:00', '09:00', '10:00', '14:00', '15:00', '16:00', '17:00'], 6: ['07:00', '08:00', '09:00', '10:00', '11:00'] };
[2, 3, 4, 5].forEach((d) => { SEMANA[d] = SEMANA[1]; });
const SIMULAR = true; // exemplo: alguns horários já aparecem ocupados pra agenda parecer real (desligar quando for do cliente)
const hojeBR = () => new Date(Date.now() - 3 * 3600000);
const iso = (d) => d.toISOString().slice(0, 10);
function horarios(data) { const d = new Date(data + 'T12:00:00Z'); return SEMANA[d.getUTCDay()] || []; }
function simulados(data) {
  if (!SIMULAR) return [];
  let h = 0; for (const c of data) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return horarios(data).filter((x, i) => ((h >> (i * 3)) & 7) < 3);
}
export default async (req) => {
  const S = getStore('cleilson'), u = new URL(req.url);
  const db = (await S.get('agenda', { type: 'json' }).catch(() => null)) || { reservas: [], bloqueados: [] };
  const senha = (process.env.ADMIN_SENHA || '').trim(), adm = senha && (req.headers.get('x-admin-key') || '') === senha;
  const hoje = iso(hojeBR());
  if (req.method === 'GET') {
    if (u.searchParams.get('admin')) { if (!adm) return json({ erro: 'Senha incorreta.' }, 401); return json(db); }
    const ocupados = {}, ini = hojeBR();
    for (let i = 0; i < 45; i++) {
      const d = iso(new Date(ini.getTime() + i * 86400000));
      const o = simulados(d).concat(db.reservas.filter((r) => r.data === d).map((r) => r.hora));
      if (o.length) ocupados[d] = [...new Set(o)];
    }
    return json({ hoje, agora: hojeBR().toISOString().slice(11, 16), semana: SEMANA, ocupados, bloqueados: db.bloqueados.filter((d) => d >= hoje) });
  }
  let b = {}; try { b = await req.json(); } catch (e) { return json({ erro: 'pedido inválido' }, 400); }
  if (b.acao) {
    if (!adm) return json({ erro: 'Senha incorreta.' }, 401);
    if (b.acao === 'cancelar') db.reservas = db.reservas.filter((r) => !(r.data === b.data && r.hora === b.hora));
    else if (b.acao === 'bloquear' && /^\d{4}-\d\d-\d\d$/.test(b.data) && db.bloqueados.indexOf(b.data) < 0) db.bloqueados.push(b.data);
    else if (b.acao === 'liberar') db.bloqueados = db.bloqueados.filter((d) => d !== b.data);
    await S.setJSON('agenda', db); return json({ ok: true });
  }
  const nome = String(b.nome || '').trim().slice(0, 60), tel = String(b.tel || '').replace(/\D/g, '').slice(-11);
  const cat = ['A', 'B', 'AB'].indexOf(b.cat) >= 0 ? b.cat : '', data = String(b.data || ''), hora = String(b.hora || '');
  if (nome.length < 2 || tel.length < 10 || !cat) return json({ erro: 'Preencha nome, WhatsApp e categoria.' }, 400);
  if (!/^\d{4}-\d\d-\d\d$/.test(data) || data < hoje || horarios(data).indexOf(hora) < 0) return json({ erro: 'Horário inválido.' }, 400);
  if (data === hoje && hora <= hojeBR().toISOString().slice(11, 16)) return json({ erro: 'Esse horário já passou.' }, 400);
  if (db.bloqueados.indexOf(data) >= 0 || simulados(data).indexOf(hora) >= 0 || db.reservas.some((r) => r.data === data && r.hora === hora)) return json({ erro: 'Esse horário acabou de ser ocupado. Escolha outro.' }, 409);
  if (db.reservas.filter((r) => r.tel === tel && r.data >= hoje).length >= 3) return json({ erro: 'Você já tem 3 aulas marcadas. Fale com o instrutor no WhatsApp.' }, 429);
  db.reservas.push({ nome, tel, cat, data, hora, em: Date.now() });
  db.reservas = db.reservas.filter((r) => r.data >= iso(new Date(Date.now() - 30 * 86400000)));
  await S.setJSON('agenda', db);
  return json({ ok: true });
};
