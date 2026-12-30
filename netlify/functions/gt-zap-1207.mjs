import { getStore } from '@netlify/blobs';
import { rodarGT } from './gt-zap-agendado.mjs';
import { statusModeloGT } from './_gtzap.mjs';
import { enviarTexto } from './_zap.mjs';
// 30/12 (Gusthavo): disparo das confirmações às 12h07 (Belém) + relatório nos 2 números dele. Só roda nesse dia.
export const config = { schedule: '7 15 30 12 *' };
export default async () => {
  if (new Date().toISOString().slice(0, 10) !== '2026-12-30') return new Response('fora do dia');
  await getStore('whatsapp').delete('gt_pausa').catch(() => {});
  const m1 = await statusModeloGT('gt_reserva_confirmada_v1', true, true), m2 = await statusModeloGT('gt_reserva_confirmada_v2', true);
  const r = await rodarGT(80, 0);
  const ok = r.res.filter((x) => /:ok$/.test(x)).length, esp = r.res.filter((x) => /:espera$/.test(x)).length, er = r.res.filter((x) => /:erro$/.test(x)).length;
  const txt = '🚐 *Gusthavo Tour · confirmações de 12h07*\n\n✅ Enviadas agora: ' + ok + (esp ? '\n⏳ Esperando o modelo da Meta: ' + esp : '') + (er ? '\n⚠️ Recusadas pela Meta: ' + er : '') +
    '\n\nModelo confirmação v1: ' + m1 + '\nModelo confirmação v2: ' + m2 + '\n\nDetalhes na aba 🤖 WhatsApp do painel.';
  for (const n of ['5591988039960', '5594991156831']) await enviarTexto(n, txt).catch(() => {});
  console.log('gt-zap-1207:', txt.replace(/\n/g, ' | '));
  return new Response('ok');
};
