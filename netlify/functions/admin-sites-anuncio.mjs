// Painel → aba "🚀 Divulgar sites": campanha de MENSAGENS NO WHATSAPP pra capivarinha.sites.
// (separada das campanhas de música: nome começa com "Sites ·" e os robôs das músicas ignoram)
//  GET  ?info=1          → página/Instagram configurados e o WhatsApp ligado à página
//  GET  ?job=ID          → andamento da publicação
//  POST {acao:'publicar', videoId, nome, texto, orcamento, idadeMin, idadeMax, posicoes[], publicos[], pageId, igId} → { job }
// O vídeo sobe pelo admin-criativo (video-inicio / video-parte / video-fim), igual ao Novo anúncio.
import { getStore } from '@netlify/blobs';
import { lerCfg, graph, acharInstagram } from './_meta.mjs';
const json = (o, s) => new Response(JSON.stringify(o), { status: s || 200, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } });
export default async (req) => {
  const L = getStore('gastos'), u = new URL(req.url);
  if (req.method === 'GET' && u.searchParams.get('job')) {
    const job = u.searchParams.get('job');
    if (!/^[a-z0-9]{6,40}$/i.test(job)) return json({ erro: 'job inválido' }, 400);
    return json((await L.get('sjob_' + job, { type: 'json' }).catch(() => null)) || { etapa: 'Aguardando…' });
  }
  const senha = (process.env.ADMIN_SENHA || '').trim();
  if (!senha || (req.headers.get('x-admin-key') || '') !== senha) return json({ erro: 'Senha de administrador incorreta.' }, 401);
  if (!process.env.META_ADS_TOKEN || !process.env.META_AD_ACCOUNT_ID) return json({ erro: 'Meta Ads não está ligado.' }, 400);
  const cfg = await lerCfg();
  const sc = (await L.get('sites_anuncio_cfg', { type: 'json' }).catch(() => null)) || {};
  if (req.method === 'GET') {
    const pageId = sc.pageId || cfg.pageId || '', out = { pageId, igId: sc.igId || (pageId === cfg.pageId ? cfg.igId : '') || '', ultimo: sc.ultimo || null };
    try { const p = await graph('GET', pageId, { fields: 'name,whatsapp_number' }); out.pagina = p.name || ''; out.zap = p.whatsapp_number || ''; } catch (e) { out.erroPagina = e.message; }
    return json(out);
  }
  let b = {}; try { b = await req.json(); } catch (e) { return json({ erro: 'pedido inválido' }, 400); }
  if (b.acao !== 'publicar') return json({ erro: 'ação inválida' }, 400);
  const videoId = String(b.videoId || '').replace(/\D/g, '');
  if (!videoId) return json({ erro: 'Falta o vídeo.' }, 400);
  const POS_OK = ['ig_reels', 'ig_story', 'ig_feed', 'fb_reels', 'fb_story', 'fb_feed'];
  const pageId = String(b.pageId || sc.pageId || cfg.pageId || '').replace(/\D/g, '');
  let igId = String(b.igId || '').replace(/\D/g, '');
  if (!igId && pageId === String(cfg.pageId)) igId = String(cfg.igId || '');
  if (!igId) { try { igId = String((await acharInstagram(pageId)).id || ''); } catch (e) {} }
  const dados = {
    videoId, pageId, igId,
    nome: String(b.nome || 'Site R$ 199').slice(0, 50), texto: String(b.texto || '').slice(0, 1500),
    orcamento: Math.max(6, Number(b.orcamento) || 50),
    idadeMin: Math.max(18, Math.min(64, parseInt(b.idadeMin, 10) || 25)), idadeMax: parseInt(b.idadeMax, 10) || 55,
    posicoes: (Array.isArray(b.posicoes) ? b.posicoes : []).map(String).filter((k, i, l) => POS_OK.indexOf(k) >= 0 && l.indexOf(k) === i),
    publicos: (Array.isArray(b.publicos) ? b.publicos : ['interesses', 'meta']).map(String).filter((k) => k === 'interesses' || k === 'meta')
  };
  if (!dados.posicoes.length) return json({ erro: 'Marque pelo menos um posicionamento.' }, 400);
  if (!dados.publicos.length) dados.publicos = ['meta'];
  await L.setJSON('sites_anuncio_cfg', Object.assign(sc, { pageId, igId })).catch(() => {});
  const job = Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  await L.setJSON('sjob_' + job, { etapa: 'Na fila…', em: Date.now(), dados });
  await fetch((process.env.URL || 'https://capivarinhalove.com.br') + '/.netlify/functions/sites-anuncio-background', {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ job })
  }).catch(() => {});
  return json({ job });
};
