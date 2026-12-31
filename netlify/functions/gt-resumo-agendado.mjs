import { getStore } from '@netlify/blobs';
import { textoResumoDia } from './pedidos-gtour.mjs';
import { enviarTexto } from './_zap.mjs';
// 31/12 (Gusthavo): todo dia às 19h (Belém) → resumo do dia: compras novas por van e por poltrona + lotação, nos 2 números dele
export const config = { schedule: '0 22 * * *' };
export async function mandarResumo(titulo) {
  const db = await getStore({ name: 'gtour', consistency: 'strong' }).get('pedidos', { type: 'json' }).catch(() => null);
  if (!db) return '';
  const agora = Date.now(), b = new Date(agora - 3 * 3600e3); b.setUTCHours(0, 0, 0, 0);
  const desde = b.getTime() + 3 * 3600e3; // 00h00 de hoje em Belém
  const dia = new Date(agora - 3 * 3600e3).toISOString().slice(0, 10).split('-').reverse().slice(0, 2).join('/');
  const hora = new Date(agora - 3 * 3600e3).toISOString().slice(11, 16);
  const txt = (titulo || '📋 Gusthavo Tour · resumo do dia') + ' ' + dia + ' (até ' + hora + ')\n\n' + textoResumoDia(db, desde, agora + 1);
  for (const n of ['5591988039960', '5594991156831']) await enviarTexto(n, txt.slice(0, 4000)).catch(() => {});
  return txt;
}
export default async () => { const t = await mandarResumo(); console.log('resumo:', t.replace(/\n/g, ' | ')); return new Response('ok'); };
