// Proposta com aceite e assinatura do cliente: conversa com o banco (tabela orcamento_links e funções
// orcamento_ver / orcamento_responder, em supabase/orcamento.sql). Usado pelo painel e pela página assinar.html.
// Sem Supabase (teste com ?local no computador), tudo é imitado no próprio navegador, com as mesmas regras do banco.

const LS = 'bodhi.orcamentos.local';
const LS_PAINEL = 'bodhi.painel.v1';
const ALFABETO = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
export const COLUNAS = 'token,proposta_id,ativo,criado_em,criado_por,validade,vistas,vista_em,vista_ultima,conversar_em,conversar_msg,aceita_em,pacote,dados,dados_em,assinada_em,bodhi,contrato_id,cliente_id';

export function tokenLongo(tamanho = 24) {
  let t = '';
  while (t.length < tamanho) for (const b of crypto.getRandomValues(new Uint8Array(32))) { if (b < 248 && t.length < tamanho) t += ALFABETO[b % 62]; }
  return t;
}

const agora = () => new Date().toISOString();
const hojeSP = () => new Date().toLocaleDateString('en-CA', { timeZone: 'America/Sao_Paulo' });
const so = (s, n) => String(s ?? '').replace(/\D/g, '').slice(0, n);
const lerLocal = () => { try { return JSON.parse(localStorage.getItem(LS) || '[]'); } catch { return []; } };
const gravarLocal = (l) => localStorage.setItem(LS, JSON.stringify(l));
const semGrandes = (r) => { const { termos, assinatura, ...resto } = r; return resto; };

async function sha256(txt) {
  const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(txt));
  return [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, '0')).join('');
}

// Erro amigável quando falta rodar o arquivo no Supabase.
const falta = (error) => (/orcamento|42P01|PGRST20|PGRST205|42883/i.test(`${error?.code} ${error?.message}`)
  ? new Error('Falta ativar a assinatura no Supabase: rode o arquivo supabase/orcamento.sql no SQL Editor.')
  : new Error(`Não foi possível falar com o banco agora (${error?.message || 'sem detalhe'}).`));

export const cpfFmt = (n) => String(n || '').replace(/^(\d{3})(\d{3})(\d{3})(\d{2})$/, '$1.$2.$3-$4');

// Valor mensal: o pacote escolhido (propostas com alternativas) ou o valor das condições.
export function valorDoOrcamento(termos, pacote) {
  const p = termos?.proposta || {};
  if (p.pacotesModo === 'alternativas') return pacote != null ? Number(p.pacotes?.[pacote]?.preco) || null : null;
  return Number(termos?.contrato?.valor) || null;
}

// Contrato completo a partir do link: condições congeladas + dados do cliente. Igual ao que o banco grava ao assinar.
export function contratoDoOrcamento({ termos, pacote, dados, dataAssinatura }) {
  const t = termos || {}; const d = dados || {};
  return {
    ...(t.contrato || {}),
    valor: valorDoOrcamento(t, pacote),
    contratanteRazao: d.razao || '', contratanteCnpj: d.documento || '', contratanteEndereco: d.endereco || '',
    contratanteRepresentante: d.representante ? `${d.representante}, CPF ${cpfFmt(d.representanteCpf)}` : '',
    propriedade: t.contrato?.propriedade || d.razao || '',
    dataAssinatura: dataAssinatura || hojeSP(),
  };
}

// ---------- Painel (sócias) ----------

export async function listarOrcamentos(sb) {
  if (!sb) return lerLocal().map(semGrandes);
  const { data, error } = await sb.from('orcamento_links').select(COLUNAS).order('criado_em', { ascending: false });
  if (error) throw falta(error);
  return data || [];
}

export async function lerOrcamento(sb, token) {
  if (!sb) return lerLocal().find((r) => r.token === token) || null;
  const { data, error } = await sb.from('orcamento_links').select('*').eq('token', token).maybeSingle();
  if (error) throw falta(error);
  return data;
}

export async function criarOrcamento(sb, { propostaId, termos, validade, criadoPor }) {
  const linha = { token: tokenLongo(), proposta_id: propostaId, termos, validade: validade || null, criado_por: criadoPor || '' };
  if (!sb) {
    const l = lerLocal().map((r) => (r.proposta_id === propostaId && !r.assinada_em ? { ...r, ativo: false } : r));
    l.unshift({ ...linha, ativo: true, criado_em: agora(), vistas: 0, bodhi: [] });
    gravarLocal(l);
    return linha.token;
  }
  const { error: e1 } = await sb.from('orcamento_links').update({ ativo: false }).eq('proposta_id', propostaId).is('assinada_em', null);
  if (e1) throw falta(e1);
  const { error } = await sb.from('orcamento_links').insert(linha);
  if (error) throw falta(error);
  return linha.token;
}

export async function desativarOrcamento(sb, token) {
  if (!sb) { gravarLocal(lerLocal().map((r) => (r.token === token ? { ...r, ativo: false } : r))); return; }
  const { error } = await sb.from('orcamento_links').update({ ativo: false }).eq('token', token);
  if (error) throw falta(error);
}

export async function assinarPelaBodhi(sb, token, item) {
  const atual = await lerOrcamento(sb, token);
  if (!atual?.assinada_em) throw new Error('O cliente ainda não assinou.');
  const bodhi = [...(atual.bodhi || []).filter((b) => b.email !== item.email), { ...item, quando: agora() }];
  if (!sb) { gravarLocal(lerLocal().map((r) => (r.token === token ? { ...r, bodhi } : r))); return bodhi; }
  const { error } = await sb.from('orcamento_links').update({ bodhi }).eq('token', token);
  if (error) throw falta(error);
  return bodhi;
}

// ---------- Página do cliente ----------

export async function verOrcamento(sb, token, contar = true) {
  if (sb) {
    const { data, error } = await sb.rpc('orcamento_ver', { p_token: token, p_contar: contar });
    if (error) throw falta(error);
    return data;
  }
  const l = lerLocal();
  const r = l.find((x) => x.token === token && x.ativo);
  if (!r) return null;
  if (contar && !r.assinada_em) { r.vistas = (r.vistas || 0) + 1; r.vista_em ||= agora(); r.vista_ultima = agora(); gravarLocal(l); }
  return {
    termos: r.termos, validade: r.validade, vencida: !!(r.validade && r.validade < hojeSP() && !r.aceita_em),
    conversarEm: r.conversar_em || null, aceitaEm: r.aceita_em || null, pacote: r.pacote ?? null, dados: r.dados || null,
    assinadaEm: r.assinada_em || null, assinatura: r.assinatura || null,
    bodhi: (r.bodhi || []).map((b) => ({ nome: b.nome, img: b.img, quando: b.quando })),
  };
}

export async function responderOrcamento(sb, token, acao, dados = {}) {
  if (sb) {
    const { data, error } = await sb.rpc('orcamento_responder', { p_token: token, p_acao: acao, p_dados: dados });
    if (error) throw falta(error);
    return data || { ok: false, erro: 'vazio' };
  }
  return responderLocal(token, acao, dados);
}

// Mesmas regras de supabase/orcamento.sql, para testar no computador.
async function responderLocal(token, acao, d) {
  const l = lerLocal();
  const r = l.find((x) => x.token === token && x.ativo);
  if (!r) return { ok: false, erro: 'link' };
  if (r.assinada_em) return { ok: false, erro: 'assinado' };
  const t = r.termos || {};
  const salvar = () => { gravarLocal(l); return { ok: true }; };
  if (acao === 'conversar') { r.conversar_em = agora(); r.conversar_msg = String(d.msg || '').trim().slice(0, 1000); return salvar(); }
  if (acao === 'aceitar') {
    if (r.validade && r.validade < hojeSP() && !r.aceita_em) return { ok: false, erro: 'vencida' };
    let pacote = null;
    if (t.proposta?.pacotesModo === 'alternativas') {
      pacote = Number.isInteger(Number(d.pacote)) && d.pacote !== '' ? Number(d.pacote) : -1;
      if (pacote < 0 || pacote >= (t.proposta.pacotes || []).length) return { ok: false, erro: 'pacote' };
    }
    r.aceita_em ||= agora(); if (pacote !== null) r.pacote = pacote;
    return salvar();
  }
  if (acao === 'dados') {
    if (!r.aceita_em) return { ok: false, erro: 'aceite' };
    const x = { razao: String(d.razao || '').trim().slice(0, 200), documento: so(d.documento, 14), cep: so(d.cep, 8), endereco: String(d.endereco || '').trim().slice(0, 300),
      representante: String(d.representante || '').trim().slice(0, 120), representanteCpf: so(d.representanteCpf, 11), email: String(d.email || '').trim().slice(0, 160), whatsapp: String(d.whatsapp || '').trim().slice(0, 40) };
    if (!x.razao || ![11, 14].includes(x.documento.length) || !x.endereco || !x.representante || x.representanteCpf.length !== 11 || !x.email.includes('@')) return { ok: false, erro: 'dados' };
    r.dados = x; r.dados_em = agora();
    return salvar();
  }
  if (acao === 'assinar') {
    if (!r.aceita_em || !r.dados) return { ok: false, erro: 'dados' };
    const texto = String(d.texto || ''); const img = String(d.img || '');
    if (texto.length < 200 || texto.length > 80000) return { ok: false, erro: 'texto' };
    if (!img.startsWith('data:image/png;base64,') || img.length > 400000) return { ok: false, erro: 'assinatura' };
    const valor = t.proposta?.pacotesModo === 'alternativas' && r.pacote != null ? Number(t.proposta.pacotes?.[r.pacote]?.preco) || null : Number(t.contrato?.valor) || null;
    const rep = `${r.dados.representante}, CPF ${cpfFmt(r.dados.representanteCpf)}`;
    r.assinada_em = agora();
    r.assinatura = { nome: r.dados.representante, cpf: r.dados.representanteCpf, img, texto, hash: await sha256(texto), ip: '127.0.0.1', aparelho: String(d.aparelho || '').slice(0, 300) };
    // Cria contrato e cliente nos dados locais do painel.
    let painel; try { painel = JSON.parse(localStorage.getItem(LS_PAINEL) || '{"registros":[]}'); } catch { painel = { registros: [] }; }
    const reg = painel.registros || (painel.registros = []);
    const emp = { razao: r.dados.razao, cnpj: r.dados.documento, endereco: r.dados.endereco, representante: rep };
    let cli = t.clienteId && reg.find((x) => x.kind === 'cliente' && x.id === t.clienteId);
    const avulso = t.contrato?.tipo === 'avulso';
    if (cli && avulso) cli.data = { ...cli.data, empresa: { ...(cli.data.empresa || {}), ...emp } };
    else if (cli) cli.data = { ...cli.data, status: 'ativo', mensalidade: valor, inicio: cli.data.inicio || t.contrato?.inicio, empresa: { ...(cli.data.empresa || {}), ...emp } };
    else {
      const id = 'c' + tokenLongo(11);
      cli = { kind: 'cliente', id, data: { id, nome: t.proposta?.clienteNome || r.dados.razao, status: 'ativo', modelo: avulso ? 'pontual' : 'recorrente', mensalidade: valor, inicio: t.contrato?.inicio,
        contato: [r.dados.representante, r.dados.email, r.dados.whatsapp].filter(Boolean).join(' · '), whatsapp: r.dados.whatsapp || '', escopo: t.contrato?.escopo || [], empresa: emp, criadoEm: agora() } };
      reg.push(cli);
    }
    const kid = 'k' + tokenLongo(11);
    reg.push({ kind: 'contrato', id: kid, data: { ...(t.contrato || {}), propriedade: t.contrato?.propriedade || r.dados.razao, id: kid, clienteId: cli.id, valor, contratanteRazao: r.dados.razao, contratanteCnpj: r.dados.documento,
      contratanteEndereco: r.dados.endereco, contratanteRepresentante: rep, dataAssinatura: hojeSP(), propostaId: r.proposta_id, orcamentoToken: r.token, assinadoOnline: true, criadoEm: agora() } });
    const prop = reg.find((x) => x.kind === 'proposta' && x.id === r.proposta_id);
    if (prop) prop.data = { ...prop.data, status: 'aceita', clienteId: cli.id, contratoId: kid };
    localStorage.setItem(LS_PAINEL, JSON.stringify(painel));
    r.contrato_id = kid; r.cliente_id = cli.id;
    return salvar();
  }
  return { ok: false, erro: 'acao' };
}
