// 🧾 28/11: relatório dos 22 MEDs da Efí (pedido do Gusthavo) — acha cada pedido pelo ID PIX (E2E),
// mostra o que foi pedido/entregue, e soma todos os Pix recebidos na Efí no período (taxa de devolução).
// Roda em segundo plano e guarda em gastos/med_relatorio; quem lê é med-relatorio.mjs.
import { getStore } from '@netlify/blobs';
import { obterToken, efiRequest } from './_efi.mjs';
import { idsDoTel, lerIndice } from './_indice.mjs';
const MEDS = [
  ['12/09 01:12','LUCAS CORTASIO FERREIRA',3.99,'E00416968202609120412l3VWi7mWZWk','4659795179'],
  ['18/09 00:34','MAIRA LIMA DA SILVA',19.00,'E18189547202609180334iHYSlrVbCfC','4691296493'],
  ['23/09 22:51','MAYARA GOMES DA SILVA',9.99,'E10573521202609240151lsg2plIRUdY','4723213745'],
  ['12/10 19:42','MARIVALDO PEREIRA DE SANTANA',9.99,'E10573521202610122242nfAC6PR8EUU','4781948834'],
  ['14/10 22:21','VERONIL FERREIRA DA SILVA',9.99,'E18236120202610150120s12490cc398','4797195610'],
  ['15/10 20:19','CLESSIA MARA XAVIER ASSUNCAO',9.99,'E0041696820261015231941gh7UJjUMf','4799179316'],
  ['15/10 23:40','LUIZ CARLOS FIGUEIRA',17.98,'E60701190202610160239DY5AL130EGD','4799516800'],
  ['16/10 16:45','FRANCISCO JOSE MACEDO RODRIGUES',9.99,'E18236120202610161944s0712ff768d','4800848926'],
  ['16/10 22:03','RIVELINO XAVIER DA SILVA JUNIOR',9.99,'E10573521202610170102fr2GiFGkBFs','4801559931'],
  ['18/10 00:30','VANESSA CALIMAN',9.99,'E22896431202610180329JDR5d86e2d9','4804951952'],
  ['18/10 08:05','JOEL FERREIRA DA SILVA',9.99,'E22896431202610181105XXzcc75f545','4805088812'],
  ['18/10 16:26','CARLOS ANDRE ALVES MELO',9.99,'E0000000020261018192642517324274','4805762165'],
  ['18/10 19:56','MAURO HENRIQUE SOUSA DA SILVEIRA',9.99,'E60701190202610182256DY5V6BD5220','4806036983'],
  ['19/10 19:03','JOELMA CAMARGO DE MELO',9.99,'E60701190202610192202DY50U951N5K','4807548403'],
  ['19/10 22:03','JERONIMO HOLLANDA NEIVA NOVAES',9.99,'E0036030520261020010303a9598823f','4807820465'],
  ['20/10 19:50','MARCOS ANTONIO MUSSA DE OLIVEIRA',9.99,'E171840372026102022501wezbOKzvv8','4809616325'],
  ['21/10 23:54','LIGIA CONCEICAO DA SILVA',9.99,'E60701190202610220254DY5L3KDPZB2','4812200252'],
  ['23/10 04:09','EVERSON MARCELINI DA SILVA',9.99,'E10573521202610230708qWau1CgKWYI','4814148094'],
  ['23/10 17:16','KAMILLE GUIMARAES MONTEIRO MACHADO',17.98,'E18236120202610232015s16604bed63','4815337661'],
  ['24/10 07:09','RODRIGO TORRES DE CAMARGO',34.98,'E60701190202610241009DY5UL6F68RK','4816258427'],
  ['29/10 08:28','CIBELE DO NASCIMENTO VASCONCELOS',9.99,'E22896431202610291127eUe98443c76','4825683733'],
  ['30/10 06:39','FABIANA OLIVEIRA DOS SANTOS',9.99,'E9040088820261030093772942243344','4827238151']
];
const LINK = (id) => 'https://capivarinhalove.com.br/#/p/' + encodeURIComponent(id) + '/c';
const dt = (ms) => ms ? new Date(ms).toLocaleString('pt-BR', { timeZone: 'America/Belem' }) : null;
export default async () => {
  const L = getStore('gastos'), pres = getStore('presentes'), zap = getStore('whatsapp'), txs = getStore('efi-txid');
  const out = { geradoEm: Date.now(), pedidos: [], totais: null, erros: [] };
  let tk; try { tk = await obterToken(); } catch (e) { out.erros.push('login Efí: ' + e.message); }
  let idx = null; try { idx = await lerIndice(); } catch (e) {}
  for (const [quando, nome, valor, e2e, protocolo] of MEDS) {
    const p = { quando, nome, valor, e2e, protocolo };
    try {
      const r = tk ? await efiRequest('/v2/pix/' + encodeURIComponent(e2e), { token: tk }) : null;
      const x = (r && r.data) || {};
      p.txid = x.txid || null; p.horarioEfi = x.horario || null; p.infoPagador = x.infoPagador || null;
      p.devolucoes = Array.isArray(x.devolucoes) ? x.devolucoes.map((d) => ({ valor: d.valor, status: d.status, natureza: d.natureza, motivo: d.motivo })) : [];
      if (!r || !r.ok) p.erroEfi = (x && (x.mensagem || x.nome)) || ('HTTP ' + (r && r.status));
      const map = p.txid ? await txs.get(p.txid, { type: 'json' }).catch(() => null) : null;
      const gid = map && (map.giftId || map.id);
      const g = gid ? await pres.get(gid, { type: 'json' }).catch(() => null) : null;
      if (!g) { p.achado = false; out.pedidos.push(p); continue; }
      p.achado = true; p.pedidoId = g.id; p.link = LINK(g.id);
      p.produto = g.produto || 'musica';
      p.whatsapp = g.musicaWhatsapp || g.whatsapp || null;
      p.paraQuem = g.musicaParaNome || g.nomeDela || g.para || null;
      p.deQuem = g.meuNome || g.nomeDele || null;
      p.estilo = g.musicaEstilo || null; p.ocasiao = g.musicaOcasiao || g.ocasiao || null;
      p.pacote = (g.pacote && (g.pacote.tipo || g.pacote)) || null;
      p.extras = g.extrasPix || []; p.valorPedido = (g.pagamento && g.pagamento.valor) || null;
      p.pago = !!g.pago; p.pagoEm = dt(g.pagoEm); p.criadoEm = dt(g.criadoEm);
      p.cancelado = !!g.cancelado;
      p.musicasNoPedido = [g.musicaPreviewUrl, g.musicaPreviewUrl2].filter(Boolean).length;
      p.letra = !!(g.musicaLetra || g.letra || g.musicaLetraTexto);
      // outras músicas do pacote criadas depois (mesmo telefone, "dobroDe" este pedido)
      let extrasCriadas = 0;
      try { const ids = p.whatsapp ? await idsDoTel(p.whatsapp, idx) : []; for (const id of (ids || []).slice(0, 40)) { if (id === g.id) continue; const h = await pres.get(id, { type: 'json' }).catch(() => null); if (h && h.dobroDe === g.id) extrasCriadas += [h.musicaPreviewUrl, h.musicaPreviewUrl2].filter(Boolean).length; } } catch (e) {}
      p.musicasExtrasCriadas = extrasCriadas;
      const z = await zap.get('pago_' + g.id, { type: 'json' }).catch(() => null);
      p.whatsappEntrega = z ? (z.pulado ? 'não enviado (' + z.pulado + ')' : 'enviado em ' + dt(z.em)) : 'sem registro';
      p.liberadoNoSite = p.pago && p.musicasNoPedido > 0;
    } catch (e) { p.erro = e.message; }
    out.pedidos.push(p);
  }
  // total de Pix recebidos na Efí (01/09 → hoje), dia a dia
  if (tk) {
    let n = 0, soma = 0, porMes = {};
    const ini = Date.parse('2026-09-01T03:00:00Z'), fim = Date.now();
    for (let t = ini; t < fim; t += 864e5) {
      const a = new Date(t), b = new Date(Math.min(t + 864e5, fim));
      for (let pag = 0; pag < 20; pag++) {
        const q = '?inicio=' + encodeURIComponent(a.toISOString()) + '&fim=' + encodeURIComponent(b.toISOString()) + '&paginacao.paginaAtual=' + pag + '&paginacao.itensPorPagina=1000';
        const r = await efiRequest('/v2/pix' + q, { token: tk }).catch(() => null);
        if (!r || !r.ok || !r.data) { out.erros.push('lista ' + a.toISOString().slice(0, 10) + ': ' + (r && r.status)); break; }
        const lista = Array.isArray(r.data.pix) ? r.data.pix : [];
        lista.forEach((x) => { n++; const v = Number(x.valor) || 0; soma += v; const m = String(x.horario || '').slice(0, 7); porMes[m] = porMes[m] || { pix: 0, valor: 0 }; porMes[m].pix++; porMes[m].valor = Math.round((porMes[m].valor + v) * 100) / 100; });
        const tot = r.data.parametros && r.data.parametros.paginacao && r.data.parametros.paginacao.quantidadeDePaginas;
        if (!tot || pag + 1 >= tot || !lista.length) break;
      }
    }
    const medN = MEDS.length, medV = MEDS.reduce((s, m) => s + m[2], 0);
    out.totais = { periodo: '01/09/2026 a ' + dt(fim), pixRecebidos: n, valorRecebido: Math.round(soma * 100) / 100, porMes,
      meds: medN, valorMeds: Math.round(medV * 100) / 100,
      taxaMedPorQuantidade: n ? (medN / n * 100).toFixed(2) + '%' : null, taxaMedPorValor: soma ? (medV / soma * 100).toFixed(2) + '%' : null };
  }
  await L.setJSON('med_relatorio', out);
};
