import { getStore } from '@netlify/blobs';
import { textoLotacao } from './pedidos-gtour.mjs';
import { enviarTexto } from './_zap.mjs';
// 30/12 (Gusthavo): todo dia às 8h (Belém) → lotação de cada viagem nos 2 números dele (pessoal final 60 e corporativo final 31)
export const config = { schedule: '0 11 * * *' };
export async function mandarLotacao(titulo) {
  const db = await getStore({ name: 'gtour', consistency: 'strong' }).get('pedidos', { type: 'json' }).catch(() => null);
  if (!db) return '';
  const txt = (titulo || '📊 *Gusthavo Tour · lotação de hoje*') + '\n\n' + textoLotacao(db);
  for (const n of ['5591988039960', '5594991156831']) await enviarTexto(n, txt.slice(0, 4000)).catch(() => {});
  return txt;
}
export default async () => { const t = await mandarLotacao(); console.log('lotacao:', t.replace(/\n/g, ' | ')); return new Response('ok'); };
