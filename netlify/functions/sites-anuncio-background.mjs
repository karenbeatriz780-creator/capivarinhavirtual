// Cria a campanha da capivarinha.sites: Tráfego → Visualizações da página de destino (capivarinhalove.com.br/sites/), vídeo vertical, tudo PAUSADO pra conferir.
// Da página a pessoa chama no WhatsApp (o clique vira o evento "Contact" no pixel).
const DESTINO = 'https://capivarinhalove.com.br/sites/';
import { getStore } from '@netlify/blobs';
import { graph, graphConta, logRobo } from './_meta.mjs';
const dormir = (ms) => new Promise((r) => setTimeout(r, ms));
const MAPA = { fb_feed: ['facebook', 'feed'], fb_story: ['facebook', 'story'], fb_reels: ['facebook', 'facebook_reels'], ig_feed: ['instagram', 'stream'], ig_story: ['instagram', 'story'], ig_reels: ['instagram', 'reels'] };
// interesses de quem tem negócio (procurados pelo nome no Meta na hora de publicar)
const BUSCAS = ['Pequenas empresas', 'Empreendedorismo', 'Proprietário de pequena empresa', 'Empreendedor', 'Marketing digital', 'Small business'];
export default async (req) => {
  let b = {}; try { b = await req.json(); } catch (e) {}
  const job = String(b.job || ''); if (!/^[a-z0-9]{6,40}$/i.test(job)) return;
  const L = getStore('gastos'), k = 'sjob_' + job;
  const j = await L.get(k, { type: 'json' }).catch(() => null); if (!j || !j.dados || j.feito) return;
  const etapa = async (t) => { j.etapa = t; await L.setJSON(k, j).catch(() => {}); };
  const a = j.dados, criados = [];
  try {
    if (!a.pageId) throw new Error('falta a Página do Facebook');
    // 1) espera o Meta processar o vídeo e pega a capa
    await etapa('O Meta está processando o vídeo…');
    let thumb = null;
    for (let i = 0; i < 60 && !thumb; i++) {
      const v = await graph('GET', a.videoId, { fields: 'status,picture' }).catch(() => null);
      const st = v && v.status && v.status.video_status;
      if (st === 'ready') { thumb = v.picture; break; }
      if (st === 'error') throw new Error('o Meta não conseguiu processar o vídeo. Exporte em MP4 (H.264) e tente de novo');
      await dormir(10000);
    }
    if (!thumb) { const t = await graph('GET', a.videoId + '/thumbnails', {}).catch(() => null); thumb = t && t.data && t.data[0] && t.data[0].uri; }
    if (!thumb) throw new Error('o vídeo ainda não ficou pronto no Meta — tente de novo em alguns minutos');

    // 2) posicionamentos
    const POS = { publisher_platforms: [], facebook_positions: [], instagram_positions: [] };
    a.posicoes.forEach((x) => { const [pf, ps] = MAPA[x]; if (POS.publisher_platforms.indexOf(pf) < 0) POS.publisher_platforms.push(pf); POS[pf + '_positions'].push(ps); });
    ['facebook', 'instagram'].forEach((pf) => { if (!POS[pf + '_positions'].length) delete POS[pf + '_positions']; });
    if (POS.publisher_platforms.indexOf('instagram') >= 0 && !a.igId) throw new Error('não achei o Instagram ligado à Página — desmarque as posições do Instagram ou informe o ID do Instagram');

    // 3) interesses de dono de negócio
    let ints = [];
    if (a.publicos.indexOf('interesses') >= 0) {
      await etapa('Buscando os interesses de quem tem negócio…');
      const vistos = new Set();
      for (const q of BUSCAS) {
        const r = await graph('GET', 'search', { type: 'adinterest', q, limit: 2, locale: 'pt_BR' }).catch(() => null);
        ((r && r.data) || []).slice(0, 1).forEach((x) => { if (x.id && !vistos.has(x.id)) { vistos.add(x.id); ints.push({ id: String(x.id), name: x.name }); } });
      }
      if (!ints.length) a.publicos = a.publicos.filter((x) => x !== 'interesses').concat(a.publicos.indexOf('meta') >= 0 ? [] : ['meta']);
    }

    const data = new Date(Date.now() - 3 * 3600000).toISOString().slice(0, 10).split('-').reverse().join('/');
    const base = 'Sites · ' + a.nome + ' · ' + data;
    // 4) anúncio (vídeo + botão "Enviar mensagem" no WhatsApp)
    await etapa('Montando o anúncio com o botão "Saiba mais" → capivarinha.sites…');
    const criativo = await graphConta('POST', 'adcreatives', {
      name: base,
      object_story_spec: Object.assign({ page_id: a.pageId }, a.igId ? { instagram_user_id: a.igId } : {}, {
        video_data: { video_id: a.videoId, image_url: thumb, message: a.texto, title: 'Seu site profissional em 2 horas', link_description: 'Promoção de lançamento: R$ 199', call_to_action: { type: 'LEARN_MORE', value: { link: DESTINO } } }
      })
    });
    criados.push(criativo.id);

    // 5) campanha (sem orçamento próprio: cada conjunto tem o seu, valores iguais)
    await etapa('Criando a campanha de tráfego pro site…');
    const camp = await graphConta('POST', 'campaigns', { name: base, objective: 'OUTCOME_TRAFFIC', status: 'PAUSED', special_ad_categories: [], buying_type: 'AUCTION', is_adset_budget_sharing_enabled: false });
    criados.unshift(camp.id);
    const cada = Math.max(6, Math.round(a.orcamento / a.publicos.length * 100) / 100);
    const conjuntos = [];
    for (const pub of a.publicos) {
      const nm = base + (pub === 'interesses' ? ' · Interesses de empreendedor' : ' · Meta descobre');
      await etapa('Criando o conjunto "' + (pub === 'interesses' ? 'Interesses de empreendedor' : 'Meta descobre') + '" (Brasil, ' + a.idadeMin + '–' + a.idadeMax + ' anos, R$ ' + cada + '/dia)…');
      // Advantage+ ("Meta descobre"): a Meta não aceita idade máxima fixa — a faixa vai como SUGESTÃO (age_range)
      const targeting = pub === 'interesses'
        ? Object.assign({ geo_locations: { countries: ['BR'] }, age_min: a.idadeMin, age_max: a.idadeMax }, POS, { flexible_spec: [{ interests: ints }], targeting_automation: { advantage_audience: 0 } })
        : Object.assign({ geo_locations: { countries: ['BR'] }, age_min: Math.min(a.idadeMin, 25), age_max: 65, age_range: [a.idadeMin, a.idadeMax] }, POS, { targeting_automation: { advantage_audience: 1 } });
      const corpoSet = (tg) => ({
        name: nm, campaign_id: camp.id, billing_event: 'IMPRESSIONS', optimization_goal: 'LANDING_PAGE_VIEWS', destination_type: 'WEBSITE',
        bid_strategy: 'LOWEST_COST_WITHOUT_CAP', daily_budget: String(Math.round(cada * 100)), targeting: tg, status: 'PAUSED'
      });
      let s;
      try { s = await graphConta('POST', 'adsets', corpoSet(targeting)); }
      catch (e) { // se a conta não aceitar a sugestão de idade, cria sem ela (a Meta procura em todas as idades a partir da mínima)
        if (pub !== 'meta') throw e;
        const t2 = Object.assign({}, targeting); delete t2.age_range;
        s = await graphConta('POST', 'adsets', corpoSet(t2));
      }
      await graphConta('POST', 'ads', { name: nm, adset_id: s.id, creative: { creative_id: criativo.id }, status: 'PAUSED' });
      conjuntos.push(nm);
    }
    j.feito = true; j.ok = true; j.campanha = camp.id;
    j.etapa = 'Pronto ✓ Criei a campanha "' + base + '" com ' + conjuntos.length + ' conjunto(s), ' + a.posicoes.length + ' posicionamentos, Brasil, ' + a.idadeMin + '–' + a.idadeMax + ' anos' + (ints.length && a.publicos.indexOf('interesses') >= 0 ? ', interesses: ' + ints.map((x) => x.name).join(', ') : '') +
      '. Ela está PAUSADA: abra o Gerenciador de Anúncios, confira e ligue.';
    await L.setJSON(k, j);
    const sc = (await L.get('sites_anuncio_cfg', { type: 'json' }).catch(() => null)) || {};
    await L.setJSON('sites_anuncio_cfg', Object.assign(sc, { ultimo: { nome: base, id: camp.id, em: Date.now() } })).catch(() => {});
    await logRobo({ tipo: 'publicou', camp: base, id: camp.id, motivo: '🚀 campanha de sites (tráfego pro site) criada pausada · R$ ' + a.orcamento + '/dia' }).catch(() => {});
  } catch (e) {
    for (const id of criados) { try { await graph('DELETE', id, {}); } catch (x) {} }
    j.feito = true; j.ok = false; j.erro = e.message; j.etapa = 'Não deu certo: ' + e.message;
    await L.setJSON(k, j).catch(() => {});
  }
};
