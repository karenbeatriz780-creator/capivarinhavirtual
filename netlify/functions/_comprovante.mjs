import crypto from 'node:crypto';
import { getStore } from '@netlify/blobs';
import { PIX_MANUAL, lerCfgPix } from './_pixmanual.mjs';
import { aplicarPagamento } from './_efi.mjs';
import { indexarDia } from './_indice.mjs';
// 🧾 COMPROVANTE DO PIX MANUAL: a IA lê o print, o sistema confere as regras e (se tudo bater) libera sozinho.
// Regras: é comprovante de Pix CONCLUÍDO · valor = valor do pedido · recebedor = Gusthavo (nome/chave) ·
// data/hora DEPOIS que o Pix foi gerado (e não no futuro) · o mesmo comprovante (código da transação ou a mesma imagem) não vale 2 vezes.
const loja = () => getStore('comprovantes');
const OR = 'https://openrouter.ai/api/v1/chat/completions';
const MODELOS = ['anthropic/claude-haiku-4.5', 'google/gemini-3.6-flash'];
const PROMPT = 'Você confere comprovantes de Pix brasileiros. Leia a imagem e responda SÓ um JSON, sem texto fora dele, com: ' +
  '{"comprovante": true se for um comprovante/recibo de transferência Pix (false se for outra coisa), ' +
  '"concluido": true se o Pix aparece como realizado/concluído/efetuado (false se agendado, pendente, em processamento, cancelado ou não der pra saber), ' +
  '"valor": número em reais (ex 9.99) ou null, "dataHora": "AAAA-MM-DD HH:MM" (horário de Brasília como está no comprovante) ou null, ' +
  '"recebedorNome": texto ou null, "recebedorChave": texto ou null, "recebedorBanco": texto ou null, "pagadorNome": texto ou null, ' +
  '"idTransacao": o código da transação / ID / E2E / autenticação (o mais longo que aparecer, sem espaços) ou null, ' +
  '"editado": true se parecer montagem/edição (textos desalinhados, fontes diferentes, números sobrepostos), "obs": observação curta}';

async function lerIA(dataUrl) {
  // 1º Kie (Gemini lê imagem e PDF) · reserva: OpenRouter (se tiver chave). A IA NÃO DESISTE: 3 rodadas.
  const kie = (process.env.KIE_API_KEY || '').trim(), orc = (process.env.OPENROUTER_API_KEY || '').trim();
  const ehPdf = /^data:application\/pdf/.test(dataUrl);
  const cImg = [{ type: 'text', text: PROMPT }, { type: 'image_url', image_url: { url: dataUrl } }];
  const cPdf = [{ type: 'text', text: PROMPT }, { type: 'file', file: { filename: 'comprovante.pdf', file_data: dataUrl } }];
  const formas = ehPdf ? [cImg, cPdf] : [cImg];
  const tentativas = [];
  formas.forEach((content) => {
    const msgs = [{ role: 'user', content }];
    if (kie) ['gemini-3-8-flash-openai', 'gemini-3-6-flash-openai'].forEach((m) => tentativas.push(['https://api.kie.ai/' + m + '/v1/chat/completions', kie, { messages: msgs, stream: false }, 'kie:' + m]));
    if (orc) MODELOS.forEach((m) => tentativas.push([OR, orc, { model: m, temperature: 0, max_tokens: 500, messages: msgs }, 'or:' + m]));
  });
  if (!tentativas.length) throw new Error('sem chave de IA');
  let ult = null;
  for (let rodada = 0; rodada < 3; rodada++) {
    if (rodada) await new Promise((ok) => setTimeout(ok, rodada * 6000));
    for (const [url, ch, corpo, nome] of tentativas) {
      try {
        const ac = new AbortController(), to = setTimeout(() => ac.abort(), 30000);
        const r = await fetch(url, { method: 'POST', signal: ac.signal, headers: { Authorization: 'Bearer ' + ch, 'Content-Type': 'application/json' }, body: JSON.stringify(corpo) });
        clearTimeout(to);
        const j = await r.json().catch(() => null);
        const txt = j && (((j.choices || [])[0] || {}).message || {}).content || '';
        const m = /\{[\s\S]*\}/.exec(String(txt));
        if (m) { try { return Object.assign(JSON.parse(m[0]), { _modelo: nome }); } catch (e) {} }
        ult = new Error(nome + ': ' + String(txt || JSON.stringify(j || {})).slice(0, 120));
        console.error('comprovante IA', ult.message);
      } catch (e) { ult = e; console.error('comprovante IA', nome, e && e.message); }
    }
  }
  throw ult || new Error('IA falhou');
}
function numValor(v) { // 9.99 · "9,99" · "R$ 9,99" · "1.009,90"
  if (v == null || v === '') return null;
  if (typeof v === 'number') return v;
  let t = String(v).replace(/[^\d.,]/g, '');
  if (/,\d{1,2}$/.test(t)) t = t.replace(/\./g, '').replace(',', '.'); else t = t.replace(/,/g, '');
  const n = Number(t); return isFinite(n) && n > 0 ? n : null;
}
const norm = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase();
const soAlnum = (s) => String(s || '').replace(/[^A-Za-z0-9]/g, '').toUpperCase();
function quandoBR(txt) { // "2026-11-12 17:25" (Brasília) → ms
  const m = /(\d{4})-(\d{2})-(\d{2})(?:[ T](\d{2}):(\d{2}))?/.exec(String(txt || ''));
  if (!m) return null;
  return { t: Date.parse(m[1] + '-' + m[2] + '-' + m[3] + 'T' + (m[4] || '12') + ':' + (m[5] || '00') + ':00-03:00'), temHora: !!m[4] };
}
export function conferir(g, L, hashJaUsado, idJaUsado) {
  const pg = g.pagamento || {}, valorPed = Number(pg.valor || 0), motivos = [];
  if (!L || !L.comprovante) motivos.push('a imagem não parece um comprovante de Pix');
  else {
    if (!L.concluido) motivos.push('o Pix não aparece como concluído (pode estar agendado ou pendente)');
    const vL = numValor(L.valor);
    if (vL == null || vL + 0.011 < valorPed) motivos.push('o valor do comprovante (' + (vL == null ? 'não encontrado' : 'R$ ' + vL.toFixed(2).replace('.', ',')) + ') é diferente do pedido (R$ ' + valorPed.toFixed(2).replace('.', ',') + ')');
    const nome = norm(L.recebedorNome), chave = String(L.recebedorChave || '').toLowerCase();
    const nomeOk = /GUST+H?AVO/.test(nome) || (/SANTOS/.test(nome) && /JESUS/.test(nome));
    const chaveOk = chave && PIX_MANUAL.chave.toLowerCase().indexOf(chave.replace(/[^a-f0-9-]/g, '').slice(0, 8)) >= 0 && chave.replace(/[^a-f0-9-]/g, '').length >= 8;
    if (!nomeOk && !chaveOk) motivos.push('o recebedor do comprovante não é a nossa conta' + (L.recebedorNome ? ' (aparece: ' + String(L.recebedorNome).slice(0, 40) + ')' : ''));
    const q = quandoBR(L.dataHora), gerado = pg.manualEm || g.criadoEm || 0;
    if (!q) motivos.push('não consegui ler a data do comprovante');
    else if (q.temHora ? (q.t < gerado - 3 * 60e3 || q.t > Date.now() + 10 * 60e3) : (q.t < gerado - 24 * 3600e3 || q.t > Date.now() + 24 * 3600e3)) motivos.push('a data/hora do comprovante (' + L.dataHora + ') é de antes do Pix ser gerado');
    if (L.editado) motivos.push('a imagem parece editada');
  }
  if (hashJaUsado && hashJaUsado !== g.id) motivos.push('esse mesmo comprovante já foi usado em outro pedido');
  if (idJaUsado && idJaUsado !== g.id) motivos.push('o código dessa transação já foi usado em outro pedido');
  return motivos;
}
export async function liberarManual(id, origem, extra) {
  const pres = getStore('presentes');
  const g = await pres.get(id, { type: 'json' });
  if (!g) throw new Error('pedido não encontrado');
  if (g.pago) return g;
  aplicarPagamento(g, { e2eid: (extra && extra.e2e) || null, valor: (g.pagamento && g.pagamento.valor) || null }, origem);
  g.pagamento.provedor = 'manual';
  g.pagamento.confirmadoPor = origem;
  if (/^ja-paguei/.test(String(origem))) g.pagamento.semConferencia = true; // liberado só pelo "já paguei", sem ver o Pix
  await pres.setJSON(id, g);
  try { await indexarDia('pg', g.id, g.pagoEm); } catch (e) {}
  return g;
}
// analisa e (se der) libera. imagem = Buffer (jpeg/png). Devolve { status: 'liberado'|'conferir'|'recusado', motivos, leitura }
export async function analisarComprovante(id, imagem, mime, origem, para) {
  const pres = getStore('presentes');
  const g = await pres.get(id, { type: 'json' });
  if (!g) return { status: 'erro', motivos: ['pedido não encontrado'] };
  if (g.pago) return { status: 'liberado', jaPago: true, motivos: [] };
  const pg = g.pagamento || {};
  if (pg.provedor !== 'manual') return { status: 'erro', motivos: ['esse pedido não está no Pix manual'] };
  const k = 'c_' + id, reg = (await loja().get(k, { type: 'json' }).catch(() => null)) || { id, envios: [] };
  if (reg.envios.length >= 40) return { status: 'conferir', motivos: ['muitos envios — vamos conferir manualmente'] };
  const hash = crypto.createHash('sha256').update(imagem).digest('hex').slice(0, 32);
  const imgKey = 'img_' + id + '_' + Date.now();
  await loja().set(imgKey, imagem, { metadata: { mime: mime || 'image/jpeg' } });
  let L = null, erroIA = null;
  try { L = await lerIA('data:' + (mime || 'image/jpeg') + ';base64,' + imagem.toString('base64')); } catch (e) { erroIA = e.message; }
  const idT = L && soAlnum(L.idTransacao).length >= 10 ? soAlnum(L.idTransacao) : null;
  const hU = await loja().get('h_' + hash, { type: 'json' }).catch(() => null);
  const iU = idT ? await loja().get('t_' + idT, { type: 'json' }).catch(() => null) : null;
  const motivos = erroIA ? ['não consegui ler o comprovante agora (' + erroIA.slice(0, 80) + ')'] : conferir(g, L, hU && hU.id, iU && iU.id);
  const cfg = await lerCfgPix();
  // regra do Gusthavo: é comprovante + VALOR certo + RECEBEDOR certo (nome Gusthavo ou a nossa chave) → libera.
  // Barra também o mesmo comprovante já usado em outro pedido. Data, "concluído" e edição ficam só anotados.
  const graves = motivos.filter((m) => /não parece um comprovante|já foi usado|valor do comprovante|recebedor/.test(m));
  const okIA = !erroIA && !graves.length;
  let status = okIA ? 'liberado' : (erroIA ? 'conferir' : 'recusado');
  const envio = { em: Date.now(), img: imgKey, hash, leitura: L, motivos, status, origem };
  reg.envios.push(envio); reg.ult = envio; reg.status = status; reg.valor = pg.valor; reg.whatsapp = g.musicaWhatsapp || g.whatsapp || '';
  reg.para = g.musicaParaNome || g.parceiroNome || ''; reg.criadoEm = g.criadoEm; reg.atualizadoEm = Date.now();
  await loja().setJSON(k, reg);
  await loja().setJSON('h_' + hash, { id, em: Date.now() });
  if (idT) await loja().setJSON('t_' + idT, { id, em: Date.now() });
  if (status === 'liberado') { await liberarManual(id, 'comprovante-ia', { e2e: idT }); await loja().delete('retry_' + id).catch(() => {}); }
  else if (status === 'conferir' && erroIA) { // a IA não desiste: tenta de novo sozinha a cada 3 min (até 24 h)
    const rt = (await loja().get('retry_' + id, { type: 'json' }).catch(() => null)) || { id, desde: Date.now(), n: 0 };
    await loja().setJSON('retry_' + id, Object.assign(rt, { img: imgKey, mime: mime || 'image/jpeg', origem, ult: Date.now() }, para ? { para: String(para) } : {}));
  }
  else await loja().delete('retry_' + id).catch(() => {});
  if (status !== 'liberado') { g.pagamento.comprovante = { status, em: Date.now() }; await pres.setJSON(id, g); }
  if (status === 'conferir' && !(await loja().get('retry_' + id, { type: 'json' }).catch(() => null) || {}).n) try {
    const { avisar } = await import('./_meta.mjs');
    await avisar('🧾 Comprovante ' + (status === 'liberado' ? '✅ LIBERADO automático' : status === 'conferir' ? '⏳ pra CONFERIR' : '❌ recusado pela IA') +
      '\nPedido ' + id + ' · R$ ' + Number(pg.valor || 0).toFixed(2).replace('.', ',') + (L && L.pagadorNome ? ' · ' + L.pagadorNome : '') +
      (motivos.length ? '\nMotivo: ' + motivos.join('; ') : '') + (status !== 'liberado' ? '\nPainel → 🧾 Pix manual' : ''));
  } catch (e) {}
  return { status, motivos, leitura: L };
}

// libera pedido do Pix manual SEM comprovante ("Já paguei" ou 1 minuto depois). Deixa registro pra bater com o extrato.
export async function liberarSemComprovante(id, origem) {
  const g = await getStore('presentes').get(id, { type: 'json' }).catch(() => null);
  if (!g || g.pago || g.cancelado || !g.pagamento || g.pagamento.provedor !== 'manual') return g;
  const cfg = await lerCfgPix();
  if (!cfg.semComprovante) return g;
  const g2 = await liberarManual(id, origem);
  try {
    const k = 'c_' + id, reg = (await loja().get(k, { type: 'json' }).catch(() => null)) || { id, envios: [] };
    Object.assign(reg, { status: 'liberado', semComprovante: true, origemLib: origem, valor: g.pagamento.valor, whatsapp: g.musicaWhatsapp || g.whatsapp || '',
      para: g.musicaParaNome || g.parceiroNome || '', criadoEm: g.criadoEm, atualizadoEm: Date.now(), ult: Object.assign({}, reg.ult || {}, { origem }) });
    await loja().setJSON(k, reg);
    await loja().delete('pend_' + id).catch(() => {});
  } catch (e) {}
  return g2;
}

// a IA não desiste: reprocessa os comprovantes que ela não conseguiu ler (chamado a cada 3 min)
export async function tentarComprovantesDeNovo() {
  const out = [];
  let lista = [];
  try { lista = (await loja().list({ prefix: 'retry_' })).blobs || []; } catch (e) { return out; }
  for (const b of lista.slice(0, 15)) {
    const rt = await loja().get(b.key, { type: 'json' }).catch(() => null);
    if (!rt || !rt.img) { await loja().delete(b.key).catch(() => {}); continue; }
    if (Date.now() - (rt.desde || 0) > 24 * 3600e3) { await loja().delete(b.key).catch(() => {}); continue; }
    const g = await getStore('presentes').get(rt.id, { type: 'json' }).catch(() => null);
    if (!g || g.pago || g.cancelado) { await loja().delete(b.key).catch(() => {}); if (g && g.pago) out.push({ id: rt.id, status: 'jaPago', g, para: rt.para }); continue; }
    const img = await loja().get(rt.img, { type: 'arrayBuffer' }).catch(() => null);
    if (!img) { await loja().delete(b.key).catch(() => {}); continue; }
    rt.n = (rt.n || 0) + 1; await loja().setJSON(b.key, rt);
    const r = await analisarComprovante(rt.id, Buffer.from(img), rt.mime, String(rt.origem || 'whatsapp').replace(/-retry$/, '') + '-retry', rt.para);
    const g2 = r.status === 'liberado' ? await getStore('presentes').get(rt.id, { type: 'json' }).catch(() => null) : null;
    out.push({ id: rt.id, status: r.status, motivos: r.motivos, g: g2 || g, para: rt.para });
  }
  return out;
}

// 🔎 28/11 (plano MED): comprovante de quem fez o pedido com OUTRO número (ou digitou o número errado).
// Acha o pedido pelo próprio comprovante: 1º pelo código E2E na Efí; 2º pelo valor + horário + recebedor
// (só se existir UM pedido que bate). Devolve { g, como, L } ou { nada, L }.
export async function acharPedidoPeloComprovante(imagem, mime) {
  let L = null;
  try { L = await lerIA('data:' + (mime || 'image/jpeg') + ';base64,' + imagem.toString('base64')); } catch (e) { return { nada: 'ia', erro: e && e.message }; }
  if (!L || !L.comprovante) return { nada: 'nao-e-comprovante', L };
  const pres = getStore('presentes');
  const idT = soAlnum(L.idTransacao);
  // código da transação já usado em outro pedido → é desse pedido
  if (idT.length >= 10) {
    const u = await loja().get('t_' + idT, { type: 'json' }).catch(() => null);
    const g = u && u.id ? await pres.get(u.id, { type: 'json' }).catch(() => null) : null;
    if (g) return { g, como: 'codigo-ja-registrado', L };
  }
  // 1) E2E da Efí → txid → pedido
  if (/^E[0-9A-Z]{31}$/.test(idT)) {
    try {
      const { obterToken, efiRequest } = await import('./_efi.mjs');
      const tk = await obterToken();
      const r = await efiRequest('/v2/pix/' + encodeURIComponent(String(L.idTransacao).replace(/\s/g, '')), { token: tk });
      const txid = r && r.ok && r.data && r.data.txid;
      const map = txid ? await getStore('efi-txid').get(txid, { type: 'json' }).catch(() => null) : null;
      const gid = map && (map.giftId || map.id);
      const g = gid ? await pres.get(gid, { type: 'json' }).catch(() => null) : null;
      if (g) {
        if (!g.pago) { aplicarPagamento(g, { e2eid: r.data.endToEndId || idT, valor: r.data.valor }, 'comprovante-e2e'); await pres.setJSON(g.id, g); try { await indexarDia('pg', g.id, g.pagoEm); } catch (e) {} }
        return { g, como: 'e2e-efi', L };
      }
    } catch (e) { console.error('comprovante e2e:', e && e.message); }
  }
  // 2) valor + horário + recebedor: pedidos criados nos últimos 3 dias
  const vL = numValor(L.valor), q = quandoBR(L.dataHora);
  const nome = norm(L.recebedorNome), chave = String(L.recebedorChave || '').toLowerCase().replace(/[^a-f0-9-]/g, '');
  const recOk = /GUST+H?AVO/.test(nome) || (/SANTOS/.test(nome) && /JESUS/.test(nome)) || (chave.length >= 8 && PIX_MANUAL.chave.toLowerCase().indexOf(chave.slice(0, 8)) >= 0);
  if (vL == null || !q || !q.temHora || !recOk) return { nada: 'sem-dados', L };
  const { idsDoDia, diaBR } = await import('./_indice.mjs');
  const dias = [0, 1, 2].map((i) => diaBR(q.t - i * 86400000));
  const ids = [...new Set((await Promise.all(dias.map((d) => idsDoDia(d, 'p').catch(() => [])))).flat())].slice(-1500);
  const gs = [];
  for (let i = 0; i < ids.length; i += 40) {
    (await Promise.all(ids.slice(i, i + 40).map((id) => pres.get(id, { type: 'json' }).catch(() => null)))).forEach((g) => { if (g) gs.push(g); });
  }
  const bate = gs.filter((g) => {
    const pg = g.pagamento || {};
    if (g.cancelado || pg.provedor !== 'manual') return false;
    if (Math.abs(Number(pg.valor || 0) - vL) > 0.011) return false;
    const gerado = pg.manualEm || g.criadoEm || 0;
    return q.t >= gerado - 3 * 60e3 && q.t <= gerado + 6 * 3600e3;
  });
  if (bate.length !== 1) return { nada: bate.length ? 'varios' : 'nenhum', L };
  return { g: bate[0], como: 'valor-horario', L };
}
