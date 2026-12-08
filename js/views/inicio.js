import { store } from '../store.js?v=234';
import { alertas } from '../calc.js?v=234';
import { esc, dataBR, hojeISO } from '../util.js?v=234';
import { ic } from '../icons.js?v=234';
import { FORMATOS, etapaDe, pecas, diasEsperando, textoEspera, prazoAjuste } from '../conteudo.js?v=234';
import { abrirTarefa } from '../tarefa.js?v=234';

// "Sua semana": o que vence nos próximos 7 dias (e o que já atrasou) e o que está esperando o cliente responder.
// O filtro Minhas / Todas fica gravado neste navegador.
const CHAVE_SEMANA = 'bodhi.semana-quem';
const lerQuem = () => { try { return localStorage.getItem(CHAVE_SEMANA) === 'todas' ? 'todas' : 'minhas'; } catch { return 'minhas'; } };
const sem = (x) => String(x || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();
const meuNome = () => {
  const n = store.nomeUsuario() || (store.emailUsuario() || '').split('@')[0];
  return ['Érika', 'Milena'].find((r) => sem(r) === sem(n) || sem(n).startsWith(sem(r))) || '';
};
const isoMais = (dias) => { const d = new Date(); d.setDate(d.getDate() + dias); return d.toISOString().slice(0, 10); };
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
    <div class="card sem-card"><div class="card-h"><div><h2>Sua semana</h2><p class="sub">O que vence até ${esc(dataBR(fim).slice(0, 5))}${itens.length ? ` · ${itens.length} ${itens.length === 1 ? 'tarefa' : 'tarefas'}` : ''}</p></div>${filtro}</div><div class="sem-lista">${lista}</div></div>
    <div class="card sem-card"><div class="card-h"><div><h2>Esperando o cliente</h2><p class="sub">${espera.length ? `${espera.length} ${espera.length === 1 ? 'aprovação' : 'aprovações'} sem resposta` : 'Tudo respondido'}</p></div></div><div class="sem-lista">${listaEsp}</div></div>
  </section>`;
}


export default {
  titulo: () => `Oi, ${store.nomeUsuario() || 'Bôdhi'}`,
  sub: () => 'O que vence, o que espera o cliente e o que pede atenção.',

  render() {
    // O Início é só o trabalho da semana. Números de dinheiro ficam no Financeiro; clientes, propostas e contratos nas telas deles.
    // "Pede atenção" fica, sem tarefas atrasadas e ajustes: já estão em "Sua semana" (o ajuste entra pelo prazo de devolver).
    const al = alertas().filter((a) => !['Tarefa atrasada', 'Ajuste pedido', 'Ajuste no planejamento'].includes(a.tag));
    const listaAl = al.slice(0, 8).map((a) => `<div class="li click" data-act="ir" data-rota="${a.rota}" data-ref="${esc(a.ref || '')}">
      <span class="li-ic ${a.tipo === 'warn' ? 'ic-coral' : a.tipo === 'info' ? 'ic-pet' : 'ic-graf'}">${ic(a.icone)}</span>
      <div class="li-t"><b>${esc(a.titulo)}</b><span>${esc(a.texto)}</span></div></div>`).join('');
    return `${semana()}
    <div class="card ini-atencao">
      <div class="card-h"><div><h2>Pede atenção agora</h2><p class="sub">${al.length ? `${al.length} ${al.length === 1 ? 'ponto' : 'pontos'} em aberto: contratos, propostas, Instagram e pendências` : 'Tudo em dia'}</p></div></div>
      <div class="list">${listaAl || '<p class="lbl">Nada pendente por aqui.</p>'}</div>
    </div>`;
  },

  acoes: {
    'semana-abrir': (el) => abrirTarefa(store.obter('conteudo', el.dataset.id)),
    'semana-quem': (el) => { try { localStorage.setItem(CHAVE_SEMANA, el.dataset.v); } catch { /* vale até recarregar */ } window.dispatchEvent(new Event('atualizar-tela')); },
  },
};
