// 30/12 (Gusthavo): WhatsApp da Gusthavo Tour pelo mesmo robô da Capivarinha.
//  - reserva confirmada (Pix caiu ou confirmada no painel) → "Sua reserva está confirmada" + Instagram + telefone
//  - no dia da viagem, às 7h → cobra a 2ª parcela de quem só pagou a 1ª
//  - menu do robô → "Verificar minha viagem" (procura as reservas pelo número)
// Fora da janela de 24 h a Meta só deixa mandar MODELO aprovado (utilidade); dentro dela vai texto normal.
import { getStore } from '@netlify/blobs';
import { enviarTexto, conversaAberta, registrar, chaveNum, VERSAO, wabaId } from './_zap.mjs';

const OK = ['confirmado', 'concluido'];
const SITE_GT = 'https://capivarinhalove.com.br/sites/gusthavotour/';
const INSTA = 'instagram.com/gusthavo_tour';
const FONE = '(94) 99115-6831';
const GRUPO = { '08/01': 'https://chat.whatsapp.com/JLvdGiVM0VBBx1FE7tOGxd' };
const numBR = (v) => { const x = String(v == null ? '' : v).replace(/[^0-9.,]/g, ''); if (x.indexOf(',') < 0 && /\.\d{1,2}$/.test(x)) return Number(x) || 0; return Number(x.replace(/\./g, '').replace(',', '.')) || 0; };
const brl = (v) => 'R$ ' + Number(v || 0).toLocaleString('pt-BR', { minimumFractionDigits: Number(v) % 1 ? 2 : 0, maximumFractionDigits: 2 });
const recebido = (p) => { const d = p.dados || {}; if (String(d.pago == null ? '' : d.pago).trim() !== '') return numBR(d.pago); if (!OK.includes(p.status)) return 0; const t = numBR(d.total); return numBR(String(d.sinal || '').replace(/\(.*\)/, '')) || t / 2; };
const falta = (p) => p.status === 'concluido' ? 0 : Math.round(Math.max(0, numBR((p.dados || {}).total) - recebido(p)) * 100) / 100;
const zap = () => getStore('whatsapp');

// data da viagem (dd/mm) e nome bonito
export function dataDe(p) { const m = String(p.veiculo || '').match(/(\d{2}\/\d{2})/); return m ? m[1] : ''; }
const VIAGEM = { '08/01': 'Complexo Poço Azul · 08/01 → 09/01', '05/02': 'Complexo Poço Azul · Carnaval · 05/02 → 06/02', '07/02': 'Complexo Poço Azul · Carnaval · 07/02 → 08/02', '06/02': 'Lagoa do Japonês · Carnaval · 06/02 → 09/02', '25/03': 'Lagoa do Japonês · Semana Santa · 25/03 → 28/03' };
export function viagemDe(p) { const dt = dataDe(p); return VIAGEM[dt] || ((/lagoa/i.test(p.veiculo || '') ? 'Lagoa do Japonês' : 'Complexo Poço Azul') + (dt ? ' · ' + dt : '')); }
// dia da viagem em ms (meia-noite de Belém), escolhendo o ano mais próximo
export function diaDe(dt, agora = Date.now()) {
  const m = String(dt || '').match(/^(\d{2})\/(\d{2})$/); if (!m) return 0;
  const ano = new Date(agora - 3 * 3600e3).getUTCFullYear();
  // 00h em Belém = 03h UTC; fica com o ano que deixa a data mais perto de hoje
  return [ano - 1, ano, ano + 1].map((y) => Date.UTC(y, +m[2] - 1, +m[1], 3)).sort((x, y) => Math.abs(x - agora) - Math.abs(y - agora))[0];
}
const numZap = (tel) => { let n = String(tel || '').replace(/\D/g, ''); if (n.length < 10) return ''; if (!n.startsWith('55') || n.length <= 11) n = '55' + n; return n; };
export const linkReserva = (p) => SITE_GT + 'reserva/?r=' + p.id + '-' + String((p.dados || {}).tel || '').replace(/\D/g, '').slice(-4);
const nome1 = (p) => String((p.dados || {}).nome || '').trim().split(/\s+/)[0] || 'tudo bem';

// ---------- modelos (aprovação da Meta) ----------
const M_CONF1 = 'gt_reserva_confirmada_v1', M_CONF = 'gt_reserva_confirmada_v2', M_COB = 'gt_segunda_parcela_v1';
const M_ENT = 'gt_entrada_confirmada_v1';
const MODELOS = {
  [M_CONF]: {
    name: M_CONF, language: 'pt_BR', category: 'UTILITY',
    components: [
      { type: 'BODY', text: 'Olá, {{1}}! ✅ Sua reserva na Gusthavo Tour está confirmada.\n\n🚐 Viagem: {{2}}\n💺 Poltrona(s): {{3}}\n💰 Pago: {{4}} · Falta: {{5}}\n\n📸 Siga nosso Instagram: ' + INSTA + '\n💬 Dúvidas: fale com a Gusthavo Tour no ' + FONE + '.',
        example: { body_text: [['Maria', 'Complexo Poço Azul · 08/01 → 09/01', '7, 8', 'R$ 295', 'R$ 295']] } },
      { type: 'BUTTONS', buttons: [{ type: 'URL', text: 'Ver minha reserva', url: SITE_GT + 'reserva/?r={{1}}', example: [SITE_GT + 'reserva/?r=GT1001-4567'] }] }
    ]
  },
  [M_COB]: {
    name: M_COB, language: 'pt_BR', category: 'UTILITY',
    components: [
      { type: 'BODY', text: 'Olá, {{1}}! 🚐 Hoje é o dia da sua viagem com a Gusthavo Tour: {{2}}.\n\nFalta pagar a 2ª parcela da sua reserva: {{3}}. Toque no botão abaixo e pague pelo Pix, a confirmação é na hora.\n\n💬 Dúvidas: fale com a Gusthavo Tour no ' + FONE + '.',
        example: { body_text: [['Maria', 'Complexo Poço Azul · 08/01 → 09/01', 'R$ 147,50']] } },
      { type: 'BUTTONS', buttons: [{ type: 'URL', text: 'Pagar a 2ª parcela', url: SITE_GT + 'pagar/?k={{1}}', example: [SITE_GT + 'pagar/?k=RGT1001'] }] }
    ]
  }
};
MODELOS[M_ENT] = {
  name: M_ENT, language: 'pt_BR', category: 'UTILITY',
  components: [{ type: 'BODY', text: 'Olá, {{1}}! ✅ Sua entrada antecipada do Complexo Poço Azul ({{2}}) já está confirmada.\n\n🎟️ Entrada(s): {{3}}\n\nA Gusthavo Tour fica responsável por garantir que você não enfrente fila, e a sua pulseira já vai ficar reservada com o nome da nossa excursão e o seu nome.\n\n💬 Dúvidas: fale com a Gusthavo Tour no ' + FONE + '.',
    example: { body_text: [['Maria', '09/01', 'Maria Silva, João Silva']] } }]
};
// 'APPROVED' | 'PENDING' | 'REJECTED' | 'erro' — cria se não existir; confere no máximo a cada 15 min
export async function statusModeloGT(nome, forcar, soConsulta) {
  const k = 'modelo_' + nome, c = await zap().get(k, { type: 'json' }).catch(() => null);
  if (!forcar && c && (c.status === 'APPROVED' ? Date.now() - c.em < 6 * 3600e3 : Date.now() - c.em < 15 * 60e3)) return c.status;
  const token = (process.env.WHATSAPP_TOKEN || '').trim(); let status = 'erro', motivo = '';
  try {
    const w = await wabaId(token); if (!w) throw new Error('não achei a conta do WhatsApp Business');
    const g = await (await fetch('https://graph.facebook.com/' + VERSAO + '/' + w + '/message_templates?name=' + nome + '&fields=name,status,category,rejected_reason', { headers: { Authorization: 'Bearer ' + token } })).json();
    const t = (g.data || []).find((x) => x.name === nome);
    if (t) { status = t.status; motivo = t.rejected_reason && t.rejected_reason !== 'NONE' ? t.rejected_reason : ''; }
    else if (g.error) throw new Error(g.error.message);
    else if (soConsulta || !MODELOS[nome]) status = 'sem';
    else {
      const cr = await (await fetch('https://graph.facebook.com/' + VERSAO + '/' + w + '/message_templates', { method: 'POST', headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' }, body: JSON.stringify(MODELOS[nome]) })).json();
      if (cr.error) throw new Error(cr.error.error_user_msg || cr.error.message);
      status = cr.status || 'PENDING';
      await registrar('modelo', { erro: 'Modelo da Gusthavo Tour "' + nome + '" enviado pra aprovação da Meta (' + status + ')' });
    }
  } catch (e) { motivo = String(e.message || e).slice(0, 200); }
  await zap().setJSON(k, { status, motivo, em: Date.now() }).catch(() => {});
  if ((status === 'erro' || status === 'REJECTED') && (!c || c.status !== status)) await registrar('falha', { erro: 'Modelo Gusthavo Tour ' + nome + ': ' + status + (motivo ? ' — ' + motivo : '') });
  return status;
}
async function chamarModelo(para, nome, vars, chaveLink) {
  const token = (process.env.WHATSAPP_TOKEN || '').trim(), phoneId = (process.env.WHATSAPP_PHONE_ID || '').trim();
  if (!token || !phoneId) return false;
  const r = await fetch('https://graph.facebook.com/' + VERSAO + '/' + phoneId + '/messages', { method: 'POST', headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
    body: JSON.stringify({ messaging_product: 'whatsapp', to: para, type: 'template', template: { name: nome, language: { code: 'pt_BR' }, components: [
      { type: 'body', parameters: vars.map((v) => ({ type: 'text', text: String(v).slice(0, 120) })) },
      { type: 'button', sub_type: 'url', index: '0', parameters: [{ type: 'text', text: chaveLink }] }] } }) }).catch(() => null);
  if (!r || !r.ok) { const t = r ? (await r.text()).slice(0, 300) : 'sem conexão'; await registrar('falha', { para, erro: 'Gusthavo Tour (' + nome + '): ' + t }); return false; }
  await zap().setJSON('out_' + chaveNum(para) + '_' + Date.now(), { para, txt: '[modelo ' + nome + '] ' + vars.join(' · '), em: Date.now() }).catch(() => {});
  return true;
}

// junta as reservas da mesma pessoa (mesmo WhatsApp) na mesma viagem
function doGrupo(lista, p) {
  const k = chaveNum((p.dados || {}).tel), dt = dataDe(p);
  return lista.filter((o) => OK.includes(o.status) && dataDe(o) === dt && chaveNum((o.dados || {}).tel) === k);
}
const poltronas = (ps) => ps.map((o) => (o.dados || {}).assentos).filter(Boolean).join(', ') || '—';

// ✅ reserva confirmada (1 vez por reserva). Volta 'ok' | 'ja' | 'sem' | 'espera' | 'erro'
export async function avisarConfirmadaGT(lista, p) {
  const d = p.dados || {}, para = numZap(d.tel);
  if (!para || !OK.includes(p.status)) return 'sem';
  if (await zap().get('gtconf_' + p.id, { type: 'json' }).catch(() => null)) return 'ja';
  const ps = doGrupo(lista, p);
  const pago = ps.reduce((a, o) => a + recebido(o), 0), fal = ps.reduce((a, o) => a + falta(o), 0);
  const dt = dataDe(p), grupo = GRUPO[dt], chave = 'R' + p.id;
  if (pago < 1) return 'sem'; // 30/12: pré-reserva do painel com 'Já pago' 0 → só confirma quando o cliente pagar
  const aberta = await conversaAberta(para);
  let ok = false, via = '';
  if (aberta) {
    ok = await enviarTexto(aberta, '✅ *Sua reserva está confirmada!* Obrigado, ' + nome1(p) + '! 💙\n\n🚐 *Viagem:* ' + viagemDe(p) + '\n💺 *Poltrona(s):* ' + poltronas(ps) + (d.emb ? '\n📍 *Embarque:* ' + d.emb : '') + (ps.some((o) => (o.dados || {}).bonusFoto || (String((o.dados || {}).van) === '16' && (new Date(o.em).getTime() < Date.UTC(2026, 11, 30, 20, 0) || /^cana/i.test(String((o.dados || {}).cidade || (o.dados || {}).emb || ''))))) ? '\n🎁 *Bônus:* sessão fotográfica confirmada' : '') + '\n💰 *Pago:* ' + brl(pago) + (fal >= 1 ? ' · *Falta:* ' + brl(fal) : ' · tudo pago 🎉') +
      '\n\n🔗 Ver minha reserva: ' + linkReserva(p) + (grupo ? '\n👥 Grupo da excursão: ' + grupo : '') +
      '\n\n📸 Siga nosso Instagram: ' + INSTA + '\n💬 Dúvidas: fale com a Gusthavo Tour no ' + FONE);
    via = 'texto';
  } else if ((await statusModeloGT(M_CONF)) !== 'APPROVED' && (await statusModeloGT(M_CONF1, false, true)) === 'APPROVED') { // 30/12: o v1 já aprovado (botão abre o Pix/reserva) enquanto o v2 não sai
    ok = await chamarModelo(para, M_CONF1, [nome1(p), viagemDe(p), poltronas(ps), brl(pago), fal >= 1 ? brl(fal) : 'nada, tudo pago'], chave); via = 'modelo v1';
  } else if ((await statusModeloGT(M_CONF)) === 'APPROVED') {
    ok = await chamarModelo(para, M_CONF, [nome1(p), viagemDe(p), poltronas(ps), brl(pago), fal >= 1 ? brl(fal) : 'nada, tudo pago'], p.id + '-' + String(d.tel || '').replace(/\D/g, '').slice(-4)); via = 'modelo';
  } else return 'espera';
  if (!ok) return 'erro';
  for (const o of ps) await zap().setJSON('gtconf_' + o.id, { em: Date.now(), via, para }).catch(() => {});
  await registrar('gt_confirmada', { para, erro: 'Gusthavo Tour: reserva confirmada enviada · ' + p.id + ' (' + via + ')' });
  return 'ok';
}

// 💳 2ª parcela no dia da viagem (1 vez por pessoa/viagem)
export async function cobrarSegundaGT(lista, p) {
  const d = p.dados || {}, para = numZap(d.tel), dt = dataDe(p);
  if (!para || !OK.includes(p.status)) return 'sem';
  const kc = 'gtcob_' + chaveNum(d.tel) + '_' + dt.replace('/', '');
  if (await zap().get(kc, { type: 'json' }).catch(() => null)) return 'ja';
  const ps = doGrupo(lista, p), fal = ps.reduce((a, o) => a + falta(o), 0);
  if (fal < 1) return 'sem';
  const dono = ps.find((o) => falta(o) >= 1) || p, chave = 'R' + dono.id;
  const aberta = await conversaAberta(para);
  let ok = false, via = '';
  if (aberta) {
    ok = await enviarTexto(aberta, '🚐 *Hoje é o dia da sua viagem!* Bom dia, ' + nome1(p) + '!\n\n' + viagemDe(p) + '\n\nFalta pagar a *2ª parcela*: *' + brl(fal) + '*.\nPague pelo Pix aqui, a confirmação é na hora 👇\n' + SITE_GT + 'pagar/?k=' + chave + '\n\n💬 Dúvidas: fale com a Gusthavo Tour no ' + FONE);
    via = 'texto';
  } else if ((await statusModeloGT(M_COB)) === 'APPROVED') {
    ok = await chamarModelo(para, M_COB, [nome1(p), viagemDe(p), brl(fal)], chave); via = 'modelo';
  } else return 'espera';
  if (!ok) return 'erro';
  await zap().setJSON(kc, { em: Date.now(), via, para, valor: fal }).catch(() => {});
  await registrar('gt_cobranca', { para, erro: 'Gusthavo Tour: cobrança da 2ª parcela enviada · ' + brl(fal) + ' (' + via + ')' });
  return 'ok';
}

// 🔎 robô: "Verificar minha viagem"
export async function minhaViagemZap(de) {
  const db = await getStore({ name: 'gtour', consistency: 'strong' }).get('pedidos', { type: 'json' }).catch(() => null);
  const k = chaveNum(de), hoje = Date.now() - 864e5;
  const meus = ((db && db.lista) || []).filter((p) => p.status !== 'cancelado' && chaveNum((p.dados || {}).tel) === k && diaDe(dataDe(p)) >= hoje);
  if (!meus.length) {
    await enviarTexto(de, '🔎 Não encontrei nenhuma reserva neste número.\n\nSe você reservou com outro WhatsApp, fale com a Gusthavo Tour no ' + FONE + '.\n\n🚐 Para reservar, escolha a sua poltrona pelo site:\n' + SITE_GT + '\n\n📸 Instagram: ' + INSTA);
    return true;
  }
  const porViagem = {};
  meus.forEach((p) => { (porViagem[dataDe(p)] = porViagem[dataDe(p)] || []).push(p); });
  const blocos = Object.keys(porViagem).map((dt) => {
    const ps = porViagem[dt], p = ps[0], pago = ps.reduce((a, o) => a + recebido(o), 0), fal = ps.reduce((a, o) => a + falta(o), 0);
    const conf = ps.some((o) => OK.includes(o.status)), dono = ps.find((o) => falta(o) >= 1) || p;
    return '🚐 *' + viagemDe(p) + '*\n' + (conf ? '✅ Reserva confirmada' : '⏳ Aguardando o pagamento do Pix') + '\n💺 Poltrona(s): ' + poltronas(ps) + ((p.dados || {}).emb ? '\n📍 Embarque: ' + p.dados.emb : '') +
      '\n💰 Pago: ' + brl(pago) + (fal >= 1 ? ' · Falta: ' + brl(fal) + '\n💳 Pagar pelo Pix: ' + SITE_GT + 'pagar/?k=R' + dono.id : ' · tudo pago 🎉') + '\n🔗 Ver minha reserva: ' + linkReserva(p) + (GRUPO[dt] && conf ? '\n👥 Grupo da excursão: ' + GRUPO[dt] : '');
  });
  await enviarTexto(de, 'Oi, ' + nome1(meus[0]) + '! 💙 Encontrei sua viagem:\n\n' + blocos.join('\n\n') + '\n\n📸 Instagram: ' + INSTA + '\n💬 Dúvidas: fale com a Gusthavo Tour no ' + FONE);
  return true;
}

// 🎟️ entrada antecipada paga → confirmação pro comprador + aviso pros 2 números do Gusthavo
export async function avisarEntradaGT(ids) {
  const S = getStore({ name: 'gtour', consistency: 'strong' });
  const A = await S.get('antecipadas', { type: 'json' }).catch(() => null);
  const xs = ((A && A.lista) || []).filter((x) => ids.includes(x.id));
  if (!xs.length) return 'sem';
  const x0 = xs[0], dia = x0.dia || '', nomes = xs.map((x) => x.nome).join(', ');
  const pagosDia = ((A && A.lista) || []).filter((x) => x.dia === dia && x.status === 'pago').length;
  const adm = '🎟️ *ENTRADA ANTECIPADA PAGA* (Pix automático)\n\n👥 ' + xs.length + ' entrada(s): ' + nomes + '\n📱 ' + (x0.tel || '—') + (x0.tel ? '\nhttps://wa.me/55' + x0.tel : '') + (x0.reserva ? '\n🚐 Reserva ' + x0.reserva + (x0.poltrona ? ' · poltrona(s) ' + x0.poltrona : '') : (x0.poltrona ? '\n💺 Poltrona(s) ' + x0.poltrona : '\n⚠️ Não achei reserva nesse WhatsApp')) + '\n🗓️ Excursão de ' + (x0.viagem || '?') + ' · entrada do dia ' + dia + (x0.van ? ' · ' + x0.van : '') + '\n💰 ' + brl(xs.length * (x0.valor || 90)) + '\n📊 Entradas pagas do dia ' + dia + ': ' + pagosDia;
  if (!(await zap().get('gtentadm_' + x0.id, { type: 'json' }).catch(() => null))) { await zap().setJSON('gtentadm_' + x0.id, { em: Date.now() }).catch(() => {}); for (const n of ['5591988039960', '5594991156831']) await enviarTexto(n, adm).catch(() => {}); }
  const para = numZap(x0.tel); if (!para) return 'sem';
  if (await zap().get('gtent_' + x0.id, { type: 'json' }).catch(() => null)) return 'ja';
  const nm = String(x0.nome || '').split(' ')[0] || 'tudo bem';
  const aberta = await conversaAberta(para); let ok = false, via = '';
  if (aberta) {
    ok = await enviarTexto(aberta, '✅ *Sua entrada antecipada já está confirmada!* Obrigado, ' + nm + '! 💙\n\n🌊 Complexo Poço Azul · ' + dia + '\n🎟️ Entrada(s): ' + nomes + '\n\nA Gusthavo Tour fica responsável por garantir que você *não enfrente fila*, e a sua *pulseira já vai ficar reservada* com o nome da nossa excursão e o seu nome.\n\n📸 Instagram: ' + INSTA + '\n💬 Dúvidas: fale com a Gusthavo Tour no ' + FONE);
    via = 'texto';
  } else if ((await statusModeloGT(M_ENT)) === 'APPROVED') {
    const token = (process.env.WHATSAPP_TOKEN || '').trim(), phoneId = (process.env.WHATSAPP_PHONE_ID || '').trim();
    const r = await fetch('https://graph.facebook.com/' + VERSAO + '/' + phoneId + '/messages', { method: 'POST', headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
      body: JSON.stringify({ messaging_product: 'whatsapp', to: para, type: 'template', template: { name: M_ENT, language: { code: 'pt_BR' }, components: [{ type: 'body', parameters: [nm, dia, nomes].map((v) => ({ type: 'text', text: String(v).slice(0, 200) })) }] } }) }).catch(() => null);
    ok = !!(r && r.ok); via = 'modelo';
    if (!ok) await registrar('falha', { para, erro: 'Gusthavo Tour (entrada): ' + (r ? (await r.text()).slice(0, 200) : 'sem conexão') });
  } else { await zap().setJSON('gtent_pend_' + x0.id, { em: Date.now(), ids }).catch(() => {}); return 'espera'; }
  if (ok) { for (const x of xs) await zap().setJSON('gtent_' + x.id, { em: Date.now(), via }).catch(() => {}); await zap().delete('gtent_pend_' + x0.id).catch(() => {}); }
  return ok ? 'ok' : 'erro';
}
