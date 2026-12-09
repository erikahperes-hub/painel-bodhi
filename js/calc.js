import { store } from './store.js?v=241';
import { sum, diasAte, diasTxt, dataBR } from './util.js?v=241';
import { atrasada, eMinha, prazoAjuste, aprovadoEm, diasEsperando } from './conteudo.js?v=241';
import { igApi } from './instagram-api.js?v=241';

export function faixaProposta(p) {
  const valores = (p.pacotes || []).map((x) => Number(x.preco) || 0).filter((v) => v > 0);
  if (!valores.length) return { min: 0, max: 0 };
  if (p.pacotesModo === 'alternativas') return { min: Math.min(...valores), max: Math.max(...valores) };
  const total = sum(valores);
  return { min: total, max: total };
}

export function nomeCliente(c) {
  return c ? c.nome : '';
}

const mesDe = (iso) => String(iso || '').slice(0, 7);

// Lançamentos (receitas e despesas) que valem para o mês "ym" (AAAA-MM).
// Os que se repetem todo mês valem a partir do mês da data, até a data final (se houver).
export function lancamentosDoMes(ym) {
  return store.todos('lancamento').filter((l) => {
    if (!l.data) return false;
    if (l.recorrente) return mesDe(l.data) <= ym && (!l.ate || mesDe(l.ate) >= ym);
    return mesDe(l.data) === ym;
  });
}

// Mês "realizado": tem lançamentos vindos dos extratos (banco, Asaas, cartão).
// Nele a receita é o que entrou de verdade, e não as mensalidades dos contratos de hoje.
export const ehDoExtrato = (l) => l.origem === 'extrato';

export function resumoMes(ym, { estimar = true } = {}) {
  const hoje = mesDe(new Date().toISOString());
  const clientes = store.todos('cliente');
  const lancs = lancamentosDoMes(ym);
  const realizado = lancs.some(ehDoExtrato);
  // Meses futuros contam só clientes ativos; o mês atual e os passados incluem quem está encerrando.
  // Com estimar=false (panorama de meses que já passaram), mês sem extrato não inventa mensalidades.
  const fixos = realizado || !estimar ? [] : clientes.filter((c) => !c.interno && c.mensalidade && (c.status === 'ativo' || (c.status === 'encerrando' && ym <= hoje)));
  const receitasExtras = lancs.filter((l) => l.tipo === 'receita');
  const despesas = lancs.filter((l) => l.tipo === 'despesa');
  const retiradas = sum(lancs.filter((l) => l.tipo === 'retirada').map((l) => l.valor));
  const aportes = sum(lancs.filter((l) => l.tipo === 'aporte').map((l) => l.valor));
  const receitaFixa = sum(fixos.map((c) => c.mensalidade));
  const receita = receitaFixa + sum(receitasExtras.map((l) => l.valor));
  const custos = sum(despesas.map((l) => l.valor));
  const resultado = receita - custos;

  let porCliente;
  if (realizado) {
    // Agrupa o que cada cliente pagou de verdade no mês.
    const grupos = {};
    for (const l of receitasExtras) {
      const nome = (l.clienteId && store.obter('cliente', l.clienteId)?.nome) || l.clienteNome || l.descricao;
      (grupos[nome] ||= { nome, receita: 0, custo: 0 }).receita += l.valor;
    }
    for (const l of despesas) {
      const nome = l.clienteId && store.obter('cliente', l.clienteId)?.nome;
      if (nome && grupos[nome]) grupos[nome].custo += l.valor;
    }
    porCliente = Object.values(grupos).map((g) => ({ ...g, resultado: g.receita - g.custo, margem: g.receita ? Math.round(((g.receita - g.custo) / g.receita) * 100) : 0 }));
  } else {
    porCliente = fixos.map((c) => {
      const rec = c.mensalidade + sum(receitasExtras.filter((l) => l.clienteId === c.id).map((l) => l.valor));
      const custo = sum(despesas.filter((l) => l.clienteId === c.id).map((l) => l.valor));
      return { cliente: c, nome: c.nome, receita: rec, custo, resultado: rec - custo, margem: rec ? Math.round(((rec - custo) / rec) * 100) : 0 };
    });
  }
  porCliente.sort((a, b) => b.receita - a.receita);

  const porCategoria = {};
  for (const l of despesas) porCategoria[l.categoria || 'Outros'] = (porCategoria[l.categoria || 'Outros'] || 0) + l.valor;

  return {
    ym, realizado, fixos, receitasExtras, despesas, receitaFixa, receita, custos, resultado, retiradas, aportes, porCategoria,
    margem: receita ? Math.round((resultado / receita) * 100) : 0,
    fixas: sum(despesas.filter((l) => l.recorrente).map((l) => l.valor)),
    variaveis: sum(despesas.filter((l) => !l.recorrente).map((l) => l.valor)),
    porCliente,
  };
}

// Panorama de um ano (AAAA): um resumo por mês, até o mês atual.
export function panoramaAno(ano) {
  const hoje = mesDe(new Date().toISOString());
  const meses = [];
  for (let m = 1; m <= 12; m++) {
    const ym = `${ano}-${String(m).padStart(2, '0')}`;
    if (ym > hoje) break;
    // Só o mês atual é estimado pelas mensalidades; meses passados sem extrato ficam como "sem extrato".
    const r = resumoMes(ym, { estimar: ym === hoje });
    r.semDados = !r.realizado && ym < hoje;
    meses.push(r);
  }
  const total = (k) => sum(meses.map((r) => r[k]));
  const categorias = {};
  const clientesAno = {};
  for (const r of meses) {
    for (const [c, v] of Object.entries(r.porCategoria)) categorias[c] = (categorias[c] || 0) + v;
    for (const x of r.porCliente) clientesAno[x.nome] = (clientesAno[x.nome] || 0) + x.receita;
  }
  const receita = total('receita');
  const custos = total('custos');
  return {
    ano, meses, receita, custos, resultado: receita - custos, retiradas: total('retiradas'), aportes: total('aportes'),
    margem: receita ? Math.round(((receita - custos) / receita) * 100) : 0,
    categorias: Object.entries(categorias).sort((a, b) => b[1] - a[1]),
    clientes: Object.entries(clientesAno).sort((a, b) => b[1] - a[1]),
    realizados: meses.filter((r) => r.realizado).length,
  };
}

export function metricas() {
  // A conta da própria Bôdhi (marcada como "interna") não entra nas receitas, médias e contagens de clientes.
  const clientes = store.todos('cliente').filter((c) => !c.interno);
  const ativos = clientes.filter((c) => c.status === 'ativo').sort((a, b) => b.mensalidade - a.mensalidade);
  const encerrando = clientes.filter((c) => c.status === 'encerrando');
  const mrr = sum(ativos.map((c) => c.mensalidade));
  const mrrAgora = mrr + sum(encerrando.map((c) => c.mensalidade));
  const maior = ativos[0] || null;

  const abertas = store.todos('proposta').filter((p) => p.status === 'aguardando');
  const rec = abertas.filter((p) => p.tipo === 'recorrente');
  const avu = abertas.filter((p) => p.tipo !== 'recorrente');
  const potRec = sum(rec.map((p) => faixaProposta(p).max));
  const potAvuMin = sum(avu.map((p) => faixaProposta(p).min));
  const potAvuMax = sum(avu.map((p) => faixaProposta(p).max));

  const contratos = store.todos('contrato');
  const vigentes = contratos
    .filter((c) => c.tipo !== 'avulso' && c.fim && diasAte(c.fim) !== null && diasAte(c.fim) >= -30)
    .sort((a, b) => a.fim.localeCompare(b.fim));
  const renovacao = vigentes[0] ? { contrato: vigentes[0], dias: diasAte(vigentes[0].fim) } : null;

  const maiorParte = mrr && maior ? Math.round((maior.mensalidade / mrr) * 100) : 0;

  return {
    clientes, ativos, encerrando, mrr, mrrAgora,
    ticket: ativos.length ? mrr / ativos.length : 0,
    maior, maiorParte,
    abertas, potRec, potAvuMin, potAvuMax,
    contratos, renovacao,
  };
}

export function alertas() {
  const m = metricas();
  const lista = [];
  const cli = (id) => store.obter('cliente', id);

  m.contratos.filter((c) => c.tipo !== 'avulso').forEach((c) => {
    const d = diasAte(c.fim);
    if (d !== null && d <= 60 && d >= -30) {
      const nome = cli(c.clienteId)?.nome || c.contratanteNome || 'Contrato';
      lista.push({ nivel: 0, tipo: 'warn', tag: 'Renovação próxima', icone: 'calendar', rota: 'contratos', ref: c.id,
        titulo: `Contrato da ${nome}`, texto: `vence em ${dataBR(c.fim)} (${diasTxt(d)}). Vale já conversar sobre renovação.` });
    }
  });
  m.encerrando.forEach((c) => {
    lista.push({ nivel: 1, tipo: 'warn', tag: 'Encerrando', icone: 'alert', rota: 'clientes', ref: c.id,
      titulo: c.nome, texto: c.encerramentoNota || `está em encerramento. Restam ${m.ativos.length} clientes fixos depois disso.` });
  });
  // Propostas enviadas para assinatura online: o que o cliente fez pelo link.
  store.orcamentos().forEach((o) => {
    const nome = store.obter('proposta', o.proposta_id)?.clienteNome || o.dados?.razao || 'Cliente';
    const base = { rota: 'propostas', ref: o.proposta_id, titulo: nome };
    if (o.assinada_em && !(o.bodhi || []).length) lista.push({ ...base, nivel: 0, tipo: 'warn', tag: 'Contrato assinado', icone: 'doc', texto: 'assinou o contrato pelo link. Falta a assinatura da Bôdhi Marketing (botão na proposta).' });
    else if (!o.ativo || o.assinada_em) return;
    else if (o.conversar_em && !o.aceita_em) lista.push({ ...base, nivel: 0, tipo: 'warn', tag: 'Quer conversar', icone: 'comment', texto: o.conversar_msg ? `quer conversar antes de aceitar: ${o.conversar_msg}` : 'quer conversar antes de aceitar a proposta.' });
    else if (o.aceita_em) lista.push({ ...base, nivel: 1, tipo: 'info', tag: 'Proposta aceita', icone: 'check', texto: o.dados_em ? 'aceitou e preencheu os dados. Falta assinar o contrato.' : 'aceitou a proposta. Falta preencher os dados e assinar.' });
  });
  m.abertas.forEach((p) => {
    const o = store.orcamentoDaProposta(p.id);
    if (o && (o.aceita_em || o.conversar_em)) return;
    lista.push({ nivel: 2, tipo: 'info', tag: 'Aguardando retorno', icone: 'send', rota: 'propostas', ref: p.id,
      titulo: p.clienteNome, texto: `${p.titulo}: proposta enviada, aguardando resposta.` });
  });
  const esperando = new Map();
  store.todos('conteudo').filter((p) => !p.arquivada).forEach((p) => {
    const nome = cli(p.clienteId)?.nome || 'Cliente';
    const ate = prazoAjuste(p);
    const devolver = ate ? ` Devolver até ${dataBR(ate).slice(0, 5)}.` : '';
    const comPrazo = (t) => (devolver ? String(t).replace(/[\s.]*$/, '.') + devolver : t);
    // Cliente sem responder há 3 dias ou mais: junta por cliente, para um lembrete só.
    const d = diasEsperando(p);
    if (d !== null && d >= 3 && p.clienteId) { const g = esperando.get(p.clienteId) || { n: 0, dias: 0 }; g.n += 1; g.dias = Math.max(g.dias, d); esperando.set(p.clienteId, g); }
    // Os avisos de ajuste e de aprovação vão para a responsável pela tarefa.
    if (!eMinha(p)) return;
    // Aprovado pelo cliente nos últimos 3 dias e ainda não publicado: hora de agendar.
    const apr = p.etapa === 'aprovado' && !p.concluida ? aprovadoEm(p) : '';
    if (apr && Date.now() - new Date(apr).getTime() < 3 * 864e5) {
      lista.push({ nivel: 1, tipo: 'info', tag: 'Aprovado', icone: 'check', rota: 'conteudo', ref: p.clienteId, tarefa: p.id,
        titulo: `${nome}: ${p.titulo}`, texto: 'o cliente aprovou. Pode agendar a publicação.' });
    }
    if (p.planejamento === 'ajustes') {
      lista.push({ nivel: 1, tipo: 'warn', tag: 'Ajuste no planejamento', icone: 'edit', rota: 'conteudo', ref: p.clienteId,
        titulo: `${nome}: ${p.titulo}`, texto: comPrazo(p.ajustePlano ? `pediu ajuste no planejamento: ${p.ajustePlano}` : 'o cliente pediu ajuste no planejamento desta tarefa.'), tarefa: p.id });
    }
    if (p.etapa === 'ajustes') {
      lista.push({ nivel: 1, tipo: 'warn', tag: 'Ajuste pedido', icone: 'edit', rota: 'conteudo', ref: p.clienteId,
        titulo: `${nome}: ${p.titulo}`, texto: comPrazo(p.ajuste ? `pediu ajuste: ${p.ajuste}` : 'o cliente pediu ajuste nesta tarefa.'), tarefa: p.id });
    } else if (atrasada(p)) {
      lista.push({ nivel: 1, tipo: 'warn', tag: 'Tarefa atrasada', icone: 'calendar', rota: 'conteudo', ref: p.clienteId,
        titulo: `${nome}: ${p.titulo}`, texto: `passou da data de publicação (${dataBR(p.publicar)}).`, tarefa: p.id });
    }
  });
  esperando.forEach((g, clienteId) => {
    lista.push({ nivel: 1, tipo: 'warn', tag: 'Sem resposta', icone: 'send', rota: 'conteudo', ref: clienteId,
      titulo: cli(clienteId)?.nome || 'Cliente', texto: `${g.n === 1 ? '1 conteúdo espera' : `${g.n} conteúdos esperam`} aprovação há ${g.dias} dias.`,
      botao: { act: 'lembrar-cliente', id: clienteId, n: g.n, rotulo: 'Lembrar no WhatsApp' } });
  });
  // Instagram dos clientes: leitura automática com problema, parada, ou autorização perto de vencer.
  igApi.conexoes().forEach((x) => {
    const nome = cli(x.clienteId)?.nome || 'Cliente';
    const dias = diasAte(String(x.expiraEm || '').slice(0, 10));
    const parada = x.ultimaLeitura && Date.now() - new Date(x.ultimaLeitura).getTime() > 36 * 3600e3;
    if (x.ultimoErro) lista.push({ nivel: 1, tipo: 'warn', tag: 'Instagram', icone: 'alert', rota: 'relatorio', ref: x.clienteId, titulo: `Instagram de ${nome}`, texto: `a leitura automática falhou: ${x.ultimoErro}` });
    else if (parada) lista.push({ nivel: 1, tipo: 'warn', tag: 'Instagram', icone: 'alert', rota: 'relatorio', ref: x.clienteId, titulo: `Instagram de ${nome}`, texto: 'a leitura automática está parada há mais de um dia e meio.' });
    else if (dias !== null && dias <= 10) lista.push({ nivel: 1, tipo: 'warn', tag: 'Instagram', icone: 'alert', rota: 'relatorio', ref: x.clienteId, titulo: `Instagram de ${nome}`, texto: `a autorização vence em ${diasTxt(dias)}. Conecte o Instagram de novo no Relatório.` });
  });
  store.todos('pendencia').filter((x) => !x.feito && x.destaque).forEach((x) => {
    lista.push({ nivel: 3, tipo: 'mute', tag: 'Pendente', icone: 'file', rota: 'comercial', ref: x.id, titulo: x.titulo, texto: x.texto || '' });
  });
  return lista.sort((a, b) => a.nivel - b.nivel);
}
