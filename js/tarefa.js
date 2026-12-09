import { store } from './store.js?v=243';
import { esc, toast, dataBR, urlSegura, diasAte } from './util.js?v=243';
import { ic } from './icons.js?v=243';
import { confirmar, abrirGaveta, abrirModal } from './ui.js?v=243';
import { ETAPAS, FORMATOS, REDES, atrasada, prazoAjuste } from './conteudo.js?v=243';
import { idDrive, avisoLinkDrive, urlAbrir, urlBaixar, urlImagem, urlPlayer } from './drive.js?v=243';
import { escolherDaPasta } from './drive-escolher.js?v=243';
import { config } from './config.js?v=243';

// Ficha da tarefa de conteúdo. Pensada para o dia a dia de quem cria posts:
//  - em cima, o caminho da tarefa (planejamento até publicado) com o próximo passo em destaque;
//  - à esquerda, o conteúdo (ideia e roteiro, legenda, arquivos);
//  - à direita, a prévia do post, o essencial (responsável, data, cliente) e a conversa da equipe.
// A classificação (formato, funil e rede) fica recolhida numa linha só, para não poluir.
// Tudo se salva sozinho quando a pessoa muda algo; uma tarefa nova só é criada ao clicar em "Criar tarefa".
// Comentários e atividade ficam na própria tarefa (campos `comentarios` e `atividade`).

const RESPONSAVEIS = ['Érika', 'Milena'];
const FUNIL = { topo: 'Topo de funil', meio: 'Meio de funil', fundo: 'Fundo de funil' };
// Mostra o quadro de ajuste só enquanto há o que fazer: na etapa Ajustes, ou com pedido antigo em etapa de trabalho.
const mostraAjuste = (t) => t.etapa === 'ajustes' || !!(t.ajuste && !['aprovacao', 'aprovado', 'publicado'].includes(t.etapa));
const PLANO = { '': 'Não enviado ao cliente', aprovacao: 'Aguardando aprovação do cliente', ajustes: 'Alteração pedida pelo cliente', aprovado: 'Aprovado pelo cliente' };
const LIMITE_LEGENDA = 2200; // limite de caracteres da legenda no Instagram
// Próximo passo em cada etapa: [etapa de destino, texto do botão, estilo].
const PROXIMOS = {
  briefing: [['criacao', 'Iniciar criação']],
  criacao: [['aprovacao', 'Enviar para aprovação']],
  aprovacao: [['aprovado', 'Cliente aprovou', 'verde'], ['ajustes', 'Pediu ajuste', 'sec']],
  ajustes: [['aprovacao', 'Reenviar para aprovação']],
  aprovado: [['publicado', 'Marcar como publicado']],
  publicado: [],
};
const APELIDOS = { erika: 'Érika', 'erika hollengschwandtner': 'Érika', 'milena oliveira': 'Milena', milena: 'Milena' };

const norm = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();
const primeiroNome = (n) => APELIDOS[norm(n)] || String(n || '').trim().split(/\s+/)[0] || 'Equipe';
const inicial = (n) => (primeiroNome(n)[0] || '?').toUpperCase();
const quem = () => {
  const nome = store.nomeUsuario();
  if (nome) return primeiroNome(nome);
  const mail = (store.emailUsuario() || '').split('@')[0];
  return mail ? primeiroNome(mail.charAt(0).toUpperCase() + mail.slice(1)) : 'Equipe';
};
const quando = (iso) => {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
};
const links = (t) => esc(t).replace(/https?:\/\/[^\s<]+/g, (u) => `<a href="${u}" target="_blank" rel="noopener noreferrer">${u.length > 60 ? `${u.slice(0, 57)}…` : u}</a>`);
const crescer = (el) => { el.style.height = 'auto'; el.style.height = `${Math.max(el.scrollHeight, 44)}px`; };
const contar = (txt) => `${String(txt || '').length.toLocaleString('pt-BR')} de ${LIMITE_LEGENDA.toLocaleString('pt-BR')}`;

export function abrirTarefa(p = null, padrao = {}) {
  let id = p?.id || '';
  let rascunho = p ? null : { etapa: 'briefing', formato: 'feed', midias: [], ...padrao };
  let classeAberta = false;
  let ativAberta = false;
  let fila = Promise.resolve();
  const pendentes = new Map(); // campos de texto esperando para salvar
  const timers = {};
  let g;

  const atual = () => (id ? store.obter('conteudo', id) : null) || rascunho || {};
  const clientes = () => {
    const lista = store.todos('cliente').filter((c) => c.status !== 'inativo').sort((a, b) => String(a.nome || '').localeCompare(String(b.nome || '')));
    const dele = store.obter('cliente', atual().clienteId);
    if (dele && !lista.includes(dele)) lista.push(dele);
    return lista;
  };
  const nomeEtapa = (e) => ETAPAS.find((x) => x.id === e)?.nome || e;
  // As tarefas do mesmo cliente na ordem da data: serve para o "anterior" e "próxima".
  const vizinhas = () => {
    const t = atual();
    if (!id || !t.clienteId) return [];
    return store.todos('conteudo').filter((x) => x.clienteId === t.clienteId && (!x.arquivada || t.arquivada))
      .sort((a, b) => String(a.publicar || '9999').localeCompare(String(b.publicar || '9999')) || String(a.titulo || '').localeCompare(String(b.titulo || '')));
  };

  // O círculo de concluir, como no calendário: vazio quando em aberto, verde com o visto quando concluída.
  const marca = (t) => {
    const on = !!t.concluida;
    return `<span class="ft-chk-w"><button type="button" class="ft-chk${on ? ' on' : ''}" data-t="concluir" aria-pressed="${on}" ${id ? '' : 'disabled'} title="${id ? (on ? 'Concluída. Clique para reabrir' : 'Marcar como concluída') : 'Crie a tarefa primeiro'}" aria-label="${on ? 'Tarefa concluída' : 'Marcar tarefa como concluída'}">${ic('check')}</button><span class="ft-chk-l">${on ? 'Concluída' : 'Concluir'}</span></span>`;
  };

  // ---------- partes da tela ----------
  const topo = (t) => {
    const lista = vizinhas();
    const pos = lista.findIndex((x) => x.id === id);
    const nav = lista.length > 1 ? `<span class="ft-nav"><button type="button" class="iconbtn ft-ib" data-t="viz" data-v="-1" aria-label="Tarefa anterior" title="Tarefa anterior (Alt + ←)" ${pos <= 0 ? 'disabled' : ''}><span class="ft-seta e">${ic('chev')}</span></button><button type="button" class="iconbtn ft-ib" data-t="viz" data-v="1" aria-label="Próxima tarefa" title="Próxima tarefa (Alt + →)" ${pos >= lista.length - 1 ? 'disabled' : ''}><span class="ft-seta d">${ic('chev')}</span></button></span>` : '';
    return `<header class="ft-top">
      <div class="ft-id">
        ${eyebrow(t)}
        <div class="ft-linha">${marca(t)}<textarea class="ft-titulo" data-campo="titulo" rows="1" placeholder="Título da tarefa" aria-label="Título da tarefa" maxlength="200">${esc(t.titulo || '')}</textarea></div>
      </div>
      <div class="ft-topo-d"><span class="ft-salvo" data-salvo aria-live="polite"></span>${id ? `<button type="button" class="btn pri sm ft-env" data-t="enviar" title="Gera o link para o cliente aprovar só esta tarefa">${ic('send')}<span>Enviar ao cliente</span></button>` : ''}${nav}${id ? `<button type="button" class="iconbtn ft-ib" data-t="arquivar" aria-label="${atual().arquivada ? 'Restaurar tarefa' : 'Arquivar tarefa'}" title="${atual().arquivada ? 'Restaurar tarefa (volta para o quadro e o calendário)' : 'Arquivar tarefa (some do quadro, do calendário e do feed, e dá para restaurar)'}">${ic('arquivo')}</button>` : ''}${id ? `<button type="button" class="iconbtn ft-ib" data-t="excluir" aria-label="Excluir tarefa" title="Excluir tarefa">${ic('trash')}</button>` : ''}<button type="button" class="iconbtn ft-ib" data-t="fechar" aria-label="Fechar" title="Fechar (Esc)">${ic('x')}</button></div>
    </header>`;
  };

  // O caminho da tarefa: cada etapa é um passo; o atual fica em destaque e o próximo passo vira botão.
  const jornada = (t) => {
    const at = ETAPAS.findIndex((e) => e.id === t.etapa);
    const on = !!t.concluida;
    const proximos = (PROXIMOS[t.etapa] || []).map(([para, texto, estilo]) => `<button type="button" class="btn ${estilo || 'pri'} sm" data-t="etapa" data-v="${para}">${esc(texto)}</button>`).join('');
    return `<div class="ft-jor">
      <ol class="ft-passos" aria-label="Caminho da tarefa">${ETAPAS.map((e, i) => `<li class="${i < at ? 'feito' : i === at ? 'atual' : ''}"><button type="button" data-t="etapa" data-v="${e.id}" aria-current="${i === at ? 'step' : 'false'}" title="Mover para ${esc(e.nome)}"><i>${i < at ? ic('check') : i + 1}</i><span>${esc(e.nome)}</span></button></li>`).join('')}</ol>
      <div class="ft-acoes">${proximos}</div>
    </div>`;
  };

  const miniatura = (m, i) => `<div class="ft-th" data-i="${i}"><img src="${esc(urlImagem(m.id, 320))}" data-id="${esc(m.id)}" alt="" loading="lazy"><span class="ft-th-t">${m.tipo === 'video' ? ic('play') : ''}${i + 1}</span><button type="button" class="ft-th-x" data-t="rm-midia" data-i="${i}" aria-label="Remover arquivo ${i + 1}">${ic('x')}</button><a class="ft-th-a" href="${esc(urlAbrir(m.id))}" target="_blank" rel="noopener noreferrer" aria-label="Abrir arquivo ${i + 1} no Drive"></a></div>`;

  // Vídeo, capa e arte, cada um no seu lugar. Reels e story: vídeo e capa. Carrossel e estático: a arte.
  const arquivos = (t) => {
    const ms = t.midias || [];
    const iv = ms.findIndex((m) => m.tipo === 'video');
    const video = iv >= 0 ? ms[iv] : null;
    const imagens = ms.map((m, i) => ({ ...m, i })).filter((m) => m.tipo !== 'video');
    const vertical = t.formato === 'reels' || t.formato === 'story';
    const carrossel = t.formato === 'carrossel';
    const botao = (acao, rot, extra = '') => `<button type="button" class="ft-slot-b" data-t="${acao}" ${extra}>${rot}</button>`;
    // Visualizar abre a tela cheia do próprio painel (vídeo e capa lado a lado nas miniaturas), sem ir para o Drive.
    const abrir = (chave, icone = 'play') => `<button type="button" class="ft-ib" data-t="ver-seq" data-k="${chave}" title="Visualizar em tela cheia" aria-label="Visualizar em tela cheia">${ic(icone)}</button>`;
    const baixar = (id, rot) => `<button type="button" class="ft-ib" data-t="baixar" data-id="${esc(id)}" data-rot="${rot}" title="Baixar" aria-label="Baixar ${rot}">${ic('download')}</button>`;
    const tirar = (acao, quem, extra = '') => `<button type="button" class="ft-ib ft-ib-x" data-t="${acao}" ${extra} title="Excluir da tarefa (o arquivo continua no Drive)" aria-label="Excluir ${quem} da tarefa">${ic('trash')}</button>`;
    const vazio = (slot, icone, rot) => `<div class="ft-slot vazio">${ic(icone)}<span class="ft-slot-c"><b>${rot}</b><span>Ainda não anexado</span></span></div>`;
    const cheio = (id, rot, sobre, acoes) => `<div class="ft-slot cheio"><div class="ft-slot-img"><img src="${esc(urlImagem(id, 240))}" data-id="${esc(id)}" alt="" loading="lazy">${sobre}</div><div class="ft-slot-c"><b>${rot}</b><div class="ft-slot-a">${acoes}</div></div></div>`;
    const slotVideo = video
      ? cheio(video.id, 'Vídeo', `<span class="ft-slot-p">${ic('play')}</span>`, `${abrir('video')}${baixar(video.id, 'o vídeo')}${tirar('rm-midia', 'o vídeo', `data-i="${iv}"`)}`)
      : vazio('video', 'play', 'Vídeo');
    const slotCapa = t.capa
      ? cheio(t.capa, 'Capa', '', `${abrir('capa', 'image')}${baixar(t.capa, 'a capa')}${tirar('rm-capa', 'a capa')}`)
      : vazio('capa', 'image', 'Capa');
    const miniArte = (m, k) => `<div class="ft-th" data-i="${m.i}"><img src="${esc(urlImagem(m.id, 320))}" data-id="${esc(m.id)}" alt="" loading="lazy"><span class="ft-th-t">${k + 1}</span><button type="button" class="ft-th-x" data-t="rm-midia" data-i="${m.i}" aria-label="Tirar a arte ${k + 1}">${ic('x')}</button><a class="ft-th-a" href="${esc(urlAbrir(m.id))}" target="_blank" rel="noopener noreferrer" aria-label="Abrir a arte ${k + 1} no Drive"></a></div>`;
    const slotArte = `<div class="ft-slot arte"><div class="ft-slot-ti"><b>${carrossel ? 'Slides do carrossel' : 'Arte'}</b>${imagens.length ? `<span class="ft-n">${imagens.length}</span>` : ''}</div>${imagens.length ? `<div class="ft-ths">${imagens.map(miniArte).join('')}</div>` : `<p class="ft-slot-d">${carrossel ? 'Um arquivo por slide, na ordem em que o cliente vai ver.' : 'A imagem do post.'}</p>`}</div>`;
    // Carrossel: uma fita com a sequência (vídeo, se houver, e slides na ordem), com setas para mudar a ordem e tela cheia para ver.
    const itensSeq = [...(video ? [{ ...video, i: iv }] : []), ...imagens];
    const celula = (m, k) => {
      const img = m.tipo !== 'video';
      const pos = img ? imagens.findIndex((x) => x.i === m.i) : -1;
      const rotulo = img ? `Slide ${pos + 1}` : 'Vídeo';
      return `<div class="ft-fi"><button type="button" class="ft-fi-img" data-t="ver-seq" data-k="${k}" aria-label="Ver ${rotulo.toLowerCase()} em tamanho grande"><img src="${esc(urlImagem(m.id, 320))}" data-id="${esc(m.id)}" alt="" loading="lazy"><span class="ft-th-t">${img ? pos + 1 : `${ic('play')}Vídeo`}</span></button><button type="button" class="ft-fi-x" data-t="rm-midia" data-i="${m.i}" title="Tirar da tarefa (o arquivo continua no Drive)" aria-label="Tirar ${rotulo.toLowerCase()} da tarefa">${ic('x')}</button></div>`;
    };
    const sequencia = `<div class="ft-slot arte seq"><div class="ft-slot-ti"><b>Sequência do carrossel</b>${itensSeq.length ? `<span class="ft-n">${itensSeq.length}</span><span class="ft-slot-a ft-slot-ml"><button type="button" class="ft-slot-b pri" data-t="ver-seq" data-k="0">${ic('play')}Ver em tela cheia</button></span>` : ''}</div>${itensSeq.length ? `<div class="ft-fita">${itensSeq.map(celula).join('')}</div>` : '<p class="ft-slot-d">Um arquivo por slide, na ordem em que o cliente vai ver. Cole o link da pasta com os slides.</p>'}</div>`;
    const partes = carrossel ? sequencia : vertical ? `${slotVideo}${slotCapa}${imagens.length ? slotArte : ''}` : `${video ? slotVideo : ''}${slotArte}`;
    const caixaLinks = `<div class="ft-colar"><textarea data-colar rows="2" placeholder="Cole aqui o link do Drive: de um arquivo, de vários (um por linha) ou de uma pasta com os slides." aria-label="Links do Drive" autocomplete="off" autocapitalize="off" spellcheck="false"></textarea><button type="button" class="btn pri sm" data-t="add-links">Adicionar</button></div>`;
    return `${caixaLinks}<div class="ft-slots">${partes}</div>
      <div class="ft-envio-st ft-baixar" data-baixar-st aria-live="polite"></div>
      <div data-acesso aria-live="polite"></div>
      <details class="ft-mais ft-outro"><summary>Outras formas de anexar</summary>
        ${[vertical || video ? ['video', 'Vídeo'] : null, vertical ? ['capa', 'Capa'] : null, !vertical || imagens.length ? ['arte', carrossel ? 'Slides' : 'Arte'] : null].filter(Boolean).map(([sl, nome]) => `<div class="ft-outra"><b>${nome}</b>${botao('slot', 'Escolher do Drive', `data-slot="${sl}"`)}</div>`).join('')}
      </details>`;
  };

  // Anexos da equipe (briefing, referências, contrato, print, PDF...): vão para o armazenamento do próprio painel (Supabase Storage,
  // bucket "anexos"), sem login do Google. Só a equipe vê. A lista fica na tarefa, no campo `anexos`.
  const LIMITE_ANEXO = 50 * 1024 * 1024;
  const tamanho = (n) => (n >= 1048576 ? `${(n / 1048576).toFixed(1).replace('.', ',')} MB` : `${Math.max(1, Math.round((n || 0) / 1024))} KB`);
  const iconeAnexo = (a) => (/^image\//.test(a.tipo || '') ? 'image' : /^video\//.test(a.tipo || '') ? 'play' : 'doc');
  const anexosSecao = (t) => {
    const lista = t.anexos || [];
    const item = (a) => `<li><span class="ft-anx-ic">${ic(iconeAnexo(a))}</span><button type="button" class="ft-anx-n" data-t="abrir-anexo" data-id="${esc(a.id)}" title="Abrir ou baixar"><b>${esc(a.nome)}</b><small>${esc(tamanho(a.tam))} · ${esc(primeiroNome(a.por))} · ${esc(quando(a.em))}</small></button><button type="button" class="ft-anx-x" data-t="rm-anexo" data-id="${esc(a.id)}" aria-label="Remover ${esc(a.nome)}" title="Remover">${ic('x')}</button></li>`;
    return `<section class="ft-s ft-anx" data-anexos>
      <div class="ft-h"><h3>Anexos${lista.length ? ` <span class="ft-n">${lista.length}</span>` : ''}</h3><span class="ft-h-d"><button type="button" class="btn sec sm" data-t="anexar">${ic('upload')}Anexar arquivo</button></span></div>
      <input type="file" data-anexo-in hidden multiple>
      ${lista.length ? `<ul class="ft-anx-l">${lista.map(item).join('')}</ul>` : '<p class="ft-anx-v">Arraste arquivos para cá ou use o botão. Serve para briefing, referência, contrato, print e PDF.</p>'}
      <small class="ft-envio-st" data-anexo-st aria-live="polite"></small>
      <p class="ft-ajuda">Só a equipe vê. Até 50 MB por arquivo. A arte e o vídeo que o cliente aprova continuam no Drive.</p></section>`;
  };

  const previa = (t) => {
    const ms = t.midias || [];
    const capa = t.capa || ms.find((m) => m.tipo !== 'video')?.id || ms[0]?.id || '';
    const f = FORMATOS[t.formato] || FORMATOS.feed;
    const vertical = t.formato === 'reels' || t.formato === 'story';
    const cli = store.obter('cliente', t.clienteId);
    return `<div class="ft-prev${vertical ? ' vert' : ''}">
      <div class="ft-prev-arte">${capa ? `<img src="${esc(urlImagem(capa, 640))}" data-id="${esc(capa)}" alt="Prévia da arte">` : `<div class="ft-prev-vazio">${ic(f.icone)}<b>Sem arte ainda</b><span>Escolha em “Arquivos”.</span></div>`}${ms.length > 1 ? `<span class="ft-prev-n">1/${ms.length}</span>` : ''}${t.formato === 'reels' && capa ? `<span class="ft-prev-p">${ic('play')}</span>` : ''}</div>
      <div class="ft-prev-leg"><b>${esc(cli?.nome || 'cliente')}</b> ${esc((t.legenda || '').slice(0, 140)) || '<em>Sem legenda ainda</em>'}${(t.legenda || '').length > 140 ? '…' : ''}</div>
    </div>`;
  };

  // Em cima do título: primeiro o cliente, depois a classificação (formato, funil e rede) em chips que abrem o editor.
  const eyebrow = (t) => {
    const f = FORMATOS[t.formato] || FORMATOS.feed;
    const cli = store.obter('cliente', t.clienteId);
    const chip = (cls, txt) => `<button type="button" class="chip ${cls} ft-chipb" data-t="classe" title="Alterar a classificação" aria-expanded="${classeAberta}">${txt}</button>`;
    const falta = (nome) => `<button type="button" class="chip ft-add-c" data-t="classe" title="Adicionar ${nome.toLowerCase()}">+ ${nome}</button>`;
    return `<div class="ft-eyebrow"><span class="ft-cli">${esc(cli?.nome || 'Escolha o cliente')}</span><span class="ft-pontos">${chip(`fm-${FORMATOS[t.formato] ? t.formato : 'feed'}`, `${ic(f.icone)}${esc(f.nome)}`)}${FUNIL[t.funil] ? chip('mute', esc(FUNIL[t.funil])) : falta('Funil')}${REDES[t.rede] ? chip(`rd-${t.rede}`, esc(REDES[t.rede].nome)) : falta('Rede')}<button type="button" class="ft-lapis" data-t="classe" aria-label="Alterar a classificação" title="Alterar a classificação">${ic('edit')}</button></span></div>`;
  };

  // Seletores de formato, funil e rede: ficam escondidos e só abrem quando a pessoa clica nos chips.
  const editor = (t) => {
    if (!classeAberta) return '';
    // O item escolhido aparece com a mesma cor do chip lá em cima (e um contorno), igual às cores do calendário.
    const pill = (nome, v, texto, cor, icone = '') => {
      const sel = String(v) === String(t[nome] || (nome === 'formato' ? 'feed' : ''));
      return `<button type="button" class="ft-pill${sel ? ` sel ${cor}` : ''}" data-t="set" data-n="${nome}" data-v="${esc(v)}" aria-pressed="${sel}">${icone}${esc(texto)}</button>`;
    };
    return `<div class="ft-ed">
      <div><span class="ft-rot">Formato</span><div class="ft-pills">${Object.entries(FORMATOS).map(([v, f]) => pill('formato', v, f.nome, `fm-${v}`, ic(f.icone))).join('')}</div></div>
      <div><span class="ft-rot">Etapa do funil</span><div class="ft-pills">${Object.entries(FUNIL).map(([v, n]) => pill('funil', v, n.replace(' de funil', ''), 'mute')).join('')}</div></div>
      <div><span class="ft-rot">Rede</span><div class="ft-pills">${Object.entries(REDES).map(([v, r]) => pill('rede', v, r.nome, `rd-${v}`)).join('')}</div></div>
    </div>`;
  };

  const detalhes = (t) => {
    const atras = atrasada(t);
    const d = t.publicar ? diasAte(t.publicar) : null;
    const dica = !t.publicar ? '' : atras ? '<span class="chip warn">Atrasada</span>' : d === 0 ? '<span class="chip info">Hoje</span>' : '';
    return `<dl class="ft-det">
      <div><dt>Responsável</dt><dd class="ft-pills">${RESPONSAVEIS.map((r) => `<button type="button" class="ft-pill${t.responsavel === r ? ' on' : ''}" data-t="set" data-n="responsavel" data-v="${r}" aria-pressed="${t.responsavel === r}"><i class="ft-av">${inicial(r)}</i>${esc(r)}</button>`).join('')}</dd></div>
      <div><dt>Publicar em</dt><dd><input type="date" data-campo="publicar" value="${esc(t.publicar || '')}" aria-label="Data de publicação">${dica}</dd></div>
      <div><dt>Cliente</dt><dd><select data-campo="clienteId" aria-label="Cliente"><option value="">Escolha o cliente</option>${clientes().map((c) => `<option value="${esc(c.id)}"${c.id === t.clienteId ? ' selected' : ''}>${esc(c.nome || '(sem nome)')}</option>`).join('')}</select></dd></div>
    </dl>`;
  };

  // Arte e arquivos num lugar só (lado direito): prévia do post, miniaturas, campo para adicionar e opções extras.
  const arte = (t) => `<section class="ft-arte"><h3>Arquivos</h3><div data-arquivos>${arquivos(t)}</div></section>`;

  // O que se usa pouco fica recolhido num bloco só ("Mais detalhes"): links extras, anexos da equipe e histórico.
  // Comentários, roteiro, legenda e arquivos continuam sempre à vista.
  const resumoExtra = (t) => {
    const n = (t.anexos || []).length;
    const partes = ['links extras', n ? `${n} ${n === 1 ? 'anexo' : 'anexos'}` : 'anexos', 'histórico'];
    return partes.join(', ');
  };
  const extra = (t) => `<details class="ft-extra" data-extra><summary><span class="ft-extra-t">Mais detalhes</span><small data-extra-res>${esc(resumoExtra(t))}</small></summary>
    <div class="ft-extra-c">
      <section class="ft-s ft-links-x"><h3>Links extras</h3>
      <label class="ft-lbl" for="ft_link">Arquivo editável (só a equipe vê)</label><input id="ft_link" data-campo="link" value="${esc(t.link || '')}" placeholder="Canva, Drive ou onde estiver">
      <label class="ft-lbl" for="ft_video">Vídeo no Drive (só a equipe vê)</label><input id="ft_video" data-campo="videoDrive" value="${esc(t.videoDrive || '')}" placeholder="Link do vídeo no Drive">
      <label class="ft-lbl" for="ft_ig">Link do post no Instagram</label><input id="ft_ig" data-campo="igLink" value="${esc(t.igLink || '')}" placeholder="https://www.instagram.com/p/…">
      <label class="ft-ck"><input type="checkbox" data-collab ${t.collab ? 'checked' : ''}><span>Collab: outro perfil postou e nos chamou de colaborador (sem arquivo nosso). Se a gente postou, não marque.</span></label></section>
      ${config.anexosAtivos && (t.id || id) ? anexosSecao(t) : ''}
      <div data-hist>${historico(t)}</div>
    </div></details>`;

  // Aprovação da ideia e do roteiro pelo cliente (antes de produzir). A equipe só envia ou cancela o envio;
  // "alteração pedida" e "aprovado" vêm da resposta do cliente no link dele.
  const planoLinha = (t) => {
    const v = t.planejamento || '';
    const botao = (para, texto, cls = 'sec') => `<button type="button" class="btn ${cls} sm" data-t="plano" data-v="${para}">${esc(texto)}</button>`;
    if (v === 'aprovacao') return `<span class="chip info">${ic('send')}Ideia enviada, aguardando o cliente</span>${botao('', 'Cancelar envio', 'ghost')}`;
    if (v === 'ajustes') return `<span class="chip warn">${ic('alert')}O cliente pediu alteração</span>${botao('aprovacao', 'Reenviar ao cliente')}`;
    if (v === 'aprovado') return `<span class="chip ok">${ic('check')}Ideia aprovada pelo cliente</span>${botao('', 'Desfazer', 'ghost')}`;
    return `${botao('aprovacao', 'Enviar ideia para o cliente aprovar')}<span class="ft-ajuda-l">O cliente lê a ideia e o roteiro no link dele. Só envie depois de revisar o texto.</span>`;
  };

  // Prazo para devolver o ajuste: sugerido em 2 dias úteis depois do pedido; a equipe pode trocar. Aparece em "Sua semana".
  const campoPrazo = (t) => {
    const pz = prazoAjuste(t);
    if (!pz) return '';
    return `<div class="ft-prazo"><label for="ft_prazo">Devolver ao cliente até</label><input id="ft_prazo" type="date" data-campo="prazoAjuste" value="${esc(pz)}"><small>${t.prazoAjuste === pz ? 'Data escolhida pela equipe.' : 'Sugestão: 2 dias úteis depois do pedido. Pode trocar.'}</small></div>`;
  };

  const esquerda = (t) => {
    const ajustes = mostraAjuste(t);
    const ajustesPlano = t.planejamento === 'ajustes' || (t.ajustePlano && !['aprovacao', 'aprovado'].includes(t.planejamento || ''));
    return `
      ${ajustes ? `<section class="ft-s ft-alerta"><h3>${ic('alert')}O cliente pediu ajuste</h3><textarea data-campo="ajuste" rows="2" placeholder="O que o cliente pediu para mudar">${esc(t.ajuste || '')}</textarea>${campoPrazo(t)}</section>` : ''}
      ${ajustesPlano ? `<section class="ft-s ft-alerta"><h3>${ic('alert')}Alteração pedida no planejamento</h3><textarea data-campo="ajustePlano" rows="2" placeholder="O que o cliente pediu para mudar na ideia ou no roteiro">${esc(t.ajustePlano || '')}</textarea>${ajustes ? '' : campoPrazo(t)}</section>` : ''}
      <section class="ft-s"><h3>Ideia e roteiro</h3><textarea data-campo="roteiro" rows="4" placeholder="Qual é a ideia? Como é o vídeo, cena a cena? Quando o planejamento é enviado para aprovação, o cliente lê este texto: escreva sem comentário interno.">${esc(t.roteiro || '')}</textarea><div class="ft-plano" data-plano>${planoLinha(t)}</div></section>
      <section class="ft-s"><div class="ft-h"><h3>Legenda</h3><span class="ft-h-d"><small class="ft-cont" data-cont>${contar(t.legenda)}</small><button type="button" class="btn ghost sm" data-t="copiar">${ic('link')}Copiar</button></span></div><textarea data-campo="legenda" rows="4" placeholder="Texto que o cliente vê junto com a arte na hora de aprovar.">${esc(t.legenda || '')}</textarea></section>`; // Anexos e histórico ficam em "Mais detalhes" (extra)
  };

  // Comentários em destaque; os fixados ficam no alto (é para onde vão os combinados que não podem se perder).
  // O que mudou na tarefa (etapa, responsável, data...) fica recolhido, para não poluir.
  const historico = (t) => {
    // Histórico: o que a equipe mudou (etapa, responsável, data...) junto com o que o cliente fez no link dele
    // (aprovou, pediu alteração e o que pediu, com dia e hora). Os mais recentes primeiro.
    const ativ = (t.atividade || []).map((a) => ({ d: a.d, a: a.a, t: a.t, tipo: 'equipe' }));
    if (t.criadoEm && !ativ.some((a) => a.t === 'criou esta tarefa')) ativ.push({ d: t.criadoEm, a: '', t: 'Tarefa criada', tipo: 'equipe' });
    for (const h of t.historico || []) {
      const plano = String(h.acao || '').startsWith('plano_');
      const aprovou = h.acao === 'aprovar' || h.acao === 'plano_aprovar';
      const ajustou = h.acao === 'ajustar' || h.acao === 'plano_ajustar';
      if (!aprovou && !ajustou) continue;
      ativ.push({ d: h.quando, a: 'Cliente', tipo: aprovou ? 'ok' : 'ajuste', detalhe: h.comentario || '',
        t: aprovou ? (plano ? 'aprovou a ideia do planejamento' : 'aprovou o conteúdo') : (plano ? 'pediu alteração na ideia do planejamento' : 'pediu alteração') });
    }
    ativ.sort((x, y) => String(y.d).localeCompare(String(x.d)));
    const ev = (a) => `<li class="ft-ev ${a.tipo}">${a.a ? `<b>${esc(a.tipo === 'equipe' ? primeiroNome(a.a) : a.a)}</b> ` : ''}${esc(a.t)} <small>${esc(quando(a.d))}</small>${a.detalhe ? `<p class="ft-ev-d">${links(a.detalhe)}</p>` : ''}</li>`;
    return ativ.length ? `<section class="ft-hist"><h3>Histórico <span class="ft-n">${ativ.length}</span></h3><ul class="ft-conv">${ativ.map(ev).join('')}</ul></section>` : '';
  };

  const conversa = (t) => {
    const coms = [...(t.comentarios || [])].sort((x, y) => String(x.d).localeCompare(String(y.d)));
    const fixados = coms.filter((c) => c.fixado);
    const resto = coms.filter((c) => !c.fixado);
    const com = (c) => `<li class="ft-m${c.fixado ? ' fixado' : ''}"><i class="ft-av g">${esc(inicial(c.a))}</i><div class="ft-balao"><div class="ft-m-h"><b>${esc(primeiroNome(c.a))}</b><small>${c.fixado ? 'Fixado · ' : ''}${esc(quando(c.d))}</small>${c.id ? `<span class="ft-m-b"><button type="button" class="ft-m-p${c.fixado ? ' on' : ''}" data-t="fixar" data-id="${esc(c.id)}" aria-label="${c.fixado ? 'Desafixar comentário' : 'Fixar comentário no alto'}" title="${c.fixado ? 'Desafixar' : 'Fixar no alto'}">${ic('bookmark')}</button><button type="button" class="ft-m-x" data-t="rm-com" data-id="${esc(c.id)}" aria-label="Excluir comentário" title="Excluir comentário">${ic('x')}</button></span>` : ''}</div><p>${links(c.t)}</p></div></li>`;
    return `<h3>Comentários${coms.length ? ` <span class="ft-n">${coms.length}</span>` : ''}</h3>
      ${fixados.length ? `<ul class="ft-conv ft-fix">${fixados.map(com).join('')}</ul>` : ''}
      <ul class="ft-conv">${resto.map(com).join('') || (fixados.length ? '' : '<li class="ft-vazio">Nenhum comentário ainda. Use este espaço para combinados, legendas alternativas e avisos da equipe. Para não perder um aviso, clique no marcador do comentário para fixá-lo no alto.</li>')}</ul>
      `;
  };

  const rodapeConversa = () => `<form class="ft-novo" data-novo><i class="ft-av g">${esc(inicial(quem()))}</i><textarea rows="1" data-comentar placeholder="Escreva um comentário (Enter envia)" aria-label="Comentário"></textarea><button type="submit" class="btn pri sm" aria-label="Enviar comentário">${ic('send')}</button></form>`;

  const montar = () => {
    const t = atual();
    return `${topo(t)}<div class="ft-ed-w" data-ed>${editor(t)}</div>${jornada(t)}
      <div class="ft-cols">
        <div class="ft-esq" data-esq>${esquerda(t)}</div>
        <aside class="ft-dir">
          <div class="ft-dir-c">
            <div data-detalhes>${detalhes(t)}</div>
            ${arte(t)}
            ${extra(t)}
            <section class="ft-conv-w" data-conversa>${id ? conversa(t) : ''}</section>
          </div>
          ${id ? rodapeConversa() : '<div class="ft-novo cria"><button type="button" class="btn sec" data-t="fechar">Cancelar</button><button type="button" class="btn pri" data-t="criar">Criar tarefa</button></div>'}
        </aside>
      </div>`;
  };

  // ---------- salvar ----------
  const indicar = (m, ok = true) => {
    const el = g?.el.querySelector('[data-salvo]');
    if (!el) return;
    el.textContent = m;
    el.className = `ft-salvo${ok ? '' : ' erro'}`;
    if (ok && m === 'Salvo') setTimeout(() => { if (el.textContent === 'Salvo') el.textContent = ''; }, 1800);
  };
  const registrar = (t, texto) => ({ ...t, atividade: [...(t.atividade || []), { d: new Date().toISOString(), a: quem(), t: texto }].slice(-200) });

  // Aplica uma mudança. Em tarefa já criada salva na hora; na nova só guarda no rascunho.
  const mudar = (patch, atividade = '') => {
    if (!id) { rascunho = { ...rascunho, ...patch }; return Promise.resolve(); }
    fila = fila.then(async () => {
      const antes = store.obter('conteudo', id);
      if (!antes) return;
      let novo = { ...antes, ...patch };
      if (atividade) novo = registrar(novo, atividade);
      indicar('Salvando…');
      try { await store.salvar('conteudo', novo); indicar('Salvo'); } catch (e) { indicar('Não salvou', false); toast(e.message || 'Não consegui salvar agora.', true); }
    });
    return fila;
  };
  const descarregar = () => { for (const [, fn] of pendentes) fn(); pendentes.clear(); };

  const q = (s) => g.el.querySelector(s);
  const pintarTopo = () => {
    const t = atual();
    q('.ft-eyebrow').outerHTML = eyebrow(t);
    q('.ft-chk-w').outerHTML = marca(t);
    g.el.classList.toggle('feita', !!t.concluida);
    q('[data-ed]').innerHTML = editor(t);
    q('.ft-jor').outerHTML = jornada(t);
  };
  const pintarLado = () => { q('[data-previa]')?.replaceChildren?.(); q('[data-detalhes]').innerHTML = detalhes(atual()); pintarTopo(); };
  const pintarConversa = () => { const el = q('[data-conversa]'); if (el) el.innerHTML = id ? conversa(atual()) : ''; const h = q('[data-hist]'); if (h) h.innerHTML = historico(atual()); };
  const pintarArquivos = () => { q('[data-arquivos]').innerHTML = arquivos(atual()); q('[data-previa]')?.replaceChildren?.(); verificarAcesso(); };

  // Arquivo privado no Drive = o cliente e a prévia não conseguem abrir (era a causa de "não visualiza"). Aqui o painel avisa
  // e oferece liberar com um toque. Só vale para arquivos que ficaram fora da pasta Aprovação, que já é aberta por link.
  const acessoCache = new Map();
  let privados = [];
  const driveAcessivel = async (arq) => {
    if (acessoCache.has(arq)) return acessoCache.get(arq);
    let ok = true;
    try {
      const r = await fetch(`https://www.googleapis.com/drive/v3/files/${encodeURIComponent(arq)}?fields=id&supportsAllDrives=true&key=${encodeURIComponent(config.driveKey)}`);
      ok = r.status !== 404; // sem login, o Drive responde 404 para arquivo que não está aberto por link
    } catch { ok = true; }
    acessoCache.set(arq, ok);
    return ok;
  };
  async function verificarAcesso() {
    const t = atual();
    const ids = [...new Set([t.capa, ...(t.midias || []).map((m) => m.id)].filter(Boolean))];
    const ruins = [];
    for (const arq of ids) if (!(await driveAcessivel(arq))) ruins.push(arq);
    const caixa = q('[data-acesso]');
    if (!caixa) return;
    privados = ruins;
    caixa.innerHTML = ruins.length
      ? `<div class="ft-acesso"><p><b>${ruins.length > 1 ? `${ruins.length} arquivos estão privados` : 'Um arquivo está privado'} no Drive.</b> O cliente e a prévia do painel não conseguem abrir. Para resolver, sem login aqui: guarde o arquivo na pasta <b>Editados</b> do cliente (ela abre por link) ou, no Drive, toque nos três pontinhos do arquivo, em <b>Compartilhar</b>, e deixe o acesso geral como <b>Qualquer pessoa com o link</b>. Depois toque em Conferir de novo.</p><div class="ft-acesso-b"><a class="btn sec sm" href="${esc(urlAbrir(ruins[0]))}" target="_blank" rel="noopener noreferrer">${ic('link')}Abrir no Drive</a><button type="button" class="btn pri sm" data-t="reverificar">Conferir de novo</button></div></div>`
      : '';
  }
  // Carrossel: mudar a ordem dos slides (só entre imagens; o vídeo fica à parte).
  const t_carrossel = () => atual().formato === 'carrossel';
  const moverSlide = async (i, d) => {
    const ms = [...(atual().midias || [])];
    const posicoes = ms.map((m, k) => (m.tipo !== 'video' ? k : -1)).filter((k) => k >= 0);
    const pos = posicoes.indexOf(i);
    const alvo = posicoes[pos + d];
    if (pos < 0 || alvo === undefined) return;
    [ms[i], ms[alvo]] = [ms[alvo], ms[i]];
    await mudar({ midias: ms }, 'mudou a ordem dos slides');
    pintarArquivos();
  };

  // Carrossel em tela cheia: vê slide por slide (setas do teclado ou da tela) e toca o vídeo, se houver.
  const abrirSequencia = (inicio = 0) => {
    const t = atual();
    const ms = t.midias || [];
    const video = ms.find((m) => m.tipo === 'video');
    const imagens = ms.filter((m) => m.tipo !== 'video');
    const carrossel = t.formato === 'carrossel';
    // Carrossel: vídeo (se houver) e slides. Reels, story e estático: vídeo, capa e arte.
    const itens = carrossel
      ? [...(video ? [{ ...video, rot: 'Vídeo' }] : []), ...imagens.map((m, n) => ({ ...m, rot: `Slide ${n + 1} de ${imagens.length}`, curto: `Slide ${n + 1}` }))]
      : [...(video ? [{ ...video, rot: 'Vídeo', curto: 'Vídeo' }] : []), ...(t.capa ? [{ tipo: 'imagem', id: t.capa, capa: true, rot: 'Capa', curto: 'Capa' }] : []), ...imagens.map((m, n) => ({ ...m, rot: imagens.length > 1 ? `Arte ${n + 1} de ${imagens.length}` : 'Arte', curto: imagens.length > 1 ? `Arte ${n + 1}` : 'Arte' }))];
    if (!itens.length) return;
    const pedido = typeof inicio === 'string' ? itens.findIndex((x) => (inicio === 'video' ? x.tipo === 'video' : x.capa)) : inicio;
    let k = Math.min(Math.max(pedido, 0), itens.length - 1);
    let m2;
    const teclas = (e) => { if (e.key === 'ArrowRight') { e.preventDefault(); ir(1); } else if (e.key === 'ArrowLeft') { e.preventDefault(); ir(-1); } };
    const ir = (d) => { const n = k + d; if (n < 0 || n >= itens.length) return; k = n; desenhar(); };
    const desenhar = () => {
      const palco = m2.corpo.querySelector('[data-palco]');
      const it = itens[k];
      const ehVideo = it.tipo === 'video';
      if (ehVideo) {
        palco.innerHTML = `<video controls playsinline autoplay preload="metadata" src="${esc(String(config.midiaProxy || '').replace(/\/$/, ''))}/?id=${encodeURIComponent(it.id)}"></video>`;
        palco.querySelector('video').addEventListener('error', () => { palco.innerHTML = `<iframe src="${esc(urlPlayer(it.id))}" allow="autoplay; fullscreen" allowfullscreen></iframe>`; });
      } else {
        palco.innerHTML = `<img src="${esc(urlImagem(it.id, 1080))}" alt="${esc(it.rot)}">`;
      }
      m2.corpo.querySelector('[data-leg]').textContent = it.rot;
      m2.corpo.querySelector('[data-prev]').disabled = k === 0;
      m2.corpo.querySelector('[data-next]').disabled = k === itens.length - 1;
      m2.corpo.querySelectorAll('[data-ponto]').forEach((p) => p.classList.toggle('on', Number(p.dataset.ponto) === k));
    };
    m2 = abrirModal({
      titulo: t.titulo || 'Carrossel',
      subtitulo: 'Use as setas do teclado ou as setas da tela.',
      largo: true,
      corpo: `<div class="seq-v"><div class="seq-palco" data-palco></div>
        <div class="seq-barra"><button type="button" class="ft-ib" data-prev aria-label="Slide anterior">←</button><b data-leg></b><button type="button" class="ft-ib" data-next aria-label="Próximo slide">→</button></div>
        <div class="seq-pontos">${itens.map((it, n) => `<button type="button" class="seq-ponto" data-ponto="${n}" aria-label="${esc(it.curto || it.rot)}" title="${esc(it.curto || it.rot)}"><img src="${esc(urlImagem(it.id, 160))}" alt="" loading="lazy">${it.tipo === 'video' ? `<span class="seq-pv">${ic('play')}</span>` : ''}${carrossel ? '' : `<span class="seq-rot">${esc(it.curto || '')}</span>`}</button>`).join('')}</div></div>`,
      aoAbrir: () => document.addEventListener('keydown', teclas),
      aoFechar: () => document.removeEventListener('keydown', teclas),
    });
    m2.corpo.querySelector('[data-prev]').addEventListener('click', () => ir(-1));
    m2.corpo.querySelector('[data-next]').addEventListener('click', () => ir(1));
    m2.corpo.querySelectorAll('[data-ponto]').forEach((p) => p.addEventListener('click', () => { k = Number(p.dataset.ponto); desenhar(); }));
    desenhar();
  };

  // Baixar pelo próprio painel. O endereço direto do Drive abre numa janela interna do app do celular e fica só "carregando",
  // sem baixar. Aqui o painel busca o arquivo, mostra o andamento e, no celular, abre a folha de compartilhar do iPhone/Android
  // ("Salvar vídeo", "Salvar imagem", direto na galeria). No computador, baixa na hora.
  let salvarPronto = null;
  const msgBaixar = (html) => { const el = q('[data-baixar-st]'); if (el) el.innerHTML = html; };
  const nomeBaixado = (t, tipo, capa) => {
    const slug = String(t.titulo || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'arquivo';
    const ext = /quicktime/.test(tipo) ? 'mov' : (tipo.split('/')[1] || 'bin').replace('jpeg', 'jpg').replace(/[^a-z0-9]/g, '') || 'bin';
    return `${/^\d{4}-\d{2}-\d{2}$/.test(t.publicar || '') ? t.publicar + '_' : ''}${slug}${capa ? '_capa' : ''}.${ext}`;
  };
  const baixarArquivo = async (arq, rot) => {
    salvarPronto = null;
    const capa = arq === atual().capa;
    try {
      msgBaixar(`Baixando ${rot}… 0%`);
      // O Drive direto não deixa o painel ler o arquivo (bloqueio do navegador). Imagem: cópia original pelo endereço de imagens do Google;
      // vídeo: pelo nosso Worker, o mesmo que toca o vídeo na aprovação.
      const ehVideo = (atual().midias || []).some((m) => m.id === arq && m.tipo === 'video');
      let r = await fetch(ehVideo ? `${String(config.midiaProxy || '').replace(/\/$/, '')}/?id=${encodeURIComponent(arq)}` : `https://lh3.googleusercontent.com/d/${encodeURIComponent(arq)}=s0`).catch(() => null);
      // O Google às vezes recusa por excesso de pedidos (429): espera um pouco e tenta o outro endereço de imagens.
      if (!ehVideo && (!r || !r.ok)) { await new Promise((ok) => setTimeout(ok, 1500)); r = await fetch(`https://drive.google.com/thumbnail?id=${encodeURIComponent(arq)}&sz=w4000`).catch(() => null); }
      if (!r) throw new Error('Sem conexão.');
      if (!r.ok || /text\/html/.test(r.headers.get('content-type') || '')) throw new Error('O Drive não entregou o arquivo.');
      const total = Number(r.headers.get('content-length')) || 0;
      const tipo = r.headers.get('content-type') || 'application/octet-stream';
      const partes = []; let lido = 0;
      const leitor = r.body.getReader();
      for (;;) {
        const { done, value } = await leitor.read();
        if (done) break;
        partes.push(value); lido += value.length;
        msgBaixar(`Baixando ${rot}… ${total ? Math.round(lido / total * 100) + '%' : Math.round(lido / 1048576) + ' MB'}`);
      }
      const arquivo = new File(partes, nomeBaixado(atual(), tipo, capa), { type: tipo });
      if (navigator.canShare?.({ files: [arquivo] })) {
        salvarPronto = arquivo;
        msgBaixar(`<div class="ft-envio-ped"><p><b>${rot.charAt(0).toUpperCase() + rot.slice(1)} está pront${rot.startsWith('a ') ? 'a' : 'o'}.</b> Toque para salvar no celular.</p><button type="button" class="btn pri sm" data-t="salvar-celular">${ic('download')}Salvar no celular</button></div>`);
      } else {
        const a = document.createElement('a'); a.href = URL.createObjectURL(arquivo); a.download = arquivo.name; document.body.appendChild(a); a.click(); a.remove();
        setTimeout(() => URL.revokeObjectURL(a.href), 60000);
        msgBaixar(''); toast('Download iniciado');
      }
    } catch (e) {
      msgBaixar(`<div class="ft-envio-ped"><p>Não consegui baixar aqui.</p><a class="btn sec sm" href="${esc(urlBaixar(arq))}" target="_blank" rel="noopener noreferrer">Tentar pelo Drive</a></div>`);
    }
  };
  const salvarNoCelular = async () => {
    if (!salvarPronto) return;
    try { await navigator.share({ files: [salvarPronto] }); msgBaixar(''); salvarPronto = null; }
    catch (e) { if (e?.name !== 'AbortError') toast('Não consegui abrir o salvar do celular. Toque de novo.', true); }
  };

  // Sem login do Google: o painel só confere de novo (depois de a pessoa abrir o arquivo no Drive).
  const reverificar = () => { acessoCache.clear(); verificarAcesso(); toast('Conferindo os arquivos…'); };
  const recarregarEsquerda = async () => { descarregar(); await fila; q('[data-esq]').innerHTML = esquerda(atual()); q('[data-esq]').querySelectorAll('textarea').forEach(crescer); };

  const trocarEtapa = async (para) => {
    const t = atual();
    if (!para || para === t.etapa) return;
    const patch = { etapa: para };
    if (para === 'publicado' && !t.concluida) { patch.concluida = true; patch.concluidaEm = new Date().toISOString(); }
    // Concluída e Publicado andam juntas: saindo de Publicado, a tarefa volta para em aberto.
    if (t.etapa === 'publicado' && para !== 'publicado' && t.concluida) { patch.concluida = false; patch.concluidaEm = ''; }
    await mudar(patch, `mudou a etapa para ${nomeEtapa(para)}`);
    pintarTopo(); pintarConversa();
    // O quadro "O cliente pediu ajuste" some quando o cliente reaprova ou a peça é aprovada/publicada (o pedido fica no Histórico).
    const t2 = atual();
    const precisa = !!mostraAjuste(t2);
    if (precisa !== !!q('[data-campo="ajuste"]')) await recarregarEsquerda();
  };

  const salvarCampo = (el) => {
    const nome = el.dataset.campo;
    let v = el.value;
    if (nome === 'titulo') v = v.trim();
    if (nome === 'link') { v = v.trim(); if (v && !urlSegura(v)) { indicar('O link precisa começar com http:// ou https://', false); return; } v = urlSegura(v); }
    if (nome === 'capa') { v = v.trim(); if (v && !idDrive(v)) { indicar('Capa: ' + avisoLinkDrive(v), false); return; } v = idDrive(v); }
    if (nome === 'igLink' || nome === 'videoDrive') { v = v.trim(); if (v && !urlSegura(v)) { indicar('O link precisa começar com http:// ou https://', false); return; } v = urlSegura(v); }
    if (nome === 'titulo' && id && !v) { indicar('Dê um título à tarefa', false); return; }
    return mudar({ [nome]: v }).then(() => { if (nome === 'capa' || nome === 'legenda') q('[data-previa]')?.replaceChildren?.(); });
  };

  const criar = async () => {
    const t = rascunho;
    const titulo = (q('.ft-titulo').value || '').trim();
    if (!t.clienteId) { toast('Escolha o cliente da tarefa (campo Cliente, à direita).', true); q('[data-campo="clienteId"]')?.focus(); return; }
    if (!titulo) { toast('Dê um título à tarefa.', true); q('.ft-titulo').focus(); return; }
    const campo = (n) => q(`[data-campo="${n}"]`)?.value ?? '';
    const link = campo('link').trim();
    const capa = campo('capa').trim();
    if (link && !urlSegura(link)) { toast('O link precisa começar com http:// ou https://', true); return; }
    if (capa && !idDrive(capa)) { toast('Capa: ' + avisoLinkDrive(capa), true); return; }
    const novo = {
      ...t, titulo, link: urlSegura(link), capa: idDrive(capa),
      roteiro: campo('roteiro'), legenda: campo('legenda'),
      criadoEm: new Date().toISOString(), concluida: false,
    };
    try {
      const salvo = await store.salvar('conteudo', registrar(novo, 'criou esta tarefa'));
      id = salvo.id; rascunho = null;
      toast('Tarefa criada');
      g.el.innerHTML = montar();
      iniciar();
    } catch (e) { toast(e.message || 'Não consegui criar a tarefa agora.', true); }
  };

  // Envio do computador para o Drive (Aprovação / cliente / mês). O login do Google precisa de um clique; depois dele, outro clique abre a escolha do arquivo.
  // Anexos da equipe: envio, abrir/baixar e remover.
  const statusAnexo = (txt) => { const s = q('[data-anexo-st]'); if (s) s.textContent = txt; };
  const pintarAnexos = () => { const el = q('[data-anexos]'); if (el) el.outerHTML = anexosSecao(atual()); const r = q('[data-extra-res]'); if (r) r.textContent = resumoExtra(atual()); };
  const enviarAnexos = async (lista) => {
    const sb = store.supabase();
    if (!sb) { toast('Anexar funciona só no painel publicado (conectado ao Supabase).', true); return; }
    if (!id) { toast('Crie a tarefa primeiro para poder anexar arquivos.', true); return; }
    let n = 0;
    for (const f of lista) {
      if (f.size > LIMITE_ANEXO) { toast(`“${f.name}” passa de 50 MB. Para arquivo grande, coloque na pasta do cliente no Drive.`, true); continue; }
      const t0 = atual();
      const aid = Math.random().toString(36).slice(2, 10);
      const seguro = f.name.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^\w.\-]+/g, '_');
      const caminho = `${t0.clienteId || 'sem-cliente'}/${id}/${aid}-${seguro}`;
      statusAnexo(`Enviando ${f.name}…`);
      const { error } = await sb.storage.from('anexos').upload(caminho, f, { contentType: f.type || 'application/octet-stream', upsert: false });
      if (error) { statusAnexo(''); toast(/bucket|not found/i.test(error.message || '') ? 'Falta ativar os anexos no Supabase: rode o arquivo supabase/anexos.sql no SQL Editor.' : `Não consegui enviar “${f.name}”: ${error.message || 'tente de novo'}`, true); continue; }
      await mudar({ anexos: [...(atual().anexos || []), { id: aid, nome: f.name, tipo: f.type || '', tam: f.size, caminho, em: new Date().toISOString(), por: quem() }] }, `anexou o arquivo ${f.name}`);
      n += 1;
      pintarAnexos(); pintarConversa();
    }
    statusAnexo('');
    if (n) toast(n > 1 ? `${n} arquivos anexados` : 'Arquivo anexado');
  };
  const abrirAnexo = async (aid) => {
    const a = (atual().anexos || []).find((x) => x.id === aid);
    const sb = store.supabase();
    if (!a || !sb) return;
    const w = window.open('about:blank', '_blank');
    const { data, error } = await sb.storage.from('anexos').createSignedUrl(a.caminho, 3600);
    if (error || !data?.signedUrl) { w?.close(); toast('Não consegui abrir o arquivo agora.', true); return; }
    if (w) w.location.href = data.signedUrl; else window.location.href = data.signedUrl;
  };
  const removerAnexo = async (aid) => {
    const a = (atual().anexos || []).find((x) => x.id === aid);
    const sb = store.supabase();
    if (!a || !sb) return;
    if (!(await confirmar(`Remover o anexo “${a.nome}”? O arquivo é apagado.`, 'Remover', true))) return;
    const { error } = await sb.storage.from('anexos').remove([a.caminho]);
    if (error) { toast('Não consegui apagar o arquivo agora.', true); return; }
    await mudar({ anexos: (atual().anexos || []).filter((x) => x.id !== aid) }, `removeu o anexo ${a.nome}`);
    pintarAnexos(); pintarConversa();
    toast('Anexo removido');
  };

  // Escolher da pasta do Drive: vídeo, capa ou arte (slides). O arquivo só precisa estar salvo na pasta do cliente.
  const escolherArquivo = async (slot) => {
    const t = atual();
    const cli = store.obter('cliente', t.clienteId);
    if (!cli) { toast('Escolha o cliente da tarefa (à direita) antes de escolher arquivos.', true); return; }
    const mes = (/^\d{4}-\d{2}/.test(t.publicar || '') ? t.publicar : new Date().toISOString()).slice(0, 7);
    const palavras = new Set(norm(t.titulo).split(/[^a-z0-9]+/).filter((w) => w.length > 3));
    const sugerir = (f) => (t.publicar && f.name.startsWith(t.publicar) ? 2 : 0) + ([...palavras].filter((w) => norm(f.name).includes(w)).length >= 2 ? 1 : 0);
    const titulo = slot === 'video' ? 'Escolher o vídeo' : slot === 'capa' ? 'Escolher a capa' : t.formato === 'carrossel' ? 'Escolher os slides' : 'Escolher a arte';
    const lista = await escolherDaPasta({ cliente: cli.nome, mes, titulo, tipo: slot === 'video' ? 'video' : 'imagem', multi: slot === 'arte' && t.formato === 'carrossel', sugerir });
    if (!lista?.length) return;
    const ms = atual().midias || [];
    if (slot === 'video') await mudar({ midias: [{ tipo: 'video', id: lista[0].id }, ...ms.filter((m) => m.tipo !== 'video')] }, 'escolheu o vídeo da pasta do Drive');
    else if (slot === 'capa') await mudar({ capa: lista[0].id }, 'escolheu a capa da pasta do Drive');
    else if (t.formato === 'carrossel') await mudar({ midias: [...ms, ...lista.map((f) => ({ tipo: 'imagem', id: f.id }))] }, `escolheu ${lista.length} ${lista.length === 1 ? 'slide' : 'slides'} da pasta do Drive`);
    else await mudar({ midias: [...ms.filter((m) => m.tipo === 'video'), { tipo: 'imagem', id: lista[0].id }] }, 'escolheu a arte da pasta do Drive');
    pintarArquivos();
  };

  // Cola um ou vários links do Drive, de arquivos ou de PASTA. O painel descobre sozinho o que é cada arquivo:
  // vídeo vai para Vídeo; imagem com "capa" no nome (ou a primeira, em reels e story) vira Capa; o resto vira Arte/slides,
  // na ordem do nome (01, 02, 03...). Num carrossel basta colar o link da pasta com os slides.
  const API_DRIVE = 'https://www.googleapis.com/drive/v3/files';
  const chaveDrive = () => encodeURIComponent(config.driveKey);
  const idPastaDrive = (txt) => { try { const u = new URL(String(txt).trim()); return /(^|\.)google\.com$/.test(u.hostname) ? (u.pathname.match(/\/folders\/([\w-]{20,})/) || [])[1] || '' : ''; } catch { return ''; } };
  const tipoPorMime = (mt) => (String(mt || '').startsWith('video/') ? 'video' : String(mt || '').startsWith('image/') ? 'imagem' : '');
  const infoDoArquivo = async (arq) => {
    try {
      const r = await fetch(`${API_DRIVE}/${encodeURIComponent(arq)}?fields=name,mimeType&supportsAllDrives=true&key=${chaveDrive()}`);
      if (r.ok) { const j = await r.json(); return { id: arq, nome: j.name || '', tipo: tipoPorMime(j.mimeType) }; }
    } catch { /* sem internet ou arquivo privado: cai no palpite abaixo */ }
    return { id: arq, nome: '', tipo: '' };
  };
  const arquivosDaPasta = async (pasta) => {
    const q1 = encodeURIComponent(`'${pasta}' in parents and trashed=false`);
    const r = await fetch(`${API_DRIVE}?q=${q1}&fields=files(id,name,mimeType)&pageSize=100&supportsAllDrives=true&includeItemsFromAllDrives=true&key=${chaveDrive()}`);
    if (!r.ok) throw new Error('Não consegui ler essa pasta. Confira se ela está aberta por link (Compartilhar > Qualquer pessoa com o link).');
    const lista = ((await r.json()).files || []).map((f) => ({ id: f.id, nome: f.name || '', tipo: tipoPorMime(f.mimeType) })).filter((f) => f.tipo);
    if (!lista.length) throw new Error('Não achei vídeo nem imagem nessa pasta.');
    return lista;
  };
  const ordemNome = (a, b) => a.nome.localeCompare(b.nome, 'pt-BR', { numeric: true });
  const adicionarLinks = async () => {
    const campo = q('[data-colar]');
    const partes = (campo?.value || '').split(/[\s,;]+/).map((x) => x.trim()).filter(Boolean);
    if (!partes.length) { campo?.focus(); return; }
    const botaoAdd = q('[data-t="add-links"]'); if (botaoAdd) botaoAdd.disabled = true;
    const religar = () => { const b = q('[data-t="add-links"]'); if (b) b.disabled = false; };
    try {
      const itens = [];
      for (const p of partes) {
        const pasta = idPastaDrive(p);
        if (pasta) { itens.push(...(await arquivosDaPasta(pasta)).sort(ordemNome)); continue; }
        const fid = idDrive(p);
        if (!fid) { toast(avisoLinkDrive(p), true); religar(); return; }
        itens.push(await infoDoArquivo(fid));
      }
      const vistos = new Set(); const unicos = itens.filter((x) => !vistos.has(x.id) && vistos.add(x.id));
      const t = atual();
      const vertical = t.formato === 'reels' || t.formato === 'story';
      let capa = t.capa || '';
      let midias = [...(t.midias || [])];
      for (const it of unicos) {
        let tipo = it.tipo;
        if (!tipo) tipo = vertical ? (midias.some((m) => m.tipo === 'video') ? 'imagem' : 'video') : 'imagem'; // arquivo privado: palpite pela ordem
        const ehCapa = tipo === 'imagem' && /capa/i.test(it.nome);
        if (tipo === 'video') midias = [{ tipo: 'video', id: it.id }, ...midias.filter((m) => m.tipo !== 'video')];
        else if (ehCapa || (vertical && !capa && !unicos.some((x) => x !== it && x.tipo === 'imagem' && /capa/i.test(x.nome)))) capa = it.id;
        else midias = [...midias, { tipo: 'imagem', id: it.id }];
      }
      await mudar({ capa, midias });
      pintarArquivos();
      toast(unicos.length > 1 ? `${unicos.length} arquivos anexados` : 'Arquivo anexado');
    } catch (e) { religar(); toast(e.message || 'Não consegui anexar.', true); }
  };

  const enviarComentario = async () => {
    const campo = q('[data-comentar]');
    const texto = campo.value.trim();
    if (!texto) return;
    campo.value = '';
    crescer(campo);
    const novo = { id: `c-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`, a: quem(), d: new Date().toISOString(), t: texto };
    await mudar({ comentarios: [...(atual().comentarios || []), novo] });
    pintarConversa();
    const w = q('.ft-dir-c'); if (w) w.scrollTop = w.scrollHeight;
  };

  const salvarDepois = (el) => {
    const chave = el.dataset.campo;
    if (!chave) return;
    pendentes.set(chave, () => salvarCampo(el));
    clearTimeout(timers[chave]);
    timers[chave] = setTimeout(() => { if (pendentes.has(chave)) { pendentes.get(chave)(); pendentes.delete(chave); } }, 700);
    if (id) indicar('Digitando…');
  };

  const iniciar = () => {
    g.el.classList.toggle('feita', !!atual().concluida);
    g.el.querySelectorAll('textarea').forEach(crescer);
    const w = q('.ft-dir-c'); if (w) w.scrollTop = w.scrollHeight;
  };

  // Link para o cliente aprovar só esta tarefa, com mensagem pronta para colar no WhatsApp.
  const enviarAoCliente = async () => {
    let t = atual();
    if (!id) return;
    descarregar();
    await fila;
    if (t.etapa === 'publicado') { toast('Esta tarefa já foi publicada: o link dela não funcionaria mais.', true); return; }
    const emAprovacao = ['aprovacao', 'ajustes', 'aprovado'].includes(t.etapa);
    const ideia = !emAprovacao && ['aprovacao', 'ajustes', 'aprovado'].includes(t.planejamento || '');
    if (!emAprovacao && !ideia) {
      if (!(await confirmar(`Esta tarefa está em “${nomeEtapa(t.etapa)}”. Para o cliente poder aprovar, ela vai para “Aguardando aprovação”. Continuar?`, 'Continuar'))) return;
      await trocarEtapa('aprovacao');
      t = atual();
    }
    let verTudo = true;
    let token;
    try { token = await store.linkTarefa(t.clienteId, id, { verTudo }); } catch (e) { toast(e.message || 'Não consegui gerar o link agora.', true); return; }
    const montarUrl = (tk) => `${location.origin}${location.pathname.replace(/[^/]*$/, '')}a#${tk}`;
    let url = montarUrl(token);
    const eIdeia = !emAprovacao && ideia;
    const oQue = eIdeia ? 'a ideia' : ({ reels: 'o reels', carrossel: 'o carrossel', story: 'o story', feed: 'o post' }[t.formato] || 'o post');
    const mensagem = () => `Oi! Tudo bem? Separei ${oQue} “${t.titulo || 'novo conteúdo'}” para você aprovar.

É só abrir o link, ${eIdeia ? 'ler a ideia e o roteiro' : 'conferir a arte e a legenda'} e tocar em Aprovar ou Pedir alteração:
${url}

Qualquer dúvida, é só chamar!`;
    const m = abrirModal({
      titulo: 'Enviar ao cliente para aprovar',
      subtitulo: `${store.obter('cliente', t.clienteId)?.nome || ''}: ${t.titulo || ''}`,
      corpo: `<div class="field"><label for="ln-url">Link só desta tarefa</label><input id="ln-url" readonly value="${esc(url)}"></div>
        <label class="ln-check"><input type="checkbox" data-vertudo checked><span>Deixar o cliente ver também o feed e as outras tarefas dele<small>Ele abre esta tarefa primeiro. Se fechar, vê o feed completo para conferir como fica. Desligue para mostrar só esta.</small></span></label>
        <div class="field" style="margin-top:12px"><label for="ln-msg">Mensagem pronta (WhatsApp)</label><textarea id="ln-msg" readonly rows="6"></textarea></div>
        <p class="lbl" style="margin-top:8px">O link para de funcionar sozinho quando a tarefa for publicada. “Novo link” desativa este e cria outro.</p>
        <div class="modal-f"><button type="button" class="btn ghost danger" data-novo>Novo link</button><div class="actions"><button type="button" class="btn sec" data-copiar-link>${ic('link')}Copiar link</button>${navigator.share ? `<button type="button" class="btn sec" data-compartilhar>${ic('send')}Compartilhar</button>` : ''}<button type="button" class="btn pri" data-copiar-msg>${ic('comment')}Copiar mensagem</button></div></div>`,
    });
    const msg = m.el.querySelector('#ln-msg');
    const urlEl = m.el.querySelector('#ln-url');
    msg.value = mensagem();
    const copiar = async (texto, ok) => { try { await navigator.clipboard.writeText(texto); toast(ok); } catch { toast('Não consegui copiar. Selecione o texto e use Ctrl+C.', true); } };
    urlEl.addEventListener('focus', () => urlEl.select());
    m.el.querySelector('[data-copiar-link]').onclick = () => copiar(url, 'Link copiado');
    m.el.querySelector('[data-copiar-msg]').onclick = () => copiar(msg.value, 'Mensagem copiada');
    const comp = m.el.querySelector('[data-compartilhar]');
    if (comp) comp.onclick = async () => { try { await navigator.share({ title: t.titulo || 'Aprovação', text: msg.value }); } catch { /* fechou a janela */ } };
    m.el.querySelector('[data-vertudo]').addEventListener('change', async (e) => {
      verTudo = e.target.checked;
      try { await store.linkTarefa(t.clienteId, id, { verTudo }); toast(verTudo ? 'O cliente poderá ver o feed completo' : 'O cliente verá só esta tarefa'); } catch (err) { toast(err.message || 'Não consegui mudar agora.', true); e.target.checked = !verTudo; verTudo = !verTudo; }
    });
    m.el.querySelector('[data-novo]').onclick = async () => {
      if (!(await confirmar('Gerar um novo link? O link atual deixa de funcionar e você precisa enviar o novo ao cliente.', 'Gerar novo link', true))) return;
      try { token = await store.linkTarefa(t.clienteId, id, { verTudo, renovar: true }); url = montarUrl(token); urlEl.value = url; msg.value = mensagem(); toast('Novo link gerado'); } catch (err) { toast(err.message || 'Não consegui gerar agora.', true); }
    };
  };

  const irParaVizinha = async (passo) => {
    const lista = vizinhas();
    const outra = lista[lista.findIndex((x) => x.id === id) + passo];
    if (!outra) return;
    descarregar();
    await fila;
    g.fechar();
    abrirTarefa(outra);
  };

  // ---------- eventos ----------
  const aoClicar = async (e) => {
    const b = e.target.closest('[data-t]');
    if (!b || b.disabled) return;
    const a = b.dataset.t;
    if (a === 'fechar') return g.fechar();
    if (a === 'criar') return criar();
    if (a === 'viz') return irParaVizinha(Number(b.dataset.v));
    if (a === 'enviar') return enviarAoCliente();
    if (a === 'classe') { classeAberta = !classeAberta; pintarTopo(); return; }
    if (a === 'concluir') {
      const feita = !atual().concluida;
      // Concluir quer dizer que foi publicado: a etapa vai para Publicado. Reabrir devolve para Aprovado.
      const patch = { concluida: feita, concluidaEm: feita ? new Date().toISOString() : '' };
      if (feita && atual().etapa !== 'publicado') patch.etapa = 'publicado';
      if (!feita && atual().etapa === 'publicado') patch.etapa = 'aprovado';
      await mudar(patch, feita ? 'marcou como concluída (publicada)' : 'voltou a tarefa para em aberto');
      pintarTopo(); pintarConversa();
      return;
    }
    if (a === 'etapa') return trocarEtapa(b.dataset.v);
    if (a === 'set') {
      const n = b.dataset.n; const v = b.dataset.v;
      const t = atual();
      const novo = t[n] === v && ['responsavel', 'funil', 'rede'].includes(n) ? '' : v;
      await mudar({ [n]: novo }, n === 'responsavel' ? (novo ? `atribuiu a tarefa a ${novo}` : 'tirou o responsável') : '');
      pintarLado(); if (n === 'formato') pintarArquivos(); if (n === 'responsavel') pintarConversa();
      return;
    }
    if (a === 'copiar') {
      const txt = q('[data-campo="legenda"]').value;
      if (!txt.trim()) { toast('Ainda não há legenda para copiar.', true); return; }
      try { await navigator.clipboard.writeText(txt); toast('Legenda copiada'); } catch { toast('Não consegui copiar. Selecione o texto e use Ctrl+C.', true); }
      return;
    }
    if (a === 'add-links') return adicionarLinks();
    if (a === 'slot') return escolherArquivo(b.dataset.slot);
    if (a === 'rm-capa') {
      if (!(await confirmar('Excluir a capa desta tarefa? O arquivo continua no Drive, só sai da tarefa.', 'Excluir', true))) return;
      await mudar({ capa: '' }, 'tirou a capa'); pintarArquivos(); return;
    }
    if (a === 'anexar') return q('[data-anexo-in]')?.click();
    if (a === 'abrir-anexo') return abrirAnexo(b.dataset.id);
    if (a === 'rm-anexo') return removerAnexo(b.dataset.id);
    if (a === 'reverificar') return reverificar();
    if (a === 'baixar') return baixarArquivo(b.dataset.id, b.dataset.rot || 'o arquivo');
    if (a === 'salvar-celular') return salvarNoCelular();
    if (a === 'ver-seq') { const kk = b.dataset.k || '0'; return abrirSequencia(kk === 'video' || kk === 'capa' ? kk : Number(kk)); }
    if (a === 'mover-slide') return moverSlide(Number(b.dataset.i), Number(b.dataset.d));
    if (a === 'rm-midia') {
      const i = Number(b.dataset.i);
      const alvo = (atual().midias || [])[i];
      const nome = alvo?.tipo === 'video' ? 'o vídeo' : t_carrossel() ? 'este slide' : 'esta arte';
      if (!(await confirmar(`Excluir ${nome} desta tarefa? O arquivo continua no Drive, só sai da tarefa.`, 'Excluir', true))) return;
      await mudar({ midias: (atual().midias || []).filter((_, k) => k !== i) });
      pintarArquivos();
      return;
    }
    if (a === 'plano') {
      const para = b.dataset.v;
      await mudar({ planejamento: para, ...(para === 'aprovacao' ? { ajustePlano: '' } : {}) }, para === 'aprovacao' ? 'enviou a ideia para o cliente aprovar' : para === '' ? 'cancelou o envio da ideia ao cliente' : '');
      const alvo = q('[data-plano]'); if (alvo) alvo.innerHTML = planoLinha(atual());
      pintarConversa();
      return;
    }
    if (a === 'fixar') {
      await mudar({ comentarios: (atual().comentarios || []).map((c) => (c.id === b.dataset.id ? { ...c, fixado: !c.fixado } : c)) });
      pintarConversa();
      return;
    }
    if (a === 'rm-com') {
      if (!(await confirmar('Excluir este comentário?', 'Excluir', true))) return;
      await mudar({ comentarios: (atual().comentarios || []).filter((c) => c.id !== b.dataset.id) });
      pintarConversa();
      return;
    }
    if (a === 'arquivar') {
      const t = atual();
      const arquivando = !t.arquivada;
      if (arquivando && !(await confirmar(`Arquivar a tarefa “${t.titulo}”? Ela some do quadro, do calendário e do feed, e não aparece mais para o cliente. Dá para restaurar depois em Filtros > Arquivadas.`, 'Arquivar'))) return;
      await mudar({ arquivada: arquivando, arquivadaEm: arquivando ? new Date().toISOString() : '' }, arquivando ? 'arquivou esta tarefa' : 'restaurou esta tarefa');
      g.fechar();
      toast(arquivando ? 'Tarefa arquivada' : 'Tarefa restaurada');
      return;
    }
    if (a === 'excluir') {
      const t = atual();
      if (await confirmar(`Excluir a tarefa “${t.titulo}”?`, 'Excluir', true)) { await store.remover('conteudo', id); g.fechar(); toast('Tarefa excluída'); }
    }
  };

  g = abrirGaveta({
    titulo: p ? 'Tarefa de conteúdo' : 'Nova tarefa de conteúdo',
    corpo: montar(),
    aoFechar: descarregar,
  });
  g.el.addEventListener('click', aoClicar);
  verificarAcesso();
  g.el.addEventListener('toggle', (e) => { if (e.target.matches('[data-ativ]')) ativAberta = e.target.open; }, true);
  // Arrastar arquivos para a caixa de Anexos.
  g.el.addEventListener('dragover', (e) => { const s = e.target.closest?.('[data-anexos]'); if (s && [...(e.dataTransfer?.types || [])].includes('Files')) { e.preventDefault(); s.classList.add('arrastando-arq'); } });
  g.el.addEventListener('dragleave', (e) => { const s = e.target.closest?.('[data-anexos]'); if (s && !s.contains(e.relatedTarget)) s.classList.remove('arrastando-arq'); });
  g.el.addEventListener('drop', (e) => { const s = e.target.closest?.('[data-anexos]'); if (!s) return; e.preventDefault(); s.classList.remove('arrastando-arq'); const lista = [...(e.dataTransfer?.files || [])]; if (lista.length) enviarAnexos(lista); });
  g.el.addEventListener('input', (e) => {
    const el = e.target;
    if (el.matches('textarea')) crescer(el);
    if (el.matches('[data-comentar]')) return;
    const campo = el.dataset.campo;
    if (campo === 'legenda') { const c = q('[data-cont]'); if (c) { c.textContent = contar(el.value); c.classList.toggle('estourou', el.value.length > LIMITE_LEGENDA); } }
    if (!campo || ['clienteId', 'publicar', 'planejamento', 'prazoAjuste'].includes(campo)) return;
    if (!id) { rascunho = { ...rascunho, [campo]: el.value }; if (campo === 'legenda') q('[data-previa]')?.replaceChildren?.(); return; }
    salvarDepois(el);
  });
  g.el.addEventListener('change', async (e) => {
    const el = e.target;
    if (el.matches('[data-collab]')) { await mudar({ collab: el.checked }, el.checked ? 'marcou como collab' : 'tirou a marcação de collab'); return; }
    if (el.matches('[data-anexo-in]')) {
      const lista = [...(el.files || [])];
      el.value = '';
      if (lista.length) enviarAnexos(lista);
      return;
    }
    const campo = el.dataset.campo;
    if (!campo) return;
    if (campo === 'prazoAjuste') {
      if (!el.value || !id) return;
      await mudar({ prazoAjuste: el.value }, `mudou o prazo do ajuste para ${dataBR(el.value)}`);
      const s = el.parentElement?.querySelector('small'); if (s) s.textContent = 'Data escolhida pela equipe.';
      pintarConversa();
      return;
    }
    if (['clienteId', 'publicar', 'planejamento'].includes(campo)) {
      const antes = atual()[campo] || '';
      if (campo === 'clienteId' && !el.value && id) { el.value = antes; return; }
      await mudar({ [campo]: el.value }, campo === 'publicar' ? (el.value ? `mudou a data de publicação para ${dataBR(el.value)}` : 'tirou a data de publicação') : '');
      pintarLado(); if (campo === 'publicar') pintarConversa();
      return;
    }
    descarregar();
  });
  g.el.addEventListener('submit', (e) => { e.preventDefault(); enviarComentario(); });
  g.el.addEventListener('keydown', (e) => {
    if (e.target.matches('[data-comentar]') && e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); enviarComentario(); }
    if (e.target.matches('[data-colar]') && e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); adicionarLinks(); }
    if (e.target.matches('.ft-titulo') && e.key === 'Enter') { e.preventDefault(); e.target.blur(); }
    if (e.altKey && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) { e.preventDefault(); irParaVizinha(e.key === 'ArrowLeft' ? -1 : 1); }
  });
  // Arte do Drive às vezes demora a gerar a miniatura: tenta de novo uma vez com outro endereço.
  g.el.addEventListener('error', (e) => {
    const img = e.target;
    if (img.tagName !== 'IMG' || !img.dataset.id || img.dataset.tentou) return;
    img.dataset.tentou = '1';
    setTimeout(() => { img.src = urlImagem(img.dataset.id, 640, 1); }, 600);
  }, true);
  iniciar();

  // As antigas "observações internas" viram um comentário fixado (uma vez só, ao abrir a tarefa).
  const migrarNota = () => {
    const t = atual();
    const txt = String(t.briefing || '').trim();
    if (!id || !txt) return;
    const c = { id: `nota-${Date.now().toString(36)}`, a: 'Equipe', d: t.atualizadoEm || t.criadoEm || new Date().toISOString(), t: txt, fixado: true };
    mudar({ comentarios: [...(t.comentarios || []), c], briefing: '' }).then(pintarConversa);
  };
  migrarNota();

  // Veio do botão "Pediu ajuste" (ou outro atalho): já aplica a etapa e leva o cursor para onde anotar.
  if (p && padrao.etapa && padrao.etapa !== p.etapa) {
    trocarEtapa(padrao.etapa).then(() => { if (padrao.etapa === 'ajustes') q('[data-campo="ajuste"]')?.focus(); });
  } else if (!p) q('.ft-titulo').focus();
}
