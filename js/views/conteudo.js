import { store } from '../store.js?v=245';
import { esc, toast, dataBR, urlSegura, hojeISO, mesNome, norm, slug } from '../util.js?v=245';
import { ic, flor } from '../icons.js?v=245';
import { formulario, confirmar, abrirModal } from '../ui.js?v=245';
import { ETAPAS, FORMATOS, REDES, formatoDe, redeDe, etapaDe, atrasada, pecas, pecasArquivadas, diasEsperando, textoEspera, prazoAjuste } from '../conteudo.js?v=245';
import { idDrive, urlAbrir, urlImagem } from '../drive.js?v=245';
import { feedPerfil } from '../feed-perfil.js?v=245';
import { igApi } from '../instagram-api.js?v=245';
import { lerPasta } from '../drive-pasta.js?v=245';
import { lerTabela } from '../planejamento.js?v=245';
import { config } from '../config.js?v=245';
import { histCartao, histMontar, importarHistorico } from '../historico.js?v=245';
import { abrirTarefa } from '../tarefa.js?v=245';

const RESPONSAVEIS = ['Érika', 'Milena'];
// Aprovação do planejamento (ideia e roteiro) pelo cliente, antes de a tarefa ser produzida.
// Etapa do funil de cada tarefa: topo (atrair), meio (considerar) e fundo (converter).
const FUNIL = { '': 'Sem etapa de funil', topo: 'Topo de funil', meio: 'Meio de funil', fundo: 'Fundo de funil' };
const FUNIL_COR = { topo: 'cor-mute', meio: 'cor-mute', fundo: 'cor-mute' };
// Cor por tipo de conteúdo: Reels, Carrossel, Estático e Story têm cada um a sua.
const fmCls = (p) => `fm-${FORMATOS[p.formato] ? p.formato : 'feed'}`;
const funilChip = (p) => (FUNIL_COR[p.funil] ? `<span class="chip ${FUNIL_COR[p.funil]}">${FUNIL[p.funil]}</span>` : '');
// Filtro do funil no Calendário: '' (todos), 'topo', 'meio', 'fundo' ou 'sem'. Vale até recarregar a página.
let filtroFunil = '';
let filtroTipo = ''; // '', 'reels', 'carrossel', 'feed' (estático) ou 'story'
const casaFunil = (p) => !filtroFunil || (filtroFunil === 'sem' ? !FUNIL_COR[p.funil] : p.funil === filtroFunil);
const casaTipo = (p) => !filtroTipo || (FORMATOS[p.formato] ? p.formato : 'feed') === filtroTipo;
// O filtro de responsável (Todas, Minhas, da outra pessoa) fica gravado neste navegador: cada uma abre o painel já no seu filtro.
const CHAVE_PESSOA = 'bodhi.filtro-responsavel';
const lerPessoa = () => { try { const v = localStorage.getItem(CHAVE_PESSOA) || ''; return ['Érika', 'Milena', 'sem'].includes(v) ? v : ''; } catch { return ''; } };
const guardarPessoa = (v) => { try { localStorage.setItem(CHAVE_PESSOA, v); } catch { /* sem armazenamento: vale só até recarregar */ } };
let filtroPessoa = lerPessoa(); // '', o nome de quem é responsável (Érika, Milena) ou 'sem'. Vale no Status, Calendário e Feed até recarregar a página.
const casaPessoa = (p) => !filtroPessoa || (filtroPessoa === 'sem' ? !p.responsavel : p.responsavel === filtroPessoa);
// Quem está usando o painel, para o botão "Minhas": o nome da conta ou o começo do e-mail (se for uma das responsáveis).
const meuNome = () => {
  const n = store.nomeUsuario() || (store.emailUsuario() || '').split('@')[0];
  const achado = ['Érika', 'Milena'].find((r) => norm(r) === norm(n) || norm(n).startsWith(norm(r)));
  return achado || '';
};
// Conteúdo em duas colunas: clientes à esquerda, a tela (números, abas e conteúdo) à direita. No celular a lista passa para cima.
// A lista pode ser escondida (botão "Esconder clientes"); a escolha fica gravada neste navegador.
const CHAVE_LAT = 'bodhi.clientes-recolhidos';
const lerLat = () => { try { return localStorage.getItem(CHAVE_LAT) === '1'; } catch { return false; } };
const guardarLat = (v) => { try { localStorage.setItem(CHAVE_LAT, v ? '1' : '0'); } catch { /* vale só até recarregar */ } };
let latRecolhida = lerLat();
const lay = (lateral, corpo, atual = 'Todos') => latRecolhida
  ? `<div class="cont-lay recolhida"><div class="cont-main"><button type="button" class="btn sec sm lat-abrir" data-act="lat-alternar" aria-expanded="false" title="Mostrar a lista de clientes">${ic('users')}Clientes · ${esc(atual)}</button>${corpo}</div></div>`
  : `<div class="cont-lay"><aside class="cont-lat" aria-label="Clientes"><button type="button" class="lat-esconder" data-act="lat-alternar" aria-expanded="true" title="Esconder a lista de clientes"><span class="lat-ic">${ic('chev')}</span>Esconder clientes</button>${lateral}</aside><div class="cont-main">${corpo}</div></div>`;
let etapaMovel = ''; // no celular o quadro mostra uma etapa por vez (a escolhida nos botões acima dele)
let verArquivadas = false; // Filtros > Arquivadas: mostra só as tarefas arquivadas (para restaurar). Vale até recarregar a página.
let nArqCli = 0; // quantas tarefas arquivadas tem o cliente escolhido (ou todos), para o número do botão Arquivadas
let filtroRede = ''; // '', um código de REDES ou 'sem'
const casaRede = (p) => !filtroRede || (filtroRede === 'sem' ? !REDES[p.rede] : p.rede === filtroRede);
const nFiltros = () => [filtroTipo, filtroFunil, filtroRede].filter(Boolean).length;
// Etiqueta da rede no cartão (cada rede tem a sua cor).
const redeChip = (p) => (REDES[p.rede] ? `<span class="chip rd-${p.rede}">${esc(REDES[p.rede].nome)}</span>` : '');

// Botão "Filtros" ao lado de "Nova tarefa": responsável, tipo, funil e rede num painel só.
// Tipo, funil e rede só valem no Calendário; o responsável vale no Status, Calendário e Feed.
let filtrosAberto = false;
let baseFiltros = []; // tarefas do mês mostrado (do cliente escolhido), para os números dentro do painel
const nAtivos = () => (verArquivadas ? 1 : 0) + (filtroPessoa ? 1 : 0) + (aba === 'calendario' ? nFiltros() : 0);

function painelFiltros() {
  const eu = meuNome();
  const cal = aba === 'calendario';
  const doMes = baseFiltros.filter(casaPessoa);
  const chip = (cls, act, attr, on, html) => `<button type="button" class="chip ${cls} funil-btn${on ? ' on' : ''}" data-act="${act}" ${attr} aria-pressed="${on}">${html}</button>`;
  const grupo = (rot, botoes) => `<div class="fl-g"><span class="filtros-rot">${rot}</span><div class="fl-bt">${botoes}</div></div>`;

  const pessoas = ['Érika', 'Milena'].sort((x, y) => (y === eu) - (x === eu));
  const nPessoa = (f) => baseFiltros.filter(f).length;
  const resp = grupo('Responsável', [
    chip('cor-mute', 'filtro-pessoa', 'data-v=""', !filtroPessoa, `Todas ${baseFiltros.length}`),
    ...pessoas.map((r) => chip('cor-mute', 'filtro-pessoa', `data-v="${esc(r)}"`, filtroPessoa === r, `${r === eu ? 'Minhas' : esc(r)} ${nPessoa((p) => p.responsavel === r)}`)),
    chip('cor-mute', 'filtro-pessoa', 'data-v="sem"', filtroPessoa === 'sem', `Sem responsável ${nPessoa((p) => !p.responsavel)}`),
  ].join(''));

  let resto = '';
  if (cal) {
    const tipo = grupo('Tipo', Object.entries(FORMATOS).map(([id, f]) => chip(`fm-${id} tipo-btn`, 'filtro-tipo', `data-tipo="${id}"`, filtroTipo === id,
      `${ic(f.icone)}${esc(f.nome)} ${doMes.filter((p) => (FORMATOS[p.formato] ? p.formato : 'feed') === id).length}`)).join(''));

    const nf = (k) => doMes.filter((p) => p.funil === k).length;
    const semFunil = doMes.filter((p) => !FUNIL_COR[p.funil]).length;
    const funil = nf('topo') + nf('meio') + nf('fundo') === 0 ? '' : grupo('Funil', [
      ...['topo', 'meio', 'fundo'].map((k) => chip('cor-mute', 'filtro-funil', `data-funil="${k}"`, filtroFunil === k, `${FUNIL[k].replace(' de funil', '')} ${nf(k)}`)),
      semFunil ? chip('cor-mute', 'filtro-funil', 'data-funil="sem"', filtroFunil === 'sem', `Sem funil ${semFunil}`) : '',
    ].join(''));

    const nr = (k) => doMes.filter((p) => p.rede === k).length;
    const semRede = doMes.filter((p) => !REDES[p.rede]).length;
    const rede = !Object.keys(REDES).some((k) => nr(k)) ? '' : grupo('Rede', [
      ...Object.entries(REDES).filter(([k]) => nr(k)).map(([k, r]) => chip(`rd-${k}`, 'filtro-rede', `data-rede="${k}"`, filtroRede === k, `${esc(r.nome)} ${nr(k)}`)),
      semRede ? chip('cor-mute', 'filtro-rede', 'data-rede="sem"', filtroRede === 'sem', `Sem rede ${semRede}`) : '',
    ].join(''));
    resto = tipo + funil + rede;
  }

  const mostrar = nArqCli || verArquivadas ? grupo('Mostrar', [
    chip('cor-mute', 'ver-arquivadas', 'data-v="0"', !verArquivadas, 'Ativas'),
    chip('cor-mute', 'ver-arquivadas', 'data-v="1"', verArquivadas, `${ic('arquivo')}Arquivadas ${nArqCli}`),
  ].join('')) : '';
  const n = nAtivos();
  return `<div class="fl-fundo"></div><div class="fl-pop" role="dialog" aria-label="Filtros">
    <div class="fl-h"><b>Filtros</b><span>Números do mês mostrado</span></div>
    ${resp}${resto}${mostrar}
    <div class="fl-f"><button type="button" class="btn ghost sm" data-act="limpar-tudo"${n ? '' : ' disabled'}>Limpar filtros</button><button type="button" class="btn pri sm" data-act="fechar-filtros">Pronto</button></div></div>`;
}

function botaoFiltros() {
  const n = nAtivos();
  return `<span class="fl-wrap"><button type="button" class="btn sec sm fl-b${n ? ' ativo' : ''}" data-act="abrir-filtros" aria-expanded="${filtrosAberto}" aria-haspopup="dialog">${ic('sliders')}Filtros${n ? ` · ${n}` : ''}</button>${filtrosAberto ? painelFiltros() : ''}</span>`;
}
window.addEventListener('hashchange', () => { filtrosAberto = false; });
// O painel fecha ao clicar fora dele ou com Esc.
const fecharFiltros = () => { if (filtrosAberto) { filtrosAberto = false; window.dispatchEvent(new Event('atualizar-tela')); } };
document.addEventListener('click', (ev) => { if (filtrosAberto && ev.target.isConnected && !ev.target.closest('.fl-pop, [data-act="abrir-filtros"]')) fecharFiltros(); });
document.addEventListener('keydown', (ev) => { if (ev.key === 'Escape') fecharFiltros(); });

// Lista das tarefas do grupo escolhido no funil, logo abaixo do calendário.
function listaFunil(lista, mostrarCliente) {
  if (!nFiltros()) return '';
  const itens = ordenarPecas(lista.filter((p) => casaFunil(p) && casaTipo(p) && casaRede(p)));
  const nome = [filtroTipo ? FORMATOS[filtroTipo].nome : '', filtroFunil ? (filtroFunil === 'sem' ? 'Sem etapa de funil' : FUNIL[filtroFunil]) : '', filtroRede ? (filtroRede === 'sem' ? 'Sem rede' : REDES[filtroRede].nome) : ''].filter(Boolean).join(' · ');
  const linha = (p) => {
    const f = FORMATOS[p.formato] || FORMATOS.feed;
    const e = etapaDe(p);
    const cli = store.obter('cliente', p.clienteId)?.nome || '';
    const meta = [p.publicar ? dataBR(p.publicar).slice(0, 5) : 'Sem data', f.nome, mostrarCliente ? cli : ''].filter(Boolean).join(' · ');
    return `<div class="li click" data-act="editar-peca" data-id="${p.id}"><span class="chip ${fmCls(p)}" style="min-width:34px;justify-content:center">${ic(f.icone)}</span><div class="li-t"><b>${esc(p.titulo || '(sem título)')}</b><span>${esc(meta)}</span></div><span class="chip cor-${e.cor}">${esc(e.nome)}</span></div>`;
  };
  return `<div class="funil-lista"><div class="card-h" style="margin-bottom:6px"><div><h3 style="font:700 16px var(--ui)">${esc(nome)} · ${itens.length}</h3><p class="sub" style="margin:2px 0 0">Clique em uma tarefa para abrir.</p></div><button type="button" class="btn ghost sm" data-act="limpar-filtros">Limpar filtros</button></div><div class="list">${itens.map(linha).join('') || '<p class="lbl">Nenhuma tarefa com este filtro.</p>'}</div></div>`;
}

const PLANO = { '': 'Não enviado ao cliente', aprovacao: 'Aguardando aprovação do cliente', ajustes: 'Alteração pedida pelo cliente', aprovado: 'Aprovado pelo cliente' };
const PLANO_CHIP = { aprovacao: ['info', 'Plano enviado'], ajustes: ['warn', 'Plano: ajuste'], aprovado: ['ok', 'Plano aprovado'] };
const PUBLICADAS_VISIVEIS = 10;

// O que fazer em cada etapa: [etapa de destino, texto do botão, estilo].
const PROXIMOS = {
  briefing: [['criacao', 'Iniciar criação']],
  criacao: [['aprovacao', 'Enviar para aprovação']],
  aprovacao: [['aprovado', 'Cliente aprovou', 'verde'], ['ajustes', 'Pediu ajuste', 'sec']],
  ajustes: [['aprovacao', 'Reenviar para aprovação']],
  aprovado: [['publicado', 'Marcar como publicado']],
  publicado: [],
};

const clientesDeTrabalho = () => store.todos('cliente')
  .filter((c) => c.status !== 'inativo')
  .sort((a, b) => String(a.nome || '').localeCompare(String(b.nome || '')));

// A ficha da tarefa (painel lateral, salva sozinha, com comentários) fica em js/tarefa.js.
const abrirPeca = (p = null, padrao = {}) => abrirTarefa(p, padrao);

// "Adicionar em lote": um só botão no topo que abre a escolha entre as três formas de trazer várias tarefas de uma vez.
// (Para criar uma tarefa só, usa-se "Nova tarefa".)
function escolherAdicionar(clienteId = '') {
  const opcoes = [
    ['planejamento', 'edit', 'Colar planejamento', 'Cole a tabela de ideias do mês (a que o Claude entrega). Cada linha vira uma ideia na coluna Planejamento.'],
    ['pasta', 'download', 'Importar da pasta do Drive', 'Lê as artes e os vídeos de uma pasta do Drive pelo nome do arquivo e liga às tarefas.'],
    ['arquivo', 'file', 'Arquivo de tarefas (.json)', 'Para casos especiais, como trazer tarefas de outra ferramenta. É um arquivo preparado pelo Claude.'],
    ['asana', 'layers', 'Histórico do Asana (.json)', 'Traz o histórico de tarefas de todos os clientes do Asana, só para consulta. Fica guardado à parte e não deixa o painel lento.'],
  ];
  const m = abrirModal({
    titulo: 'Adicionar em lote',
    subtitulo: 'Para trazer várias tarefas de uma vez. De onde elas vêm? O painel mostra o que vai criar e pede confirmação antes. Nada do que já existe é apagado.',
    corpo: `<div class="opcoes-add">${opcoes.map(([id, icone, t, d]) => `<button type="button" class="opcao-add" data-opcao="${id}"><span class="opcao-ic">${ic(icone)}</span><span><b>${esc(t)}</b><small>${esc(d)}</small></span></button>`).join('')}</div>`,
  });
  m.el.addEventListener('click', (ev) => {
    const b = ev.target.closest('[data-opcao]');
    if (!b) return;
    m.fechar();
    const o = b.dataset.opcao;
    if (o === 'planejamento') colarPlanejamento(clienteId);
    else if (o === 'pasta') importarDaPasta();
    else if (o === 'asana') document.querySelector('[data-asana]')?.click();
    else document.querySelector('[data-lote]')?.click();
  });
}

// Botões do topo do cartão, iguais nas abas Status e Calendário.
// O que o cliente vê no link dele: chaves Feed, Stories e Calendário e o modo seleção (só as tarefas marcadas aparecem).
// Fica no registro do cliente (verNoLink) e em cada tarefa (clienteVe). A regra vale no banco (função aprovacao_ver, versão 5 de supabase/aprovacao.sql).
const verDoCliente = (c) => ({ feed: true, stories: true, calendario: true, selecao: false, feedContinuo: false, plano: true, ...(c?.verNoLink || {}) });
async function salvarVerNoLink(clienteId, mudar) {
  const c = store.obter('cliente', clienteId);
  const verNoLink = { ...verDoCliente(c), ...mudar };
  await store.salvar('cliente', { ...c, verNoLink, atualizadoEm: new Date().toISOString() });
  return verNoLink;
}
const ETAPAS_DO_LINK = ['aprovacao', 'ajustes', 'aprovado', 'publicado'];
const PLANO_DO_LINK = ['aprovacao', 'ajustes', 'aprovado'];
// Tarefas que podem aparecer para o cliente (as que já foram enviadas para aprovação do conteúdo ou do planejamento), as mais novas primeiro.
const candidatasDoLink = (clienteId) => store.todos('conteudo')
  .filter((p) => !p.arquivada && p.clienteId === clienteId && (ETAPAS_DO_LINK.includes(p.etapa) || PLANO_DO_LINK.includes(p.planejamento)))
  .sort((a, b) => String(b.publicar || '').localeCompare(String(a.publicar || '')));

// Enviar para aprovação: duas colunas, "O cliente não vê" e "O cliente vê". Tocar numa tarefa passa de uma coluna para a outra.
// Serve para qualquer coisa: um vídeo, uma capa, um story, o feed todo ou as ideias do planejamento. O cliente vê o que está na coluna da direita.
// Por dentro continua valendo o modo seleção (verNoLink.selecao e clienteVe em cada tarefa); ao salvar, ele é ligado.
function enviarParaAprovacao(clienteId, aoFechar) {
  const c = store.obter('cliente', clienteId);
  if (!c) return;
  const temArte = (p) => (p.midias || []).length > 0 || !!p.capa;
  const hoje = hojeISO();
  const [ano, mes] = hoje.split('-').map(Number);
  const ini = new Date(ano, mes - 2, 1);
  const inicioISO = `${ini.getFullYear()}-${String(ini.getMonth() + 1).padStart(2, '0')}-01`;
  const eIdeiaNova = (p) => p.etapa === 'briefing' && !p.planejamento; // ideia do planejamento que ainda não foi enviada
  const etapaNome = (p) => (p.etapa === 'criacao' ? 'Pronta para enviar' : p.etapa === 'briefing' ? 'Ideia do planejamento' : (ETAPAS.find((e) => e.id === p.etapa)?.nome || p.etapa));
  const capaDe = (p) => idDrive(p.capa) || idDrive((p.midias || [])[0]?.id) || '';
  const quando = (p) => p.publicar || '9999-99-99';
  const doCliente = () => store.todos('conteudo').filter((p) => !p.arquivada && p.clienteId === clienteId);
  // O que pode ir para o cliente: o que já espera resposta ou foi aprovado, as Em criação que já têm arte e as ideias do planejamento.
  const montarLista = () => {
    const extras = doCliente().filter((p) => (p.etapa === 'criacao' && temArte(p)) || eIdeiaNova(p));
    return [...new Map([...candidatasDoLink(clienteId), ...extras].map((p) => [p.id, p])).values()].sort((a, b) => quando(a).localeCompare(quando(b)));
  };
  let lista = montarLista();
  const semArte = doCliente().filter((p) => p.etapa === 'criacao' && !temArte(p)).length;
  // O que o cliente já vê hoje. Com o modo seleção desligado vale a regra automática (espera resposta + aprovado do mês passado em diante).
  const autoVe = (p) => {
    if (['aprovacao', 'ajustes'].includes(p.etapa) || ['aprovacao', 'ajustes'].includes(p.planejamento)) return true;
    if (!(['aprovado', 'publicado'].includes(p.etapa) || p.planejamento === 'aprovado')) return false;
    const d = p.publicar || '';
    return d >= hoje || (d >= inicioISO && temArte(p)) || (p.etapa === 'aprovado' && !d);
  };
  const jaVe = (p) => (p.etapa === 'criacao' || eIdeiaNova(p) ? false : verDoCliente(store.obter('cliente', clienteId)).selecao ? !!p.clienteVe : autoVe(p));
  let base = new Map(lista.map((p) => [p.id, jaVe(p)]));
  const ve = new Map(base);
  // Cada aba é um tipo de conteúdo. Posts = reels, carrosséis e estáticos para aprovar. Grid do feed = capas e posts já publicados, só para o cliente ver como o feed fica.
  const ABAS = [['posts', 'Posts', 'Reels, carrosséis e posts estáticos para o cliente aprovar.'], ['grid', 'Grid do feed', 'Capas e posts já publicados, para o cliente ver como o feed fica. O que você manda em Posts também aparece no grid dele.'], ['story', 'Stories', 'Stories para o cliente aprovar.'], ['ideia', 'Ideias do planejamento', 'Ideias para o cliente aprovar antes de virarem conteúdo.']];
  const tipoDe = (p) => (p.etapa === 'briefing' ? 'ideia' : p.somenteCapa ? 'grid' : p.formato === 'story' ? 'story' : p.etapa === 'publicado' ? 'grid' : 'posts');
  let aba = (ABAS.find(([id]) => lista.some((p) => tipoDe(p) === id)) || ABAS[0])[0];
  const mostrar = { publicado: false }; // as já publicadas ficam escondidas até você pedir
  const grupoOculto = (p) => (p.etapa === 'publicado' && tipoDe(p) !== 'grid' ? 'publicado' : '');
  const sujo = () => lista.some((p) => ve.get(p.id) !== base.get(p.id));
  const nVe = () => lista.filter((p) => ve.get(p.id)).length;
  const naAba = (p) => tipoDe(p) === aba;
  const visivelNaEsquerda = (p) => naAba(p) && !ve.get(p.id) && (!grupoOculto(p) || mostrar[grupoOculto(p)]);

  const montarUrl = (token) => `${location.origin}${location.pathname.replace(/[^/]*$/, '')}a#${token}`;
  let url = '';
  const garantirUrl = async () => { if (!url) url = montarUrl(await store.linkAprovacao(clienteId)); return url; };

  const card = (p, dentro) => {
    const capa = capaDe(p);
    const meta = `${p.publicar ? dataBR(p.publicar) : 'Sem data'} · ${FORMATOS[p.formato]?.nome || 'Estático'} · ${etapaNome(p)}`;
    return `<button type="button" class="ap-card" data-ap="${esc(p.id)}" aria-label="${esc(dentro ? `Tirar do cliente: ${p.titulo || 'Sem título'}` : `Mandar para o cliente: ${p.titulo || 'Sem título'}`)}">
      <span class="ap-th">${capa ? `<img loading="lazy" alt="" src="${esc(urlImagem(capa, 120))}" onerror="this.remove()">` : ''}</span>
      <span class="ap-t"><b>${esc(p.titulo || 'Sem título')}</b><small>${esc(meta)}</small></span>
      <i class="ap-ic" aria-hidden="true">${dentro ? '×' : '+'}</i></button>`;
  };

  const m = abrirModal({
    titulo: `Enviar para aprovação · ${c.nome}`,
    subtitulo: 'Escolha o tipo em cima e toque no que o cliente deve ver. Ele só vê a coluna da direita.',
    largo: true,
    corpo: `<div class="ap-abas" role="tablist" data-ap-abas></div>
      <p class="lbl ap-dica" data-ap-dica></p>
      <div class="ap-cols">
        <section class="ap-col ap-fora"><div class="ap-h"><h3>O cliente não vê <span class="lbl" data-ap-nfora></span></h3><button type="button" class="btn ghost sm" data-ap-todas="1">Mandar todas</button></div><div class="ap-lista" data-ap-fora></div><div class="ap-extra" data-ap-extra></div></section>
        <section class="ap-col ap-dentro"><div class="ap-h"><h3>O cliente vê <span class="lbl" data-ap-ndentro></span></h3><button type="button" class="btn ghost sm" data-ap-todas="0">Tirar todas</button></div><div class="ap-lista" data-ap-dentro></div></section>
      </div>
      ${semArte ? `<p class="lbl ap-aviso">${semArte} ${semArte === 1 ? 'tarefa ainda está' : 'tarefas ainda estão'} Em criação sem arte, por isso não ${semArte === 1 ? 'aparece' : 'aparecem'} aqui.</p>` : ''}
      <div class="ap-rod"><span class="ap-n" data-ap-n aria-live="polite"></span>
        <span class="actions"><button type="button" class="btn ghost" data-ap-previa>${ic('image')}Ver como o cliente vê</button><button type="button" class="btn sec" data-ap-copiar>${ic('link')}Copiar link</button><button type="button" class="btn pri" data-ap-zap>${ic('send')}Enviar no WhatsApp</button></span></div>
      <p class="ap-novo"><button type="button" class="btn ghost sm" data-ap-renovar>Gerar um link novo</button><span class="lbl">O link do cliente é sempre o mesmo. Se for parar em mãos erradas, gere outro: o antigo deixa de funcionar.</span></p>`,
  });

  const el = (s) => m.el.querySelector(s);
  const pinta = () => {
    el('[data-ap-abas]').innerHTML = ABAS.map(([id, nome]) => { const n = lista.filter((p) => tipoDe(p) === id && ve.get(p.id)).length; return `<button type="button" role="tab" class="ap-aba${id === aba ? ' on' : ''}" aria-selected="${id === aba}" data-ap-aba="${id}">${nome}${n ? `<span class="ap-aba-n">${n}</span>` : ''}</button>`; }).join('');
    el('[data-ap-dica]').textContent = ABAS.find(([id]) => id === aba)[2];
    const ordem = (a) => (aba === 'grid' ? [...a].reverse() : a); // no grid as mais novas primeiro
    const dentro = ordem(lista.filter((p) => naAba(p) && ve.get(p.id)));
    const fora = ordem(lista.filter(visivelNaEsquerda));
    const nPub = lista.filter((p) => naAba(p) && !ve.get(p.id) && grupoOculto(p) === 'publicado').length;
    el('[data-ap-fora]').innerHTML = fora.length ? fora.map((p) => card(p, false)).join('') : `<p class="ap-vazio">${lista.some(naAba) ? 'Nada aqui. Tudo deste tipo já está com o cliente.' : 'Não há nada deste tipo para enviar.'}</p>`;
    el('[data-ap-dentro]').innerHTML = dentro.length ? dentro.map((p) => card(p, true)).join('') : '<p class="ap-vazio">Toque em algo ao lado para o cliente ver.</p>';
    const botao = (g, n, um, varios) => (n || mostrar[g] ? `<button type="button" class="btn ghost sm" data-ap-grupo="${g}">${mostrar[g] ? `Esconder ${varios}` : `Mostrar ${n} ${n === 1 ? um : varios}`}</button>` : '');
    el('[data-ap-extra]').innerHTML = botao('publicado', nPub, 'já publicada', 'as já publicadas');
    el('[data-ap-nfora]').textContent = fora.length ? `(${fora.length})` : '';
    el('[data-ap-ndentro]').textContent = dentro.length ? `(${dentro.length})` : '';
    const n = nVe();
    el('[data-ap-n]').innerHTML = `<b>${n}</b> ${n === 1 ? 'tarefa vai' : 'tarefas vão'} para o cliente`;
  };

  // Grava a escolha: quem está na coluna da direita fica visível. Uma tarefa Em criação que vai para lá passa a Aguardando aprovação,
  // e uma ideia do planejamento passa a aguardar a resposta do cliente na aba Planejamento dele.
  const salvar = async () => {
    const tirarIdeias = lista.filter((p) => p.etapa === 'briefing' && p.planejamento && base.get(p.id) && !ve.get(p.id));
    if (tirarIdeias.length && !(await confirmar(`Tirar ${tirarIdeias.length} ${tirarIdeias.length === 1 ? 'ideia' : 'ideias'} do link do cliente? Elas voltam para o Planejamento e a resposta que ele deu (se houver) deixa de aparecer para ele.`, 'Tirar do link', true))) return false;
    const agora = new Date().toISOString();
    for (const p of lista) {
      const quer = !!ve.get(p.id);
      const novo = { ...p };
      let mudou = false;
      if (!!p.clienteVe !== quer) { novo.clienteVe = quer; mudou = true; }
      if (quer && p.etapa === 'criacao') { novo.etapa = 'aprovacao'; mudou = true; }
      if (p.etapa === 'briefing') {
        if (quer && !p.planejamento) { novo.planejamento = 'aprovacao'; mudou = true; }
        if (!quer && p.planejamento && base.get(p.id)) { novo.planejamento = ''; mudou = true; }
      }
      if (mudou) { novo.atualizadoEm = agora; await store.salvar('conteudo', novo); }
    }
    if (!verDoCliente(store.obter('cliente', clienteId)).selecao) await salvarVerNoLink(clienteId, { selecao: true });
    lista = montarLista();
    lista.forEach((p) => { if (!ve.has(p.id)) ve.set(p.id, false); });
    base = new Map(lista.map((p) => [p.id, !!ve.get(p.id)]));
    pinta();
    return true;
  };
  const salvarComAviso = async () => { try { return await salvar(); } catch (err) { toast(err.message || 'Não consegui salvar a escolha.', true); return false; } };

  const fecharDireto = m.fechar;
  m.fechar = () => {
    if (!sujo()) { fecharDireto(); aoFechar?.(); return; }
    confirmar('Você mexeu na escolha e ainda não salvou. Sair assim perde as mudanças.', 'Sair sem salvar', true).then((ok) => { if (ok) { fecharDireto(); aoFechar?.(); } });
  };

  const telefone = () => { const d = String(c.whatsapp || '').replace(/\D/g, ''); return d.length === 10 || d.length === 11 ? `55${d}` : d; };
  const mensagem = () => { const n = nVe(); return `Oi! Tudo bem? Separei ${n === 1 ? '1 conteúdo' : `${n} conteúdos`} para você aprovar.\n\nÉ só abrir o link, conferir a arte e a legenda e tocar em Aprovar ou Pedir alteração:\n${url}\n\nQualquer dúvida, é só chamar!`; };
  const enviar = async (como) => {
    if (!nVe()) { toast('Passe ao menos uma tarefa para a coluna “O cliente vê”.', true); return; }
    try { await garantirUrl(); } catch (err) { toast(err.message || 'Não consegui gerar o link agora. Tente de novo.', true); return; }
    if (!(await salvarComAviso())) return;
    if (como === 'copiar') { try { await navigator.clipboard.writeText(url); toast('Escolha salva e link copiado'); } catch { toast('Escolha salva. Não consegui copiar: use o botão de novo.', true); } return; }
    toast('Escolha salva');
    window.open(`https://wa.me/${telefone()}?text=${encodeURIComponent(mensagem())}`, '_blank', 'noopener');
  };

  pinta();
  garantirUrl().catch(() => { /* tenta de novo ao copiar ou enviar */ });
  m.el.addEventListener('click', async (e) => {
    const t = e.target.closest('[data-ap],[data-ap-todas],[data-ap-grupo],[data-ap-aba],[data-ap-copiar],[data-ap-zap],[data-ap-previa],[data-ap-renovar]');
    if (!t) return;
    if (t.dataset.ap) { ve.set(t.dataset.ap, !ve.get(t.dataset.ap)); pinta(); return; }
    if (t.dataset.apTodas !== undefined) { const quer = t.dataset.apTodas === '1'; (quer ? lista.filter(visivelNaEsquerda) : lista.filter((p) => naAba(p) && ve.get(p.id))).forEach((p) => ve.set(p.id, quer)); pinta(); return; }
    if (t.dataset.apAba) { aba = t.dataset.apAba; pinta(); return; }
    if (t.dataset.apGrupo) { mostrar[t.dataset.apGrupo] = !mostrar[t.dataset.apGrupo]; pinta(); return; }
    if (t.hasAttribute('data-ap-copiar')) { enviar('copiar'); return; }
    if (t.hasAttribute('data-ap-zap')) { enviar('zap'); return; }
    if (t.hasAttribute('data-ap-previa')) { if (!(await salvarComAviso())) return; fecharDireto(); aoFechar?.(); location.hash = `#/previa/${clienteId}`; return; }
    if (t.hasAttribute('data-ap-renovar')) {
      if (!(await confirmar('Gerar um novo link? O link atual deixa de funcionar e você precisa enviar o novo ao cliente.', 'Gerar novo link', true))) return;
      try { url = montarUrl(await store.linkAprovacao(clienteId, true)); toast('Novo link gerado. Use “Copiar link” ou “Enviar no WhatsApp”.'); } catch (err) { toast(err.message || 'Não consegui gerar agora.', true); }
    }
  });
}

// Enviar planejamento: você escolhe quais ideias o cliente vê na aba Planejamento do link dele (e pode tirar as que já foram).
const PLANO_STATUS = { aprovacao: 'aguardando resposta', ajustes: 'pediu alteração', aprovado: 'aprovada' };
function escolherPlanejamento(clienteId) {
  const c = store.obter('cliente', clienteId);
  const todas = pecas().filter((p) => p.clienteId === c.id);
  const novas = todas.filter((p) => p.etapa === 'briefing' && !p.planejamento).sort((a, b) => String(a.publicar || '9').localeCompare(String(b.publicar || '9')));
  const enviadas = todas.filter((p) => p.planejamento).sort((a, b) => String(a.publicar || '9').localeCompare(String(b.publicar || '9')));
  if (!novas.length && !enviadas.length) { toast('Não há ideias no Planejamento deste cliente.', true); return; }
  const detalhe = (p) => `${p.publicar ? dataBR(p.publicar) : 'Sem data'} · ${FORMATOS[p.formato]?.nome || 'Estático'}${String(p.roteiro || '').trim() ? '' : ' · sem roteiro'}`;
  const linha = (p, marcada, extra = '') => `<label class="ln-check" data-linha data-busca="${esc(norm(p.titulo || ''))}"><input type="checkbox" data-ideia="${esc(p.id)}" ${marcada ? 'checked' : ''}><span>${esc(p.titulo || 'Sem título')}<small>${esc(detalhe(p))}${extra}</small></span></label>`;
  const m = abrirModal({
    titulo: `Planejamento de ${c.nome}`,
    subtitulo: 'Marque as ideias que o cliente vê na aba Planejamento do link dele para aprovar. As desmarcadas das já enviadas voltam para você (somem do link).',
    largo: true,
    corpo: `<div class="field"><input id="plano-busca" type="search" placeholder="Buscar ideia" aria-label="Buscar ideia"></div>
      <div style="max-height:50vh;overflow:auto;display:grid;gap:4px">
        ${novas.length ? `<h4 class="ig-sub" style="margin:4px 0">Para enviar <span class="lbl" data-n-novas></span></h4>${novas.map((p) => linha(p, false)).join('')}` : ''}
        ${enviadas.length ? `<h4 class="ig-sub" style="margin:10px 0 4px">Já no link do cliente</h4>${enviadas.map((p) => linha(p, true, ` · ${PLANO_STATUS[p.planejamento] || p.planejamento}`)).join('')}` : ''}
      </div>
      <div class="modal-f"><button type="button" class="btn ghost" data-plano-fechar>Cancelar</button><div class="actions">${novas.length ? '<button type="button" class="btn sec sm" data-plano-todas>Marcar todas as novas</button>' : ''}<button type="button" class="btn pri" data-plano-salvar>Salvar escolha</button></div></div>`,
  });
  const caixas = () => [...m.el.querySelectorAll('[data-ideia]')];
  const contar = () => { const el = m.el.querySelector('[data-n-novas]'); if (el) el.textContent = `(${caixas().filter((x) => x.checked && novas.some((p) => p.id === x.dataset.ideia)).length} marcadas)`; };
  contar();
  m.el.addEventListener('change', (e) => { if (e.target.matches('[data-ideia]')) contar(); });
  m.el.querySelector('#plano-busca').addEventListener('input', (e) => { const q = norm(e.target.value); m.el.querySelectorAll('[data-linha]').forEach((l) => { l.style.display = !q || l.dataset.busca.includes(q) ? '' : 'none'; }); });
  m.el.querySelector('[data-plano-fechar]').onclick = () => m.fechar();
  const todasBtn = m.el.querySelector('[data-plano-todas]');
  if (todasBtn) todasBtn.onclick = () => { caixas().forEach((x) => { if (novas.some((p) => p.id === x.dataset.ideia)) x.checked = true; }); contar(); };
  m.el.querySelector('[data-plano-salvar]').onclick = async (e) => {
    const botao = e.currentTarget;
    const marcadas = new Set(caixas().filter((x) => x.checked).map((x) => x.dataset.ideia));
    const enviar = novas.filter((p) => marcadas.has(p.id));
    const tirar = enviadas.filter((p) => !marcadas.has(p.id));
    if (!enviar.length && !tirar.length) { m.fechar(); toast('Nada mudou'); return; }
    if (tirar.length && !(await confirmar(`Tirar ${tirar.length} ${tirar.length === 1 ? 'ideia' : 'ideias'} do link do cliente? Elas voltam para o Planejamento e a resposta que ele deu (se houver) deixa de aparecer para ele.`, 'Tirar do link', true))) return;
    botao.disabled = true;
    try {
      const agora = new Date().toISOString();
      // clienteVe: se o modo seleção do link estiver ligado, a ideia enviada precisa estar marcada para o cliente enxergá-la.
      for (const p of enviar) await store.salvar('conteudo', { ...p, planejamento: 'aprovacao', clienteVe: true, atualizadoEm: agora });
      for (const p of tirar) await store.salvar('conteudo', { ...p, planejamento: '', clienteVe: false, atualizadoEm: agora });
    } catch (err) { toast(err.message || 'Não consegui salvar.', true); botao.disabled = false; return; }
    m.fechar();
    toast(`${enviar.length ? `${enviar.length} ${enviar.length === 1 ? 'ideia enviada' : 'ideias enviadas'}` : ''}${enviar.length && tirar.length ? ' e ' : ''}${tirar.length ? `${tirar.length} ${tirar.length === 1 ? 'tirada' : 'tiradas'} do link` : ''}`);
  };
}

function botoesCabecalho(filtro) {
  return `<div class="actions">${filtro ? `<button class="btn sec sm" data-act="link-aprovacao" data-cliente="${esc(filtro)}">${ic('send')}Enviar para aprovação</button>` : ''}
    <button class="btn sec sm" data-act="adicionar-pecas" data-cliente="${esc(filtro)}">${ic('upload')}Adicionar em lote</button>
    ${botaoFiltros()}
    <button class="btn pri sm" data-act="nova-peca" data-cliente="${esc(filtro)}">${ic('plus')}Nova tarefa</button>
    <input type="file" accept="application/json,.json" hidden data-lote><input type="file" accept="application/json,.json" hidden data-asana></div>`;
}

const DATA_ISO = /^\d{4}-\d{2}-\d{2}$/;

// O tipo da tarefa (reels, carrossel, estático, story) já aparece pela cor e pelo ícone, então o título não precisa repeti-lo.
const PALAVRA_DO_TIPO = { reels: /^reels?$/i, carrossel: /^(carrossel|carross[eé]is)$/i, story: /^(story|stories)$/i, feed: /^(feed|est[aá]ticos?)$/i };
function semTipoNoTitulo(titulo, formato) {
  const m = titulo.match(/^\s*(reels?|carrossel|carross[eé]is|stories|story|feed|est[aá]ticos?)\s*(?:([:\-–])\s*|((?:de|do|da)\s+))?/i);
  if (!m) return titulo;
  const resto = titulo.slice(m[0].length).trim();
  const temSeparador = !!m[2];
  const mesmoTipo = !!PALAVRA_DO_TIPO[formato]?.test(m[1]);
  if (!resto || !(temSeparador || mesmoTipo)) return titulo;
  return resto[0].toUpperCase() + resto.slice(1);
}

// "Adicionar em lote": lê um arquivo de tarefas (preparado pelo Claude) e cria as que ainda não existem.
// O arquivo pode trazer o cliente pelo nome ("clienteNome": "TRE Clinic") ou pelo código. Aceita
// { "pecas": [ ... ] } ou o formato de backup { "registros": [ { "kind": "conteudo", ... } ] }.
// Só entram campos de tarefa conhecidos, e o que já existe só tem campos vazios preenchidos (nada que vocês editaram é apagado).
const palavrasDe = (t) => new Set(norm(t).split(/[^a-z0-9]+/).filter((w) => w.length > 3));
const palavrasEmComum = (a, b) => { const B = palavrasDe(b); return [...palavrasDe(a)].filter((w) => B.has(w)).length; };

async function adicionarEmLote(arquivo, detalhe = '') {
  const brutas = [
    ...(Array.isArray(arquivo?.registros) ? arquivo.registros.filter((r) => r?.kind === 'conteudo' && r.data).map((r) => ({ ...r.data, id: r.id || r.data.id })) : []),
    ...(Array.isArray(arquivo?.pecas) ? arquivo.pecas : []),
  ].filter((p) => p && typeof p === 'object');
  if (!brutas.length) throw new Error('Este arquivo não tem tarefas para adicionar.');

  const clientes = store.todos('cliente');
  const achar = (p) => {
    const porId = store.obter('cliente', p.clienteId);
    if (porId) return porId;
    const nome = norm(p.clienteNome || '');
    const iguais = nome ? clientes.filter((c) => norm(c.nome) === nome) : [];
    return iguais.length === 1 ? iguais[0] : null;
  };
  const existentes = store.todos('conteudo');
  const usados = new Set();
  // Liga a tarefa do arquivo a uma tarefa que já existe: mesma data e formato, ou mesmo título.
  // Assim o planejamento (ideia e roteiro) e a versão completa (arquivos e legenda) viram uma tarefa só.
  const acharExistente = (clienteId, titulo, publicar, formato) => {
    const livres = existentes.filter((x) => x.clienteId === clienteId && !usados.has(x.id));
    const mesmaData = publicar ? livres.filter((x) => x.publicar === publicar && x.formato === formato) : [];
    if (mesmaData.length === 1) return mesmaData[0];
    if (mesmaData.length > 1) {
      // Vários no mesmo dia e formato: escolhe o de título mais parecido (palavras em comum), se houver um claramente melhor.
      const pont = mesmaData.map((x) => [x, palavrasEmComum(x.titulo, titulo)]).sort((m, n) => n[1] - m[1]);
      if (pont[0][1] > 0 && pont[0][1] > pont[1][1]) return pont[0][0];
    }
    const t = norm(titulo);
    return mesmaData.find((x) => norm(x.titulo) === t) || livres.find((x) => norm(x.titulo) === t && (!publicar || !x.publicar || x.publicar === publicar)) || null;
  };
  const semCliente = new Set();
  const validas = [];
  for (const p of brutas) {
    const c = achar(p);
    if (!c) { semCliente.add(String(p.clienteNome || p.clienteId || '(sem cliente)')); continue; }
    const publicar = DATA_ISO.test(p.publicar || '') ? p.publicar : '';
    const formato = formatoDe(p.formato) || 'feed';
    const titulo = semTipoNoTitulo(String(p.titulo || '').trim(), formato) || '(sem título)';
    const etapaIn = p.etapa === 'planejamento' ? 'briefing' : p.etapa;
    const etapaExplicita = ETAPAS.some((e) => e.id === etapaIn);
    const existente = p.id && store.obter('conteudo', String(p.id)) ? store.obter('conteudo', String(p.id)) : (p.id ? null : acharExistente(c.id, titulo, publicar, formato));
    const id = String(p.id || existente?.id || `lote-${c.id}-${publicar || 'sem-data'}-${slug(titulo)}`);
    if (existente) usados.add(existente.id);
    validas.push({
      id,
      clienteId: c.id,
      titulo,
      formato,
      etapa: etapaExplicita ? etapaIn : 'criacao',
      publicar,
      roteiro: String(p.roteiro || ''),
      funil: ['topo', 'meio', 'fundo'].includes(p.funil) ? p.funil : '',
      rede: redeDe(p.rede),
      planejamento: ['aprovacao', 'ajustes', 'aprovado'].includes(p.planejamento) ? p.planejamento : '',
      ajustePlano: String(p.ajustePlano || ''),
      legenda: String(p.legenda || ''),
      midias: (Array.isArray(p.midias) ? p.midias : []).map((m) => ({ tipo: m?.tipo === 'video' ? 'video' : 'imagem', id: idDrive(m?.id || m?.url) })).filter((m) => m.id),
      capa: idDrive(p.capa),
      ajuste: String(p.ajuste || ''),
      ...(p.concluida === true || p.concluida === 'sim' ? { concluida: true, concluidaEm: String(p.concluidaEm || new Date().toISOString()) } : {}),
      briefing: String(p.observacoes || p.briefing || ''), // "observacoes" é o nome novo; "briefing" continua valendo (backups e dados antigos)
      responsavel: RESPONSAVEIS.includes(p.responsavel) ? p.responsavel : '',
      link: urlSegura(p.link),
      criadoEm: new Date().toISOString(),
      _etapaExplicita: etapaExplicita,
    });
  }
  if (!validas.length) throw new Error(`Nenhuma tarefa tem cliente cadastrado no painel (${[...semCliente].join(', ')}). Confira o nome do cliente no arquivo.`);

  const novas = validas.filter((r) => !store.obter('conteudo', r.id)).length;
  const jaExistem = validas.length - novas;
  const plural = (n, s, p) => `${n} ${n === 1 ? s : p}`;
  const aviso = [
    `Adicionar ${plural(novas, 'tarefa nova', 'tarefas novas')}?`,
    jaExistem ? `${plural(jaExistem, 'já existe', 'já existem')} (mesma data e formato, ou mesmo título): só os campos vazios serão completados, sem apagar o que vocês editaram.` : '',
    semCliente.size ? `Ignoradas por cliente não encontrado: ${[...semCliente].join(', ')}.` : '',
    detalhe,
  ].filter(Boolean).join(' ');
  if (!(await confirmar(aviso, 'Adicionar'))) return;
  // Tarefa que estava só no Planejamento e agora chegou com arquivos sai do Planejamento sozinha.
  const rank = (e) => ETAPAS.findIndex((x) => x.id === e);
  const avancos = validas.map((d) => {
    const antes = store.obter('conteudo', d.id);
    const alvo = d._etapaExplicita ? d.etapa : (d.midias.length ? 'criacao' : antes?.etapa);
    return antes && antes.etapa === 'briefing' && d.midias.length && alvo && rank(alvo) > rank('briefing') ? { id: d.id, etapa: alvo } : null;
  }).filter(Boolean);
  await store.importar({ registros: validas.map(({ _etapaExplicita, ...d }) => ({ kind: 'conteudo', id: d.id, data: d, mesclar: 'preencher' })) });
  for (const a of avancos) await store.salvar('conteudo', { ...store.obter('conteudo', a.id), etapa: a.etapa });
  toast(novas ? `${plural(novas, 'tarefa adicionada', 'tarefas adicionadas')}` : (jaExistem ? 'Tarefas completadas' : 'Nada novo para adicionar'));
}

// "Importar da pasta": o usuário cola o link da pasta do cliente (ou do mês) no Drive; o painel lê os arquivos com o
// nome padrão e passa as tarefas pelo mesmo caminho do "Adicionar em lote" (que pede confirmação e não apaga nada).
function importarDaPasta() {
  formulario({
    titulo: 'Importar da pasta do Drive',
    subtitulo: 'O painel lê os arquivos da pasta pelo nome padrão (data_formato_titulo) e cria ou completa as tarefas.',
    salvarTexto: 'Ler pasta',
    campos: [
      { nome: 'pasta', rotulo: 'Link da pasta no Drive', obrigatorio: true, cheio: true, placeholder: 'https://drive.google.com/drive/folders/…', ajuda: 'Use a pasta do cliente (ex.: Aprovação / TRE Clinic) ou a de um mês (ex.: 2026-10). Subpastas entram junto. Arquivos fora do padrão de nome são ignorados.' },
    ],
    aoSalvar: async (v) => {
      let r;
      try {
        r = await lerPasta(v.pasta, { chave: config.driveKey, clientes: store.todos('cliente').map((c) => c.nome) });
      } catch (err) { toast(err.message || 'Não consegui ler a pasta.', true); return false; }
      if (!r.pecas.length) { toast(`Nenhum arquivo com o nome padrão nessa pasta.${r.ignorados.length ? ` ${r.ignorados.length} fora do padrão.` : ''}`, true); return false; }
      if (r.ignorados.length) toast(`${r.ignorados.length} ${r.ignorados.length === 1 ? 'arquivo fora do padrão foi ignorado' : 'arquivos fora do padrão foram ignorados'}.`);
      try { await adicionarEmLote({ pecas: r.pecas }); } catch (err) { toast(err.message || 'Não foi possível adicionar.', true); return false; }
    },
  });
}

// "Colar planejamento": cola a tabela do planejamento (do chat do Claude ou de uma planilha) e cria as ideias na etapa
// Planejamento, pelo mesmo caminho do lote (pede confirmação, completa só o que está vazio e não apaga nada).
function colarPlanejamento(clienteId = '') {
  const clientes = clientesDeTrabalho();
  formulario({
    titulo: 'Colar planejamento',
    subtitulo: 'Cole a tabela do planejamento (Data, Formato, Funil, Título, Ideia e roteiro, Legenda). Cada linha vira uma ideia na coluna Planejamento.',
    largo: true,
    salvarTexto: 'Adicionar ao planejamento',
    valores: { clienteId: store.obter('cliente', clienteId) ? clienteId : '' },
    campos: [
      { nome: 'clienteId', rotulo: 'Cliente', tipo: 'select', cheio: true, opcoes: [{ v: '', t: 'Automático (pela linha “Cliente: …” da tabela colada)' }, ...clientes.map((c) => ({ v: c.id, t: c.nome || '(sem nome)' }))] },
      { nome: 'tabela', rotulo: 'Tabela do planejamento', tipo: 'area', obrigatorio: true, cheio: true, linhas: 10, placeholder: 'Cliente: TRE Clinic\n\nData | Formato | Funil | Título | Ideia e roteiro | Legenda\n11/10 | Reels | Topo | Tipos de cicatrização | Gancho: nem toda cicatriz é igual…', ajuda: 'Copie tudo que o Claude entregou (com a linha “Cliente: …”) e cole aqui: o cliente é reconhecido sozinho. Sem data completa (ex.: 11/10), vale o ano atual. A legenda pode ficar em branco; ela entra na etapa seguinte.' },
    ],
    aoSalvar: async (v) => {
      // Cliente: o escolhido na lista ou, se ficou em "Automático", o da linha "Cliente: Nome" colada junto da tabela.
      let c = store.obter('cliente', v.clienteId);
      if (!c) {
        const nomeColado = String(v.tabela || '').match(/^\s*\**cliente\**\s*[:\-]\s*\**\s*(.+?)\s*\**\s*$/im)?.[1] || '';
        const iguais = nomeColado ? store.todos('cliente').filter((x) => norm(x.nome) === norm(nomeColado)) : [];
        c = iguais.length === 1 ? iguais[0] : null;
        if (!c) { toast(nomeColado ? `Não encontrei o cliente “${nomeColado}” no painel. Escolha o cliente na lista.` : 'Escolha o cliente na lista ou cole a tabela com a linha “Cliente: Nome” em cima.', true); return false; }
      }
      const r = lerTabela(v.tabela, { clienteNome: c.nome || '' });
      if (!r.pecas.length) { toast('Não encontrei nenhuma linha com título na tabela colada.', true); return false; }
      if (r.ignoradas.length) toast(`${r.ignoradas.length} ${r.ignoradas.length === 1 ? 'linha sem título foi ignorada' : 'linhas sem título foram ignoradas'}.`);
      const lidas = r.pecas.map((p) => `${p.publicar ? dataBR(p.publicar).slice(0, 5) : 'sem data'} ${FORMATOS[p.formato].nome}${p.funil ? ` (${p.funil})` : ''}: ${p.titulo}`).join('; ');
      try { await adicionarEmLote({ pecas: r.pecas }, `Cliente: ${c.nome}. Ideias lidas: ${lidas}.`); } catch (err) { toast(err.message || 'Não foi possível adicionar.', true); return false; }
    },
  });
}

// O que ainda falta na tarefa: mostra o que precisa ser completado depois do planejamento.
// Ideia que ainda está no Planejamento e já foi enviada ao cliente (aguardando, com alteração ou aprovada).
const enviadaNoPlano = (p) => p.etapa === 'briefing' && !!p.planejamento;

function faltas(p) {
  const chips = [];
  if (p.roteiro) chips.push('<span class="chip mute">Roteiro</span>');
  if (PLANO_CHIP[p.planejamento]) chips.push(`<span class="chip ${PLANO_CHIP[p.planejamento][0]}">${PLANO_CHIP[p.planejamento][1]}</span>`);
  if (!(p.midias || []).length) chips.push('<span class="chip mute">Sem arte</span>');
  if (!String(p.legenda || '').trim()) chips.push('<span class="chip mute">Sem legenda</span>');
  return chips.length ? `<div class="actions" style="gap:5px">${chips.join('')}</div>` : '';
}

// Arrastar e soltar (computador): cartão entre as colunas muda a etapa; tarefa entre os dias do calendário muda a data.
// No celular continuam valendo os botões de cada cartão.
function ligarArrastar(el) {
  let arrastando = null;
  const limpar = () => el.querySelectorAll('.arrastando, .alvo').forEach((x) => x.classList.remove('arrastando', 'alvo'));
  el.addEventListener('dragstart', (ev) => {
    const c = ev.target.closest?.('[data-peca]');
    if (!c) return;
    arrastando = c.dataset.peca;
    ev.dataTransfer.effectAllowed = 'move';
    ev.dataTransfer.setData('text/plain', arrastando);
    setTimeout(() => c.classList.add('arrastando'), 0);
  });
  el.addEventListener('dragend', () => { arrastando = null; limpar(); });
  el.addEventListener('dragover', (ev) => {
    if (!arrastando) return;
    // Perto da borda do quadro, rola para o lado para alcançar as outras colunas.
    const quadro = ev.target.closest?.('.kanban');
    if (quadro) {
      const r = quadro.getBoundingClientRect();
      if (ev.clientX < r.left + 80) quadro.scrollLeft -= 28;
      else if (ev.clientX > r.right - 80) quadro.scrollLeft += 28;
    }
    const alvo = ev.target.closest?.('.kol[data-etapa], .dia[data-dia]');
    if (!alvo) return;
    ev.preventDefault();
    ev.dataTransfer.dropEffect = 'move';
    if (!alvo.classList.contains('alvo')) { el.querySelectorAll('.alvo').forEach((x) => x.classList.remove('alvo')); alvo.classList.add('alvo'); }
  });
  el.addEventListener('dragleave', (ev) => {
    const alvo = ev.target.closest?.('.kol[data-etapa], .dia[data-dia]');
    if (alvo && !alvo.contains(ev.relatedTarget)) alvo.classList.remove('alvo');
  });
  el.addEventListener('drop', async (ev) => {
    const id = arrastando || ev.dataTransfer.getData('text/plain');
    const alvo = ev.target.closest?.('.kol[data-etapa], .dia[data-dia]');
    limpar();
    arrastando = null;
    const p = id && store.obter('conteudo', id);
    if (!alvo || !p) return;
    ev.preventDefault();
    try {
      if (alvo.dataset.etapa) {
        const etapa = alvo.dataset.etapa;
        if (p.etapa === etapa) return;
        // Ao mandar para Ajustes, abre a tarefa para já anotar o que o cliente pediu.
        if (etapa === 'ajustes') { abrirPeca(p, { etapa: 'ajustes' }); return; }
        await store.salvar('conteudo', { ...p, etapa, ...concluirPorEtapa(p, etapa) });
        toast(`Movida para ${etapaDe({ etapa }).nome}`);
      } else {
        const dia = alvo.dataset.dia;
        if (p.publicar === dia) return;
        await store.salvar('conteudo', { ...p, publicar: dia });
        toast(`Publicação marcada para ${dataBR(dia).slice(0, 5)}`);
      }
    } catch (err) { toast(err?.message || 'Não foi possível mover.', true); }
  });
}

// Concluída e Publicado andam juntas: indo para Publicado a tarefa conclui; saindo de Publicado, reabre.
const concluirPorEtapa = (p, etapa) => {
  if (etapa === 'publicado' && !p.concluida) return { concluida: true, concluidaEm: new Date().toISOString() };
  if (etapa !== 'publicado' && p.etapa === 'publicado' && p.concluida) return { concluida: false, concluidaEm: '' };
  return {};
};

// Botão de concluir, como no Asana: um círculo que vira verde com o visto. No calendário o bloco já é um <button>,
// e botão dentro de botão não vale em HTML, então lá o círculo é um <span> com papel de caixa de seleção.
function botaoConcluir(p, noCalendario = false) {
  const on = !!p.concluida;
  const rotulo = on ? 'Marcar como em aberto' : 'Marcar como concluída';
  const comum = `class="chk${on ? ' on' : ''}" data-act="concluir-peca" data-id="${p.id}" title="${rotulo}" aria-label="${rotulo}: ${esc(p.titulo || 'tarefa')}"`;
  return noCalendario
    ? `<span ${comum} role="checkbox" tabindex="0" aria-checked="${on}">${ic('check')}</span>`
    : `<button type="button" ${comum} aria-pressed="${on}">${ic('check')}</button>`;
}

function cartao(p, mostrarCliente) {
  const f = FORMATOS[p.formato] || FORMATOS.feed;
  const cli = store.obter('cliente', p.clienteId);
  const meta = [mostrarCliente ? (cli?.nome || 'Cliente removido') : '', p.publicar ? dataBR(p.publicar).slice(0, 5) : 'Sem data', p.responsavel].filter(Boolean).join(' · ');
  const atras = atrasada(p);
  const botoes = (PROXIMOS[p.etapa] || []).map(([para, texto, estilo]) => `<button class="btn ${estilo || 'sec'} sm" data-act="mover-peca" data-id="${p.id}" data-para="${para}">${esc(texto)}</button>`).join('');
  return `<div class="peca${enviadaNoPlano(p) ? ' enviado' : ''}${p.concluida ? ' feita' : ''}" draggable="true" data-peca="${p.id}" data-fm="${FORMATOS[p.formato] ? p.formato : 'feed'}">
    <div class="actions" style="gap:6px">${botaoConcluir(p)}<span class="chip ${fmCls(p)}">${ic(f.icone)}${esc(f.nome)}</span>${redeChip(p)}${funilChip(p)}${atras ? '<span class="chip warn">Atrasada</span>' : ''}${p.collab ? '<span class="chip collab" title="Post do parceiro, sem arquivo nosso">Collab</span>' : ''}${p.igLink && urlSegura(p.igLink) ? `<a class="chip mute" href="${esc(urlSegura(p.igLink))}" target="_blank" rel="noopener noreferrer" title="Abrir o post no Instagram">${ic('link')}Instagram</a>` : ''}${p.videoDrive && urlSegura(p.videoDrive) ? `<a class="chip mute" href="${esc(urlSegura(p.videoDrive))}" target="_blank" rel="noopener noreferrer" title="Abrir o vídeo no Drive">${ic('play')}Vídeo</a>` : ''}${p.link && urlSegura(p.link) ? `<a class="chip mute" href="${esc(urlSegura(p.link))}" target="_blank" rel="noopener noreferrer" title="Abrir a arte">${ic('file')}Arte</a>` : ''}</div>
    <button class="peca-t" data-act="editar-peca" data-id="${p.id}">${esc(p.titulo || '(sem título)')}</button>
    <div class="peca-m">${esc(meta)}</div>
    ${faltas(p)}
    ${(() => { const pz = prazoAjuste(p); if (!pz) return ''; const atr = pz < hojeISO(); return `<div class="peca-espera${atr || pz === hojeISO() ? ' forte' : ''}" title="Prazo para devolver o ajuste ao cliente">${ic('edit')}${atr ? 'ajuste atrasado, era até ' : 'devolver ajuste até '}${esc(dataBR(pz).slice(0, 5))}</div>`; })()}
    ${(() => { const d = diasEsperando(p); return d === null ? '' : `<div class="peca-espera${d >= 3 ? ' forte' : ''}" title="Há quanto tempo o cliente não responde">${ic('calendar')}${esc(textoEspera(d))}</div>`; })()}
    ${p.etapa === 'ajustes' && p.ajuste ? `<div class="peca-aj">${esc(p.ajuste)}</div>` : ''}
    ${p.planejamento === 'ajustes' && p.ajustePlano ? `<div class="peca-aj"><b>Plano:</b> ${esc(p.ajustePlano)}</div>` : ''}
    ${botoes ? `<div class="peca-a">${botoes}</div>` : ''}
  </div>`;
}

// Visão escolhida (Status ou Calendário) e mês mostrado no calendário; valem até recarregar a página.
let aba = 'status';
let feedFiltro = 'arte'; // filtro da grade do Feed: abre em "Só com arte" (ideias sem arte e tarefas sem data não empurram as capas para baixo); "Tudo" mostra todas
let feedAba = 'grade'; // 'grade' ou 'reels'
let mesCal = null;
const recarregarTela = () => window.dispatchEvent(new Event('atualizar-tela'));
const perfilPedido = new Set(); // clientes cujo perfil do Instagram já foi pedido nesta abertura do painel
let verInativos = false; // Ativos ou Inativos na lista de clientes

const DIAS_SEMANA = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];
const isoDia = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

// Inicial de quem cuida da tarefa (no lugar do ponto de etapa e do ícone do formato). Sem responsável, um círculo vazio.
const inicialResp = (p) => `<i class="cal-ini${p.responsavel ? '' : ' vazio'}" title="${esc(p.responsavel ? `Responsável: ${p.responsavel}` : 'Sem responsável')}" aria-hidden="true">${p.responsavel ? esc(String(p.responsavel).trim().charAt(0).toUpperCase()) : ''}</i>`;

function blocoPeca(p, mostrarCliente) {
  const f = FORMATOS[p.formato] || FORMATOS.feed;
  const e = etapaDe(p);
  const cli = store.obter('cliente', p.clienteId)?.nome || '';
  return `<button class="cal-p ${fmCls(p)}${atrasada(p) ? ' atras' : ''}${p.concluida ? ' feita' : ''}${casaFunil(p) && casaTipo(p) && casaRede(p) ? '' : ' apagado'}" data-act="editar-peca" data-id="${p.id}" draggable="true" data-peca="${p.id}" title="${esc([p.titulo, cli, f.nome, REDES[p.rede]?.nome, e.nome, p.concluida ? 'Concluída' : ''].filter(Boolean).join(' · '))}">
    ${botaoConcluir(p, true)}${inicialResp(p)}<span><b>${p.collab ? '<em class="cal-collab">Collab</em>' : ''}${esc(p.titulo || '(sem título)')}</b>${mostrarCliente && cli ? `<small>${esc(cli)}</small>` : ''}${atrasada(p) ? '<small class="cal-atras">Atrasada</small>' : ''}</span><i class="cal-dot cal-st cor-${e.cor}" title="${esc(e.nome)}" aria-label="${esc(e.nome)}"></i></button>`;
}

// Escolha do mês, igual no Status e no Calendário (o mês escolhido vale nas duas abas).
function seletorMes(ym) {
  const [a, m] = ym.split('-').map(Number);
  const nome = mesNome(m - 1);
  return `<div class="toolbar" style="margin-bottom:12px">
      <div class="mes"><button class="iconbtn" data-act="cal-mes" data-passo="-1" aria-label="Mês anterior"><span style="display:grid;transform:scaleX(-1)">${ic('chev')}</span></button>
        <b>${nome[0].toUpperCase()}${nome.slice(1)} de ${a}</b><button class="iconbtn" data-act="cal-mes" data-passo="1" aria-label="Próximo mês">${ic('chev')}</button>
        ${ym !== hojeISO().slice(0, 7) ? '<button class="btn ghost sm" data-act="cal-mes" data-passo="0">Mês atual</button>' : ''}</div>
    </div>`;
}

function calendario({ filtro, lista, chipsClientes }) {
  const hoje = hojeISO();
  const ym = mesCal || hoje.slice(0, 7);
  const [a, m] = ym.split('-').map(Number);
  const nomeMes = mesNome(m - 1);
  const primeiroDia = new Date(a, m - 1, 1).getDay();
  const semanas = Math.ceil((primeiroDia + new Date(a, m, 0).getDate()) / 7);
  const porDia = {};
  lista.forEach((p) => { if (p.publicar) (porDia[p.publicar.slice(0, 10)] ||= []).push(p); });
  const semData = lista.filter((p) => !p.publicar && p.etapa !== 'publicado');
  // Contadores, filtros de Tipo e Funil e a lista abaixo do calendário valem só para o mês mostrado.
  const listaMes = lista.filter((p) => !!p.publicar && p.publicar.slice(0, 7) === ym);

  const celulas = Array.from({ length: semanas * 7 }, (_, i) => {
    const d = new Date(a, m - 1, 1 - primeiroDia + i);
    const iso = isoDia(d);
    const pecasDia = porDia[iso] || [];
    return `<div class="dia${d.getMonth() !== m - 1 ? ' fora' : ''}${iso === hoje ? ' hoje' : ''}" data-dia="${iso}">
      <div class="dia-h"><b>${d.getDate()}</b><span class="dia-sem">${DIAS_SEMANA[d.getDay()]}</span><button class="dia-add" data-act="nova-peca" data-data="${iso}" data-cliente="${esc(filtro)}" aria-label="Nova tarefa em ${dataBR(iso)}" title="Nova tarefa neste dia">+</button></div>
      ${pecasDia.map((p) => blocoPeca(p, !filtro)).join('')}</div>`;
  }).join('');

  return `<div class="card">
    <div class="card-h"><div><h2>${filtro ? esc(store.obter('cliente', filtro).nome) : 'Todos os clientes'}</h2><p class="sub">${listaMes.length} ${listaMes.length === 1 ? 'tarefa' : 'tarefas'} em ${nomeMes}.</p></div>
      ${botoesCabecalho(filtro)}</div>
    ${seletorMes(ym)}
    <div class="cal-tipos" role="group" aria-label="Filtrar o calendário por tipo"><span class="lbl">Tipo</span>${Object.entries(FORMATOS).map(([id, f]) => `<button type="button" class="chip fm-${id} funil-btn tipo-btn${filtroTipo === id ? ' on' : ''}" data-act="filtro-tipo" data-tipo="${id}" aria-pressed="${filtroTipo === id}" title="${filtroTipo === id ? 'Clique de novo para mostrar todos os tipos' : `Mostrar só ${esc(f.nome)}`}">${ic(f.icone)}${esc(f.nome)} ${listaMes.filter((p) => (FORMATOS[p.formato] ? p.formato : 'feed') === id).length}</button>`).join('')}</div>
    <div class="calbox"><div class="calgrid">${DIAS_SEMANA.map((d) => `<div class="dow">${d}</div>`).join('')}${celulas}</div></div>
    <div class="cal-leg" aria-label="O que significa a bolinha de cada tarefa">${ETAPAS.map((e) => `<span><i class="cal-dot cor-${e.cor}"></i>${esc(e.nome)}</span>`).join('')}<span><i style="background:transparent;box-shadow:0 0 0 1.5px var(--coral)"></i>Atrasada</span></div>
    ${listaFunil(listaMes, !filtro)}
    ${semData.length ? `<div class="semdata"><h3>Sem data de publicação</h3><p class="lbl">Abra a tarefa e escolha a data para ela aparecer no calendário.</p><div class="semdata-l">${semData.map((p) => blocoPeca(p, !filtro)).join('')}</div></div>` : ''}
  </div>`;
}

function ordenarPecas(lista, recentesPrimeiro = false) {
  const dir = recentesPrimeiro ? -1 : 1;
  return [...lista].sort((a, b) => {
    if (!a.publicar && !b.publicar) return 0;
    if (!a.publicar) return 1;
    if (!b.publicar) return -1;
    return dir * a.publicar.localeCompare(b.publicar);
  });
}

export default {
  titulo: () => 'Conteúdo',
  sub: () => 'O que está sendo criado para cada cliente e em que etapa está cada tarefa.',

  render({ ref }) {
    const ativos = clientesDeTrabalho();
    const inativos = store.todos('cliente').filter((c) => c.status === 'inativo').sort((a, b) => String(a.nome || '').localeCompare(String(b.nome || '')));
    if (!ativos.length && !inativos.length) {
      return `<div class="card empty">${flor()}<h2>Cadastre um cliente primeiro</h2><p>As tarefas de conteúdo ficam ligadas a um cliente. Cadastre o cliente e volte aqui.</p><button class="btn pri" data-act="ir" data-rota="clientes">Ir para Clientes</button></div>`;
    }
    const refCli = store.obter('cliente', ref);
    if (refCli) verInativos = refCli.status === 'inativo';
    const clientes = verInativos ? inativos : ativos;
    const filtro = refCli && (refCli.status === 'inativo') === verInativos ? ref : '';
    const seg = `<div class="seg" role="group" aria-label="Clientes ativos ou inativos"><button type="button" class="seg-b ${verInativos ? '' : 'on'}" data-act="ver-clientes" data-v="ativos" aria-pressed="${!verInativos}">Ativos · ${ativos.length}</button><button type="button" class="seg-b ${verInativos ? 'on' : ''}" data-act="ver-clientes" data-v="inativos" aria-pressed="${verInativos}">Inativos · ${inativos.length}</button></div>`;
    if (verInativos) {
      const chipsIn = inativos.map((c) => `<button class="cbtn ex ${c.id === filtro ? 'on' : ''}" data-act="ir" data-rota="conteudo" data-ref="${c.id}"><i></i>${esc(c.nome || '(sem nome)')}</button>`).join('');
      const corpoIn = filtro ? histCartao(store.obter('cliente', filtro), recarregarTela) : `<div class="card empty">${flor()}<h2>Escolha um cliente inativo</h2><p>Aqui ficam os clientes que já saíram, com todo o histórico de tarefas que vinha do Asana. Escolha o cliente na lista.</p></div>`;
      return lay(`${seg}<div class="cli-lat-l">${chipsIn}</div>`, corpoIn, filtro ? store.obter('cliente', filtro)?.nome || 'Inativos' : 'Inativos');
    }
    nArqCli = pecasArquivadas().filter((p) => !filtro || p.clienteId === filtro).length;
    const todasBase = verArquivadas ? pecasArquivadas() : pecas();
    const todas = todasBase.filter(casaPessoa);
    const lista = filtro ? todas.filter((p) => p.clienteId === filtro) : todas;
    // Mês escolhido (vale no Status e no Calendário). Status e números mostram esse mês, mais as tarefas sem data (para não sumirem).
    const ym = mesCal || hojeISO().slice(0, 7);
    const listaV = lista.filter((p) => !p.publicar || p.publicar.slice(0, 7) === ym);
    const em = (...ids) => listaV.filter((p) => ids.includes(p.etapa));

    // O número de cada cliente conta só as tarefas do mês mostrado.
    const ymChips = ym;
    const doMesChips = todas.filter((p) => !!p.publicar && p.publicar.slice(0, 7) === ymChips);
    const dicaMes = `Tarefas com publicação em ${mesNome(Number(ymChips.slice(5, 7)) - 1)}`;
    const chipsClientes = [`<button class="cbtn ${filtro ? '' : 'on'}" data-act="ir" data-rota="conteudo" title="${esc(dicaMes)}">Todos<b class="cn">${doMesChips.length}</b></button>`,
      ...clientes.map((c) => `<button class="cbtn ${c.id === filtro ? 'on' : ''}" data-act="ir" data-rota="conteudo" data-ref="${c.id}" title="${esc(dicaMes)}"><i></i>${esc(c.nome || '(sem nome)')}<b class="cn">${doMesChips.filter((p) => p.clienteId === c.id).length}</b></button>`)].join('');
    const lateral = `${seg}<div class="cli-lat-l">${chipsClientes}</div>`;

    const abas = `<div class="tabs" role="tablist" aria-label="Visões de conteúdo">
      <button class="tab ${aba === 'status' ? 'on' : ''}" role="tab" aria-selected="${aba === 'status'}" data-act="aba-conteudo" data-aba="status">${ic('grid')}Status</button>
      <button class="tab ${aba === 'calendario' ? 'on' : ''}" role="tab" aria-selected="${aba === 'calendario'}" data-act="aba-conteudo" data-aba="calendario">${ic('calendar')}Calendário</button>
      <button class="tab ${aba === 'feed' ? 'on' : ''}" role="tab" aria-selected="${aba === 'feed'}" data-act="aba-conteudo" data-aba="feed">${ic('image')}Feed</button></div>`;
    // Cabeça igual nas duas abas, nesta ordem: clientes, números e, logo acima do conteúdo, as abas Status e Calendário.
    const numeros = `<div class="grid grid-num" style="margin-bottom:16px">
        <div class="card stat tone-verde"><div><div class="lbl">Em produção</div><div class="big num">${em('briefing', 'criacao').length}</div><div class="hint">Planejamento e criação</div></div><span class="stat-ic">${ic('grid')}</span></div>
        <div class="card stat tone-creme"><div><div class="lbl">Aguardando aprovação</div><div class="big num">${em('aprovacao').length}</div><div class="hint">Com o cliente</div></div><span class="stat-ic">${ic('send')}</span></div>
        <div class="card stat tone-coral"><div><div class="lbl">Pedidos de ajuste</div><div class="big num">${em('ajustes').length}</div><div class="hint">Para refazer</div></div><span class="stat-ic">${ic('edit')}</span></div>
        <div class="card stat tone-coral"><div><div class="lbl">Atrasadas</div><div class="big num">${lista.filter(atrasada).length}</div><div class="hint">Passaram da data, em todos os meses</div></div><span class="stat-ic">${ic('calendar')}</span></div>
      </div>`;
    // Números do painel Filtros: tarefas do mês mostrado (do cliente escolhido), antes de aplicar o responsável.
    const baseMes = (filtro ? todasBase.filter((p) => p.clienteId === filtro) : todasBase).filter((p) => !!p.publicar && p.publicar.slice(0, 7) === ymChips);
    baseFiltros = baseMes;
    // Responsável à vista, ao lado das abas (vale no Status, Calendário e Feed, de um cliente ou de todos): Todas, Minhas e da outra pessoa.
    const eu = meuNome();
    const nResp = (r) => baseMes.filter((p) => p.responsavel === r).length;
    const opcoesResp = [['', 'Todas', baseMes.length], ...(eu ? [[eu, 'Minhas', nResp(eu)]] : []), ...['Érika', 'Milena'].filter((r) => r !== eu).map((r) => [r, r, nResp(r)])];
    const respSeg = `<div class="resp-seg" role="group" aria-label="Responsável pela tarefa">${opcoesResp.map(([v, t, k]) => `<button type="button" class="${filtroPessoa === v ? 'on' : ''}" data-act="filtro-pessoa" data-v="${esc(v)}" aria-pressed="${filtroPessoa === v}">${esc(t)}<b>${k}</b></button>`).join('')}</div>`;
    const avisoArq = verArquivadas ? `<div class="aviso-arq"><span>Mostrando só as tarefas <b>arquivadas</b>. Abra uma tarefa e use o botão de arquivo, no topo dela, para restaurar.</span><button type="button" class="btn sec sm" data-act="ver-arquivadas" data-v="0">Voltar às tarefas ativas</button></div>` : '';
    const cabeca = `${avisoArq}${numeros}<div class="linha-abas">${abas}${respSeg}</div>`;
    const nomeAtual = filtro ? store.obter('cliente', filtro)?.nome || 'Todos' : 'Todos';
    if (aba === 'calendario') return lay(lateral, cabeca + calendario({ filtro, lista }), nomeAtual);
    if (aba === 'feed') {
      const cabecaFeed = `${cabeca}<div class="actions barra-filtros">${botaoFiltros()}</div>`;
      if (!filtro) return lay(lateral, `${cabecaFeed}<div class="card empty">${flor()}<h2>Escolha um cliente</h2><p>O feed mostra o perfil de um cliente por vez, como ele fica no Instagram. Escolha o cliente na lista.</p></div>`, nomeAtual);
      const cli = store.obter('cliente', filtro);
      const ultimo = store.todos('insights').filter((i) => i.clienteId === filtro && Number.isFinite(Number(i.seguidores))).sort((a, b) => String(b.mes).localeCompare(String(a.mes)))[0];
      // Perfil real do Instagram, quando o cliente está conectado: busca uma vez e redesenha quando chegar.
      const conectado = igApi.disponivel() && !!igApi.conexao(filtro);
      if (conectado && !igApi.perfilGuardado(filtro) && !perfilPedido.has(filtro)) {
        perfilPedido.add(filtro);
        igApi.perfil(filtro).then(recarregarTela);
      }
      return lay(lateral, cabecaFeed + feedPerfil({ cliente: cli, pecas: lista, seguidores: ultimo?.seguidores, filtro: feedFiltro, aba: feedAba, real: conectado ? igApi.perfilGuardado(filtro) : null, conectado }), nomeAtual);
    }

    // Etapa mostrada no celular: a escolhida; senão a primeira que pede ação (ajustes, aprovação, criação, planejamento).
    const ativaMovel = ETAPAS.some((e) => e.id === etapaMovel) ? etapaMovel : (['ajustes', 'aprovacao', 'criacao', 'briefing', 'aprovado', 'publicado'].find((id) => em(id).length) || 'briefing');
    const colunas = ETAPAS.map((e) => {
      let itens = e.id === 'publicado' ? ordenarPecas(em(e.id), true) : ordenarPecas(em(e.id));
      const total = itens.length;
      if (e.id === 'publicado') itens = itens.slice(0, PUBLICADAS_VISIVEIS);
      return `<section class="kol" data-etapa="${e.id}" aria-label="${esc(e.nome)}">
        <div class="kol-h"><span>${esc(e.nome)}</span><b class="chip ${e.chip}">${total}</b></div>
        ${e.id === 'briefing' ? `<div class="kol-legenda"><div class="kol-dica"><i></i>Já enviado ao cliente<b class="kol-n">${itens.filter(enviadaNoPlano).length}</b></div><div class="kol-dica"><i class="claro"></i>Ainda não enviado<b class="kol-n">${itens.filter((x) => !enviadaNoPlano(x)).length}</b></div></div>` : ''}
        ${itens.map((p) => cartao(p, !filtro)).join('') || '<div class="kol-vazio">Nada aqui</div>'}
        ${total > itens.length ? `<div class="kol-vazio">E mais ${total - itens.length} publicadas</div>` : ''}
      </section>`;
    }).join('');

    return lay(lateral, cabeca + `<div class="card">
        <div class="card-h"><div><h2>${filtro ? esc(store.obter('cliente', filtro).nome) : 'Todos os clientes'}</h2></div>
          ${botoesCabecalho(filtro)}</div>
        ${lista.length ? `${seletorMes(ym)}<div class="kol-chips" role="group" aria-label="Escolher a etapa">${ETAPAS.map((e) => `<button type="button" class="kol-ch${e.id === ativaMovel ? ' on' : ''}" data-act="kol-etapa" data-v="${e.id}" aria-pressed="${e.id === ativaMovel}">${esc(e.nome)} <b>${em(e.id).length}</b></button>`).join('')}</div><div class="kanban" data-ativa="${ativaMovel}">${colunas}</div>` : `<div class="empty" style="padding:30px 10px">${flor()}<h2>Nenhuma tarefa ainda</h2><p>Use “Nova tarefa” para registrar o primeiro reels, carrossel, estático ou story.</p></div>`}
      </div>`, nomeAtual);
  },

  montar(el) {
    // A tela é redesenhada sem trocar este elemento: ligar o arrastar uma vez só. Antes, cada redesenho somava mais um ouvinte
    // e uma única soltura salvava e mostrava o aviso várias vezes (o aviso "piscava").
    if (!el.dataset.arrastarLigado) { el.dataset.arrastarLigado = '1'; ligarArrastar(el); }
    // As artes do Drive às vezes falham em rajada: o Feed tenta de novo algumas vezes antes de desistir.
    if (!el.dataset.feedErro) {
      el.dataset.feedErro = '1';
      el.addEventListener('error', (ev) => {
        const img = ev.target;
        if (img.tagName !== 'IMG' || !img.dataset.id || !img.closest('.fp')) return;
        const n = Number(img.dataset.tent || 0);
        if (n >= 8) return;
        img.dataset.tent = n + 1;
        setTimeout(() => { img.src = urlImagem(img.dataset.id, Number(img.dataset.w), n + 1); }, 700 * (n + 1));
      }, true);
    }
    // O círculo de concluir no calendário é um <span>: Enter ou Espaço também funcionam.
    // A tela é redesenhada sem trocar este elemento: registra o ouvinte uma vez só (senão dois se cancelam).
    if (!el.dataset.chkTeclado) {
      el.dataset.chkTeclado = '1';
      el.addEventListener('keydown', (ev) => {
        const c = ev.target.closest?.('.chk[role=checkbox]');
        if (c && (ev.key === 'Enter' || ev.key === ' ')) { ev.preventDefault(); ev.stopPropagation(); c.click(); }
      });
    }
    histMontar(el);
    el.querySelector('[data-asana]')?.addEventListener('change', async (ev) => {
      const f = ev.target.files[0];
      ev.target.value = '';
      if (!f) return;
      try { await importarHistorico(JSON.parse(await f.text())); recarregarTela(); } catch (err) { toast(err instanceof SyntaxError ? 'Este arquivo não é válido.' : (err.message || 'Não foi possível trazer o histórico.'), true); }
    });
    el.querySelector('[data-lote]')?.addEventListener('change', async (ev) => {
      const f = ev.target.files[0];
      ev.target.value = '';
      if (!f) return;
      try { await adicionarEmLote(JSON.parse(await f.text())); } catch (err) { toast(err instanceof SyntaxError ? 'Este arquivo não é válido.' : (err.message || 'Não foi possível adicionar.'), true); }
    });
  },

  acoes: {
    'enviar-planejamento': (el) => { if (store.obter('cliente', el.dataset.cliente)) escolherPlanejamento(el.dataset.cliente); },
    'abrir-filtros': () => { filtrosAberto = !filtrosAberto; recarregarTela(); },
    'fechar-filtros': () => { filtrosAberto = false; recarregarTela(); },
    'ver-arquivadas': (el) => { verArquivadas = el.dataset.v === '1'; recarregarTela(); },
    'limpar-tudo': () => { verArquivadas = false; filtroPessoa = ''; guardarPessoa(''); filtroFunil = ''; filtroTipo = ''; filtroRede = ''; recarregarTela(); },
    'filtro-tipo': (el) => { filtroTipo = el.dataset.tipo === filtroTipo ? '' : el.dataset.tipo; recarregarTela(); },
    'limpar-filtros': () => { filtroFunil = ''; filtroTipo = ''; filtroRede = ''; recarregarTela(); },
    'filtro-rede': (el) => { filtroRede = el.dataset.rede === filtroRede ? '' : el.dataset.rede; recarregarTela(); },
    'filtro-funil': (el) => { filtroFunil = el.dataset.funil === filtroFunil ? '' : el.dataset.funil; recarregarTela(); },
    'adicionar-lote': () => document.querySelector('[data-lote]')?.click(),
    'adicionar-pecas': (el) => escolherAdicionar(el.dataset.cliente),
    'importar-pasta': () => importarDaPasta(),
    'colar-planejamento': (el) => colarPlanejamento(el.dataset.cliente),
    'link-aprovacao': (el) => enviarParaAprovacao(el.dataset.cliente),
    'aba-conteudo': (el) => { aba = ['calendario', 'feed'].includes(el.dataset.aba) ? el.dataset.aba : 'status'; recarregarTela(); },
    // Alterna entre clientes ativos e inativos (volta para a lista, sem cliente escolhido).
    'ver-clientes': (el) => { verInativos = el.dataset.v === 'inativos'; if (location.hash.replace(/^#\/?/, '').split('/').length > 1) location.hash = '#/conteudo'; recarregarTela(); },
    'feed-filtro': (el) => { feedFiltro = el.dataset.filtro || 'tudo'; recarregarTela(); },
    'feed-puxar': async (el) => {
      const perfil = await igApi.perfil(el.dataset.cliente, true);
      toast(perfil ? 'Perfil atualizado com o que está no Instagram.' : 'Não consegui ler o perfil. Veja se a conexão do Instagram do cliente está ativa.', !perfil);
      recarregarTela();
    },
    'feed-aba': (el) => { feedAba = el.dataset.aba === 'reels' ? 'reels' : 'grade'; recarregarTela(); },
    // Bio, link, destaques e "seguindo" do perfil simulado no Feed (ficam na ficha do cliente).
    'feed-perfil': (el) => {
      const c = store.obter('cliente', el.dataset.cliente);
      if (!c) return;
      formulario({
        titulo: `Perfil de ${c.nome}`,
        subtitulo: 'Como o perfil aparece na aba Feed. Não muda nada no Instagram do cliente; é só para a equipe ver como o feed fica.',
        salvarTexto: 'Salvar perfil',
        valores: { bio: c.bio || '', categoria: c.categoria || '', linkBio: c.linkBio || '', seguindo: c.seguindo ?? '', destaques: c.destaques || [] },
        campos: [
          { nome: 'categoria', rotulo: 'Categoria (a linha cinza abaixo do nome)', placeholder: 'Agência de mídia social' },
          { nome: 'bio', rotulo: 'Bio', tipo: 'area', cheio: true, linhas: 5, placeholder: 'Texto da bio, como está no Instagram' },
          { nome: 'linkBio', rotulo: 'Link da bio', placeholder: 'https://...' },
          { nome: 'seguindo', rotulo: 'Quantos o perfil segue', tipo: 'numero' },
          { nome: 'destaques', rotulo: 'Destaques (um por linha)', tipo: 'lista', cheio: true, ajuda: 'Os nomes dos destaques, na ordem em que aparecem.' },
        ],
        aoSalvar: async (v) => {
          try { await store.salvar('cliente', { ...c, bio: v.bio, categoria: v.categoria, linkBio: v.linkBio, seguindo: v.seguindo === '' ? null : Number(v.seguindo), destaques: v.destaques || [] }); } catch (err) { toast(err.message, true); return false; }
          toast('Perfil salvo.');
          recarregarTela();
        },
      });
    },
    'cal-mes': (el) => {
      const passo = Number(el.dataset.passo);
      if (!passo) mesCal = null;
      else {
        const [a, m] = (mesCal || hojeISO().slice(0, 7)).split('-').map(Number);
        const d = new Date(a, m - 1 + passo, 1);
        mesCal = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
      }
      recarregarTela();
    },
    'kol-etapa': (el) => { etapaMovel = el.dataset.v; recarregarTela(); },
    'lat-alternar': () => { latRecolhida = !latRecolhida; guardarLat(latRecolhida); recarregarTela(); },
    'filtro-pessoa': (el) => { filtroPessoa = el.dataset.v === filtroPessoa ? '' : el.dataset.v; guardarPessoa(filtroPessoa); recarregarTela(); },
    'nova-peca': (el) => abrirPeca(null, { ...(el.dataset.cliente ? { clienteId: el.dataset.cliente } : {}), ...(el.dataset.data ? { publicar: el.dataset.data } : {}) }),
    'editar-peca': (el) => abrirPeca(store.obter('conteudo', el.dataset.id)),
    'mover-peca': async (el) => {
      const p = store.obter('conteudo', el.dataset.id);
      if (!p) return;
      // Ao pedir ajuste, abre a ficha para já anotar o que o cliente pediu.
      if (el.dataset.para === 'ajustes') { abrirPeca(p, { etapa: 'ajustes' }); return; }
      await store.salvar('conteudo', { ...p, etapa: el.dataset.para, ...concluirPorEtapa(p, el.dataset.para) });
      toast(`Movida para ${etapaDe({ etapa: el.dataset.para }).nome}`);
    },
    // Concluir ou reabrir a tarefa, como no Asana. Concluir leva para Publicado; reabrir devolve para Aprovado.
    'concluir-peca': async (el) => {
      const p = store.obter('conteudo', el.dataset.id);
      if (!p) return;
      const feita = !p.concluida;
      // Concluir quer dizer que foi publicado: a etapa vai para Publicado. Reabrir devolve para Aprovado.
      const etapa = feita ? 'publicado' : (p.etapa === 'publicado' ? 'aprovado' : p.etapa);
      await store.salvar('conteudo', { ...p, etapa, concluida: feita, concluidaEm: feita ? new Date().toISOString() : '' });
      toast(feita ? 'Marcada como concluída e publicada' : 'Voltou para em aberto');
    },
  },
};
