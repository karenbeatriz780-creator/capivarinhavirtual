// Painel → aba "🚐 Excursão": anúncio da Gusthavo Tour na conta de anúncios PRÓPRIA (Gusthavotuor),
// saindo pelo Instagram @gusthavo_rodee, só Parauapebas e Marabá, só Instagram (Feed, Stories, Reels).
//  GET  ?info=1     → contas de anúncios e Instagrams que o painel enxerga + a escolhida
//  GET  ?job=ID     → andamento da publicação
//  POST {acao:'salvar', conta, igId}
//  POST {acao:'publicar', ...}  → { job }   (o trabalho pesado fica no tour-anuncio-background)
import { getStore } from '@netlify/blobs';
import { graph, lerCfg } from './_meta.mjs';
const json = (o, s) => new Response(JSON.stringify(o), { status: s || 200, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } });
const BIZ = '1140043101341559'; // portfólio bastidores94 (onde está a conta Gusthavotuor e o @gusthavo_rodee)
const CONTA_TOUR = '1402316335100312', IG_TOUR = '17841473347743339';
const so = (x) => String(x || '').replace(/^act_/, '').replace(/\D/g, '');

async function contas() {
  const vistos = {}, out = [], erros = [];
  for (const cam of ['me/adaccounts', BIZ + '/owned_ad_accounts', BIZ + '/client_ad_accounts']) {
    try {
      const d = await graph('GET', cam, { fields: 'name,account_id,currency,account_status', limit: 100 });
      (d.data || []).forEach((a) => { const id = so(a.account_id || a.id); if (id && !vistos[id]) { vistos[id] = 1; out.push({ id, nome: a.name || id, moeda: a.currency || '', status: a.account_status }); } });
    } catch (e) { erros.push(cam.split('/').pop() + ': ' + e.message); }
  }
  return { lista: out, erros };
}
async function instagrams(conta) {
  const vistos = {}, out = [], erros = [];
  const add = (x) => { if (x && x.id && !vistos[x.id]) { vistos[x.id] = 1; out.push({ id: String(x.id), nome: x.username ? '@' + x.username : String(x.id) }); } };
  const cams = (conta ? ['act_' + conta + '/instagram_accounts'] : []).concat([BIZ + '/instagram_accounts', BIZ + '/owned_instagram_accounts']);
  for (const cam of cams) {
    try { ((await graph('GET', cam, { fields: 'id,username', limit: 50 })).data || []).forEach(add); }
    catch (e) { erros.push(cam.split('/').pop() + ': ' + e.message); }
  }
  return { lista: out, erros };
}

export default async (req) => {
  const L = getStore('gastos'), u = new URL(req.url);
  if (req.method === 'GET' && u.searchParams.get('job')) {
    const job = u.searchParams.get('job');
    if (!/^[a-z0-9]{6,40}$/i.test(job)) return json({ erro: 'job inválido' }, 400);
    return json((await L.get('tjob_' + job, { type: 'json' }).catch(() => null)) || { etapa: 'Aguardando…' });
  }
  const senha = (process.env.ADMIN_SENHA || '').trim();
  if (!senha || (req.headers.get('x-admin-key') || '') !== senha) return json({ erro: 'Senha de administrador incorreta.' }, 401);
  if (!process.env.META_ADS_TOKEN) return json({ erro: 'Meta Ads não está ligado.' }, 400);
  const tc = (await L.get('tour_anuncio_cfg', { type: 'json' }).catch(() => null)) || {};

  if (req.method === 'GET') {
    const c = await contas();
    let conta = so(tc.conta);
    if (!conta) { const a = c.lista.find((x) => /tuor|tour/i.test(x.nome)); if (a) conta = a.id; }
    const ig = await instagrams(conta);
    let igId = so(tc.igId);
    if (!igId) { const g = ig.lista.find((x) => /gusthavo_rodee/i.test(x.nome)); if (g) igId = g.id; }
    // IDs conhecidos (conta Gusthavotuor e @gusthavo_rodee, do portfólio bastidores94)
    if (!conta) conta = CONTA_TOUR;
    if (!igId) igId = IG_TOUR;
    let acesso = '';
    if (!c.lista.some((x) => x.id === conta)) {
      try { const a = await graph('GET', 'act_' + conta, { fields: 'name,currency' }); c.lista.unshift({ id: conta, nome: a.name || conta, moeda: a.currency || '' }); }
      catch (e) { acesso = 'O painel ainda não tem acesso à conta ' + conta + ': ' + e.message; c.lista.unshift({ id: conta, nome: 'Gusthavotuor (sem acesso ainda)', moeda: '' }); }
    }
    if (!ig.lista.some((x) => x.id === igId)) {
      try { const g = await graph('GET', igId, { fields: 'username' }); ig.lista.unshift({ id: igId, nome: '@' + (g.username || 'gusthavo_rodee') }); }
      catch (e) { ig.lista.unshift({ id: igId, nome: '@gusthavo_rodee' }); }
    }
    if ((conta && conta !== tc.conta) || (igId && igId !== tc.igId)) await L.setJSON('tour_anuncio_cfg', Object.assign(tc, { conta, igId })).catch(() => {});
    return json({ conta, igId, acesso, contas: c.lista, igs: ig.lista, erros: acesso ? [acesso] : [], ultimo: tc.ultimo || null });
  }

  let b = {}; try { b = await req.json(); } catch (e) { return json({ erro: 'pedido inválido' }, 400); }
  if (b.acao === 'salvar') {
    const novo = Object.assign(tc, { conta: so(b.conta) || tc.conta || '', igId: so(b.igId) || tc.igId || '' });
    await L.setJSON('tour_anuncio_cfg', novo);
    return json({ ok: true, conta: novo.conta, igId: novo.igId });
  }
  if (b.acao === 'pausarArtes') { // desliga os anúncios de ARTE da conta da excursão (deixa os vídeos)
    const conta = so(b.conta) || so(tc.conta) || CONTA_TOUR;
    try {
      const d = await graph('GET', 'act_' + conta + '/ads', { fields: 'id,name,status', limit: 200 });
      const alvo = (d.data || []).filter((x) => /·\s*Artes$/.test(x.name || '') && x.status === 'ACTIVE');
      for (const x of alvo) await graph('POST', x.id, { status: 'PAUSED' });
      return json({ ok: true, pausados: alvo.map((x) => x.name) });
    } catch (e) { return json({ erro: e.message }, 502); }
  }
  if (b.acao === 'posts') { // 29/12: lista os posts do Instagram pra usar um post que já existe (mantém curtidas)
    const ig = so(b.igId) || so(tc.igId) || IG_TOUR;
    try {
      const u = await graph('GET', ig, { fields: 'username' }).catch(() => ({}));
      const d = await graph('GET', ig + '/media', { fields: 'id,caption,media_type,media_product_type,thumbnail_url,media_url,permalink,like_count,comments_count,timestamp', limit: 24 });
      return json({ ok: true, ig, usuario: u.username || '', posts: (d.data || []).map((x) => ({ id: x.id, tipo: x.media_product_type || x.media_type, img: x.thumbnail_url || (x.media_type === 'VIDEO' ? '' : x.media_url) || '', legenda: String(x.caption || '').slice(0, 140), curtidas: x.like_count || 0, coment: x.comments_count || 0, link: x.permalink || '', em: x.timestamp || '' })) });
    } catch (e) {
      const m = e.message || '';
      return json({ erro: (/permiss|instagram_basic|#10|#200/i.test(m) ? 'O acesso do painel no Meta não tem permissão para ver os posts desse Instagram. ' : '') + 'Meta: ' + m }, 502);
    }
  }
  if (b.acao === 'cidades') { // 29/12: troca as cidades + raio dos conjuntos LIGADOS da conta da excursão (não pausa nada)
    const conta = so(b.conta) || so(tc.conta) || CONTA_TOUR;
    const lista = (Array.isArray(b.cidades) ? b.cidades : []).map((x) => String(x).trim()).filter(Boolean).slice(0, 25);
    const raio = Math.max(17, Math.min(80, Math.round(Number(b.raio) || 25)));
    if (!lista.length) return json({ erro: 'Escreva as cidades.' }, 400);
    const sa = (x) => String(x || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
    try {
      const cidades = [], nomes = [];
      for (const c of lista) {
        const r = await graph('GET', 'search', { type: 'adgeolocation', location_types: ['city'], q: c, country_code: 'BR', limit: 10, locale: 'pt_BR' }).catch(() => null);
        const l = (r && r.data) || [];
        const x = l.find((y) => sa(y.name) === sa(c) && /para$/.test(sa(y.region))) || l.find((y) => /para$/.test(sa(y.region))) || l[0];
        if (!x) return json({ erro: 'Não achei a cidade "' + c + '" no Meta.' }, 400);
        if (!cidades.some((z) => z.key === String(x.key))) { cidades.push({ key: String(x.key), radius: raio, distance_unit: 'kilometer' }); nomes.push(x.name); }
      }
      const d = await graph('GET', 'act_' + conta + '/adsets', { fields: 'id,name,effective_status,targeting', limit: 200 });
      const alvo = (d.data || []).filter((x) => x.effective_status === 'ACTIVE');
      const feitos = [], erros = [];
      for (const x of alvo) {
        const t = Object.assign({}, x.targeting || {}), g = t.geo_locations || {};
        t.geo_locations = { cities: cidades, location_types: g.location_types && g.location_types.length ? g.location_types : ['home', 'recent'] };
        try { await graph('POST', x.id, { targeting: t }); feitos.push(x.name); } catch (e) { erros.push(x.name + ': ' + e.message); }
      }
      return json({ ok: !erros.length, feitos, erros, nomes });
    } catch (e) { return json({ erro: e.message }, 502); }
  }
  if (b.acao !== 'publicar') return json({ erro: 'ação inválida' }, 400);
  const conta = so(b.conta) || so(tc.conta), igId = so(b.igId) || so(tc.igId);
  if (!conta) return json({ erro: 'Escolha a conta de anúncios (Gusthavotuor).' }, 400);
  if (!igId) return json({ erro: 'Não achei o Instagram @gusthavo_rodee. Escolha ou cole o ID dele.' }, 400);
  const POS_OK = ['ig_feed', 'ig_story', 'ig_reels', 'ig_explore'];
  const cfg = await lerCfg();
  const dados = {
    conta, igId, pageId: so(b.pageId) || so(cfg.pageId),
    destino: b.destino === 'site' ? 'site' : 'zap',
    midia: ['video', 'ambos', 'post'].indexOf(b.midia) >= 0 ? b.midia : 'artes', postId: so(b.postId), videoId: so(b.videoId), videoIdF: so(b.videoIdF), videoIdV: so(b.videoIdV),
    nome: String(b.nome || 'Carolina 18/12').slice(0, 50),
    texto: String(b.texto || '').slice(0, 1500), titulo: String(b.titulo || '').slice(0, 120),
    zapMsg: String(b.zapMsg || '').slice(0, 300),
    orcamento: Math.max(6, Number(b.orcamento) || 25),
    idadeMin: Math.max(18, Math.min(64, parseInt(b.idadeMin, 10) || 20)), idadeMax: Math.max(19, Math.min(65, parseInt(b.idadeMax, 10) || 50)),
    raio: Math.max(17, Math.min(80, parseInt(b.raio, 10) || 25)),
    cidades: (Array.isArray(b.cidades) ? b.cidades : ['Parauapebas', 'Marabá']).map((x) => String(x).slice(0, 40)).filter(Boolean).slice(0, 8),
    fim: /^\d{4}-\d{2}-\d{2}$/.test(String(b.fim || '')) ? String(b.fim) : '',
    posicoes: (Array.isArray(b.posicoes) ? b.posicoes : POS_OK).map(String).filter((k, i, l) => POS_OK.indexOf(k) >= 0 && l.indexOf(k) === i),
    ligar: b.ligar !== false
  };
  if (dados.midia === 'post' && !dados.postId) return json({ erro: 'Escolha o post do Instagram.' }, 400);
  if (dados.midia !== 'artes' && dados.midia !== 'post' && !dados.videoId && !dados.videoIdF && !dados.videoIdV) return json({ erro: 'Falta o vídeo.' }, 400);
  if (!dados.posicoes.length) return json({ erro: 'Marque pelo menos um lugar do Instagram.' }, 400);
  if (!dados.cidades.length) return json({ erro: 'Coloque pelo menos uma cidade.' }, 400);
  const job = Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  await L.setJSON('tjob_' + job, { etapa: 'Na fila…', em: Date.now(), dados });
  await fetch((process.env.URL || 'https://capivarinhalove.com.br') + '/.netlify/functions/tour-anuncio-background', {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ job })
  }).catch(() => {});
  return json({ job });
};
