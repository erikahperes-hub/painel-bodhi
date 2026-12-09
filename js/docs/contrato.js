import { store } from '../store.js?v=241';
import { toast } from '../util.js?v=241';
import { documento, abrirDocumento } from './base.js?v=241';
import { CLAUSULAS_PADRAO, PREAMBULO_PADRAO } from './modeloContrato.js?v=241';
import { CSS_CONTRATO, variaveisContrato, montarContrato, dataHoraBR } from './contratoTexto.js?v=241';
import { lerOrcamento, contratoDoOrcamento } from '../orcamento.js?v=241';

// Completa o contrato com os dados da ficha do cliente quando faltar algo.
function comCliente(c) {
  const cli = store.obter('cliente', c.clienteId);
  return {
    ...c,
    contratanteRazao: c.contratanteRazao || cli?.empresa?.razao || cli?.nome || '',
    contratanteCnpj: c.contratanteCnpj || cli?.empresa?.cnpj || '',
    contratanteEndereco: c.contratanteEndereco || cli?.empresa?.endereco || '',
    contratanteRepresentante: c.contratanteRepresentante || cli?.empresa?.representante || '',
  };
}

export function variaveis(c, empresa) { return variaveisContrato(comCliente(c), empresa); }

export function modeloAtual() {
  const cfg = store.cfg('modeloContrato', {});
  return { preambulo: cfg.preambulo || PREAMBULO_PADRAO, clausulas: cfg.clausulas?.length ? cfg.clausulas : CLAUSULAS_PADRAO };
}

export function avisosContrato(c, empresa) {
  const v = variaveis(c, empresa);
  const falta = [];
  if (!v.contratante || !v.contratante_cnpj) falta.push('dados da contratante');
  if (!empresa.razao || !empresa.cnpj) falta.push('dados da Bôdhi (Configurações)');
  if (!c.valor) falta.push('valor');
  if (!c.inicio || !c.fim) falta.push('vigência');
  if (!c.escopo?.length) falta.push('escopo');
  return falta.length ? [`faltam ${falta.join(', ')}.`] : [];
}

export function contratoHTML(c, assinaturas = null) {
  const empresa = store.cfg('empresa', {});
  const { html, variaveis: v } = montarContrato(comCliente(c), empresa, modeloAtual(), assinaturas);
  return documento({ titulo: `Contrato Bôdhi Marketing ${v.contratante}`, css: CSS_CONTRATO, corpo: html });
}

// Contrato assinado online: monta com a cópia congelada no envio (modelo e dados da Bôdhi daquele dia) e as assinaturas.
export async function verContratoAssinado(token) {
  try {
    const o = await lerOrcamento(store.supabase(), token);
    if (!o?.assinada_em) { toast('Este contrato ainda não foi assinado.', true); return; }
    const data = new Date(o.assinada_em).toLocaleDateString('en-CA', { timeZone: 'America/Sao_Paulo' });
    const c = contratoDoOrcamento({ termos: o.termos, pacote: o.pacote, dados: o.dados, dataAssinatura: data });
    const a = o.assinatura || {};
    const { html } = montarContrato(c, o.termos.empresa || {}, o.termos.modelo, { cliente: { ...a, quando: o.assinada_em }, bodhi: o.bodhi || [] });
    abrirDocumento({
      titulo: 'Contrato assinado', subtitulo: `${o.dados?.razao || ''} · assinado online em ${dataHoraBR(o.assinada_em)}`,
      html: documento({ titulo: `Contrato Bôdhi Marketing ${o.dados?.razao || ''}`, css: CSS_CONTRATO, corpo: html }),
      nomeArquivo: `Contrato assinado Bodhi Marketing - ${o.dados?.razao || 'cliente'}`,
      avisos: (o.bodhi || []).length ? [] : ['falta a assinatura da Bôdhi Marketing.'],
    });
  } catch (err) { toast(err.message, true); }
}

export function gerarContrato(c) {
  if (c.orcamentoToken) return verContratoAssinado(c.orcamentoToken);
  const empresa = store.cfg('empresa', {});
  const cli = store.obter('cliente', c.clienteId);
  abrirDocumento({
    titulo: 'Contrato de prestação de serviços',
    subtitulo: `${cli?.nome || c.contratanteRazao || ''} · minuta gerada pelo modelo padrão (em revisão)`,
    html: contratoHTML(c),
    nomeArquivo: `Contrato Bodhi Marketing - ${cli?.nome || c.contratanteRazao || 'cliente'}`,
    avisos: avisosContrato(c, empresa),
  });
}
