import { getStore } from '@netlify/blobs';
import { avisarConfirmadaGT, cobrarSegundaGT, dataDe, diaDe, statusModeloGT, avisarEntradaGT } from './_gtzap.mjs';

// 30/12 (Gusthavo): a cada 10 min
//  1) quem tem reserva confirmada numa viagem que ainda vai acontecer e ainda não recebeu → "Sua reserva está confirmada"
//  2) no dia da viagem, a partir das 7h (Belém) → cobra a 2ª parcela de quem só pagou a 1ª
// Se a Meta recusar um envio, espera 30 min antes de tentar de novo (não fica repetindo erro).
export const config = { schedule: '*/10 * * * *' };
const OK = ['confirmado', 'concluido'];

export async function rodarGT(lim1 = 20, lim2 = 40) {
  const zap = getStore('whatsapp');
  const pausa = await zap.get('gt_pausa', { type: 'json' }).catch(() => null);
  if (pausa && Date.now() < pausa.ate) return { feitos: 0, res: ['pausa'] };
  await statusModeloGT('gt_reserva_confirmada_v2').catch(() => {}); await statusModeloGT('gt_segunda_parcela_v1').catch(() => {});
  const db = await getStore({ name: 'gtour', consistency: 'strong' }).get('pedidos', { type: 'json' }).catch(() => null);
  const lista = (db && db.lista) || [];
  const agora = Date.now(), hojeIni = diaDe(new Date(agora - 3 * 3600e3).toISOString().slice(8, 10) + '/' + new Date(agora - 3 * 3600e3).toISOString().slice(5, 7), agora);
  const horaBelem = new Date(agora - 3 * 3600e3).getUTCHours();
  let feitos = 0; const res = [];
  const parar = async (r) => { if (r === 'erro') { await zap.setJSON('gt_pausa', { ate: Date.now() + 30 * 60e3 }).catch(() => {}); return true; } return false; };
  // 1) confirmadas
  for (const p of lista) {
    if (feitos >= lim1) break;
    if (!OK.includes(p.status)) continue;
    const dia = diaDe(dataDe(p), agora); if (!dia || dia < hojeIni) continue;
    const r = await avisarConfirmadaGT(lista, p); res.push(p.id + ':' + r);
    if (r === 'ok') feitos++;
    if (await parar(r)) break;
  }
  // 2) 2ª parcela no dia da viagem, das 7h às 20h
  if (horaBelem >= 7 && horaBelem < 20) {
    for (const p of lista) {
      if (feitos >= lim2) break;
      if (!OK.includes(p.status) || diaDe(dataDe(p), agora) !== hojeIni) continue;
      const r = await cobrarSegundaGT(lista, p); res.push(p.id + ':cob:' + r);
      if (r === 'ok') feitos++;
      if (await parar(r)) break;
    }
  }
  try { await statusModeloGT('gt_entrada_confirmada_v1'); const pend = ((await zap.list({ prefix: 'gtent_pend_' })).blobs || []).slice(0, 10); for (const b0 of pend) { const v = await zap.get(b0.key, { type: 'json' }).catch(() => null); if (v && v.ids) res.push('ent:' + await avisarEntradaGT(v.ids)); } } catch (e) {}
  console.log('gt-zap:', res.filter((x) => !/:ja$|:sem$/.test(x)).join(' '));
  return { feitos, res };
}
export default async () => { const r = await rodarGT(); return new Response('ok ' + r.feitos); };
