import { getStore } from '@netlify/blobs';
import { textoCobrancas } from './pedidos-gtour.mjs';
import { enviarTexto } from './_zap.mjs';
// 01/01 (Gusthavo): todo dia às 8h (Belém) → se tiver cobrança programada (cartão/dinheiro) vencendo hoje ou atrasada, manda a lista nos 2 números dele
export const config = { schedule: '0 11 * * *' };
export default async () => {
  const db = await getStore({ name: 'gtour', consistency: 'strong' }).get('pedidos', { type: 'json' }).catch(() => null);
  if (!db) return new Response('sem db');
  const corpo = textoCobrancas(db, Date.now(), true);
  if (!corpo) { console.log('cobranças: nada para hoje'); return new Response('nada'); }
  const dia = new Date(Date.now() - 3 * 3600e3).toISOString().slice(0, 10).split('-').reverse().slice(0, 2).join('/');
  const txt = '💰 Gusthavo Tour · cobranças de hoje ' + dia + '\n\nEssas pessoas ainda não pagaram e estão para você cobrar:\n\n' + corpo + '\n\nLista completa no painel: https://capivarinhalove.com.br/sites/gusthavotour/reservas/';
  for (const n of ['5591988039960', '5594991156831']) await enviarTexto(n, txt.slice(0, 4000)).catch(() => {});
  console.log('cobranças:', txt.replace(/\n/g, ' | '));
  return new Response('ok');
};
