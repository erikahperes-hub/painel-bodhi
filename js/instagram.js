import { esc, dataBR, mesNome, hojeISO, iniciais } from './util.js?v=241';
import { ic } from './icons.js?v=241';
import { urlImagem, urlPlayer } from './drive.js?v=241';
import { config } from './config.js?v=241';

// Visual de Instagram usado na prévia do painel e na página de aprovação do cliente.
// Recebe os dados prontos, então funciona com ou sem login.

// Etapas que o cliente enxerga: só o que já foi enviado para aprovação.
export const ETAPAS_CLIENTE = ['aprovacao', 'ajustes', 'aprovado', 'publicado'];

// Nomes dos formatos como o cliente vê (o código interno do estático continua "feed").
const FORMATO = {
  reels: { nome: 'Reels', icone: 'play', vertical: true },
  carrossel: { nome: 'Carrossel', icone: 'layers', vertical: false },
  feed: { nome: 'Estático', icone: null, vertical: false },
  story: { nome: 'Story', icone: 'circle', vertical: true },
};
const STATUS = {
  aprovacao: ['creme', 'Aguardando sua aprovação'],
  ajustes: ['warn', 'Alteração pedida'],
  aprovado: ['ok', 'Aprovado'],
  publicado: ['mute', 'Publicado'],
};
const PLANO_ST = {
  aprovacao: ['creme', 'Aguardando sua aprovação'],
  ajustes: ['warn', 'Alteração pedida'],
  aprovado: ['ok', 'Aprovado'],
};
const FUNIL_CLIENTE = { topo: ['cor-mute', 'Topo de funil'], meio: ['cor-mute', 'Meio de funil'], fundo: ['cor-mute', 'Fundo de funil'] };
const fmId = (p) => (FORMATO[p.formato] ? p.formato : 'feed');
const DIAS = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];
const isoDia = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const ehVideo = (m) => m.tipo === 'video';
const ehStory = (p) => p.formato === 'story';
const doMes = (p, ym) => !!p.publicar && p.publicar.slice(0, 7) === ym;

const capaId = (p) => p.capa || (p.midias || []).find((m) => !ehVideo(m))?.id || (p.midias || []).find(ehVideo)?.id || '';

// Imagem do Drive com tentativas automáticas: guarda o código e a largura para refazer o pedido se falhar.
const imgDrive = (id, largura, extra = '') => `<img src="${esc(urlImagem(id, largura))}" data-id="${esc(id)}" data-w="${largura}" alt=""${extra}>`;

// O Drive às vezes recusa imagens pedidas em rajada. Se uma falhar, tenta de novo algumas vezes antes de desistir.
function retentar(e) {
  const img = e.target;
  if (img.tagName !== 'IMG' || !img.dataset.id) return;
  const n = Number(img.dataset.tent || 0);
  if (n >= 8) return;
  img.dataset.tent = n + 1;
  setTimeout(() => { img.src = urlImagem(img.dataset.id, Number(img.dataset.w), n + 1); }, 700 * (n + 1));
}

const fmt = (p) => FORMATO[p.formato] || FORMATO.feed;
const texto = (s) => esc(s).replace(/\n/g, '<br>');
const rotuloMes = (ym) => { const [a, m] = ym.split('-').map(Number); const n = mesNome(m - 1); return `${n[0].toUpperCase()}${n.slice(1)} ${a}`; };
const porDataAsc = (l) => [...l].sort((a, b) => String(a.publicar || '9').localeCompare(String(b.publicar || '9')));

export function montarFeed(raiz, { cliente, pecas, aoResponder = null, previa = false, foco = '' }) {
  const todas = pecas.map((p) => ({ ...p }));
  // Feed, stories e calendário mostram só o que já foi enviado para aprovação do conteúdo.
  // A aba Planejamento mostra as ideias que a Bôdhi enviou para aprovar antes da produção.
  const lista = todas.filter((p) => ETAPAS_CLIENTE.includes(p.etapa));
  // _rascunho: ideia ainda não enviada, que só aparece na prévia do painel (nunca na página do cliente).
  const plano = todas.filter((p) => PLANO_ST[p.planejamento] || p._rascunho);
  const stPlano = (p) => (p._rascunho ? ['mute', 'Ainda não enviado'] : PLANO_ST[p.planejamento]);
  const handle = String(cliente.instagram || '').replace(/^@/, '').trim() || String(cliente.nome || '').trim();
  const avatar = (grande = false) => `<span class="ig-av${grande ? ' lg' : ''}">${cliente.imagem ? `<img src="${esc(cliente.imagem)}" alt="">` : esc(iniciais(cliente.nome))}</span>`;
  let overlay = null;

  // Abre no mês da primeira peça que ainda espera aprovação; se não houver, no mês mais recente com peças.
  function mesInicial() {
    const pend = porDataAsc(lista.filter((p) => p.etapa === 'aprovacao' && p.publicar))[0] || porDataAsc(plano.filter((p) => p.planejamento === 'aprovacao' && p.publicar))[0];
    const ultimo = porDataAsc([...lista, ...plano].filter((p) => p.publicar)).pop();
    return (pend || ultimo)?.publicar.slice(0, 7) || hojeISO().slice(0, 7);
  }
  const planoPendente = plano.some((p) => p.planejamento === 'aprovacao');
  // O que a Bôdhi liberou para este cliente ver: Feed, Stories e Calendário (tudo ligado se nada foi escolhido).
  // Na página do cliente vem em cliente.ver; na prévia do painel, em cliente.verNoLink.
  const ver = { feed: true, stories: true, calendario: true, ...(cliente.ver || cliente.verNoLink || {}) };
  const abaLiberada = (a) => (a === 'aprovar' ? true : a === 'plano' ? plano.length > 0 && ver.plano !== false : a === 'calendario' ? ver.calendario !== false : ver[a] !== false);
  const primeiraAba = () => ['aprovar', 'plano', 'feed', 'stories', 'calendario'].find(abaLiberada) || '';
  const estado = { aba: planoPendente || lista.some((p) => p.etapa === 'aprovacao') ? 'aprovar' : (plano.length && !lista.length ? 'plano' : 'feed'), mes: mesInicial(), aberta: null, filtroPlano: '' };
  if (!abaLiberada(estado.aba)) estado.aba = primeiraAba();

  function tile(p, { pequeno = false, num = '', passivo = false } = {}) {
    // somenteCapa: publicação que já está no Instagram e só aparece como capa na grade; não abre (não há o conteúdo para abrir).
    const sem = passivo || p.somenteCapa;
    const tag = sem ? 'span' : 'button';
    const attrs = sem ? '' : ` data-ig-abrir="${esc(p.id)}" aria-label="${esc(p.titulo || 'Peça')}"`;
    const f = fmt(p);
    const capa = capaId(p);
    const st = STATUS[p.etapa] || STATUS.aprovacao;
    const fixo = p.fixado && !pequeno ? '<span class="ig-fix" title="Fixada no perfil"><svg viewBox="0 0 24 24" width="14" height="14" fill="currentColor" aria-hidden="true"><path d="M16 3l5 5-2 1-3.2 3.2.6 4.3-1.4 1.4-3.5-3.5L7 18l-1-1 3.6-4.5L6.1 9l1.4-1.4 4.3.6L15 5z"/></svg></span>' : '';
    // Destaque na grade: aguardando aprovação = contorno dourado + etiqueta "Aprovar"; aprovado = check verde.
    const destaque = !pequeno && p.etapa === 'aprovacao' ? ' aprovar' : '';
    const marca = pequeno ? '' : p.etapa === 'aprovacao' ? '<span class="ig-ap-tag">Aprovar</span>' : p.etapa === 'aprovado' ? `<span class="ig-ok" title="Aprovado">${ic('check')}</span>` : '';
    return `<${tag} class="ig-tile${pequeno ? ' mini' : ''}${ehStory(p) ? ' story' : ''}${p.somenteCapa && !passivo ? ' sem-abrir' : ''}${destaque}"${attrs}>${fixo}${marca}
      ${capa ? imgDrive(capa, 480, ' loading="lazy"') : `<span class="ig-vazio">${ic(f.icone || 'image')}</span>`}
      ${num && !pequeno ? `<span class="ig-num">${num}</span>` : ''}
      ${f.icone && !pequeno ? `<span class="ig-fmt">${ic(f.icone)}</span>` : ''}
      <i class="ig-st st-${st[0]}" title="${esc(st[1])}"></i></${tag}>`;
  }

  function cabecalho() {
    const doMesLista = lista.filter((p) => doMes(p, estado.mes));
    const aguardando = doMesLista.filter((p) => p.etapa === 'aprovacao').length;
    const ideiasPend = plano.filter((p) => doMes(p, estado.mes) && p.planejamento === 'aprovacao').length;
    return `<div class="ig-perfil">${avatar(true)}<div>
        <h2>${esc(cliente.nome)}</h2>${cliente.instagram ? `<p class="ig-h">@${esc(handle)}</p>` : ''}
        ${aguardando || ideiasPend ? `<p class="lbl">${[aguardando ? `<b>${aguardando} aguardando sua aprovação</b>` : '', ideiasPend ? `<b>${ideiasPend} ${ideiasPend === 1 ? 'ideia aguardando' : 'ideias aguardando'} sua aprovação</b>` : ''].filter(Boolean).join(' · ')}</p>` : ''}</div></div>
      ${(estado.aba === 'feed' && ver.feedContinuo) || estado.aba === 'aprovar' ? '' : `<div class="ig-mes"><button class="iconbtn" data-ig-mes="-1" aria-label="Mês anterior"><span style="display:grid;transform:scaleX(-1)">${ic('chev')}</span></button>
        <h3>${esc(rotuloMes(estado.mes))}</h3>
        <button class="iconbtn" data-ig-mes="1" aria-label="Próximo mês">${ic('chev')}</button></div>`}
      ${estado.aba === 'aprovar' ? '' : `<p class="ig-dica">${estado.aba === 'plano' ? 'Veja no calendário o dia de cada ideia e, na lista, o que já foi aprovado e o que ainda não. Toque em uma ideia para ler o roteiro e aprovar ou pedir alteração.' : 'Toque em qualquer post para ver o conteúdo completo. Carrosséis deslizam e reels tocam o vídeo. Tudo como vai ao ar.'}</p>`}`;
  }

  // Aba "Para aprovar": tudo o que espera a resposta do cliente, num lugar só (conteúdos prontos e ideias do planejamento).
  function aprovarHTML() {
    const conteudos = porDataAsc(lista.filter((p) => p.etapa === 'aprovacao'));
    const ideias = porDataAsc(plano.filter((p) => p.planejamento === 'aprovacao'));
    if (!conteudos.length && !ideias.length) return `<div class="ig-hero ok"><b>${estado.concluiu ? 'Tudo certo. Obrigado!' : 'Tudo em dia'}</b><span>${estado.concluiu ? 'Você respondeu tudo o que estava pendente.' : 'Não há nada aguardando a sua aprovação agora.'}</span></div>`;
    const quando = (p) => (p.publicar ? dataBR(p.publicar) : 'Sem data');
    const linhaC = (p) => `<button class="ig-li ig-ap-li" data-ig-abrir="${esc(p.id)}">${tile(p, { pequeno: true, passivo: true })}<span class="ig-li-t"><b>${esc(p.titulo || 'Peça')}</b><small>${esc(quando(p))} · ${esc(fmt(p).nome)}</small></span><span class="ig-ap-go">Ver e aprovar${ic('chev')}</span></button>`;
    const linhaI = (p) => `<button class="ig-li ig-ap-li" data-ig-pl-abrir="${esc(p.id)}">${tile(p, { pequeno: true, passivo: true })}<span class="ig-li-t"><b>${esc(p.titulo || 'Ideia')}</b><small>${esc(quando(p))} · ${esc(fmt(p).nome)}</small></span><span class="ig-ap-go">Ver a ideia${ic('chev')}</span></button>`;
    const n = conteudos.length + ideias.length;
    const hero = n ? `<div class="ig-hero"><div class="ig-hero-t"><b>Você tem ${n} ${n === 1 ? 'item' : 'itens'} para aprovar</b><span>Veja um de cada vez e toque em Aprovar ou em Pedir alteração.</span></div><button type="button" class="btn verde" data-ig-comecar>${ic('check')}Começar a aprovar</button></div>` : '';
    return `<div class="ig-aprovar">${hero}${conteudos.length ? `<h4 class="ig-sub">Conteúdos prontos para aprovar <span class="lbl">${conteudos.length}</span></h4><div class="ig-lista">${conteudos.map(linhaC).join('')}</div>` : ''}
      ${ideias.length ? `<h4 class="ig-sub">Ideias do planejamento para aprovar <span class="lbl">${ideias.length}</span></h4><div class="ig-lista">${ideias.map(linhaI).join('')}</div>` : ''}</div>`;
  }

  /* ---------- Fluxo "Começar a aprovar": um item de cada vez, com o andamento ---------- */
  const itemFila = () => Math.min(estado.fila.feitas + estado.fila.pulados.length + 1, estado.fila.total);
  const progresso = () => `<div class="ig-prog" aria-hidden="true"><i style="width:${Math.round((estado.fila.feitas / estado.fila.total) * 100)}%"></i></div>`;
  const itensPendentes = () => [
    ...porDataAsc(lista.filter((p) => p.etapa === 'aprovacao')).map((p) => ({ id: p.id, tipo: 'c' })),
    ...porDataAsc(plano.filter((p) => p.planejamento === 'aprovacao')).map((p) => ({ id: p.id, tipo: 'p' })),
  ];
  function comecar() {
    const itens = itensPendentes();
    if (!itens.length) return;
    estado.fila = { total: itens.length, feitas: 0, ids: itens.map((x) => x.id), pulados: [] };
    estado.concluiu = false;
    proximoDaFila();
  }
  function proximoDaFila(aviso = '') {
    const f = estado.fila;
    if (!f) return;
    const pend = itensPendentes().filter((x) => f.ids.includes(x.id));
    const prox = pend.find((x) => !f.pulados.includes(x.id));
    if (!prox) { terminarFila(pend.length === 0); return; }
    if (prox.tipo === 'c') { fecharPlano(true); abrir(prox.id); } else { fechar(false); abrirPlano(prox.id); }
    if (aviso) (prox.tipo === 'c' ? overlay : planoOv)?.querySelector('.ig-ap, .ig-pl')?.insertAdjacentHTML('afterbegin', `<p class="ig-msg ok">${esc(aviso)}</p>`);
  }
  function terminarFila(tudo) {
    fechar();
    fecharPlano();
    estado.aba = 'aprovar';
    estado.concluiu = tudo;
    desenhar();
  }

  function grade(itens, stories = false) {
    if (!itens.length) return `<div class="ig-nada"><p>${stories ? 'Nenhum story neste mês.' : 'Nenhuma publicação neste mês.'} Use as setas para ver outros meses.</p></div>`;
    // Feed "como no Instagram" (chave feedContinuo): todas as publicações, as fixadas primeiro e depois as mais novas, sem numeração e sem dividir por mês.
    const continuo = !stories && ver.feedContinuo;
    const ordem = continuo ? [...itens].sort((a, b) => (b.fixado ? 1 : 0) - (a.fixado ? 1 : 0) || String(b.publicar || '').localeCompare(String(a.publicar || ''))) : porDataAsc(itens);
    return `<div class="ig-grade${stories ? ' story' : ''}">${ordem.map((p, i) => tile(p, { num: continuo ? '' : String(i + 1).padStart(2, '0') })).join('')}</div>`;
  }

  // No calendário do cliente cada publicação aparece pelo NOME, na cor do tipo e com a bolinha da etapa (igual ao calendário do painel).
  function chipDia(p) {
    const st = STATUS[p.etapa] || STATUS.aprovacao;
    return `<button class="ig-pl-chip fm-${fmId(p)}" data-ig-abrir="${esc(p.id)}" title="${esc(`${p.titulo || 'Peça'} · ${fmt(p).nome} · ${st[1]}`)}"><i class="st-${st[0]}"></i><span>${esc(p.titulo || 'Peça')}</span></button>`;
  }

  function calendario(itensMes) {
    const hoje = hojeISO();
    const [a, m] = estado.mes.split('-').map(Number);
    const primeiro = new Date(a, m - 1, 1).getDay();
    const semanas = Math.ceil((primeiro + new Date(a, m, 0).getDate()) / 7);
    const dias = {};
    itensMes.forEach((p) => (dias[p.publicar.slice(0, 10)] ||= []).push(p));
    const celulas = Array.from({ length: semanas * 7 }, (_, i) => {
      const d = new Date(a, m - 1, 1 - primeiro + i);
      const iso = isoDia(d);
      return `<div class="ig-dia${d.getMonth() !== m - 1 ? ' fora' : ''}${iso === hoje ? ' hoje' : ''}"><span>${d.getDate()}</span><div>${(dias[iso] || []).map(chipDia).join('')}</div></div>`;
    }).join('');
    const linhas = porDataAsc(itensMes).map((p) => {
      const st = STATUS[p.etapa] || STATUS.aprovacao;
      const f = fmt(p);
      return `<button class="ig-li" data-ig-abrir="${esc(p.id)}">${tile(p, { pequeno: true, passivo: true })}
        <span class="ig-li-t"><b>${esc(p.titulo || 'Peça')}</b><small>${esc(dataBR(p.publicar))} · ${esc(f.nome)}</small></span>
        <span class="chip cor-${st[0]}">${esc(st[1])}</span></button>`;
    }).join('');
    return `<div class="calbox"><div class="ig-cal">${DIAS.map((d) => `<div class="dow">${d}</div>`).join('')}${celulas}</div></div>
      <div class="ig-pl-fmts" title="A cor de cada publicação é o tipo de conteúdo; a bolinha mostra se já foi aprovada">${Object.entries(FORMATO).map(([id, x]) => `<span class="chip fm-${id}">${esc(x.nome)}</span>`).join('')}</div>
      ${linhas ? `<h4 class="ig-sub">Calendário do mês</h4><div class="ig-lista">${linhas}</div>` : '<div class="ig-nada"><p>Nenhuma publicação neste mês.</p></div>'}`;
  }

  /* ---------- Planejamento (ideias antes da produção) ---------- */
  function cardPlano(p) {
    const st = stPlano(p);
    const f = fmt(p);
    const id = esc(p.id);
    let quando = '<span class="ig-pl-d"><b>?</b><small>sem data</small></span>';
    if (p.publicar) {
      const [a, m, d] = p.publicar.slice(0, 10).split('-').map(Number);
      quando = `<span class="ig-pl-d"><b>${String(d).padStart(2, '0')}/${String(m).padStart(2, '0')}</b><small>${DIAS[new Date(a, m - 1, d).getDay()]}</small></span>`;
    }
    const r = String(p.roteiro || '').trim();
    return `<article class="ig-pl" data-ig-pl="${id}">
      <div class="ig-pl-h">${quando}<span class="chip info">${esc(f.nome)}</span>${FUNIL_CLIENTE[p.funil] ? `<span class="chip ${FUNIL_CLIENTE[p.funil][0]}">${FUNIL_CLIENTE[p.funil][1]}</span>` : ''}<span class="chip cor-${st[0]}">${esc(st[1])}</span></div>
      <h4>${esc(p.titulo || 'Peça')}</h4>
      ${r ? `<details class="ig-det"${r.length <= 420 ? ' open' : ''}><summary>Ideia e roteiro</summary><div class="ig-pl-r">${texto(r)}</div></details>` : '<p class="lbl">Ainda sem roteiro escrito.</p>'}
      ${p.planejamento === 'ajustes' && p.ajustePlano ? `<p class="ig-msg warn">Você pediu: “${esc(p.ajustePlano)}”</p>` : ''}
      ${p._rascunho ? '<div class="ig-pl-a"><span class="ig-msg" style="margin:0">Prévia: esta ideia ainda não foi enviada. Use “Enviar planejamento” para ela aparecer no link do cliente.</span></div>' : `<div class="ig-pl-a">
        ${p.planejamento === 'aprovado' ? '<span class="ig-msg ok" style="margin:0">Você aprovou esta ideia.</span>' : `<button class="btn verde sm" data-ig-pl-aprovar="${id}">${ic('check')}Aprovar</button>`}
        <button class="btn sec sm" data-ig-pl-ajustar="${id}">${ic('edit')}Pedir alteração</button>
      </div>`}
      <form class="ig-aj" data-ig-pl-form="${id}" hidden><label>O que você gostaria de mudar nesta ideia?</label><textarea rows="3" maxlength="1500" placeholder="Ex.: trocar o tema ou mudar a data"></textarea>
        <div class="actions"><button class="btn pri sm" type="submit">Enviar pedido</button><button class="btn ghost sm" type="button" data-ig-pl-cancelar>Cancelar</button></div></form>
      <p class="ig-erro" hidden></p>
    </article>`;
  }

  // Aba Planejamento: calendário do mês à direita e, à esquerda, a lista que mostra o que já foi aprovado e o que não.
  let planoOv = null;
  const PLANO_CURTO = { aprovacao: 'Aguardando', ajustes: 'Alteração', aprovado: 'Aprovada' };
  const ddmm = (iso) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`;
  const diaSemana = (iso) => { const [a, m, d] = iso.slice(0, 10).split('-').map(Number); return DIAS[new Date(a, m - 1, d).getDay()]; };
  const funilTxt = (p) => (FUNIL_CLIENTE[p.funil] ? FUNIL_CLIENTE[p.funil][1] : '');

  function itemPlano(p) {
    const st = stPlano(p);
    const f = fmt(p);
    const quando = p.publicar ? `<span class="ig-pl-d"><b>${esc(ddmm(p.publicar))}</b><small>${esc(diaSemana(p.publicar))}</small></span>` : '<span class="ig-pl-d"><b>?</b><small>sem data</small></span>';
    return `<button class="ig-pl-item" data-ig-pl-abrir="${esc(p.id)}">${quando}<span class="ig-pl-it"><b>${esc(p.titulo || 'Peça')}</b><small><i class="fm-dot fm-${fmId(p)}"></i>${esc([f.nome, funilTxt(p)].filter(Boolean).join(' · '))}</small></span><span class="chip cor-${st[0]}">${esc(p._rascunho ? 'Não enviada' : PLANO_CURTO[p.planejamento])}</span></button>`;
  }

  // Filtro da aba Planejamento, escolhido nos botões do resumo: '' (todas), 'aprovado', 'aprovacao', 'ajustes' ou 'rascunho'.
  const casaPlano = (p) => !estado.filtroPlano || (estado.filtroPlano === 'rascunho' ? !!p._rascunho : (!p._rascunho && p.planejamento === estado.filtroPlano));

  function calendarioPlano(itens) {
    const hoje = hojeISO();
    const [a, m] = estado.mes.split('-').map(Number);
    const primeiro = new Date(a, m - 1, 1).getDay();
    const semanas = Math.ceil((primeiro + new Date(a, m, 0).getDate()) / 7);
    const dias = {};
    itens.forEach((p) => (dias[p.publicar.slice(0, 10)] ||= []).push(p));
    const celulas = Array.from({ length: semanas * 7 }, (_, i) => {
      const d = new Date(a, m - 1, 1 - primeiro + i);
      const iso = isoDia(d);
      const chips = (dias[iso] || []).map((p) => {
        const st = stPlano(p);
        return `<button class="ig-pl-chip fm-${fmId(p)}${casaPlano(p) ? '' : ' apagado'}" data-ig-pl-abrir="${esc(p.id)}" title="${esc(`${p.titulo || 'Peça'} · ${fmt(p).nome} · ${st[1]}`)}"><i class="st-${st[0]}"></i><span>${esc(p.titulo || 'Peça')}</span></button>`;
      }).join('');
      return `<div class="ig-dia${d.getMonth() !== m - 1 ? ' fora' : ''}${iso === hoje ? ' hoje' : ''}"><span>${d.getDate()}</span><div>${chips}</div></div>`;
    }).join('');
    return `<div class="calbox"><div class="ig-cal">${DIAS.map((d) => `<div class="dow">${d}</div>`).join('')}${celulas}</div></div>`;
  }

  function planoHTML() {
    const doMesP = porDataAsc(plano.filter((p) => doMes(p, estado.mes)));
    const semDataP = plano.filter((p) => !p.publicar);
    const cont = (s) => doMesP.filter((p) => p.planejamento === s).length;
    const pend = cont('aprovacao');
    const naoEnv = doMesP.filter((p) => p._rascunho).length;
    // Os botões do resumo são filtros: clique para ver só as ideias daquele grupo (e de novo para voltar a ver todas).
    const botaoFiltro = (k, cor, texto, n) => `<button type="button" class="chip cor-${cor} ig-pl-filtro${estado.filtroPlano === k ? ' on' : ''}" data-ig-pl-filtro="${k}" aria-pressed="${estado.filtroPlano === k}">${texto} ${n}</button>`;
    const resumo = `<div class="ig-pl-res" title="Clique para ver só as ideias de cada grupo">${botaoFiltro('aprovado', 'ok', 'Aprovadas', cont('aprovado'))}${botaoFiltro('aprovacao', 'creme', 'Aguardando', pend)}${botaoFiltro('ajustes', 'warn', 'Com alteração', cont('ajustes'))}${naoEnv ? botaoFiltro('rascunho', 'mute', 'Ainda não enviadas', naoEnv) : ''}</div>`;
    const tudo = pend ? `<button class="btn verde sm" data-ig-pl-todas>${ic('check')}Aprovar tudo deste mês</button>` : '';
    const itens = [...doMesP, ...semDataP].filter(casaPlano).map(itemPlano).join('') || `<div class="ig-nada"><p>${estado.filtroPlano ? 'Nenhuma ideia neste grupo neste mês. Clique no botão de novo para ver todas.' : 'Nenhuma ideia neste mês. Use as setas para ver outros meses.'}</p></div>`;
    return `<div class="ig-plgrid">
      <aside class="ig-pl-lado"><h4 class="ig-sub" style="margin:0">Ideias do mês</h4>${resumo}${tudo}<p class="ig-erro" data-ig-pl-erro hidden></p><div class="ig-pl-itens">${itens}</div></aside>
      <div class="ig-pl-calwrap">${calendarioPlano(doMesP)}<div class="ig-pl-fmts" title="A cor de cada ideia no calendário é o tipo de conteúdo; a bolinha mostra se foi aprovada">${Object.entries(FORMATO).map(([id, x]) => `<span class="chip fm-${id}">${esc(x.nome)}</span>`).join('')}</div></div></div>`;
  }

  function abrirPlano(id) {
    const p = plano.find((x) => x.id === id);
    if (!p) return;
    fecharPlano(true);
    planoOv = document.createElement('div');
    planoOv.className = 'overlay ig-ov';
    planoOv.innerHTML = `<div class="ig-post ig-pl-modal" role="dialog" aria-modal="true" aria-label="${esc(p.titulo || 'Ideia')}"><header class="ig-ph"><b style="font:700 15px var(--ui)">${estado.fila ? `Item ${itemFila()} de ${estado.fila.total}` : 'Ideia do dia'}</b><button class="iconbtn" data-ig-pl-fechar aria-label="Fechar" style="width:40px;height:40px;font-size:18px;box-shadow:none;margin-left:auto">${ic('x')}</button></header>${estado.fila ? progresso() : ''}<div style="padding:0 14px 14px">${cardPlano(p)}${estado.fila ? `<button type="button" class="btn ghost sm" data-ig-pular-pl="${esc(p.id)}" style="margin-top:8px">Pular por agora</button>` : ''}</div></div>`;
    document.body.appendChild(planoOv);
    document.body.style.overflow = 'hidden';
    planoOv.addEventListener('mousedown', (e) => { if (e.target === planoOv) fecharPlano(); });
    planoOv.addEventListener('click', clicarPlano);
    planoOv.addEventListener('submit', enviarPlano);
  }

  function fecharPlano(manter = false) {
    planoOv?.remove();
    planoOv = null;
    if (!manter) estado.fila = null;
    if (!overlay) document.body.style.overflow = '';
  }

  // Cliques da aba Planejamento (valem na tela e dentro da janela da ideia). Devolve true se tratou o clique.
  function clicarPlano(e) {
    const alvo = e.target;
    const pularPl = alvo.closest('[data-ig-pular-pl]');
    if (pularPl) { estado.fila?.pulados.push(pularPl.dataset.igPularPl); proximoDaFila(); return true; }
    const aprovar = alvo.closest('[data-ig-pl-aprovar]');
    if (aprovar) { responderPlano(aprovar.dataset.igPlAprovar, 'plano_aprovar'); return true; }
    const ajustar = alvo.closest('[data-ig-pl-ajustar]');
    if (ajustar) {
      const f = (planoOv || raiz).querySelector(`[data-ig-pl-form="${CSS.escape(ajustar.dataset.igPlAjustar)}"]`);
      if (f) { f.hidden = false; f.querySelector('textarea').focus(); }
      return true;
    }
    const cancelar = alvo.closest('[data-ig-pl-cancelar]');
    if (cancelar) { cancelar.closest('[data-ig-pl-form]').hidden = true; return true; }
    if (alvo.closest('[data-ig-pl-fechar]')) { fecharPlano(); return true; }
    if (alvo.closest('[data-ig-pl-todas]')) { aprovarTudoDoMes(); return true; }
    const filtro = alvo.closest('[data-ig-pl-filtro]');
    if (filtro) { estado.filtroPlano = filtro.dataset.igPlFiltro === estado.filtroPlano ? '' : filtro.dataset.igPlFiltro; desenhar(); return true; }
    return false;
  }

  function enviarPlano(e) {
    const f = e.target.closest('[data-ig-pl-form]');
    if (!f) return;
    e.preventDefault();
    const t = f.querySelector('textarea').value.trim();
    const erroEl = f.closest('[data-ig-pl]')?.querySelector('.ig-erro');
    if (!t) { if (erroEl) { erroEl.textContent = 'Escreva o que você gostaria de mudar.'; erroEl.hidden = false; } return; }
    responderPlano(f.dataset.igPlForm, 'plano_ajustar', t);
  }

  async function responderPlano(id, acao, comentario = '', agrupado = false) {
    const p = plano.find((x) => x.id === id);
    if (!p) return false;
    const card = (planoOv || raiz).querySelector(`[data-ig-pl="${CSS.escape(id)}"]`);
    const erroEl = card?.querySelector('.ig-erro');
    const erroTexto = (t) => { if (erroEl) { erroEl.textContent = t; erroEl.hidden = !t; } };
    if (!aoResponder) { erroTexto('Na prévia os botões não enviam nada. O cliente os usa na página de aprovação.'); return false; }
    card?.querySelectorAll('button').forEach((b) => { b.disabled = true; });
    try {
      await aoResponder(p, acao, comentario);
      p.planejamento = acao === 'plano_aprovar' ? 'aprovado' : 'ajustes';
      if (acao === 'plano_ajustar') p.ajustePlano = comentario;
      if (!agrupado) {
        if (estado.fila) { estado.fila.feitas += 1; fecharPlano(true); desenhar(); proximoDaFila(acao === 'plano_aprovar' ? 'Aprovado. Vamos para o próximo.' : 'Pedido enviado. Vamos para o próximo.'); } else { fecharPlano(); desenhar(); }
      }
      return true;
    } catch (err) {
      card?.querySelectorAll('button').forEach((b) => { b.disabled = false; });
      erroTexto(err?.message || 'Não foi possível enviar agora. Tente de novo.');
      return false;
    }
  }

  async function aprovarTudoDoMes() {
    const pend = plano.filter((p) => doMes(p, estado.mes) && p.planejamento === 'aprovacao');
    if (!pend.length) return;
    const geral = raiz.querySelector('[data-ig-pl-erro]');
    if (!aoResponder) { geral.textContent = 'Na prévia os botões não enviam nada. O cliente os usa na página de aprovação.'; geral.hidden = false; return; }
    if (!window.confirm(`Aprovar as ${pend.length} ${pend.length === 1 ? 'ideia' : 'ideias'} de ${rotuloMes(estado.mes)}?`)) return;
    const btn = raiz.querySelector('[data-ig-pl-todas]');
    btn.disabled = true;
    btn.textContent = 'Aprovando...';
    let falhas = 0;
    for (const p of pend) { if (!(await responderPlano(p.id, 'plano_aprovar', '', true))) falhas += 1; }
    desenhar();
    if (falhas) { const e = raiz.querySelector('[data-ig-pl-erro]'); if (e) { e.textContent = `${falhas} ${falhas === 1 ? 'ideia não foi aprovada' : 'ideias não foram aprovadas'}. Atualize a página e tente de novo.`; e.hidden = false; } }
  }

  function desenhar() {
    const itensMes = lista.filter((p) => doMes(p, estado.mes));
    // O calendário não mostra o que o cliente não precisa ver no dia a dia (noCalendario) nem as capas que só aparecem no feed (somenteCapa).
    const noCal = itensMes.filter((p) => !p.noCalendario && !p.somenteCapa);
    const feed = (ver.feedContinuo ? lista.filter((p) => p.publicar) : itensMes).filter((p) => !ehStory(p));
    const stories = itensMes.filter(ehStory);
    const semData = lista.filter((p) => !p.publicar);
    const aba = (id, icone, nome, n) => `<button class="tab ${estado.aba === id ? 'on' : ''}" role="tab" aria-selected="${estado.aba === id}" data-ig-aba="${id}">${ic(icone)}${nome}${n === undefined ? '' : ` <small>${n}</small>`}</button>`;
    if (!abaLiberada(estado.aba)) estado.aba = primeiraAba();
    const corpo = !estado.aba ? '<div class="ig-nada"><p>Não há nada para mostrar por aqui no momento.</p></div>' : estado.aba === 'aprovar' ? aprovarHTML() : estado.aba === 'plano' ? planoHTML() : estado.aba === 'feed' ? grade(feed) : estado.aba === 'stories' ? grade(stories, true) : calendario(noCal);
    const ideiasPendTotal = plano.filter((p) => p.planejamento === 'aprovacao').length;
    const pendTotal = ideiasPendTotal + lista.filter((p) => p.etapa === 'aprovacao').length;
    raiz.innerHTML = `<div class="ig">${cabecalho()}
      <div class="tabs" role="tablist" style="margin:16px 0 14px">${aba('aprovar', 'check', 'Para aprovar', pendTotal || undefined)}${plano.length && ver.plano !== false ? aba('plano', 'doc', 'Planejamento', ideiasPendTotal || undefined) : ''}${ver.feed !== false ? aba('feed', 'grid', 'Feed', feed.length) : ''}${ver.stories !== false ? aba('stories', 'circle', 'Stories', stories.length) : ''}${ver.calendario !== false ? aba('calendario', 'calendar', 'Calendário') : ''}</div>
      ${corpo}
      ${semData.length && (estado.aba === 'feed' || estado.aba === 'stories') ? `<h4 class="ig-sub">Sem data definida</h4><div class="ig-grade">${semData.map((p) => tile(p)).join('')}</div>` : ''}</div>`;
  }

  /* ---------- Post aberto ---------- */
  function slide(m, p) {
    if (!ehVideo(m)) return `<div class="ig-slide">${imgDrive(m.id, 1080)}</div>`;
    const poster = p.capa || m.id;
    return `<div class="ig-slide ig-video"><button class="ig-play" data-ig-tocar="${esc(m.id)}" aria-label="Tocar vídeo">${imgDrive(poster, 720)}<span>${ic('play')}</span></button></div>`;
  }

  function midia(p) {
    const ms = p.midias || [];
    const vert = fmt(p).vertical;
    if (!ms.length) return `<div class="ig-media ${vert ? 'v' : 'h'}"><div class="ig-slide ig-sem">${ic('image')}<span>A arte ainda não foi anexada</span></div></div>`;
    return `<div class="ig-media ${vert ? 'v' : 'h'}"><div class="ig-car" data-ig-car>${ms.map((m) => slide(m, p)).join('')}</div>
      ${ms.length > 1 ? `<button class="ig-seta e" data-ig-seta="-1" aria-label="Anterior"><span style="display:grid;transform:scaleX(-1)">${ic('chev')}</span></button><button class="ig-seta d" data-ig-seta="1" aria-label="Próximo">${ic('chev')}</button>
        <span class="ig-cont" data-ig-cont>1/${ms.length}</span><div class="ig-dots" data-ig-dots>${ms.map((_, i) => `<i class="${i ? '' : 'on'}"></i>`).join('')}</div>` : ''}</div>`;
  }

  function legenda(p) {
    const t = String(p.legenda || '').trim();
    if (!t) return '';
    const corta = t.length > 140;
    return `<div class="ig-leg"><b>${esc(handle)}</b> <span data-ig-curta>${texto(corta ? t.slice(0, 125).trimEnd() + '…' : t)}</span>${corta ? ` <button class="ig-mais" data-ig-mais>mais</button><span data-ig-longa hidden>${texto(t)}</span>` : ''}</div>`;
  }

  function aprovacao(p) {
    if (p.etapa === 'publicado') return '<div class="ig-ap"><p class="ig-msg ok">Este conteúdo já foi publicado.</p></div>';
    const msg = p.etapa === 'aprovado' ? '<p class="ig-msg ok">Você aprovou este conteúdo.</p>'
      : p.etapa === 'ajustes' ? `<p class="ig-msg warn">Você pediu uma alteração${p.ajuste ? `: “${esc(p.ajuste)}”` : '.'}</p>` : '';
    return `<div class="ig-ap">${msg}
      ${previa ? '<p class="lbl" style="margin-bottom:8px">Prévia: o cliente vê estes botões para aprovar ou pedir alteração.</p>' : ''}
      <div class="ig-ap-b"><button class="btn verde" data-ig-aprovar ${p.etapa === 'aprovado' ? 'disabled' : ''}>${ic('check')}Aprovar</button><button class="btn sec" data-ig-ajustar>${ic('edit')}Pedir alteração</button></div>
      ${estado.fila ? '<button type="button" class="btn ghost sm" data-ig-pular style="margin-top:8px">Pular por agora</button>' : ''}
      <form class="ig-aj" hidden><label for="ig-com">O que você gostaria de mudar?</label><textarea id="ig-com" rows="3" maxlength="1500" placeholder="Ex.: trocar a foto da capa e incluir o horário de funcionamento"></textarea>
        <div class="actions"><button class="btn pri" type="submit">Enviar pedido</button><button class="btn ghost" type="button" data-ig-cancelar>Cancelar</button></div></form>
      <p class="ig-erro" role="alert" hidden></p></div>`;
  }

  // Setas do post aberto: passam para a publicação anterior ou seguinte do mesmo mês, na ordem das datas.
  function vizinhas(p) {
    // As setas passam só entre publicações que abrem (as capas do Instagram, que não abrem, ficam de fora).
    const grupo = (p.publicar ? lista.filter((x) => x.publicar && doMes(x, p.publicar.slice(0, 7))) : lista.filter((x) => !x.publicar)).filter((x) => !x.somenteCapa);
    return porDataAsc(grupo);
  }
  function posicao(p) {
    const seq = vizinhas(p);
    const i = seq.findIndex((x) => x.id === p.id);
    return { total: seq.length, pos: i + 1, ant: seq[i - 1]?.id || '', prox: seq[i + 1]?.id || '' };
  }
  const setaNav = (dir, alvo, cls, rotulo) => `<button type="button" class="${cls} ${dir < 0 ? 'e' : 'd'}" data-ig-nav="${dir}" aria-label="${rotulo}"${alvo ? '' : ' disabled'}><span style="display:grid;${dir < 0 ? 'transform:scaleX(-1)' : ''}">${ic('chev')}</span></button>`;

  function post(p) {
    const f = fmt(p);
    const nav = posicao(p);
    return `<article class="ig-post${f.vertical ? ' vert' : ''}" role="dialog" aria-modal="true" aria-label="${esc(p.titulo || 'Publicação')}">
      <header class="ig-ph">${avatar()}<div><b>${esc(handle)}</b><small>${esc(f.nome)}${p.publicar ? ' · ' + esc(dataBR(p.publicar)) : ''}</small></div>
        ${estado.fila ? `<span class="ig-nav-h"><small>Item ${itemFila()} de ${estado.fila.total}</small></span>` : nav.total > 1 ? `<span class="ig-nav-h">${setaNav(-1, nav.ant, 'ig-nav-b', 'Publicação anterior')}<small>${nav.pos} de ${nav.total}</small>${setaNav(1, nav.prox, 'ig-nav-b', 'Próxima publicação')}</span>` : ''}
        <button class="iconbtn" data-ig-fechar aria-label="Fechar" style="width:40px;height:40px;font-size:18px;box-shadow:none;margin-left:auto">${ic('x')}</button></header>
      ${estado.fila ? progresso() : ''}${midia(p)}
      <div class="ig-acts"><button data-ig-curtir aria-label="Curtir">${ic('heart')}</button><span>${ic('comment')}</span><span>${ic('send')}</span><span class="ig-sv">${ic('bookmark')}</span></div>
      ${legenda(p)}
      ${p.publicar ? `<p class="ig-data">${esc(dataBR(p.publicar))}</p>` : ''}
      ${aprovacao(p)}
    </article>`;
  }

  function abrir(id) {
    const p = lista.find((x) => x.id === id);
    if (!p) return;
    estado.aberta = id;
    const trocando = !!overlay; // passando de uma publicação para outra: sem animação de entrada
    fechar(false);
    overlay = document.createElement('div');
    overlay.className = `overlay ig-ov${trocando ? ' troca' : ''}`;
    const nav = posicao(p);
    overlay.innerHTML = post(p) + (nav.total > 1 && !estado.fila ? setaNav(-1, nav.ant, 'ig-nav', 'Publicação anterior') + setaNav(1, nav.prox, 'ig-nav', 'Próxima publicação') : '');
    document.body.appendChild(overlay);
    document.body.style.overflow = 'hidden';
    ligarCarrossel();
    overlay.addEventListener('error', retentar, true);
    overlay.addEventListener('mousedown', (e) => { if (e.target === overlay) fechar(); });
    overlay.addEventListener('click', clicarPost);
    overlay.querySelector('.ig-aj')?.addEventListener('submit', enviarAjuste);
    // preventScroll: sem isso o Safari rola o cartão para o lado ao focar o X e desloca o vídeo.
    overlay.querySelector('[data-ig-fechar]')?.focus({ preventScroll: true });
    const cartao = overlay.querySelector('.ig-post');
    cartao?.addEventListener('scroll', () => { if (cartao.scrollLeft) cartao.scrollLeft = 0; });
  }

  function fechar(liberar = true) {
    overlay?.remove();
    overlay = null;
    if (liberar) { estado.aberta = null; estado.fila = null; document.body.style.overflow = ''; }
  }

  function ligarCarrossel() {
    const car = overlay?.querySelector('[data-ig-car]');
    if (!car) return;
    car.addEventListener('scroll', () => {
      const i = Math.round(car.scrollLeft / car.clientWidth);
      overlay.querySelectorAll('[data-ig-dots] i').forEach((d, n) => d.classList.toggle('on', n === i));
      const c = overlay.querySelector('[data-ig-cont]');
      if (c) c.textContent = `${i + 1}/${car.children.length}`;
    }, { passive: true });
  }

  const atual = () => lista.find((x) => x.id === estado.aberta);
  function navegar(delta) {
    const p = atual();
    if (!p || !overlay) return;
    const alvo = posicao(p)[delta < 0 ? 'ant' : 'prox'];
    if (alvo) abrir(alvo);
  }
  function erro(t) { const e = overlay?.querySelector('.ig-erro'); if (e) { e.textContent = t; e.hidden = !t; } }

  async function responder(acao, comentario = '') {
    const p = atual();
    if (!p) return;
    if (!aoResponder) { erro('Na prévia os botões não enviam nada. O cliente os usa na página de aprovação.'); return; }
    overlay.querySelectorAll('.ig-ap button').forEach((b) => { b.disabled = true; });
    try {
      await aoResponder(p, acao, comentario);
      p.etapa = acao === 'aprovar' ? 'aprovado' : 'ajustes';
      if (acao === 'ajustar') p.ajuste = comentario;
      const id = p.id;
      if (estado.fila) { estado.fila.feitas += 1; desenhar(); proximoDaFila(acao === 'aprovar' ? 'Aprovado. Vamos para o próximo.' : 'Pedido enviado. Vamos para o próximo.'); return; }
      desenhar();
      abrir(id);
      const ap = overlay?.querySelector('.ig-ap');
      if (ap) ap.insertAdjacentHTML('afterbegin', `<p class="ig-msg ok">${acao === 'aprovar' ? 'Aprovação enviada. Obrigado!' : 'Pedido enviado. A Bôdhi Marketing já foi avisada.'}</p>`);
    } catch (err) {
      overlay.querySelectorAll('.ig-ap button').forEach((b) => { b.disabled = false; });
      erro(err?.message || 'Não foi possível enviar agora. Tente de novo.');
    }
  }

  function enviarAjuste(e) {
    e.preventDefault();
    const t = overlay.querySelector('#ig-com').value.trim();
    if (!t) return erro('Escreva o que você gostaria de mudar.');
    responder('ajustar', t);
  }

  function clicarPost(e) {
    const q = (s) => e.target.closest(s);
    if (q('[data-ig-fechar]')) return fechar();
    if (q('[data-ig-curtir]')) return q('[data-ig-curtir]').classList.toggle('on');
    const nav = q('[data-ig-nav]');
    if (nav) return navegar(Number(nav.dataset.igNav));
    const seta = q('[data-ig-seta]');
    if (seta) {
      const car = overlay.querySelector('[data-ig-car]');
      const alvo = Math.min(car.children.length - 1, Math.max(0, Math.round(car.scrollLeft / car.clientWidth) + Number(seta.dataset.igSeta)));
      car.scrollTo({ left: alvo * car.clientWidth, behavior: 'smooth' });
      return;
    }
    if (q('[data-ig-mais]')) {
      overlay.querySelector('[data-ig-curta]').hidden = true;
      overlay.querySelector('[data-ig-longa]').hidden = false;
      return q('[data-ig-mais]').remove();
    }
    const tocar = q('[data-ig-tocar]');
    if (tocar) {
      const alvo = tocar.closest('.ig-slide');
      const id = tocar.dataset.igTocar;
      const doDrive = () => { alvo.innerHTML = `<iframe src="${esc(urlPlayer(id))}" allow="autoplay; fullscreen" allowfullscreen title="Vídeo"></iframe>`; };
      if (!config.midiaProxy) return doDrive();
      // Player próprio (Worker do Cloudflare). Se o vídeo não carregar por lá, cai no player do Drive.
      const fonte = `${config.midiaProxy.replace(/\/+$/, '')}/?id=${encodeURIComponent(id)}`;
      alvo.innerHTML = `<video controls autoplay playsinline preload="auto" poster="${esc(tocar.querySelector('img')?.src || '')}" src="${esc(fonte)}"></video>`;
      alvo.querySelector('video').addEventListener('error', doDrive, { once: true });
      return;
    }
    if (q('[data-ig-pular]')) { estado.fila?.pulados.push(estado.aberta); return proximoDaFila(); }
    if (q('[data-ig-aprovar]')) return responder('aprovar');
    if (q('[data-ig-ajustar]')) { const f = overlay.querySelector('.ig-aj'); f.hidden = false; f.querySelector('textarea').focus(); return; }
    if (q('[data-ig-cancelar]')) overlay.querySelector('.ig-aj').hidden = true;
  }

  raiz.addEventListener('error', retentar, true);
  raiz.addEventListener('submit', enviarPlano);
  raiz.addEventListener('click', (e) => {
    if (clicarPlano(e)) return;
    if (e.target.closest('[data-ig-comecar]')) return comecar();
    const plAbrir = e.target.closest('[data-ig-pl-abrir]');
    if (plAbrir) return abrirPlano(plAbrir.dataset.igPlAbrir);
    const abrirBtn = e.target.closest('[data-ig-abrir]');
    if (abrirBtn) return abrir(abrirBtn.dataset.igAbrir);
    const aba = e.target.closest('[data-ig-aba]');
    if (aba) { estado.aba = aba.dataset.igAba; return desenhar(); }
    const mes = e.target.closest('[data-ig-mes]');
    if (mes) {
      const [a, m] = estado.mes.split('-').map(Number);
      const d = new Date(a, m - 1 + Number(mes.dataset.igMes), 1);
      estado.mes = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
      desenhar();
    }
  });

  fecharAberto?.();
  fecharAberto = () => { fechar(); fecharPlano(); };
  navegarAberto = (d) => { if (overlay && !planoOv) navegar(d); };
  desenhar();
  // Link de uma tarefa só: já abre a tarefa para o cliente aprovar. Ao fechar, ele vê o feed (ou só ela, se o link não libera o resto).
  if (foco) {
    if (lista.some((x) => x.id === foco)) abrir(foco);
    else if (plano.some((x) => x.id === foco)) abrirPlano(foco);
  }
}

// Um único ouvinte de Esc para qualquer feed montado (o painel remonta a tela a cada alteração).
let fecharAberto = null;
let navegarAberto = null;
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') fecharAberto?.();
  else if ((e.key === 'ArrowLeft' || e.key === 'ArrowRight') && !/^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)) navegarAberto?.(e.key === 'ArrowLeft' ? -1 : 1);
});
