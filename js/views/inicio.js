import { store } from '../store.js?v=244';
import { alertas } from '../calc.js?v=244';
import { esc, dataBR, hojeISO, toast } from '../util.js?v=244';
import { ic } from '../icons.js?v=244';
import { FORMATOS, etapaDe, pecas, diasEsperando, textoEspera, prazoAjuste, meuNome } from '../conteudo.js?v=244';
import { abrirTarefa } from '../tarefa.js?v=244';
import { alertaHTML } from '../ui.js?v=244';

// Lembrete pelo WhatsApp para o cliente que não responde a aprovação. O número vem do campo WhatsApp do cliente
// (ou do Contato principal); sem número, o WhatsApp abre para escolher o contato.
const foneCliente = (c) => {
  const m = String(c?.whatsapp || '').replace(/\D/g, '') || (String(c?.contato || '').match(/(?:\+?55[\s-]*)?\(?\d{2}\)?[\s-]*9?\s*\d{4}[\s-]?\d{4}/)?.[0] || '').replace(/\D/g, '');
  if (m.length === 10 || m.length === 11) return '55' + m;
  return m.length >= 12 && m.length <= 13 ? m : '';
};
async function lembrarCliente(clienteId, n) {
  const c = store.obter('cliente', clienteId);
  // A janela abre já no clique (o iPhone bloqueia janela aberta depois de esperar o link).
  const w = window.open('', '_blank');
  try {
    const token = await store.linkAprovacao(clienteId);
    const link = `${location.origin}${location.pathname.replace(/[^/]*$/, '')}a#${token}`;
    const msg = `Oi! Passando para lembrar ${Number(n) > 1 ? `dos ${n} conteúdos que estão` : 'do conteúdo que está'} esperando a sua aprovação: ${link}`;
    const url = `https://wa.me/${foneCliente(c)}?text=${encodeURIComponent(msg)}`;
    if (w) { w.opener = null; w.location.href = url; } else location.href = url;
  } catch (err) { w?.close(); throw err; }
}

// "Sua semana": o que vence nos próximos 7 dias (e o que já atrasou) e o que está esperando o cliente responder.
// O filtro Minhas / Todas fica gravado neste navegador.
const CHAVE_SEMANA = 'bodhi.semana-quem';
const lerQuem = () => { try { return localStorage.getItem(CHAVE_SEMANA) === 'todas' ? 'todas' : 'minhas'; } catch { return 'minhas'; } };
const isoMais = (dias) => { const d = new Date(); d.setDate(d.getDate() + dias); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const rotuloDia = (iso, hoje) => {
  if (iso < hoje) return 'Atrasadas';
  if (iso === hoje) return 'Hoje';
  if (iso === isoMais(1)) return 'Amanhã';
  const d = new Date(iso + 'T12:00:00');
  const s = d.toLocaleDateString('pt-BR', { weekday: 'long', day: '2-digit', month: '2-digit' });
  return s.charAt(0).toUpperCase() + s.slice(1);
};
function semana() {
  const hoje = hojeISO(); const fim = isoMais(7); const eu = meuNome(); const quem = eu ? lerQuem() : 'todas';
  const cli = (id) => store.obter('cliente', id)?.nome || '';
  // Tarefa em ajuste entra pelo prazo de devolver ao cliente; as outras, pela data de publicação.
  const quando = (p) => prazoAjuste(p) || p.publicar || '';
  const itens = pecas().filter((p) => !p.concluida && p.etapa !== 'publicado' && quando(p) && quando(p) <= fim)
    .filter((p) => quem === 'todas' || p.responsavel === eu)
    .sort((a, b) => quando(a).localeCompare(quando(b)));
  const grupos = [];
  for (const p of itens) { const r = rotuloDia(quando(p), hoje); const g = grupos.find((x) => x.r === r); if (g) g.l.push(p); else grupos.push({ r, l: [p] }); }
  const linha = (p) => { const f = FORMATOS[p.formato] ? p.formato : 'feed'; const e = etapaDe(p);
    return `<button type="button" class="sem-it" data-act="semana-abrir" data-id="${esc(p.id)}"><i class="fm-dot fm-${f}"></i><span class="sem-t"><b>${esc(p.titulo || '(sem título)')}</b><small>${esc(cli(p.clienteId))} · ${esc((FORMATOS[f] || {}).nome || '')}${prazoAjuste(p) ? ' · devolver o ajuste' : ''}</small></span><span class="chip cor-${e.cor}">${esc(e.nome)}</span></button>`; };
  const lista = grupos.map((g) => `<div class="sem-dia${g.r === 'Atrasadas' ? ' atras' : ''}"><h4>${esc(g.r)} <span>${g.l.length}</span></h4>${g.l.map(linha).join('')}</div>`).join('')
    || `<p class="sem-vazio">${quem === 'minhas' ? 'Nada seu vence nos próximos 7 dias.' : 'Nada vence nos próximos 7 dias.'}</p>`;
  const espera = pecas().map((p) => ({ p, d: diasEsperando(p) })).filter((x) => x.d !== null).sort((a, b) => b.d - a.d);
  const listaEsp = espera.map(({ p, d }) => `<button type="button" class="sem-it" data-act="semana-abrir" data-id="${esc(p.id)}"><span class="sem-t"><b>${esc(p.titulo || '(sem título)')}</b><small>${esc(cli(p.clienteId))}${p.etapa === 'aprovacao' ? '' : ' · ideia'}</small></span><span class="sem-esp${d >= 3 ? ' forte' : ''}">${esc(textoEspera(d))}</span></button>`).join('')
    || '<p class="sem-vazio">Nada esperando o cliente.</p>';
  const filtro = eu ? `<div class="seg sem-seg" role="group" aria-label="De quem"><button type="button" class="seg-b${quem === 'minhas' ? ' on' : ''}" data-act="semana-quem" data-v="minhas" aria-pressed="${quem === 'minhas'}">Minhas</button><button type="button" class="seg-b${quem === 'todas' ? ' on' : ''}" data-act="semana-quem" data-v="todas" aria-pressed="${quem === 'todas'}">Todas</button></div>` : '';
  return `<section class="semana">
    <div class="card sem-card sem-principal"><div class="card-h"><div><h2>Sua semana</h2><p class="sub">O que vence até ${esc(dataBR(fim).slice(0, 5))}${itens.length ? ` · ${itens.length} ${itens.length === 1 ? 'tarefa' : 'tarefas'}` : ''}</p></div>${filtro}</div><div class="sem-lista">${lista}</div></div>
    ${paraHoje()}
    <div class="card sem-card sem-espera"><div class="card-h"><div><h2>Esperando o cliente</h2><p class="sub">${espera.length ? `${espera.length} ${espera.length === 1 ? 'aprovação' : 'aprovações'} sem resposta` : 'Tudo respondido'}</p></div></div><div class="sem-lista">${listaEsp}</div></div>
  </section>`;
}

// "To-dos": lista pessoal do dia. Cada pessoa vê só as dela (campo dono = e-mail de quem anotou).
// O que fica sem check passa sozinho para o dia seguinte; o que foi feito aparece embaixo só no dia em que foi feito.
const dono = () => store.emailUsuario() || 'local';
const minhasNotas = () => store.todos('anotacao').filter((n) => n.dono === dono());
const diaCurto = (iso, hoje) => {
  if (iso === isoMais(-1)) return 'de ontem';
  if (iso === isoMais(1)) return 'amanhã';
  const d = new Date(iso + 'T12:00:00');
  return (iso < hoje ? 'de ' : '') + d.toLocaleDateString('pt-BR', { weekday: 'short', day: '2-digit', month: '2-digit' }).replace('.', '');
};
function paraHoje() {
  const hoje = hojeISO();
  const notas = minhasNotas().sort((a, b) => String(a.dia).localeCompare(String(b.dia)) || String(a.criadoEm).localeCompare(String(b.criadoEm)));
  const abertas = notas.filter((n) => !n.feita && n.dia <= hoje);
  const feitas = notas.filter((n) => n.feita && String(n.feitaEm || '').slice(0, 10) === hoje);
  const futuras = notas.filter((n) => !n.feita && n.dia > hoje);
  const item = (n, tipo) => `<li class="nota${n.feita ? ' feita' : ''}">
      <button type="button" class="nota-ck" data-act="nota-check" data-id="${esc(n.id)}" aria-pressed="${!!n.feita}" aria-label="${n.feita ? 'Desmarcar' : 'Marcar como feito'}: ${esc(n.texto)}">${n.feita ? ic('check') : ''}</button>
      <span class="nota-t">${esc(n.texto)}${tipo !== 'feita' && n.dia !== hoje ? `<small class="nota-dia${n.dia < hoje ? ' velha' : ''}">${esc(diaCurto(n.dia, hoje))}</small>` : ''}</span>
      <span class="nota-b">${tipo === 'aberta' ? `<button type="button" data-act="nota-amanha" data-id="${esc(n.id)}" title="Passar para amanhã" aria-label="Passar para amanhã">${ic('chev')}</button>` : ''}${tipo === 'futura' ? `<button type="button" data-act="nota-hoje" data-id="${esc(n.id)}" title="Trazer para hoje" aria-label="Trazer para hoje">${ic('calendar')}</button>` : ''}<button type="button" data-act="nota-x" data-id="${esc(n.id)}" title="Apagar" aria-label="Apagar: ${esc(n.texto)}">${ic('x')}</button></span>
    </li>`;
  const total = abertas.length + feitas.length;
  return `<div class="card sem-card sem-notas">
    <div class="card-h"><div><h2>To-dos</h2><p class="sub">${total ? `${feitas.length} de ${total} ${total === 1 ? 'feito' : 'feitos'} hoje · só você vê` : 'Do dia · só você vê'}</p></div></div>
    <form class="nota-novo" data-nota-form><input data-nota-in placeholder="Anotar e apertar Enter" aria-label="Novo to-do" maxlength="200" autocomplete="off"><button type="submit" class="btn pri sm" aria-label="Adicionar">${ic('plus')}</button></form>
    <ul class="nota-l">${abertas.map((n) => item(n, 'aberta')).join('')}${feitas.map((n) => item(n, 'feita')).join('')}</ul>
    ${!total ? '<p class="sem-vazio">Nada anotado para hoje.</p>' : ''}
    ${futuras.length ? `<details class="nota-fut"><summary>Próximos dias (${futuras.length})</summary><ul class="nota-l">${futuras.map((n) => item(n, 'futura')).join('')}</ul></details>` : ''}
  </div>`;
}
const salvarNota = (id, patch) => { const n = store.obter('anotacao', id); if (n && n.dono === dono()) return store.salvar('anotacao', { ...n, ...patch }); };


export default {
  titulo: () => `Oi, ${store.nomeUsuario() || 'Bôdhi'}`,
  sub: () => 'O que vence, o que espera o cliente e o que pede atenção.',

  render() {
    // O Início é só o trabalho da semana. Números de dinheiro ficam no Financeiro; clientes, propostas e contratos nas telas deles.
    // "Pede atenção" fica, sem tarefas atrasadas e ajustes: já estão em "Sua semana" (o ajuste entra pelo prazo de devolver).
    const al = alertas().filter((a) => !['Tarefa atrasada', 'Ajuste pedido', 'Ajuste no planejamento'].includes(a.tag));
    const listaAl = al.slice(0, 8).map(alertaHTML).join('');
    return `${semana()}
    <div class="card ini-atencao">
      <div class="card-h"><div><h2>Pede atenção agora</h2><p class="sub">${al.length ? `${al.length} ${al.length === 1 ? 'ponto' : 'pontos'} em aberto: contratos, propostas, Instagram e pendências` : 'Tudo em dia'}</p></div></div>
      <div class="list">${listaAl || '<p class="lbl">Nada pendente por aqui.</p>'}</div>
    </div>`;
  },

  montar(el) {
    if (el.dataset.notasLigadas) return;
    el.dataset.notasLigadas = '1';
    el.addEventListener('submit', async (e) => {
      const f = e.target.closest?.('[data-nota-form]');
      if (!f) return;
      e.preventDefault();
      const inp = f.querySelector('[data-nota-in]');
      const texto = inp.value.trim();
      if (!texto) return;
      inp.value = '';
      try { await store.salvar('anotacao', { texto, dia: hojeISO(), feita: false, dono: dono(), criadoEm: new Date().toISOString() }); }
      catch (err) { inp.value = texto; toast(err.message, true); return; }
      setTimeout(() => el.querySelector('[data-nota-in]')?.focus(), 60);
    });
  },

  acoes: {
    'nota-check': (el) => { const n = store.obter('anotacao', el.dataset.id); if (n) salvarNota(n.id, n.feita ? { feita: false, feitaEm: '' } : { feita: true, feitaEm: new Date().toISOString(), dia: n.dia > hojeISO() ? hojeISO() : n.dia }); },
    'nota-amanha': (el) => salvarNota(el.dataset.id, { dia: isoMais(1) }),
    'nota-hoje': (el) => salvarNota(el.dataset.id, { dia: hojeISO() }),
    'nota-x': (el) => { const n = store.obter('anotacao', el.dataset.id); if (n && n.dono === dono()) store.remover('anotacao', n.id); },
    'lembrar-cliente': (el) => lembrarCliente(el.dataset.id, el.dataset.n),
    'semana-abrir': (el) => abrirTarefa(store.obter('conteudo', el.dataset.id)),
    'semana-quem': (el) => { try { localStorage.setItem(CHAVE_SEMANA, el.dataset.v); } catch { /* vale até recarregar */ } window.dispatchEvent(new Event('atualizar-tela')); },
  },
};
