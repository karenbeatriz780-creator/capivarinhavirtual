// 🧾 28/11: abre o relatório dos MEDs. 1ª vez (ou ?novo=1) dispara o cálculo e pede pra voltar em 1–2 min.
// Tem telefone de cliente: só abre com a chave do link (k) e só até 10/12/2026.
import { getStore } from '@netlify/blobs';
const K = 'c4p1v4r1nh4-med-7f3k9q';
export default async (req) => {
  const u = new URL(req.url);
  if (u.searchParams.get('k') !== K || Date.now() > Date.parse('2026-12-10T03:00:00Z')) return new Response('não encontrado', { status: 404 });
  const L = getStore('gastos');
  const d = await L.get('med_relatorio', { type: 'json' }).catch(() => null);
  if (!d || u.searchParams.get('novo')) {
    await fetch(new URL('/.netlify/functions/med-relatorio-background', u.origin), { method: 'POST' }).catch(() => {});
    return new Response('⏳ Montando o relatório (busca na Efí). Volte neste mesmo link em 2 minutos.', { headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' } });
  }
  return new Response(JSON.stringify(d, null, 2), { headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'Content-Disposition': 'inline; filename="med-relatorio.json"' } });
};
