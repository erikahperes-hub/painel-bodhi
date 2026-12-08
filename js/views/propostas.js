import { store } from '../store.js?v=239';
import { metricas, faixaProposta } from '../calc.js?v=239';
import { brl, esc, toast, urlSegura, dataBR, hojeISO, parseData } from '../util.js?v=239';
import { ic, flor } from '../icons.js?v=239';
import { formulario, confirmar, abrirModal } from '../ui.js?v=239';
import { gerarProposta } from '../docs/proposta.js?v=239';
import { criarOrcamento, desativarOrcamento, assinarPelaBodhi } from '../orcamento.js?v=239';
import { modeloAtual, verContratoAssinado } from '../docs/contrato.js?v=239';
import { dataHoraBR } from '../docs/contratoTexto.js?v=239';
import { ligarPad } from '../assinatura-pad.js?v=239';

const STATUS = {
  rascunho: ['mute', 'Rascunho'],
  aguardando: ['info', 'Aguardando retorno'],
  aceita: ['ok', 'Aceita'],
  recusada: ['warn', 'Recusada'],
};

const campos = [
  { nome: 'clienteNome', rotulo: 'Cliente', obrigatorio: true, placeholder: 'Nome do cliente ou do casal' },
  { nome: 'titulo', rotulo: 'Título da proposta', obrigatorio: true, placeholder: 'Gestão de conteúdo para…' },
  { nome: 'resumo', rotulo: 'Resumo em uma linha', cheio: true },
  { nome: 'tipo', rotulo: 'Tipo', tipo: 'select', opcoes: [{ v: 'recorrente', t: 'Recorrente (mensal)' }, { v: 'avulso', t: 'Avulso (projeto único)' }] },
  { nome: 'status', rotulo: 'Situação', tipo: 'select', opcoes: [{ v: 'rascunho', t: 'Rascunho' }, { v: 'aguardando', t: 'Enviada, aguardando retorno' }, { v: 'aceita', t: 'Aceita' }, { v: 'recusada', t: 'Recusada' }] },
  { nome: 'pacotesModo', rotulo: 'Como os valores se combinam', tipo: 'select', cheio: true,
    opcoes: [{ v: 'soma', t: 'Somam: o cliente contrata todos os itens' }, { v: 'alternativas', t: 'Alternativos: o cliente escolhe um pacote' }] },
  { nome: 'pacotes', rotulo: 'Valores', tipo: 'pacotes', cheio: true, ajuda: 'Preço aparece só na página de Investimento do PDF.' },
  { nome: 'escopo', rotulo: 'Nossa proposta, em poucas linhas', tipo: 'area', cheio: true, linhas: 3 },
  { nome: 'obs', rotulo: 'Observações e condições', tipo: 'area', cheio: true, linhas: 2 },
  { nome: 'arquivoUrl', rotulo: 'Link do arquivo da proposta enviada', cheio: true, placeholder: 'Cole o link do Canva, do Drive…', ajuda: 'Para consultar depois o arquivo exato que foi enviado ao cliente. Se a proposta foi por WhatsApp, guarde o PDF no Drive e cole o link.' },
  { nome: '_pdf', rotulo: 'Conteúdo do PDF', tipo: 'secao' },
  { nome: 'contexto', rotulo: 'Contexto do cliente', tipo: 'area', cheio: true, linhas: 5, ajuda: 'Separe parágrafos com uma linha em branco.' },
  { nome: 'entregas', rotulo: 'O que está incluído', tipo: 'lista', cheio: true },
  { nome: 'comoEntregamos', rotulo: 'Como entregamos', tipo: 'lista', cheio: true, ajuda: 'Opcional. Um item por linha.' },
  { nome: 'operacao', rotulo: 'Como funciona na prática', tipo: 'lista', cheio: true },
  { nome: 'prazo', rotulo: 'Prazo de entrega' },
  { nome: 'pagamento', rotulo: 'Forma de pagamento', placeholder: 'Pix' },
  { nome: 'proximosPassos', rotulo: 'Próximos passos', tipo: 'lista', cheio: true, ajuda: 'Se ficar vazio, usamos os passos padrão da Bôdhi Marketing.' },
];

export function abrirFormProposta(proposta = null, inicial = {}) {
  const valores = proposta || { tipo: 'recorrente', status: 'rascunho', pacotesModo: 'soma', pagamento: 'Pix', ...inicial };
  formulario({
    titulo: proposta ? 'Editar proposta' : 'Nova proposta',
    subtitulo: 'Salve como rascunho e gere o PDF quando estiver pronta.',
    campos, valores, largo: true,
    async aoSalvar(v) {
      const cli = store.todos('cliente').find((c) => String(c.nome || '').toLowerCase() === v.clienteNome.toLowerCase());
      const clienteId = cli?.id || proposta?.clienteId || inicial.clienteId || null;
      const salvo = await store.salvar('proposta', { ...(proposta || {}), ...v, clienteId });
      toast('Proposta salva');
      location.hash = `#/propostas/${salvo.id}`;
    },
    aoExcluir: proposta ? async (m) => {
      if (await confirmar('Excluir esta proposta do painel?', 'Excluir', true)) {
        await store.remover('proposta', proposta.id);
        m.fechar();
        toast('Proposta excluída');
      }
    } : null,
  });
}

// ---------- Assinatura online (orçamento → aceite → dados → contrato assinado) ----------
const linkCliente = (token) => new URL(`assinar.html${store.modo === 'local' ? '?local' : ''}#${token}`, location.href).href;
const quando = (iso) => (iso ? dataHoraBR(iso).replace(', às ', ', ') : '');
const podeAssinar = (p) => p.status !== 'recusada' && !store.orcamentoDaProposta(p.id)?.assinada_em;
const quemSou = () => ({ email: store.emailUsuario() || 'local', nome: store.nomeUsuario() || (store.emailUsuario() || '').split('@')[0] || 'Sócia' });

function andamento(p) {
  const o = store.orcamentoDaProposta(p.id);
  if (!o) return '';
  const passo = (ok, nome, det, fim = false) => `<div class="${ok ? (fim ? 'fim' : 'ok') : ''}"><b>${ok ? '✓ ' : ''}${nome}</b><small>${esc(det || 'ainda não')}</small></div>`;
  const bodhi = o.bodhi || [];
  const eu = quemSou();
  const jaAssinei = bodhi.some((b) => b.email === eu.email);
  const msg = o.conversar_em && !o.aceita_em ? `<div class="hintbox orc-and-msg" style="background:#F3E9D3;color:#7A5B1E"><b>Quer conversar antes</b> (${esc(quando(o.conversar_em))})${o.conversar_msg ? `: ${esc(o.conversar_msg)}` : '.'}</div>` : '';
  const venc = !o.aceita_em && o.validade && o.validade < hojeISO() ? `<div class="hintbox orc-and-msg" style="background:var(--coral-s);color:var(--coral-ink)">A proposta venceu em ${esc(dataBR(o.validade))}. Gere um novo link se quiser reenviar.</div>` : '';
  return `<div class="orc-and" aria-label="Andamento da assinatura">
      ${passo(true, 'Enviada', quando(o.criado_em))}
      ${passo(!!o.vista_em, 'Vista', o.vista_em ? `${quando(o.vista_ultima || o.vista_em)}${o.vistas > 1 ? ` · ${o.vistas} vezes` : ''}` : '')}
      ${passo(!!o.aceita_em, 'Aceita', quando(o.aceita_em))}
      ${passo(!!o.dados_em, 'Dados', o.dados?.razao || '')}
      ${passo(!!o.assinada_em, 'Assinado', o.assinada_em ? `${quando(o.assinada_em)}${bodhi.length ? ` · Bôdhi: ${bodhi.map((b) => b.nome).join(' e ')}` : ' · falta a Bôdhi'}` : '', true)}
    </div>${msg}${venc}
    <div class="actions" style="margin-top:10px">
      ${o.ativo ? `<button class="btn sec sm" data-act="orc-copiar" data-token="${esc(o.token)}">${ic('link')}Copiar link do cliente</button>
      <button class="btn sec sm" data-act="orc-zap" data-token="${esc(o.token)}" data-id="${p.id}">${ic('send')}Enviar no WhatsApp</button>
      <button class="btn ghost sm" data-act="orc-previa" data-token="${esc(o.token)}">Ver como o cliente</button>` : ''}
      ${o.assinada_em && !jaAssinei ? `<button class="btn verde sm" data-act="orc-assinar" data-token="${esc(o.token)}">${ic('edit')}Assinar pela Bôdhi</button>` : ''}
      ${o.assinada_em ? `<button class="btn sec sm" data-act="orc-contrato" data-token="${esc(o.token)}">${ic('download')}Contrato assinado (PDF)</button>` : ''}
      ${o.contrato_id ? `<button class="btn ghost sm" data-act="ir" data-rota="contratos" data-ref="${esc(o.contrato_id)}">Ver em Contratos</button>` : ''}
      ${o.ativo && !o.assinada_em ? `<button class="btn ghost sm" data-act="orc-desativar" data-token="${esc(o.token)}">Desativar link</button>` : ''}
    </div>`;
}

// Últimas condições usadas num contrato: viram o padrão do próximo envio.
function condicoesPadrao(p) {
  const ult = store.todos('contrato').sort((a, b) => String(b.criadoEm || b.atualizadoEm || '').localeCompare(String(a.criadoEm || a.atualizadoEm || '')))[0] || {};
  const prox = new Date(); prox.setMonth(prox.getMonth() + 1, 1);
  const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const val = new Date(); val.setDate(val.getDate() + 14);
  const meses = Number(String(p.prazo || '').match(/(\d+)\s*mes/i)?.[1]) || ult.prazoMeses || 6;
  // Projeto: começa na semana que vem; a entrega sai do "Prazo de entrega" da proposta (dias ou semanas), ou 30 dias.
  const ini = new Date(); ini.setDate(ini.getDate() + 7);
  const pz = String(p.prazo || '').match(/(\d+)\s*(dia|semana|mes|mês)/i);
  const dias = pz ? Number(pz[1]) * (/semana/i.test(pz[2]) ? 7 : /m/i.test(pz[2][0]) ? 30 : 1) : 30;
  const ent = new Date(ini); ent.setDate(ent.getDate() + dias);
  const avulso = p.tipo === 'avulso';
  return {
    tipo: avulso ? 'avulso' : 'recorrente',
    objeto: p.titulo ? p.titulo.charAt(0).toLowerCase() + p.titulo.slice(1) : avulso ? 'criação de conteúdo' : 'gestão de conteúdo mensal',
    inicio: iso(avulso ? ini : prox), fim: iso(ent), condicoesPagamento: '50% na assinatura e 50% na entrega',
    prazoMeses: meses, diaPagamento: ult.diaPagamento || 10,
    formaPagamento: p.pagamento || ult.formaPagamento || 'Pix', validade: iso(val),
    diasCarencia: ult.diasCarencia ?? 5, multaAtrasoPct: ult.multaAtrasoPct ?? 2, jurosAtrasoPct: ult.jurosAtrasoPct ?? 1,
    avisoPrevioDias: ult.avisoPrevioDias || 30, foro: ult.foro || 'São Paulo/SP',
    permanenciaMinimaMeses: ult.permanenciaMinimaMeses ?? null, multaRescisoria: ult.multaRescisoria || '', reajuste: ult.reajuste || '',
  };
}

// Campos que só aparecem num dos dois tipos de contrato.
const SO_MENSAL = ['prazoMeses', 'diaPagamento', 'permanenciaMinimaMeses', 'multaRescisoria', 'reajuste'];
const SO_PROJETO = ['fim', 'condicoesPagamento'];
const CAMPOS_ENVIO = [
  { nome: 'tipo', rotulo: 'Tipo de contrato', tipo: 'select', cheio: true, opcoes: [{ v: 'recorrente', t: 'Mensal (valor por mês)' }, { v: 'avulso', t: 'Projeto (valor total e entrega)' }] },
  { nome: 'objeto', rotulo: 'Serviço (como aparece no contrato)', cheio: true, obrigatorio: true },
  { nome: 'inicio', rotulo: 'Início', tipo: 'data', obrigatorio: true },
  { nome: 'prazoMeses', rotulo: 'Duração (meses)', tipo: 'numero' },
  { nome: 'diaPagamento', rotulo: 'Dia do pagamento', tipo: 'numero' },
  { nome: 'fim', rotulo: 'Entrega do projeto', tipo: 'data' },
  { nome: 'condicoesPagamento', rotulo: 'Como o valor será pago', placeholder: '50% na assinatura e 50% na entrega', cheio: true },
  { nome: 'formaPagamento', rotulo: 'Forma de pagamento', placeholder: 'Pix, boleto…' },
  { nome: 'validade', rotulo: 'Proposta válida até', tipo: 'data', ajuda: 'Depois dessa data o cliente não consegue mais aceitar.' },
  { nome: '_cl', rotulo: 'Cláusulas do contrato (vêm do último contrato)', tipo: 'secao' },
  { nome: 'diasCarencia', rotulo: 'Dias úteis até a multa por atraso', tipo: 'numero' },
  { nome: 'multaAtrasoPct', rotulo: 'Multa por atraso (%)', tipo: 'dinheiro' },
  { nome: 'jurosAtrasoPct', rotulo: 'Juros ao mês (%)', tipo: 'dinheiro' },
  { nome: 'avisoPrevioDias', rotulo: 'Aviso prévio de rescisão (dias)', tipo: 'numero' },
  { nome: 'foro', rotulo: 'Foro' },
  { nome: 'permanenciaMinimaMeses', rotulo: 'Permanência mínima (meses)', tipo: 'numero', ajuda: 'Vazio: a cláusula não entra.' },
  { nome: 'multaRescisoria', rotulo: 'Multa por rescisão antecipada', ajuda: 'Vazio: a cláusula não entra.' },
  { nome: 'reajuste', rotulo: 'Reajuste', placeholder: 'anualmente pelo IPCA', ajuda: 'Vazio: a cláusula não entra.' },
];

function enviarParaAssinatura(p) {
  const empresa = store.cfg('empresa', {});
  if (!empresa.razao || !empresa.cnpj) { toast('Antes, preencha os dados da Bôdhi em Configurações (razão social e CNPJ): eles vão no contrato.', true); return; }
  const f = faixaProposta(p);
  if (!f.max) { toast('Coloque o valor nos pacotes da proposta antes de enviar.', true); return; }
  if (!(p.entregas || []).length) { toast('Preencha "O que está incluído" na proposta: vira o escopo do contrato.', true); return; }
  const m = formulario({
    titulo: 'Enviar para assinatura',
    subtitulo: `${p.clienteNome}: confira as condições. O cliente vê a proposta, aceita, preenche os dados e assina o contrato pelo link.`,
    campos: CAMPOS_ENVIO, valores: condicoesPadrao(p), largo: true, salvarTexto: 'Gerar link',
    async aoSalvar(v) {
      const avulso = v.tipo === 'avulso';
      const meses = Math.max(1, Math.round(Number(v.prazoMeses) || 1));
      const ini = parseData(v.inicio);
      if (!ini) { toast('Preencha a data de início.', true); return false; }
      const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
      let fim = new Date(ini); fim.setMonth(fim.getMonth() + meses); fim.setDate(fim.getDate() - 1);
      if (avulso) {
        fim = parseData(v.fim);
        if (!fim || fim < ini) { toast('Preencha a data de entrega do projeto (depois do início).', true); return false; }
        if (!String(v.condicoesPagamento || '').trim()) { toast('Preencha como o valor será pago.', true); return false; }
      } else if (!Number(v.diaPagamento)) { toast('Preencha o dia do pagamento.', true); return false; }
      const modelo = modeloAtual();
      const termos = {
        clienteId: p.clienteId || null,
        preparadaPor: 'Érika e Milena',
        proposta: {
          clienteNome: p.clienteNome, titulo: p.titulo, resumo: p.resumo || '', tipo: p.tipo, pacotesModo: p.pacotesModo || 'soma',
          pacotes: (p.pacotes || []).map((x) => ({ nome: x.nome || '', preco: Number(x.preco) || 0, desc: x.desc || '' })),
          entregas: p.entregas || [], operacao: p.operacao || [], escopo: p.escopo || '', obs: p.obs || '',
          arquivoUrl: urlSegura(p.arquivoUrl) || '', proximosPassos: [],
        },
        contrato: {
          tipo: avulso ? 'avulso' : 'recorrente',
          objeto: v.objeto, escopo: p.entregas || [], inicio: v.inicio, fim: iso(fim), prazoMeses: avulso ? null : meses,
          valor: p.pacotesModo === 'alternativas' ? null : f.max, diaPagamento: avulso ? null : v.diaPagamento, formaPagamento: v.formaPagamento || '',
          condicoesPagamento: avulso ? String(v.condicoesPagamento).trim() : '',
          diasCarencia: v.diasCarencia, multaAtrasoPct: v.multaAtrasoPct, jurosAtrasoPct: v.jurosAtrasoPct, avisoPrevioDias: v.avisoPrevioDias,
          foro: v.foro || '', permanenciaMinimaMeses: avulso ? null : v.permanenciaMinimaMeses || null, multaRescisoria: avulso ? '' : v.multaRescisoria || '', reajuste: avulso ? '' : v.reajuste || '',
        },
        empresa: { razao: empresa.razao || '', cnpj: empresa.cnpj || '', endereco: empresa.endereco || '', representante: empresa.representante || '', whatsapp: empresa.whatsapp || '' },
        modelo: { preambulo: modelo.preambulo, clausulas: modelo.clausulas },
      };
      try {
        const token = await criarOrcamento(store.supabase(), { propostaId: p.id, termos, validade: v.validade || null, criadoPor: store.emailUsuario() });
        if (p.status !== 'aguardando') await store.salvar('proposta', { ...p, status: 'aguardando' });
        await store.atualizarOrcamentos();
        setTimeout(() => mostrarLink(p, token), 50);
      } catch (err) { toast(err.message, true); return false; }
    },
  });
  const form = m.el.querySelector('form');
  const ajustar = () => {
    const avulso = form.elements.tipo.value === 'avulso';
    SO_MENSAL.forEach((n) => { const el = form.elements[n]?.closest('.field'); if (el) el.style.display = avulso ? 'none' : ''; });
    SO_PROJETO.forEach((n) => { const el = form.elements[n]?.closest('.field'); if (el) el.style.display = avulso ? '' : 'none'; });
  };
  form.elements.tipo.addEventListener('change', ajustar);
  ajustar();
}

const mensagemZap = (p, token) => `Oi! Segue a proposta da Bôdhi Marketing para ${p.clienteNome}: ${p.titulo}.\n\nPor este link você vê tudo, aceita e assina o contrato pelo celular, em poucos minutos:\n${linkCliente(token)}`;
const zapUrl = (texto) => `https://wa.me/?text=${encodeURIComponent(texto)}`;
async function copiar(txt, ok) { try { await navigator.clipboard.writeText(txt); toast(ok); } catch { toast('Não consegui copiar. Selecione o texto e use Ctrl+C.', true); } }

function mostrarLink(p, token) {
  const msg = mensagemZap(p, token);
  const m = abrirModal({
    titulo: 'Link pronto para o cliente',
    subtitulo: 'Mande pelo WhatsApp ou copie. Cada passo que o cliente der aparece aqui na proposta e no sino.',
    corpo: `<div class="field full"><label for="orc-link">Link do cliente</label><input id="orc-link" readonly value="${esc(linkCliente(token))}"></div>
      <div class="field full" style="margin-top:12px"><label for="orc-msg">Mensagem</label><textarea id="orc-msg" rows="5">${esc(msg)}</textarea></div>
      <div class="modal-f"><button class="btn ghost" data-previa>Ver como o cliente</button>
      <div class="actions"><button class="btn sec" data-copiar>${ic('link')}Copiar link</button><a class="btn pri" data-zap target="_blank" rel="noopener noreferrer" href="${esc(zapUrl(msg))}" style="text-decoration:none">${ic('send')}Enviar no WhatsApp</a></div></div>`,
  });
  const ta = m.el.querySelector('#orc-msg');
  ta.oninput = () => { m.el.querySelector('[data-zap]').href = zapUrl(ta.value); };
  m.el.querySelector('[data-copiar]').onclick = () => copiar(linkCliente(token), 'Link copiado');
  m.el.querySelector('[data-previa]').onclick = () => window.open(previaUrl(token), '_blank', 'noopener');
}
const previaUrl = (token) => { const u = new URL(`assinar.html${location.search.includes('local') ? '?local&previa' : '?previa'}#${token}`, location.href); return u.href; };

// Assinatura da sócia: desenha uma vez; o painel guarda e, nas próximas, é só confirmar.
function assinarBodhi(token) {
  const eu = quemSou();
  const salvas = store.cfg('assinaturasSocias', {});
  const minha = salvas[eu.email]?.img || '';
  const m = abrirModal({
    titulo: 'Assinar pela Bôdhi Marketing',
    subtitulo: `Você assina como ${eu.nome}. A data e a hora ficam registradas no contrato.`,
    corpo: `${minha ? `<div class="orc-minha"><p class="lbl">Sua assinatura salva</p><img src="${esc(minha)}" alt="Sua assinatura" style="max-height:90px;max-width:100%;display:block;margin:6px 0 4px"><button class="btn ghost sm" data-nova>Desenhar outra</button></div>` : ''}
      <div data-area ${minha ? 'hidden' : ''}><div class="orc-ass-h"><label>Assine com o dedo ou o mouse</label><button class="btn ghost sm" data-limpar>Limpar</button></div>
      <div class="orc-ass" style="margin-top:6px"><canvas aria-label="Área para assinar" role="img"></canvas><span class="orc-ass-ph">Assine aqui</span></div>
      <label class="check" style="margin-top:10px;display:flex;gap:8px;align-items:center"><input type="checkbox" data-guardar checked> Guardar para as próximas vezes</label></div>
      <div class="modal-f"><span></span><div class="actions"><button class="btn sec" data-cancelar>Cancelar</button><button class="btn verde" data-ok${minha ? '' : ' disabled'}>${ic('check')}Assinar</button></div></div>`,
  });
  let pad = null; let usarSalva = !!minha;
  const ok = m.el.querySelector('[data-ok]');
  const abrirArea = () => { usarSalva = false; m.el.querySelector('.orc-minha')?.remove(); const a = m.el.querySelector('[data-area]'); a.hidden = false; pad = ligarPad(a.querySelector('.orc-ass'), (tem) => { ok.disabled = !tem; }); ok.disabled = true; };
  if (!minha) abrirArea();
  m.el.querySelector('[data-nova]')?.addEventListener('click', abrirArea);
  m.el.querySelector('[data-limpar]').onclick = () => pad?.limpar();
  m.el.querySelector('[data-cancelar]').onclick = () => { pad?.desligar(); m.fechar(); };
  ok.onclick = async () => {
    const img = usarSalva ? minha : pad?.imagem();
    if (!img) return;
    ok.disabled = true;
    try {
      await assinarPelaBodhi(store.supabase(), token, { nome: eu.nome, email: eu.email, img });
      if (!usarSalva && m.el.querySelector('[data-guardar]')?.checked) await store.salvarCfg('assinaturasSocias', { [eu.email]: { nome: eu.nome, img } });
      pad?.desligar(); m.fechar();
      await store.atualizarOrcamentos();
      toast('Contrato assinado pela Bôdhi. O cliente já vê a cópia final no link dele.');
    } catch (err) { ok.disabled = false; toast(err.message, true); }
  };
}

function bloco(p) {
  const st = STATUS[p.status] || STATUS.rascunho;
  const f = faixaProposta(p);
  const total = !f.max ? '' : f.min === f.max ? brl(f.max) : `${brl(f.min)} a ${brl(f.max)}`;
  return `<article class="prop" id="p-${p.id}">
    <div class="prop-h"><div><h3>${esc(p.clienteNome)}</h3><p>${esc(p.resumo || p.titulo)}</p></div><span class="chip ${st[0]}">${st[1]}</span></div>
    ${p.escopo ? `<p style="margin-top:12px;color:var(--ink-2)">${esc(p.escopo)}</p>` : ''}
    ${p.pacotes?.length ? `<div class="pkgs">${p.pacotes.map((x) => `<div class="pkg"><b>${esc(x.nome)}</b><div class="pr num">${brl(x.preco)}${p.tipo === 'recorrente' ? '<small> /mês</small>' : ''}</div>${x.desc ? `<p>${esc(x.desc)}</p>` : ''}</div>`).join('')}</div>` : ''}
    ${!p.obs && total && p.pacotesModo !== 'alternativas' && p.pacotes.length > 1 ? `<div class="hintbox">Investimento total: ${total}${p.tipo === 'recorrente' ? ' por mês' : ''}.</div>` : ''}
    ${p.obs ? `<div class="hintbox">${esc(p.obs)}</div>` : ''}
    ${andamento(p)}
    <div class="actions" style="margin-top:14px">
      ${urlSegura(p.arquivoUrl) ? `<a class="btn verde sm" href="${esc(urlSegura(p.arquivoUrl))}" target="_blank" rel="noopener noreferrer" style="text-decoration:none">${ic('file')}Ver proposta enviada</a>` : ''}
      <button class="btn pri sm" data-act="gerar-proposta" data-id="${p.id}">${ic('download')}Gerar PDF</button>
      <button class="btn sec sm" data-act="editar-proposta" data-id="${p.id}">${ic('edit')}Editar</button>
      ${p.status === 'rascunho' ? `<button class="btn sec sm" data-act="status-proposta" data-id="${p.id}" data-status="aguardando">Marcar como enviada</button>` : ''}
      ${p.status === 'aguardando' ? `<button class="btn verde sm" data-act="status-proposta" data-id="${p.id}" data-status="aceita">${ic('check')}Aceita</button><button class="btn sec sm" data-act="status-proposta" data-id="${p.id}" data-status="recusada">Recusada</button>` : ''}
      ${podeAssinar(p) ? `<button class="btn pri sm" data-act="orc-enviar" data-id="${p.id}">${ic('send')}${store.orcamentoDaProposta(p.id) ? 'Gerar novo link de assinatura' : 'Enviar para assinatura'}</button>` : ''}
      ${p.status === 'aceita' && !p.contratoId ? `<button class="btn verde sm" data-act="contrato-proposta" data-id="${p.id}">${ic('doc')}Gerar contrato</button>` : ''}
      ${p.status === 'recusada' ? `<button class="btn sec sm" data-act="status-proposta" data-id="${p.id}" data-status="aguardando">Reabrir</button>` : ''}
    </div></article>`;
}

export default {
  titulo: () => 'Propostas',
  sub: () => 'Crie, acompanhe e gere o PDF de cada proposta comercial.',

  render(estado) {
    const m = metricas();
    const todas = store.todos('proposta');
    const abertas = todas.filter((p) => p.status === 'aguardando');
    const outras = todas.filter((p) => p.status !== 'aguardando');
    const avuTxt = !m.potAvuMax ? 'R$ 0' : m.potAvuMin === m.potAvuMax ? brl(m.potAvuMax) : `${brl(m.potAvuMin)} a ${brl(m.potAvuMax)}`;
    if (!todas.length) {
      return `<div class="card empty">${flor()}<h2>Sua primeira proposta começa aqui</h2><p>Preencha o cliente e os valores, e gere o PDF no padrão da Bôdhi Marketing.</p><button class="btn pri" data-act="nova-proposta">${ic('plus')}Nova proposta</button></div>`;
    }
    const foco = estado.ref;
    const ordem = (l) => (foco ? [...l.filter((p) => p.id === foco), ...l.filter((p) => p.id !== foco)] : l);
    return `<div class="grid">
      <div class="card stat"><div><div class="lbl">Propostas em aberto</div><div class="big num">${abertas.length}</div><div class="hint">Aguardando retorno do cliente</div></div><span class="stat-ic" style="background:var(--pet-s);color:var(--petroleo)">${ic('send')}</span></div>
      <div class="card stat tone-verde"><div><div class="lbl">Potencial recorrente</div><div class="big num">${brl(m.potRec)}<small style="font:400 13px var(--ui);color:var(--ink-2)"> /mês</small></div><div class="hint">Se as abertas forem aprovadas</div></div><span class="stat-ic">${ic('wallet')}</span></div>
      <div class="card stat tone-coral"><div><div class="lbl">Potencial avulso</div><div class="big num" style="font-size:19px">${avuTxt}</div><div class="hint">Conforme o pacote escolhido</div></div><span class="stat-ic">${ic('calendar')}</span></div>
      <div class="card stat" style="justify-content:center"><button class="btn pri" data-act="nova-proposta">${ic('plus')}Nova proposta</button></div>

      <div class="card c4">
        <div class="card-h"><div><h2>Aguardando retorno</h2><p class="sub">Propostas enviadas, sem resposta ainda</p></div></div>
        ${ordem(abertas).map(bloco).join('') || '<p class="lbl">Nenhuma proposta aguardando resposta.</p>'}
      </div>
      ${outras.length ? `<div class="card c4"><div class="card-h"><div><h2>Rascunhos e encerradas</h2><p class="sub">Aceitas, recusadas e ainda em preparo</p></div></div>${ordem(outras).map(bloco).join('')}</div>` : ''}
    </div>`;
  },

  acoes: {
    'orc-enviar': (el) => enviarParaAssinatura(store.obter('proposta', el.dataset.id)),
    'orc-copiar': (el) => copiar(linkCliente(el.dataset.token), 'Link copiado'),
    'orc-zap': (el) => window.open(zapUrl(mensagemZap(store.obter('proposta', el.dataset.id), el.dataset.token)), '_blank', 'noopener'),
    'orc-previa': (el) => window.open(previaUrl(el.dataset.token), '_blank', 'noopener'),
    'orc-assinar': (el) => assinarBodhi(el.dataset.token),
    'orc-contrato': (el) => verContratoAssinado(el.dataset.token),
    'orc-desativar': async (el) => {
      if (!await confirmar('Desativar este link? O cliente não consegue mais abrir a proposta por ele.', 'Desativar', true)) return;
      try { await desativarOrcamento(store.supabase(), el.dataset.token); await store.atualizarOrcamentos(); toast('Link desativado'); } catch (err) { toast(err.message, true); }
    },
    'nova-proposta': () => abrirFormProposta(),
    'editar-proposta': (el) => abrirFormProposta(store.obter('proposta', el.dataset.id)),
    'gerar-proposta': (el) => gerarProposta(store.obter('proposta', el.dataset.id)),
    'proposta-cliente': (el) => {
      const c = store.obter('cliente', el.dataset.id);
      abrirFormProposta(null, { clienteNome: c.nome, clienteId: c.id, tipo: 'recorrente', status: 'rascunho', pacotesModo: 'soma', pagamento: 'Pix' });
    },
    'status-proposta': async (el) => {
      const p = store.obter('proposta', el.dataset.id);
      const status = el.dataset.status;
      await store.salvar('proposta', { ...p, status });
      toast(`Marcada como: ${STATUS[status][1].toLowerCase()}`);
      if (status === 'aceita' && await confirmar('Proposta aceita! Quer preparar o contrato agora?', 'Preparar contrato')) {
        document.dispatchEvent(new CustomEvent('acionar', { detail: { acao: 'contrato-proposta', dados: { id: p.id } } }));
      }
    },
  },
};
