import { store } from '../store.js?v=232';
import { metricas, alertas, faixaProposta } from '../calc.js?v=232';
import { brl, esc, dataBR, diasTxt, diasAte, hojeISO } from '../util.js?v=232';
import { ic } from '../icons.js?v=232';
import { asaas } from '../asaas.js?v=232';
import { FORMATOS, etapaDe, atrasada, pecas, diasEsperando, textoEspera } from '../conteudo.js?v=232';
import { abrirTarefa } from '../tarefa.js?v=232';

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
  const itens = pecas().filter((p) => !p.concluida && p.etapa !== 'publicado' && p.publicar && p.publicar <= fim && (p.publicar >= hoje || atrasada(p)))
    .filter((p) => quem === 'todas' || p.responsavel === eu)
    .sort((a, b) => a.publicar.localeCompare(b.publicar));
  const grupos = [];
  for (const p of itens) { const r = rotuloDia(p.publicar, hoje); const g = grupos.find((x) => x.r === r); if (g) g.l.push(p); else grupos.push({ r, l: [p] }); }
  const linha = (p) => { const f = FORMATOS[p.formato] ? p.formato : 'feed'; const e = etapaDe(p);
    return `<button type="button" class="sem-it" data-act="semana-abrir" data-id="${esc(p.id)}"><i class="fm-dot fm-${f}"></i><span class="sem-t"><b>${esc(p.titulo || '(sem título)')}</b><small>${esc(cli(p.clienteId))} · ${esc((FORMATOS[f] || {}).nome || '')}</small></span><span class="chip cor-${e.cor}">${esc(e.nome)}</span></button>`; };
  const lista = grupos.map((g) => `<div class="sem-dia${g.r === 'Atrasadas' ? ' atras' : ''}"><h4>${esc(g.r)} <span>${g.l.length}</span></h4>${g.l.map(linha).join('')}</div>`).join('')
    || `<p class="sem-vazio">${quem === 'minhas' ? 'Nada seu vence nos próximos 7 dias.' : 'Nada vence nos próximos 7 dias.'}</p>`;
  const espera = pecas().map((p) => ({ p, d: diasEsperando(p) })).filter((x) => x.d !== null).sort((a, b) => b.d - a.d);
  const listaEsp = espera.map(({ p, d }) => `<button type="button" class="sem-it" data-act="semana-abrir" data-id="${esc(p.id)}"><span class="sem-t"><b>${esc(p.titulo || '(sem título)')}</b><small>${esc(cli(p.clienteId))}${p.etapa === 'aprovacao' ? '' : ' · ideia'}</small></span><span class="sem-esp${d >= 3 ? ' forte' : ''}">${esc(textoEspera(d))}</span></button>`).join('')
    || '<p class="sem-vazio">Nada esperando o cliente.</p>';
  const filtro = eu ? `<div class="seg sem-seg" role="group" aria-label="De quem"><button type="button" class="${quem === 'minhas' ? 'on' : ''}" data-act="semana-quem" data-v="minhas" aria-pressed="${quem === 'minhas'}">Minhas</button><button type="button" class="${quem === 'todas' ? 'on' : ''}" data-act="semana-quem" data-v="todas" aria-pressed="${quem === 'todas'}">Todas</button></div>` : '';
  return `<section class="semana">
    <div class="card sem-card"><div class="card-h"><div><h2>Sua semana</h2><p class="sub">O que vence até ${esc(dataBR(fim).slice(0, 5))}${itens.length ? ` · ${itens.length} ${itens.length === 1 ? 'tarefa' : 'tarefas'}` : ''}</p></div>${filtro}</div><div class="sem-lista">${lista}</div></div>
    <div class="card sem-card"><div class="card-h"><div><h2>Esperando o cliente</h2><p class="sub">${espera.length ? `${espera.length} ${espera.length === 1 ? 'aprovação' : 'aprovações'} sem resposta` : 'Tudo respondido'}</p></div></div><div class="sem-lista">${listaEsp}</div></div>
  </section>`;
}

const wave = '<svg class="wave" viewBox="0 0 120 54" fill="none" aria-hidden="true"><path d="M4 40c10-2 12-26 24-26s10 30 22 30 12-34 26-34 12 24 22 24 12-8 18-12" stroke="#23BB84" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/></svg>';

function gauge(pct) {
  const t = Math.PI * (1 - Math.min(100, pct) / 100);
  const x = 100 + 80 * Math.cos(t), y = 100 - 80 * Math.sin(t);
  return `<svg viewBox="0 0 200 112" role="img" aria-label="${pct}%"><path d="M20 100A80 80 0 0 1 180 100" fill="none" stroke="#F3EEE2" stroke-width="22" stroke-linecap="round"/>
    <path d="M20 100A80 80 0 0 1 ${x.toFixed(1)} ${y.toFixed(1)}" fill="none" stroke="#073F56" stroke-width="22" stroke-linecap="round"/></svg>`;
}

export default {
  titulo: () => `Oi, ${store.nomeUsuario() || 'Bôdhi'}`,
  sub: () => 'Sua semana primeiro; os números da operação logo abaixo.',

  render() {
    const m = metricas();
    const al = alertas();
    const todos = [...m.ativos, ...m.encerrando].sort((a, b) => b.mensalidade - a.mensalidade);
    const maxV = Math.max(1, ...todos.map((c) => c.mensalidade));
    const alturas = todos.slice(0, 6).map((c) => {
      const cls = c.status === 'encerrando' ? 'c' : c === m.maior ? 'p' : '';
      return `<i class="${cls}" style="height:${Math.max(14, Math.round((c.mensalidade / maxV) * 46))}px" title="${esc(c.nome)}"></i>`;
    }).join('');

    const potTxt = [
      m.potRec ? `${brl(m.potRec)}/mês recorrente` : '',
      m.potAvuMax ? (m.potAvuMin === m.potAvuMax ? brl(m.potAvuMax) : `${brl(m.potAvuMin)} a ${brl(m.potAvuMax)}`) + ' avulso' : '',
    ].filter(Boolean).join(' + ');

    const ren = m.renovacao;
    const cliRen = ren ? store.obter('cliente', ren.contrato.clienteId)?.nome || ren.contrato.contratanteNome : '';

    const encNota = m.encerrando.length
      ? `Com o fim de ${m.encerrando.map((c) => c.nome).join(' e ')}, a receita mensal passa de ${brl(m.mrrAgora)} para ${brl(m.mrr)}.`
      : `${m.ativos.length} clientes fixos hoje.`;

    const linhasBarra = todos.map((c) => `<div class="bar-row"><div class="bar-top"><span>${esc(c.nome)} ${c.status === 'encerrando' ? '<span class="chip warn" style="margin-left:6px">Encerrando</span>' : ''}</span><span>${brl(c.mensalidade)}</span></div>
      <div class="bar-track"><div class="bar-fill ${c.status === 'encerrando' ? 'stripe' : ''}" style="width:${Math.round((c.mensalidade / maxV) * 100)}%;${c.status === 'encerrando' ? '' : `background:${c === m.maior ? 'var(--petroleo)' : 'var(--verde)'}`}"></div></div></div>`).join('');

    const listaAl = al.slice(0, 6).map((a) => `<div class="li click" data-act="ir" data-rota="${a.rota}" data-ref="${esc(a.ref || '')}">
      <span class="li-ic ${a.tipo === 'warn' ? 'ic-coral' : a.tipo === 'info' ? 'ic-pet' : 'ic-graf'}">${ic(a.icone)}</span>
      <div class="li-t"><b>${esc(a.titulo)}</b><span>${esc(a.texto)}</span></div></div>`).join('');

    const listaProp = m.abertas.map((p) => {
      const f = faixaProposta(p);
      const valor = !f.max ? '' : f.min === f.max ? brl(f.max) : `${brl(f.min)} a ${brl(f.max)}`;
      return `<div class="li click" data-act="ir" data-rota="propostas" data-ref="${p.id}">
        <span class="li-ic ic-pet">${ic('send')}</span>
        <div class="li-t"><b>${esc(p.clienteNome)}</b><span>${esc(p.titulo)}</span></div>
        <div class="li-r"><b class="num" style="font:700 15px var(--ui)">${valor}${p.tipo === 'recorrente' ? '<small style="font:400 12px var(--ui);color:var(--ink-2)"> /mês</small>' : ''}</b></div></div>`;
    }).join('') || '<p class="lbl">Nenhuma proposta aguardando resposta.</p>';

    return `${semana()}<div class="grid">
      <div class="card stat">
        <div><div class="lbl">Receita recorrente</div><div class="big num">${brl(m.mrr)}<small style="font:400 13px var(--ui);color:var(--ink-2)"> /mês</small></div><div class="hint">${m.ativos.length} clientes fixos</div></div>
        <div class="minibars" aria-hidden="true">${alturas}</div>
      </div>
      <div class="card stat tone-verde">
        <div><div class="lbl">Clientes ativos</div><div class="big num">${m.ativos.length}</div><div class="hint">${esc(m.ativos.map((c) => c.nome).join(' e '))}</div></div>
        <span class="stat-ic">${ic('users')}</span>
      </div>
      <div class="card stat tone-creme">
        <div><div class="lbl">Propostas em aberto</div><div class="big num">${m.abertas.length}</div><div class="hint">${esc(potTxt || 'Sem valor em aberto')}</div></div>
        <span class="stat-ic">${ic('send')}</span>
      </div>
      <div class="card hl stat" style="align-items:flex-start">
        <div><div class="lbl">Próxima renovação</div>
          <div class="big num">${ren ? dataBR(ren.contrato.fim) : 'Sem datas'}</div>
          <div class="hint">${ren ? `${esc(cliRen)} · ${diasTxt(ren.dias)}` : 'Cadastre a vigência nos contratos'}</div></div>${wave}
      </div>

      <div class="card c2">
        <div class="card-h"><div><h2>Receita mensal por cliente</h2><p class="sub">Contratos fixos, do maior para o menor</p></div>
          <button class="btn sec sm" data-act="ir" data-rota="financeiro">Ver financeiro</button></div>
        ${linhasBarra || '<p class="lbl">Cadastre os clientes para ver a receita.</p>'}
        <div class="hintbox">${esc(encNota)}</div>
      </div>

      <div class="card">
        <h2>Concentração</h2><p class="sub">Peso do maior cliente</p>
        <div class="gauge">${gauge(m.maiorParte)}<div class="g-v num">${m.maiorParte}%</div>
          <div class="g-l">da receita recorrente vem de <b>${esc(m.maior?.nome || '')}</b></div>
          ${m.maiorParte >= 60 ? '<span class="chip warn" style="margin-top:12px">Atenção: depende muito de um cliente</span>' : '<span class="chip ok" style="margin-top:12px">Receita bem distribuída</span>'}
        </div>
      </div>

      <div class="card r2">
        <div class="card-h"><div><h2>Pede atenção agora</h2><p class="sub">${al.length ? `${al.length} ${al.length === 1 ? 'ponto' : 'pontos'} em aberto` : 'Tudo em dia'}</p></div></div>
        <div class="list">${listaAl || '<p class="lbl">Nada pendente por aqui.</p>'}</div>
      </div>

      <div class="card c2">
        <div class="card-h"><div><h2>Propostas em aberto</h2><p class="sub">Enviadas, aguardando retorno do cliente</p></div>
          <button class="btn pri sm" data-act="nova-proposta">${ic('plus')}Nova proposta</button></div>
        <div class="list">${listaProp}</div>
      </div>

      <div class="card" data-asaas-home>
        <h2>Cobranças no Asaas</h2><p class="sub">Pago, pendente e atrasado</p>
        <p class="lbl">Carregando…</p>
      </div>
    </div>`;
  },

  async montar(el) {
    const alvo = el.querySelector('[data-asaas-home]');
    if (!alvo) return;
    const r = await asaas.resumo();
    if (!alvo.isConnected) return;
    if (r.estado === 'conectado') {
      const t = r.totais || {};
      alvo.innerHTML = `<h2>Cobranças no Asaas</h2><p class="sub">Mês atual</p>
        <div class="list"><div class="li"><span class="li-ic ic-verde">${ic('check')}</span><div class="li-t"><b>Recebido</b></div><div class="li-r num"><b>${brl(t.recebido)}</b></div></div>
        <div class="li"><span class="li-ic ic-pet">${ic('calendar')}</span><div class="li-t"><b>A receber</b></div><div class="li-r num"><b>${brl(t.pendente)}</b></div></div>
        <div class="li"><span class="li-ic ic-coral">${ic('alert')}</span><div class="li-t"><b>Atrasado</b></div><div class="li-r num"><b>${brl(t.atrasado)}</b></div></div></div>`;
      return;
    }
    const msg = r.estado === 'sem-banco' ? 'Disponível quando o painel estiver no ar, com login das sócias.'
      : r.estado === 'erro' ? 'Não consegui falar com o Asaas agora. Tente de novo em instantes.'
      : 'Conecte o Asaas para ver aqui o que foi pago e o que está pendente.';
    alvo.innerHTML = `<h2>Cobranças no Asaas</h2><p class="sub">Pago, pendente e atrasado</p>
      <div style="display:flex;gap:14px;align-items:flex-start"><span class="li-ic ic-pet" style="width:44px;height:44px;font-size:22px;border-radius:50%;display:grid;place-items:center;flex:none">${ic('plug')}</span>
      <div><p style="font-size:14.5px">${esc(msg)}</p><button class="btn sec sm" style="margin-top:12px" data-act="ir" data-rota="financeiro">Ver como conectar</button></div></div>`;
  },

  acoes: {
    'semana-abrir': (el) => abrirTarefa(store.obter('conteudo', el.dataset.id)),
    'semana-quem': (el) => { try { localStorage.setItem(CHAVE_SEMANA, el.dataset.v); } catch { /* vale até recarregar */ } window.dispatchEvent(new Event('atualizar-tela')); },
  },
};
