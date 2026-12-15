import { getStore } from '@netlify/blobs';
import { nomeNoInicio, montarPrompt, montarPromptAjuste, limparResposta, SYSTEM_PROMPT, AJUSTE_SYSTEM_PROMPT, SYSTEM_PROMPT_EN, AJUSTE_EN } from './gerar-letra.js';
import { indexarDia } from './_indice.mjs';
import { iaFetch, RESERVA_OR, TEXTO_KIE, TEXTO_TOP, TEXTO_KIE_RESERVA } from './_ia.mjs';

// LETRA RÁPIDA (≈3–5 s): pede a letra a modelos rápidos AO MESMO TEMPO e usa a
// primeira que chegar completa. Responde direto (sem segundo plano, sem streaming).
// Também guarda a letra pelo id — se a pessoa sair da aba, o site recupera depois.
// Se nenhum responder a tempo, o site cai no modo antigo (gerar-letra-background).
// (nov/2026) a Unifically tirou o GPT-5.4 e o 5.4-mini — por isso a letra parou.
// (07/12) só Kie: a Unifically ficou sem saldo e a OpenRouter sem chave (só atrasavam e davam erro)
// 15/12: TODOS ao mesmo tempo (Kie principal + Kie reserva + Haiku); vale o primeiro que entregar a letra completa
const MODELOS = [...TEXTO_KIE, ...TEXTO_KIE_RESERVA, ...TEXTO_TOP];
const LIMITE_MS = 24000; // espera a IA mais rápida terminar (antes desistia em 10 s e recomeçava do zero no modo lento)

function erro(msg, status) {
  return new Response(JSON.stringify({ erro: msg }), { status, headers: { 'Content-Type': 'application/json' } });
}
const str = (b, k, n) => String((b && b[k]) || '').trim().slice(0, n || 3000);

// Teste rápido: abre /.netlify/functions/letra-rapida?teste=1 no navegador
// e mostra se cada modelo da IA está respondendo (não mostra a chave).
async function testarModelos() {
  const apiKey = (process.env.UNIFICALLY_API_KEY || '').trim();
  const out = { kie: process.env.KIE_API_KEY ? 'chave ok' : 'SEM KIE_API_KEY', openrouter: process.env.OPENROUTER_API_KEY ? 'chave ok' : 'sem chave', unifically: apiKey ? 'chave ok' : 'sem chave' };
  // 15/12: o teste também mostra as IAs da Unifically (reserva do modo lento)
  await Promise.all([...MODELOS, 'openai/gpt-6.1-sol', 'google/gemini-3.8-flash', 'anthropic/claude-haiku-4-5'].map(async (m) => {
    const t = Date.now();
    try {
      const r = await iaFetch('ia', {
        method: 'POST', headers: { Authorization: 'Bearer ' + (apiKey || 'x'), 'Content-Type': 'application/json' },
        body: JSON.stringify({ model: m, max_tokens: 400, messages: [{ role: 'user', content: 'Responda só: ok' }] })
      });
      const d = await r.json().catch(() => null);
      const txt = d && d.choices && d.choices[0] && d.choices[0].message && d.choices[0].message.content;
      out[m] = r.ok && txt ? 'OK (' + (Date.now() - t) + 'ms)' : 'ERRO ' + r.status + ' ' + JSON.stringify(d && (d.error || d)).slice(0, 160);
    } catch (e) { out[m] = 'ERRO ' + (e && e.message); }
  }));
  return out;
}

export default async (req) => {
  if (req.method === 'GET' && new URL(req.url).searchParams.get('diag')) {
    const h = await getStore('letras').get('diag_tempos', { type: 'json' }).catch(() => null);
    return new Response(JSON.stringify(h || [], null, 1), { headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' } });
  }
  if (req.method === 'GET' && new URL(req.url).searchParams.get('teste')) {
    return new Response(JSON.stringify(await testarModelos(), null, 2), { headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } });
  }
  if (req.method !== 'POST') return erro('Método não permitido.', 405);
  let b; try { b = await req.json(); } catch { return erro('JSON inválido.', 400); }
  const id = /^[a-zA-Z0-9_-]{8,64}$/.test(String(b.id || '')) ? String(b.id) : null;
  const letraAtual = str(b, 'letraAtual'), instrucao = str(b, 'instrucao', 500);
  const modoAjuste = letraAtual.length > 20 && instrucao.length >= 3;
  const texto = str(b, 'texto', 2000);
  if (!modoAjuste && (!str(b, 'estilo') || texto.length < 30)) return erro('Dados incompletos.', 400); // o Bonzinho pede 30 letras no mínimo
  const apiKey = (process.env.UNIFICALLY_API_KEY || '').trim() || 'x'; // 15/12: a letra roda na Kie; a chave da Unifically não é obrigatória

  const idioma = b.idioma === 'en' ? 'en' : 'pt';
  const prompt = modoAjuste
    ? montarPromptAjuste(letraAtual, instrucao, str(b, 'nomesLetra', 200)) + (idioma === 'en' ? AJUSTE_EN : '')
    : montarPrompt({ idioma,
        estilo: str(b, 'estilo', 40), estiloOutro: str(b, 'estiloOutro', 100), clima: str(b, 'clima', 40),
        relacao: str(b, 'relacao', 40), ocasiao: str(b, 'ocasiao', 80), nomesLetra: str(b, 'nomesLetra', 200),
        frase: str(b, 'frase', 300), voz: str(b, 'voz', 20), de: str(b, 'de', 20), paraGen: str(b, 'paraGen', 20),
        paraOutro: str(b, 'paraOutro', 120), texto
      });
  const system = (modoAjuste ? AJUSTE_SYSTEM_PROMPT : (idioma === 'en' ? SYSTEM_PROMPT_EN : SYSTEM_PROMPT)) +
    (idioma === 'en' ? ' Write the COMPLETE song (every section), never just an excerpt.' : ' Escreva a música COMPLETA (todas as partes da estrutura pedida), nunca só um trecho.');

  const t0 = Date.now();
  const ctrls = [], diag = [];
  async function chamar(m) {
    const ctl = new AbortController(); ctrls.push(ctl);
    try {
      const r = await iaFetch('ia', {
        method: 'POST', signal: ctl.signal,
        headers: { Authorization: 'Bearer ' + apiKey, 'Content-Type': 'application/json' },
        body: JSON.stringify({ model: m, max_tokens: 3000, temperature: modoAjuste ? 0.5 : 0.9,
          messages: [{ role: 'system', content: system }, { role: 'user', content: prompt }] })
      });
      const d = await r.json().catch(() => null);
      const ch = d && d.choices && d.choices[0];
      const txt = ch && ch.message && ch.message.content;
      if (!r.ok || !txt || (ch.finish_reason === 'length')) { diag.push({ m, ms: Date.now() - t0, ok: false, erro: (r.status + ' ' + JSON.stringify((d && (d.error || d.msg)) || (ch && ch.finish_reason) || '').slice(0, 160)) }); console.log('letra-rapida FALHA ' + m + ' ' + r.status + ' ' + JSON.stringify(d).slice(0, 200)); return null; }
      const letra = modoAjuste ? limparResposta(txt) : nomeNoInicio(limparResposta(txt), str(b, 'nomesLetra', 200), idioma, str(b, 'relacao', 40));
      if (letra.split('\n').filter((l) => l.trim()).length < 10) { console.log('letra-rapida curta ' + m); return null; }
      console.log('letra-rapida OK ' + m + ' em ' + (Date.now() - t0) + 'ms');
      diag.push({ m, ms: Date.now() - t0, ok: true });
      return { letra, modelo: m };
    } catch (e) { if (!(e && e.name === 'AbortError')) diag.push({ m, ms: Date.now() - t0, ok: false, erro: String(e && e.message).slice(0, 120) }); return null; }
  }
  // primeiro que entregar uma letra boa ganha; os outros são cancelados
  const corrida = (lim) => new Promise((resolve) => {
    let faltam = MODELOS.length;
    const tm = setTimeout(() => resolve(null), lim || LIMITE_MS);
    MODELOS.forEach((m) => chamar(m).then((v) => { if (v) { clearTimeout(tm); resolve(v); } else if (--faltam === 0) { clearTimeout(tm); resolve(null); } }));
  });
  let vencedor = await corrida();
  // 15/12: se TODAS falharam rápido (ex.: erro momentâneo da Kie), tenta mais uma vez antes de desistir
  if (!vencedor && Date.now() - t0 < 14000) { ctrls.forEach((c) => { try { c.abort(); } catch (e) {} }); await new Promise((r) => setTimeout(r, 800)); vencedor = await corrida(Math.max(4000, 22000 - (Date.now() - t0))); }
  ctrls.forEach((c) => { try { c.abort(); } catch (e) {} });
  try { // diagnóstico: as últimas 10 letras, com o tempo de cada IA
    const L = getStore('letras'), h = (await L.get('diag_tempos', { type: 'json' }).catch(() => null)) || [];
    h.unshift({ em: new Date(Date.now() - 3 * 3600000).toISOString().slice(11, 19), total: Date.now() - t0, venceu: vencedor ? vencedor.modelo : 'NENHUMA (caiu no modo lento)', ias: diag });
    await L.setJSON('diag_tempos', h.slice(0, 10));
    if (vencedor) await L.setJSON('ultimo_ok_letra', { em: Date.now() }); // prova de vida da IA (proteção contra queda)
  } catch (e) {}
  if (!vencedor) return erro('IA lenta agora.', 504);
  try { if (id) await getStore('letras').setJSON(id, { pronto: true, letra: vencedor.letra, em: Date.now(), modelo: vencedor.modelo }); } catch (e) {}
  try { await indexarDia('l'); } catch (e) {}
  return new Response(JSON.stringify({ ok: true, letra: vencedor.letra, ms: Date.now() - t0, modelo: vencedor.modelo }),
    { headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } });
};
