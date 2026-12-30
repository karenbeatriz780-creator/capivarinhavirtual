import { getStore } from '@netlify/blobs';
import { rodarGT } from './gt-zap-agendado.mjs';
import { statusModeloGT, dataDe, diaDe } from './_gtzap.mjs';
import { enviarTexto } from './_zap.mjs';
import { textoLotacao } from './pedidos-gtour.mjs';
// 30/12 (Gusthavo): disparo das confirmações + relatório detalhado nos 2 números dele (12h07 e 12h14). Só roda nesse dia.
export const config = { schedule: '7,14,24 15 30 12 *' };
const OK = ['confirmado', 'concluido'];
export default async () => {
  if (new Date().toISOString().slice(0, 10) !== '2026-12-30') return new Response('fora do dia');
  const zap = getStore('whatsapp');
  await zap.delete('gt_pausa').catch(() => {});
  const m1 = await statusModeloGT('gt_reserva_confirmada_v1', true, true), m2 = await statusModeloGT('gt_reserva_confirmada_v2', true);
  const r = await rodarGT(80, 0);
  const db = await getStore({ name: 'gtour', consistency: 'strong' }).get('pedidos', { type: 'json' }).catch(() => null);
  const hoje = Date.now() - 864e5;
  const fut = ((db && db.lista) || []).filter((p) => OK.includes(p.status) && diaDe(dataDe(p)) >= hoje);
  const novos = ((db && db.lista) || []).filter((p) => p.status === 'novo' && diaDe(dataDe(p)) >= hoje).length;
  const lin = [];
  let rec = 0, sem = 0;
  for (const p of fut) {
    const f = await zap.get('gtconf_' + p.id, { type: 'json' }).catch(() => null), d = p.dados || {};
    const tel = String(d.tel || '').replace(/\D/g, '');
    if (f) { rec++; lin.push('✅ ' + String(d.nome || '').split(' ')[0] + ' · ' + dataDe(p) + ' · ' + new Date(f.em - 3 * 3600e3).toISOString().slice(11, 16) + (f.via ? ' (' + f.via + ')' : '')); }
    else { if (tel.length < 10) sem++; lin.push('⏳ ' + String(d.nome || '').split(' ')[0] + ' · ' + dataDe(p) + (tel.length < 10 ? ' · sem WhatsApp' : ' · ainda não')); }
  }
  const ok = r.res.filter((x) => /:ok$/.test(x)).length;
  const txt = '🚐 *Gusthavo Tour · confirmações*\n\nReservas confirmadas de viagens futuras: ' + fut.length + '\n✅ Já receberam a confirmação: ' + rec + (ok ? ' (' + ok + ' agora)' : '') + '\n⏳ Faltam: ' + (fut.length - rec) + (sem ? ' (' + sem + ' sem WhatsApp no cadastro)' : '') +
    (novos ? '\n🟡 Pedidos do site ainda não pagos/confirmados: ' + novos + ' (esses não recebem até confirmar)' : '') +
    '\n\n📊 *Lotação*\n\n' + (db ? textoLotacao(db) : '') + '\n\nModelo v1: ' + m1 + ' · v2: ' + m2 + '\n\n' + lin.slice(0, 40).join('\n');
  for (const n of ['5591988039960', '5594991156831']) await enviarTexto(n, txt.slice(0, 4000)).catch(() => {});
  console.log('gt-zap-rel:', txt.replace(/\n/g, ' | '));
  return new Response('ok');
};
