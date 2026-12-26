// 📸 Fotos da Gusthavo Tour (20/12) — álbuns de fotos das excursões.
//  Todo mundo vê as fotos com marca d'água. A foto original (qualidade da câmera, sem marca) só baixa quem tem um link de acesso.
//  O Gusthavo gera o link no painel: de graça para quem foi na excursão, ou depois do Pix de R$ 25 (comprovante no WhatsApp).
//  As fotos ficam no Netlify Blobs (o repositório é público, então nada de foto no GitHub).
//
//  GET  ?albuns=1                         → lista de álbuns (pública)
//  GET  ?alb=slug                         → álbum (nome, data, fotos) + Pix de R$ 25
//  GET  ?prev=id                          → foto com marca d'água (jpeg)
//  GET  ?k=token                          → o que o link libera (álbum + fotos)
//  GET  ?orig=id&p=0&k=token              → pedaço p da foto original (4 MB cada)
//  PUT  ?up=prev|orig&alb=slug&id=…&p=0   (x-admin-key) → envia a foto (marca d'água ou pedaço da original)
//  POST {acao:'album'|'foto'|'apagarFoto'|'apagarAlbum'|'link'|'apagarLink'} (x-admin-key)
//  GET  ?admin=1&links=1 (x-admin-key)     → links gerados
import { getStore } from '@netlify/blobs';
import crypto from 'node:crypto';
import { brcode } from './_pixmanual.mjs';

const PIX_GT = { chave: 'e3a554e8-5274-4e3b-9f08-48772164cac2', nome: 'GUSTHAVO TOUR', cidade: 'PARAUAPEBAS' };
const PRECO = 25;
const json = (o, s = 200) => new Response(JSON.stringify(o), { status: s, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } });
const slugOk = (s) => /^[a-z0-9-]{2,40}$/.test(String(s || ''));
const idOk = (s) => /^[a-z0-9]{6,24}$/.test(String(s || ''));
const slugDe = (t) => String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40);

export default async (req) => {
  const S = getStore({ name: 'gtour-fotos', consistency: 'strong' }), u = new URL(req.url), q = (k) => u.searchParams.get(k);
  const senha = (process.env.ADMIN_SENHA || '').trim(), adm = senha && (req.headers.get('x-admin-key') || '') === senha;
  const idx = async () => (await S.get('albuns', { type: 'json' }).catch(() => null)) || [];
  const alb = async (s) => (slugOk(s) ? await S.get('alb_' + s, { type: 'json' }).catch(() => null) : null);
  const tok = async (k) => (/^[A-Za-z0-9]{10,40}$/.test(String(k || '')) ? await S.get('tok_' + k, { type: 'json' }).catch(() => null) : null);
  const pode = (t, a, id) => t && t.alb === a && (!t.fotos || t.fotos.includes(id));

  if (req.method === 'GET') {
    if (q('albuns')) {
      const L = await idx();
      return json({ ok: true, albuns: L.filter((a) => (a.n > 0 && !/^exemplos/.test(a.slug)) || adm) }); // 26/12: álbum "Exemplos" não aparece na galeria paga (é só da página de fotos do passeio)
    }
    if (q('prev')) {
      if (!idOk(q('prev'))) return new Response('', { status: 404 });
      const b = await S.get('prev_' + q('prev'), { type: 'arrayBuffer' }).catch(() => null);
      if (!b) return new Response('', { status: 404 });
      return new Response(b, { headers: { 'Content-Type': 'image/jpeg', 'Cache-Control': 'public, max-age=31536000, immutable' } });
    }
    if (q('orig')) {
      const id = q('orig'), p = Math.max(0, parseInt(q('p') || '0', 10) || 0), t = await tok(q('k'));
      if (!idOk(id)) return json({ erro: 'Foto não encontrada.' }, 404);
      const m = await S.get('meta_' + id, { type: 'json' }).catch(() => null);
      if (!m) return json({ erro: 'Foto não encontrada.' }, 404);
      if (!adm && !pode(t, m.alb, id) && !/^exemplos/.test(m.alb)) return json({ erro: 'Este link não libera esta foto.' }, 403); // 26/12: fotos do álbum "Exemplos" baixam em alta qualidade sem link
      if (p >= m.partes) return json({ erro: 'Parte inválida.' }, 400);
      const b = await S.get('orig_' + id + '_' + p, { type: 'arrayBuffer' }).catch(() => null);
      if (!b) return json({ erro: 'Foto incompleta.' }, 404);
      if (t && p === 0) { t.baixou = (t.baixou || 0) + 1; t.ult = Date.now(); await S.setJSON('tok_' + q('k'), t).catch(() => {}); }
      return new Response(b, { headers: { 'Content-Type': 'application/octet-stream', 'Cache-Control': 'private, no-store' } });
    }
    if (q('k')) {
      const t = await tok(q('k'));
      if (!t) return json({ erro: 'Link inválido ou cancelado. Fale com o Gusthavo no WhatsApp.' }, 404);
      return json({ ok: true, alb: t.alb, nome: t.nome || '', fotos: t.fotos || null });
    }
    if (q('alb')) {
      const a = await alb(q('alb'));
      if (!a) return json({ erro: 'Álbum não encontrado.' }, 404);
      const fs = a.fotos.filter((f) => f.ok).slice().sort((x, y) => (x.t || x.em) - (y.t || y.em));
      return json({ ok: true, slug: a.slug, nome: a.nome, data: a.data || '', preco: PRECO, pix: brcode(PRECO, 'FOTOS' + a.slug.replace(/[^a-z0-9]/g, '').slice(0, 15).toUpperCase(), PIX_GT),
        gap: a.gap || 90, cortes: a.cortes || [], juntar: a.juntar || [],
        fotos: fs.map((f) => ({ id: f.id, nome: f.nome, w: f.w, h: f.h, tam: f.tam, ext: f.ext, partes: f.partes, t: f.t || f.em, ...(adm ? { hash: f.hash || '' } : {}) })) });
    }
    if (q('admin')) {
      if (!adm) return json({ erro: 'Senha incorreta.' }, 401);
      const L = (await S.get('links', { type: 'json' }).catch(() => null)) || [];
      return json({ ok: true, links: L });
    }
    return json({ ok: true });
  }

  if (!adm) return json({ erro: 'Senha incorreta.' }, 401);

  if (req.method === 'PUT') { // envio da foto em pedaços (cada pedido até ~4 MB)
    const id = q('id'), a = await alb(q('alb'));
    if (!a || !idOk(id)) return json({ erro: 'Álbum ou foto inválida.' }, 400);
    const b = await req.arrayBuffer();
    if (!b.byteLength || b.byteLength > 4.6 * 1024 * 1024) return json({ erro: 'Pedaço muito grande.' }, 400);
    if (q('up') === 'prev') await S.set('prev_' + id, b);
    else if (q('up') === 'orig') await S.set('orig_' + id + '_' + Math.max(0, parseInt(q('p') || '0', 10) || 0), b);
    else return json({ erro: 'Tipo inválido.' }, 400);
    return json({ ok: true });
  }

  let b; try { b = await req.json(); } catch { return json({ erro: 'Dados inválidos.' }, 400); }
  const salvaIdx = async (a) => { const L = (await idx()).filter((x) => x.slug !== a.slug); if (a.fotos) L.unshift({ slug: a.slug, nome: a.nome, data: a.data || '', n: a.fotos.filter((f) => f.ok).length, capa: (a.fotos.find((f) => f.ok) || {}).id || null }); await S.setJSON('albuns', L); };

  if (b.acao === 'album') { // cria (ou renomeia) um álbum
    const nome = String(b.nome || '').trim().slice(0, 60); if (nome.length < 3) return json({ erro: 'Dê um nome ao álbum.' }, 400);
    let slug = slugOk(b.slug) ? b.slug : slugDe(nome); if (!slugOk(slug)) return json({ erro: 'Nome inválido.' }, 400);
    let a = await alb(slug);
    if (a && !slugOk(b.slug)) { slug = slug.slice(0, 34) + '-' + crypto.randomBytes(2).toString('hex'); a = null; }
    a = a || { slug, fotos: [], criado: Date.now() };
    a.nome = nome; a.data = String(b.data || '').slice(0, 20);
    await S.setJSON('alb_' + slug, a); await salvaIdx(a);
    return json({ ok: true, album: a });
  }
  if (b.acao === 'foto') { // terminou de enviar uma foto: registra no álbum
    const a = await alb(b.alb); if (!a || !idOk(b.id)) return json({ erro: 'Álbum ou foto inválida.' }, 400);
    const hash = /^[a-f0-9]{64}$/.test(String(b.hash || '')) ? b.hash : '';
    if (hash && a.fotos.some((x) => x.hash === hash && x.id !== b.id)) { // 20/12: foto repetida (mesmo arquivo) não entra de novo
      await S.delete('prev_' + b.id).catch(() => {}); for (let i = 0; i < 40; i++) await S.delete('orig_' + b.id + '_' + i).catch(() => {});
      return json({ ok: true, dup: true });
    }
    const f = { id: b.id, hash, t: Number(b.t) > 1e12 ? Number(b.t) : Date.now(), nome: String(b.nome || 'foto').replace(/[^\w.\- ]/g, '').slice(0, 60), ext: /^(jpe?g|png|heic|webp)$/i.test(b.ext || '') ? b.ext.toLowerCase() : 'jpg',
      w: Number(b.w) || 0, h: Number(b.h) || 0, tam: Number(b.tam) || 0, partes: Math.max(1, Math.min(40, Number(b.partes) || 1)), ok: true, em: Date.now() };
    await S.setJSON('meta_' + f.id, { alb: a.slug, partes: f.partes, nome: f.nome, ext: f.ext, tam: f.tam });
    a.fotos = a.fotos.filter((x) => x.id !== f.id).concat(f);
    await S.setJSON('alb_' + a.slug, a); await salvaIdx(a);
    return json({ ok: true, n: a.fotos.length });
  }
  if (b.acao === 'grupos') { // 20/12: separação por pessoa (pela sequência das fotos) — intervalo + ajustes à mão
    const a = await alb(b.alb); if (!a) return json({ erro: 'Álbum inválido.' }, 400);
    const ids = new Set(a.fotos.map((f) => f.id)), lim = (L) => (Array.isArray(L) ? L.filter((id) => ids.has(id)).slice(0, 2000) : []);
    a.gap = Math.max(10, Math.min(3600, Number(b.gap) || a.gap || 90)); a.cortes = lim(b.cortes); a.juntar = lim(b.juntar);
    await S.setJSON('alb_' + a.slug, a);
    return json({ ok: true });
  }
  if (b.acao === 'apagarFoto') {
    const a = await alb(b.alb); if (!a) return json({ erro: 'Álbum inválido.' }, 400);
    const f = a.fotos.find((x) => x.id === b.id); if (!f) return json({ ok: true });
    await S.delete('prev_' + f.id).catch(() => {}); await S.delete('meta_' + f.id).catch(() => {});
    for (let i = 0; i < f.partes; i++) await S.delete('orig_' + f.id + '_' + i).catch(() => {});
    a.fotos = a.fotos.filter((x) => x.id !== f.id); await S.setJSON('alb_' + a.slug, a); await salvaIdx(a);
    return json({ ok: true });
  }
  if (b.acao === 'apagarAlbum') {
    const a = await alb(b.alb); if (!a) return json({ ok: true });
    if (a.fotos.length) return json({ erro: 'Apague as fotos do álbum primeiro.' }, 400);
    await S.delete('alb_' + a.slug); await S.setJSON('albuns', (await idx()).filter((x) => x.slug !== a.slug));
    return json({ ok: true });
  }
  if (b.acao === 'link') { // gera o link de acesso (álbum todo ou só algumas fotos)
    const a = await alb(b.alb); if (!a) return json({ erro: 'Álbum inválido.' }, 400);
    const ids = Array.isArray(b.fotos) && b.fotos.length ? b.fotos.filter((id) => a.fotos.some((f) => f.id === id)) : null;
    const k = crypto.randomBytes(12).toString('base64').replace(/[^A-Za-z0-9]/g, '').slice(0, 14) + crypto.randomBytes(2).toString('hex');
    const t = { alb: a.slug, nome: String(b.nome || '').trim().slice(0, 50), fotos: ids, tipo: b.tipo === 'pago' ? 'pago' : 'gratis', criado: Date.now() };
    await S.setJSON('tok_' + k, t);
    const L = (await S.get('links', { type: 'json' }).catch(() => null)) || [];
    L.unshift({ k, alb: a.slug, albNome: a.nome, nome: t.nome, tipo: t.tipo, n: ids ? ids.length : 0, criado: t.criado });
    await S.setJSON('links', L.slice(0, 500));
    return json({ ok: true, k });
  }
  if (b.acao === 'apagarLink') {
    if (!/^[A-Za-z0-9]{10,40}$/.test(String(b.k || ''))) return json({ erro: 'Link inválido.' }, 400);
    await S.delete('tok_' + b.k).catch(() => {});
    const L = ((await S.get('links', { type: 'json' }).catch(() => null)) || []).filter((x) => x.k !== b.k);
    await S.setJSON('links', L);
    return json({ ok: true, links: L });
  }
  return json({ erro: 'Ação inválida.' }, 400);
};
