// Cria a campanha da Gusthavo Tour na conta de anúncios própria (Gusthavotuor):
// Tráfego → WhatsApp (link direto pro (94) 99115-6831) ou → site da excursão.
// Só Instagram (@gusthavo_rodee), só as cidades escolhidas (Parauapebas e Marabá), artes prontas ou vídeo.
import { getStore } from '@netlify/blobs';
import { graph, logRobo, SEM_APRIMORAMENTOS } from './_meta.mjs';
const SITE = 'https://capivarinhalove.com.br/sites/gusthavotour/';
const ZAP = '5594991156831';
const dormir = (ms) => new Promise((r) => setTimeout(r, ms));
const MAPA = { ig_feed: 'stream', ig_story: 'story', ig_reels: 'reels', ig_explore: 'explore' };
const semAcento = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

export default async (req) => {
  let b = {}; try { b = await req.json(); } catch (e) {}
  const job = String(b.job || ''); if (!/^[a-z0-9]{6,40}$/i.test(job)) return;
  const L = getStore('gastos'), k = 'tjob_' + job;
  const j = await L.get(k, { type: 'json' }).catch(() => null); if (!j || !j.dados || j.feito) return;
  const etapa = async (t) => { j.etapa = t; await L.setJSON(k, j).catch(() => {}); };
  const a = j.dados, criados = [];
  const gc = (m, sub, c) => graph(m, 'act_' + a.conta + '/' + sub, c);
  try {
    // 0) conta e Página
    await etapa('Conferindo a conta de anúncios…');
    const ct = await graph('GET', 'act_' + a.conta, { fields: 'name,currency,account_status' }).catch((e) => { throw new Error('o painel não tem acesso à conta de anúncios ' + a.conta + ' (' + e.message + '). No Business, dê acesso a essa conta pro usuário do painel.'); });
    if (ct.currency && ct.currency !== 'BRL') throw new Error('a conta ' + (ct.name || a.conta) + ' está em ' + ct.currency + ', precisa ser em Real');
    try { const pp = await gc('GET', 'promote_pages', { fields: 'id,name', limit: 20 }); if (pp.data && pp.data[0] && !(pp.data || []).some((p) => String(p.id) === a.pageId)) a.pageId = String(pp.data[0].id); } catch (e) {}
    if (!a.pageId) throw new Error('nenhuma Página do Facebook ligada à conta de anúncios');

    // 1) mídia
    let imgs = null, thumb = null;
    const tipos = a.midia === 'post' ? ['post'] : a.midia === 'ambos' ? ['artes', 'video'] : a.midia === 'artes' ? ['artes'] : ['video'];
    const vF = a.videoIdF || a.videoId || a.videoIdV, vV = a.videoIdV || a.videoId || a.videoIdF; // vídeo do Feed e do Reels/Stories
    const thumbs = {};
    if (tipos.indexOf('artes') >= 0) {
      await etapa('Enviando as artes da excursão pro Meta…');
      imgs = {};
      for (const n of ['feed', 'story']) {
        const r = await fetch(SITE + 'anuncio/' + n + '.jpg'); if (!r.ok) throw new Error('não achei a arte ' + n);
        const d = await gc('POST', 'adimages', { bytes: Buffer.from(await r.arrayBuffer()).toString('base64'), name: 'Gusthavo Tour ' + n });
        const im = d.images && Object.values(d.images)[0]; if (!im || !im.hash) throw new Error('o Meta não aceitou a arte ' + n);
        imgs[n] = im.hash;
      }
    }
    if (tipos.indexOf('video') >= 0) {
      for (const vid of [...new Set([vF, vV])]) {
        await etapa('O Meta está processando o vídeo' + (vF !== vV ? (vid === vF ? ' do Feed' : ' do Reels') : '') + '…');
        let thumb = null;
        for (let i = 0; i < 60 && !thumb; i++) {
          const v = await graph('GET', vid, { fields: 'status,picture' }).catch(() => null);
          const st = v && v.status && v.status.video_status;
          if (st === 'ready') { thumb = v.picture; break; }
          if (st === 'error') throw new Error('o Meta não conseguiu processar o vídeo. Exporte em MP4 (H.264) e tente de novo');
          await dormir(10000);
        }
        if (!thumb) { const t = await graph('GET', vid + '/thumbnails', {}).catch(() => null); thumb = t && t.data && t.data[0] && t.data[0].uri; }
        if (!thumb) throw new Error('o vídeo ainda não ficou pronto no Meta — tente de novo em alguns minutos');
        thumbs[vid] = thumb;
      }
    }

    // 2) cidades
    await etapa('Procurando as cidades no Meta (' + a.cidades.join(', ') + ')…');
    const cidades = [], nomes = [];
    for (const c of a.cidades) {
      const r = await graph('GET', 'search', { type: 'adgeolocation', location_types: ['city'], q: c, country_code: 'BR', limit: 10, locale: 'pt_BR' }).catch(() => null);
      const l = (r && r.data) || [];
      const x = l.find((y) => semAcento(y.name) === semAcento(c) && /par[aá]$/i.test(semAcento(y.region))) || l.find((y) => /par[aá]$/i.test(semAcento(y.region))) || l[0];
      if (!x) throw new Error('não achei a cidade "' + c + '" no Meta');
      cidades.push({ key: String(x.key), radius: a.raio, distance_unit: 'kilometer' }); nomes.push(x.name + (x.region ? ' (' + x.region + ')' : ''));
    }

    // 3) anúncio
    const ig = a.posicoes.map((p) => MAPA[p]);
    const POS = { publisher_platforms: ['instagram'], instagram_positions: ig };
    const link = a.destino === 'zap' ? 'https://wa.me/' + ZAP + '?text=' + encodeURIComponent(a.zapMsg || 'Oi! Quero saber da excursão pro Poço Azul 🌊') : SITE;
    const data = new Date(Date.now() - 3 * 3600000).toISOString().slice(0, 10).split('-').reverse().join('/');
    const base = 'Tour · ' + a.nome + ' · ' + (a.destino === 'zap' ? 'WhatsApp' : 'Site') + ' · ' + data;
    let cta = a.destino === 'zap' ? 'CONTACT_US' : 'BOOK_TRAVEL';
    await etapa('Montando o anúncio no Instagram @gusthavo_rodee…');
    const tirar = [];
    const corpo = (tipo) => {
      const feats = {}; SEM_APRIMORAMENTOS.filter((x) => tirar.indexOf(x) < 0).forEach((x) => { feats[x] = { enroll_status: 'OPT_OUT' }; });
      const o = { name: base + (tipos.length > 1 ? (tipo === 'video' ? ' · Vídeos' : ' · Artes') : ''), degrees_of_freedom_spec: { creative_features_spec: feats } };
      if (tipo === 'post') { // 29/12: post que já existe no Instagram → mantém curtidas e comentários
        return { name: base + ' · Post', object_id: a.pageId, instagram_user_id: a.igId, source_instagram_media_id: a.postId, call_to_action: { type: cta, value: { link } } };
      }
      if (tipo === 'video' && vF === vV) {
        o.object_story_spec = { page_id: a.pageId, instagram_user_id: a.igId, video_data: { video_id: vF, image_url: thumbs[vF], message: a.texto, title: a.titulo, call_to_action: { type: cta, value: { link } } } };
      } else if (tipo === 'video') { // um vídeo pro Feed e outro pro Reels/Stories
        const rF = ig.filter((p) => p === 'stream' || p === 'explore'), rV = ig.filter((p) => p === 'story' || p === 'reels');
        const so1 = !rF.length ? vV : !rV.length ? vF : null;
        o.object_story_spec = { page_id: a.pageId, instagram_user_id: a.igId };
        o.asset_feed_spec = {
          videos: so1 ? [{ video_id: so1, thumbnail_url: thumbs[so1] }] : [{ video_id: vF, thumbnail_url: thumbs[vF], adlabels: [{ name: 'gt_vfeed' }] }, { video_id: vV, thumbnail_url: thumbs[vV], adlabels: [{ name: 'gt_vvert' }] }],
          bodies: [{ text: a.texto }], titles: [{ text: a.titulo }], link_urls: [{ website_url: link }], call_to_action_types: [cta], ad_formats: ['SINGLE_VIDEO']
        };
        if (!so1) Object.assign(o.asset_feed_spec, { optimization_type: 'PLACEMENT', asset_customization_rules: [
          { customization_spec: { publisher_platforms: ['instagram'], instagram_positions: rF }, video_label: { name: 'gt_vfeed' }, priority: 1 },
          { customization_spec: { publisher_platforms: ['instagram'], instagram_positions: rV }, video_label: { name: 'gt_vvert' }, priority: 2 }] });
      } else {
        const temF = ig.some((p) => p === 'stream' || p === 'explore'), temV = ig.some((p) => p === 'story' || p === 'reels');
        const rF = ig.filter((p) => p === 'stream' || p === 'explore'), rV = ig.filter((p) => p === 'story' || p === 'reels');
        const spec = {
          images: temF && temV ? [{ hash: imgs.feed, adlabels: [{ name: 'gt_feed' }] }, { hash: imgs.story, adlabels: [{ name: 'gt_vert' }] }] : [{ hash: temF ? imgs.feed : imgs.story }],
          bodies: [{ text: a.texto }], titles: [{ text: a.titulo }], link_urls: [{ website_url: link }], call_to_action_types: [cta], ad_formats: ['SINGLE_IMAGE']
        };
        if (temF && temV) Object.assign(spec, { optimization_type: 'PLACEMENT', asset_customization_rules: [
          { customization_spec: { publisher_platforms: ['instagram'], instagram_positions: rF }, image_label: { name: 'gt_feed' }, priority: 1 },
          { customization_spec: { publisher_platforms: ['instagram'], instagram_positions: rV }, image_label: { name: 'gt_vert' }, priority: 2 }] });
        o.object_story_spec = { page_id: a.pageId, instagram_user_id: a.igId };
        o.asset_feed_spec = spec;
      }
      return o;
    };
    const criativos = [];
    for (const tipo of tipos) {
      let criativo = null, erro = null;
      for (let t = 0; t < SEM_APRIMORAMENTOS.length + 2; t++) {
        try { criativo = await gc('POST', 'adcreatives', corpo(tipo)); erro = null; break; }
        catch (e) {
          erro = e; const msg = String(e.message || '') + ' ' + JSON.stringify(e.meta || {});
          const x = SEM_APRIMORAMENTOS.find((y) => tirar.indexOf(y) < 0 && msg.indexOf(y) >= 0);
          if (x) { tirar.push(x); continue; }
          if (cta !== 'LEARN_MORE' && /call.?to.?action|cta/i.test(msg)) { cta = 'LEARN_MORE'; continue; }
          break;
        }
      }
      if (erro) throw new Error(/instagram/i.test(erro.message) ? 'o Meta não deixou usar o @gusthavo_rodee nessa conta: ' + erro.message + ' — no Business, em Contas de anúncios → Gusthavotuor → Conectar ativos, ligue o Instagram.' : 'o Meta recusou o anúncio (' + (tipo === 'post' ? 'post do Instagram' : tipo === 'video' ? 'vídeo' : 'artes') + '): ' + erro.message + (tipo === 'post' ? ' — se o post tem música do Instagram ou é de outro perfil, o Meta não deixa anunciar. Tente outro post.' : ''));
      criados.push(criativo.id); criativos.push({ id: criativo.id, tipo });
    }

    // 4) campanha → conjunto → anúncio (pausados até conferir)
    await etapa('Criando a campanha (R$ ' + a.orcamento + '/dia)…');
    const camp = await gc('POST', 'campaigns', { name: base, objective: 'OUTCOME_TRAFFIC', status: 'PAUSED', special_ad_categories: [], buying_type: 'AUCTION', daily_budget: String(Math.round(a.orcamento * 100)), bid_strategy: 'LOWEST_COST_WITHOUT_CAP' });
    criados.unshift(camp.id);
    await etapa('Criando o público: ' + nomes.join(' + ') + ' (+' + a.raio + ' km), ' + a.idadeMin + '–' + a.idadeMax + ' anos, só Instagram…');
    const set = { name: base, campaign_id: camp.id, billing_event: 'IMPRESSIONS', optimization_goal: 'LINK_CLICKS', destination_type: 'WEBSITE',
      targeting: Object.assign({ geo_locations: { cities: cidades, location_types: ['home', 'recent'] }, age_min: a.idadeMin, age_max: a.idadeMax, targeting_automation: { advantage_audience: 0 } }, POS),
      status: 'PAUSED' };
    if (a.fim) set.end_time = a.fim + 'T23:59:00-0300';
    const s = await gc('POST', 'adsets', set);
    const ads = [];
    for (const c of criativos) ads.push(await gc('POST', 'ads', { name: base + (c.tipo === 'post' ? ' · Post' : criativos.length > 1 ? (c.tipo === 'video' ? ' · Vídeos' : ' · Artes') : ''), adset_id: s.id, creative: { creative_id: c.id }, status: 'PAUSED' }));

    // 5) liga
    let ligou = false, aviso = '';
    if (a.ligar) {
      await etapa('Tudo criado ✓ Ligando…');
      try { for (const ad of ads) await graph('POST', ad.id, { status: 'ACTIVE' }); await graph('POST', s.id, { status: 'ACTIVE' }); await graph('POST', camp.id, { status: 'ACTIVE' }); ligou = true; }
      catch (e) { aviso = ' Não consegui ligar (' + e.message + '): confira o pagamento (Pix) da conta e ligue no Gerenciador.'; }
    }
    j.feito = true; j.ok = true; j.campanha = camp.id;
    j.etapa = 'Pronto ✓ Campanha "' + base + '": ' + nomes.join(' + ') + ' (+' + a.raio + ' km), ' + a.idadeMin + '–' + a.idadeMax + ' anos, só Instagram (' + a.posicoes.length + ' lugares), R$ ' + a.orcamento + '/dia' + (a.fim ? ' até ' + a.fim.split('-').reverse().join('/') : '') + ', ' + ads.length + ' anúncio(s)' + (ads.length > 1 ? ' (artes + vídeos)' : '') + '. ' +
      (ligou ? 'Está LIGADA — o Meta analisa e começa a rodar (minutos a algumas horas). Lembre de ter saldo no Pix da conta.' : 'Ficou PAUSADA.') + aviso;
    await L.setJSON(k, j);
    const tc = (await L.get('tour_anuncio_cfg', { type: 'json' }).catch(() => null)) || {};
    await L.setJSON('tour_anuncio_cfg', Object.assign(tc, { ultimo: { nome: base, id: camp.id, em: Date.now() } })).catch(() => {});
    await logRobo({ tipo: 'publicou', camp: base, id: camp.id, motivo: '🚐 campanha da excursão criada · R$ ' + a.orcamento + '/dia' }).catch(() => {});
  } catch (e) {
    for (const id of criados) { try { await graph('DELETE', id, {}); } catch (x) {} }
    j.feito = true; j.ok = false; j.erro = e.message; j.etapa = 'Não deu certo: ' + e.message;
    await L.setJSON(k, j).catch(() => {});
  }
};
