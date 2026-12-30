import { getStore } from '@netlify/blobs';
import { avisoGT } from './_gtpix.mjs';
import { avisarConfirmadaGT, avisarEntradaGT } from './_gtzap.mjs';
// 30/12: avisos da Gusthavo Tour em segundo plano → pros 2 números do Gusthavo e (se confirmada) a confirmação pro cliente
export default async (req) => {
  let b = {}; try { b = await req.json(); } catch (e) {}
  if (b.tipo === 'ant') { await avisarEntradaGT((b.ids || []).slice(0, 10)).catch((e) => console.error('entrada zap:', e && e.message)); return; }
  const db = await getStore({ name: 'gtour', consistency: 'strong' }).get('pedidos', { type: 'json' }).catch(() => null);
  const p = db && (db.lista || []).find((x) => x.id === b.id);
  if (!p) return;
  await avisoGT(String(b.titulo || 'Gusthavo Tour'), p, String(b.extra || ''));
  if (b.cliente) await avisarConfirmadaGT(db.lista, p).catch((e) => console.error('confirmação cliente:', e && e.message));
};
