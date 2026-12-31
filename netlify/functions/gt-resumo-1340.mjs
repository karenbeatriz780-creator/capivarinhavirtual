import { getStore } from '@netlify/blobs';
import { mandarResumo } from './gt-resumo-agendado.mjs';
// 31/12 (Gusthavo): resumo de agora (13h40 ou logo depois do deploy) — só 1 vez, só nesse dia
export const config = { schedule: '41,43,45,47,50 16 31 12 *' };
export default async () => {
  if (new Date().toISOString().slice(0, 10) !== '2026-12-31') return new Response('fora do dia');
  const z = getStore('whatsapp'); if (await z.get('gt_resumo_3112', { type: 'text' }).catch(() => null)) return new Response('ja');
  await z.set('gt_resumo_3112', String(Date.now()));
  const t = await mandarResumo(); console.log('resumo 13h40:', t.replace(/\n/g, ' | ')); return new Response('ok');
};
