// 29/12: Pix automático da Gusthavo Tour pela Efí (mesma conta da Capivarinha).
// A cobrança fica ligada às reservas (efi-txid → { gt: [ids] }); quando cai, o webhook (ou a consulta do site) lança o pago e confirma.
import { getStore } from '@netlify/blobs';
import { cobrancaEfi, obterToken, efiRequest } from './_efi.mjs';
const OK = ['confirmado', 'concluido'];
const numBR = (v) => { const x = String(v == null ? '' : v).replace(/[^0-9.,]/g, ''); if (x.indexOf(',') < 0 && /\.\d{1,2}$/.test(x)) return Number(x) || 0; return Number(x.replace(/\./g, '').replace(',', '.')) || 0; };
const brl = (v) => 'R$ ' + Number(v || 0).toLocaleString('pt-BR', { minimumFractionDigits: Number(v) % 1 ? 2 : 0, maximumFractionDigits: 2 });
const nums = (s) => String(s || '').split(/[^0-9]+/).filter(Boolean).map(Number);
const recebido = (p) => { const d = p.dados || {}; if (String(d.pago == null ? '' : d.pago).trim() !== '') return numBR(d.pago); if (!OK.includes(p.status)) return 0; const t = numBR(d.total); return numBR(String(d.sinal || '').replace(/\(.*\)/, '')) || t / 2; };

// 01/01 (Gusthavo): TUDO pela Efí. Tenta 3 vezes antes de desistir; se mesmo assim falhar, avisa no WhatsApp dele (o site não cai mais no Pix do Nubank).
export async function cobGT(ids, valor, desc, extra) {
  let err;
  for (let t = 0; t < 3; t++) {
    try { const r = await cobrancaEfi('GT:' + ids[0], valor, desc, Object.assign({ gt: ids }, extra || {})); if (r && r.payload) return r; err = new Error('Efí sem payload'); } catch (e) { err = e; }
    await new Promise((r) => setTimeout(r, t === 0 ? 700 : 1600));
  }
  console.error('gtour efi falhou 3x:', ids.join(','), valor, err && err.message);
  try { const { enviarTexto } = await import('./_zap.mjs'); const txt = '⚠️ Gusthavo Tour · a Efí não gerou o Pix (3 tentativas)\n🔖 ' + ids.join(', ') + ' · ' + brl(valor) + '\nO cliente viu "tente de novo" (não foi para o Nubank). Se ele chamar, gere o link no painel.\nErro: ' + String((err && err.message) || '').slice(0, 160); await Promise.race([Promise.all(['5591988039960', '5594991156831'].map((n) => enviarTexto(n, txt))), new Promise((r) => setTimeout(r, 4000))]); } catch (e) {}
  throw err || new Error('Efí indisponível');
}


// 29/12 (Gusthavo): aviso no WhatsApp dele (final 60) a cada reserva nova e a cada Pix confirmado
export async function avisoGT(titulo, p, extra) {
  try {
    // 30/12: vai pro pessoal (final 60) e pro corporativo da Gusthavo Tour (final 31)
    const d = (p && p.dados) || {}, ns = [String(process.env.ZAP_ADMIN || '5591988039960'), '5594991156831'].map((x) => x.replace(/\D/g, ''));
    const tel = String(d.tel || '').replace(/\D/g, '');
    const linhas = [titulo, '', '👤 ' + (d.nome || '—'), '📱 ' + (d.tel || '—') + (tel.length >= 10 ? '\nhttps://wa.me/' + (tel.length <= 11 ? '55' + tel : tel) : ''),
      '🚐 ' + (p.veiculo || '') + (d.assentos ? ' · poltrona(s) ' + d.assentos : ''), d.emb ? '📍 ' + d.emb : '', d.total ? '💰 Total ' + d.total + (d.pago ? ' · pago ' + d.pago : '') : '', extra || '', '🔖 ' + p.id];
    const { enviarTexto } = await import('./_zap.mjs');
    let lot = ''; try { const dm = String(p.veiculo || '').match(/(\d{2}\/\d{2})/); if (dm) { const { textoLotacao } = await import('./pedidos-gtour.mjs'); const db0 = await getStore({ name: 'gtour', consistency: 'strong' }).get('pedidos', { type: 'json' }); lot = db0 ? textoLotacao(db0, dm[1]) : ''; } } catch (e) {}
    const txt = linhas.filter(Boolean).join('\n') + (lot ? '\n\n' + lot : '');
    await Promise.race([Promise.all(ns.map((n) => enviarTexto(n, txt))), new Promise((r) => setTimeout(r, 6000))]);
  } catch (e) { console.error('aviso GT:', e && e.message); }
}
// 30/12: entrada antecipada do Poço Azul (R$ 90 por pessoa) também pelo Pix automático da Efí
export async function cobANT(ids, valor, desc) { return cobrancaEfi('ANT:' + ids[0], valor, desc, { ant: ids }); }
export async function aplicarANT(map, txid, valorPix, e2e) {
  const S = getStore({ name: 'gtour', consistency: 'strong' });
  const A = await S.get('antecipadas', { type: 'json' }).catch(() => null);
  if (!A || !Array.isArray(A.lista)) return { ok: false };
  const xs = (map.ant || []).map((id) => A.lista.find((y) => y.id === id)).filter(Boolean);
  if (!xs.length) return { ok: false };
  if (xs.every((x) => x.status === 'pago' && x.txid === txid)) return { ok: true, repetido: true };
  xs.forEach((x) => { x.status = 'pago'; x.pagoEm = Date.now(); x.txid = txid; x.e2e = e2e || null; x.via = 'efi'; });
  await S.setJSON('antecipadas', A);
  const m = getStore('efi-txid'); await m.setJSON(txid, Object.assign({}, map, { pago: true, pagoEm: Date.now() })).catch(() => {});
  try { await Promise.race([fetch('https://capivarinhalove.com.br/.netlify/functions/gt-aviso-background', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ tipo: 'ant', ids: xs.map((x) => x.id) }) }), new Promise((r) => setTimeout(r, 2500))]); } catch (e) {}
  return { ok: true, ids: xs.map((x) => x.id) };
}
// 30/12: os avisos vão pra uma função em segundo plano (a reserva/o Pix respondem na hora, sem esperar o WhatsApp)
export async function avisoGTbg(titulo, p, extra, cliente) {
  try {
    await Promise.race([fetch('https://capivarinhalove.com.br/.netlify/functions/gt-aviso-background', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ titulo, id: p.id, extra: extra || '', cliente: !!cliente }) }), new Promise((r) => setTimeout(r, 2500))]);
  } catch (e) { console.error('aviso GT bg:', e && e.message); }
}
// lança o Pix nas reservas (dividido pelo que falta em cada uma) — não lança 2x o mesmo txid
export async function aplicarGT(map, txid, valorPix, e2e) {
  if (map && map.ant && !map.gt) return aplicarANT(map, txid, valorPix, e2e);
  const S = getStore({ name: 'gtour', consistency: 'strong' });
  const db = (await S.get('pedidos', { type: 'json' }).catch(() => null));
  if (!db || !Array.isArray(db.lista)) return { ok: false };
  const ps = (map.gt || []).map((id) => db.lista.find((x) => x.id === id)).filter(Boolean);
  if (!ps.length) return { ok: false };
  const V = numBR(valorPix) || Number(map.valor) || 0;
  if (ps.some((p) => ((p.dados || {}).pagosEfi || []).some((x) => x.txid === txid))) return { ok: true, repetido: true };
  const fal = ps.map((p) => Math.max(0, numBR((p.dados || {}).total) - recebido(p))), F = fal.reduce((a, c) => a + c, 0);
  let resto = Math.round(V * 100);
  ps.forEach((p, i) => {
    const d = p.dados = p.dados || {};
    const c = i === ps.length - 1 ? resto : Math.round(V * 100 * (F > 0 ? fal[i] / F : 1 / ps.length)); resto -= c;
    const base = recebido(p);
    d.pago = brl(Math.round((base + c / 100) * 100) / 100);
    d.pagosEfi = (d.pagosEfi || []).concat([{ txid, valor: c / 100, em: new Date().toISOString(), e2e: e2e || null }]).slice(-10);
    delete d.parc;
    if (p.status === 'novo') {
      const van = String(d.van || '1'), meus = nums(d.assentos);
      const tomado = db.lista.some((o) => o !== p && OK.includes(o.status) && String((o.dados || {}).van || '1') === van && nums((o.dados || {}).assentos).some((n) => meus.includes(n)));
      if (tomado) d.alertaPix = 'Pagou pelo Pix, mas a poltrona já é de outra reserva confirmada. Troque a poltrona e confirme.';
      else { p.status = 'confirmado'; d.confirmadoPix = new Date().toISOString(); }
    }
  });
  await S.setJSON('pedidos', db);
  for (const p of ps) await avisoGTbg(p.status === 'confirmado' && (p.dados || {}).confirmadoPix && !(p.dados.pagosEfi || []).slice(0, -1).length ? '✅ RESERVA CONFIRMADA (Pix recebido)' : (p.dados || {}).alertaPix ? '⚠️ Pix recebido, mas a poltrona já é de outra reserva' : '💰 Pagamento recebido', p, '💵 Pix de agora: ' + brl(((p.dados.pagosEfi || []).slice(-1)[0] || {}).valor || 0), p.status === 'confirmado');
  const m = getStore('efi-txid'); await m.setJSON(txid, Object.assign({}, map, { pago: true, pagoEm: Date.now() })).catch(() => {});
  return { ok: true, ids: ps.map((p) => p.id), status: ps.map((p) => p.status) };
}

// consulta direta na Efí (plano B do webhook), no máximo a cada 8 s por cobrança
export async function conferirGT(txid) {
  const m = getStore('efi-txid'); const map = await m.get(txid, { type: 'json' }).catch(() => null);
  if (!map || !(map.gt || map.ant)) return { achou: false };
  if (map.pago) return { achou: true, pago: true, ids: map.gt || map.ant };
  if (map.chk && Date.now() - map.chk < 8000) return { achou: true, pago: false };
  map.chk = Date.now(); await m.setJSON(txid, map).catch(() => {});
  try {
    const tk = await obterToken();
    const r = await efiRequest('/v2/cob/' + encodeURIComponent(txid), { token: tk });
    if (r.ok && r.data && String(r.data.status || '').toUpperCase() === 'CONCLUIDA') {
      const px = Array.isArray(r.data.pix) && r.data.pix[0] ? r.data.pix[0] : {};
      await aplicarGT(map, txid, px.valor || (r.data.valor && r.data.valor.original), px.endToEndId);
      return { achou: true, pago: true, ids: map.gt || map.ant };
    }
  } catch (e) {}
  return { achou: true, pago: false };
}
