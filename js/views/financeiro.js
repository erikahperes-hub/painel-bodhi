import { store } from '../store.js?v=235';
import { metricas, resumoMes, panoramaAno } from '../calc.js?v=235';
import { brl, esc, dataBR, toast, hojeISO, mesNome, norm, sum, debounce, baixar } from '../util.js?v=235';
import { ic, flor } from '../icons.js?v=235';
import { asaas } from '../asaas.js?v=235';
import { formulario } from '../ui.js?v=235';

const CORES = ['#073F56', '#23BB84', '#E96A6A', '#292B2D'];
const STATUS_PAG = { pago: ['ok', 'Pago'], pendente: ['info', 'Pendente'], atrasado: ['warn', 'Atrasado'], outro: ['mute', 'Outro'] };
const CAT_DESPESA = ['Ferramentas e assinaturas', 'Impostos e taxas', 'Contador', 'Equipamentos', 'Pró-labore', 'Freelancers e parceiros', 'Anúncios', 'Cursos e eventos', 'Materiais e compras', 'Deslocamento', 'Alimentação', 'Tarifas bancárias', 'Outros'];
const CAT_RECEITA = ['Mensalidade', 'Projeto avulso', 'Recebimento de cliente', 'Outros'];

let mes = null;
let ano = null;
const anoAtual = () => Number(hojeISO().slice(0, 4));
const ymAtual = () => hojeISO().slice(0, 7);
const ym = () => mes || ymAtual();
const rotuloMes = (s) => { const [a, m] = s.split('-').map(Number); const nome = mesNome(m - 1); return `${nome[0].toUpperCase()}${nome.slice(1)} de ${a}`; };
const somaMes = (s, n) => { const [a, m] = s.split('-').map(Number); const d = new Date(a, m - 1 + n, 1); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`; };
const trocarMes = (n) => { mes = somaMes(ym(), n); window.dispatchEvent(new HashChangeEvent('hashchange')); };

function donut(itens, total) {
  const C = 439.82;
  let acc = 0;
  const segs = itens.map((it, i) => {
    const len = (it.valor / total) * C;
    const s = `<circle cx="90" cy="90" r="70" fill="none" stroke="${CORES[i % CORES.length]}" stroke-width="22" stroke-linecap="butt" stroke-dasharray="${Math.max(0, len - 3).toFixed(1)} ${C}" stroke-dashoffset="${(-acc).toFixed(1)}" transform="rotate(-90 90 90)"/>`;
    acc += len;
    return s;
  }).join('');
  return `<svg viewBox="0 0 180 180" role="img" aria-label="Receita por cliente"><circle cx="90" cy="90" r="70" fill="none" stroke="#F3EEE2" stroke-width="22"/>${segs}</svg>`;
}

function abrirLancamento(tipo, l = null) {
  const cats = tipo === 'despesa' ? CAT_DESPESA : CAT_RECEITA;
  const clientes = store.todos('cliente').filter((c) => c.status !== 'inativo').map((c) => ({ v: c.id, t: c.nome }));
  formulario({
    titulo: l ? `Editar ${tipo}` : `Nova ${tipo}`,
    subtitulo: tipo === 'despesa' ? 'Registre o que a Bôdhi paga para funcionar.' : 'Receitas além das mensalidades dos contratos, como projetos avulsos.',
    campos: [
      { nome: 'descricao', rotulo: 'Descrição', obrigatorio: true, cheio: true, placeholder: tipo === 'despesa' ? 'Assinatura do Canva, imposto, freelancer…' : 'Storymaker de casamento…' },
      { nome: 'valor', rotulo: 'Valor (R$)', tipo: 'dinheiro', obrigatorio: true },
      { nome: 'data', rotulo: 'Data', tipo: 'data', obrigatorio: true },
      { nome: 'categoria', rotulo: 'Categoria', tipo: 'select', opcoes: cats.map((c) => ({ v: c, t: c })) },
      { nome: 'status', rotulo: 'Situação', tipo: 'select', opcoes: [{ v: 'pendente', t: 'Pendente' }, { v: 'pago', t: tipo === 'despesa' ? 'Pago' : 'Recebido' }] },
      { nome: 'clienteId', rotulo: tipo === 'despesa' ? 'Custo de um cliente (opcional)' : 'Cliente (opcional)', tipo: 'select', cheio: true, opcoes: [{ v: '', t: 'Nenhum' }, ...clientes],
        ajuda: tipo === 'despesa' ? 'Se a despesa é de um cliente específico, marque aqui para ver a margem dele.' : '' },
      { nome: 'recorrente', rotulo: tipo === 'despesa' ? 'Despesa fixa: se repete todo mês' : 'Se repete todo mês', tipo: 'checkbox', cheio: true },
      { nome: 'ate', rotulo: 'Última vez (opcional)', tipo: 'data', ajuda: 'Só para os que se repetem todo mês.' },
      { nome: 'obs', rotulo: 'Observações', tipo: 'area', cheio: true, linhas: 2 },
    ],
    valores: l || { data: hojeISO().slice(0, 8) + '01', status: 'pendente', categoria: cats[0], recorrente: false },
    async aoSalvar(v) {
      await store.salvar('lancamento', { ...(l || {}), ...v, tipo, ate: v.recorrente ? v.ate : '' });
      toast(tipo === 'despesa' ? 'Despesa salva' : 'Receita salva');
    },
    aoExcluir: l ? async (m) => {
      await store.remover('lancamento', l.id);
      m.fechar();
      toast('Lançamento excluído');
    } : null,
  });
}

function linhaLanc(l) {
  const desp = l.tipo === 'despesa';
  const cli = (l.clienteId ? store.obter('cliente', l.clienteId)?.nome : '') || l.clienteNome || '';
  const meta = [l.categoria, l.recorrente ? 'todo mês' : dataBR(l.data), cli, l.conta].filter(Boolean).join(' · ');
  const st = l.recorrente ? '<span class="chip mute">Fixa</span>' : l.status === 'pago' ? `<span class="chip ok">${desp ? 'Pago' : 'Recebido'}</span>` : '<span class="chip info">Pendente</span>';
  return `<div class="li"><span class="li-ic ${desp ? 'ic-coral' : 'ic-verde'}">${ic(desp ? 'receipt' : 'wallet')}</span>
    <div class="li-t"><b>${esc(l.descricao)}</b><span>${esc(meta)}</span></div>
    <div class="li-r"><b class="num" style="font:700 15px var(--ui)">${brl(l.valor)}</b><br>${st}</div>
    ${!l.recorrente && l.status !== 'pago' ? `<button class="btn ghost sm" data-act="pagar-lanc" data-id="${l.id}" aria-label="Marcar como ${desp ? 'pago' : 'recebido'}" title="Marcar como ${desp ? 'pago' : 'recebido'}">${ic('check')}</button>` : ''}
    <button class="btn ghost sm" data-act="editar-lanc" data-id="${l.id}" aria-label="Editar">${ic('edit')}</button></div>`;
}

function cartaoAsaas(r) {
  const cab = (acoes = '') => `<div class="card-h"><div><h2>Cobranças no Asaas</h2><p class="sub">O que foi pago e o que está pendente</p></div><div class="actions">${acoes}</div></div>`;
  if (r.estado === 'conectado') {
    const t = r.totais || {};
    const pags = (r.pagamentos || []).slice(0, 12);
    return `${cab(`<button class="btn ghost sm" data-act="asaas-atualizar" aria-label="Atualizar">${ic('refresh')}</button><button class="btn pri sm" data-act="nova-cobranca">${ic('plus')}Nova cobrança</button>`)}
      <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:10px;margin-bottom:8px">
        <div class="hintbox" style="margin:0;background:var(--verde-s)"><div class="k lbl">Recebido</div><b class="num" style="font:700 18px var(--ui);color:var(--verde-ink)">${brl(t.recebido)}</b></div>
        <div class="hintbox" style="margin:0;background:var(--pet-s)"><div class="k lbl">A receber</div><b class="num" style="font:700 18px var(--ui);color:var(--petroleo)">${brl(t.pendente)}</b></div>
        <div class="hintbox" style="margin:0;background:var(--coral-s)"><div class="k lbl">Atrasado</div><b class="num" style="font:700 18px var(--ui);color:var(--coral-ink)">${brl(t.atrasado)}</b></div></div>
      <div class="list">${pags.map((p) => { const s = STATUS_PAG[p.status] || STATUS_PAG.outro;
        return `<div class="li"><span class="li-ic ${p.status === 'pago' ? 'ic-verde' : p.status === 'atrasado' ? 'ic-coral' : 'ic-pet'}">${ic('receipt')}</span><div class="li-t"><b>${esc(p.cliente || 'Cliente')}</b><span>${esc(p.descricao || 'Cobrança')} · vence ${dataBR(p.vencimento)}</span></div>
        <div class="li-r"><b class="num" style="font:700 15px var(--ui)">${brl(p.valor)}</b><br><span class="chip ${s[0]}" style="margin-top:4px">${s[1]}</span></div></div>`; }).join('') || '<p class="lbl">Nenhuma cobrança neste período.</p>'}</div>`;
  }
  const msg = {
    'sem-banco': 'A conexão com o Asaas funciona quando o painel está no ar, com login das sócias. Aqui, no modo local, ela fica desligada.',
    'nao-configurado': 'A chave do Asaas ainda não foi guardada no servidor. Quando for, aqui aparecem o que foi pago, o que está pendente e o que atrasou.',
    erro: 'Não consegui falar com o Asaas agora. Confira a chave e tente de novo.',
  }[r.estado] || '';
  return `${cab(r.estado === 'erro' ? `<button class="btn sec sm" data-act="asaas-atualizar">${ic('refresh')}Tentar de novo</button>` : '')}
    <div style="display:flex;gap:16px;align-items:flex-start"><span class="li-ic ic-pet" style="width:48px;height:48px;font-size:24px;border-radius:50%;display:grid;place-items:center;flex:none">${ic('plug')}</span>
    <div><p>${esc(msg)}</p><p class="lbl" style="margin-top:8px">Passo a passo no arquivo LEIA-ME.md, seção “Passo 4: conectar o Asaas”. A chave nunca fica exposta no site.</p></div></div>`;
}

function blocoCategorias(r) {
  const cats = Object.entries(r.porCategoria).sort((a, b) => b[1] - a[1]);
  if (cats.length < 2) return '';
  return `<div class="list" style="margin-bottom:4px">${cats.map(([c, v]) => `<div class="li click" data-act="filtrar-cat-mes" data-cat="${esc(c)}" data-ym="${r.ym}" title="Ver os lançamentos"><span class="li-ic ic-coral">${ic('receipt')}</span><div class="li-t"><b>${esc(c)}</b><span>${Math.round((v / r.custos) * 100)}% das despesas</span></div><div class="li-r"><b class="num" style="font:700 15px var(--ui)">${brl(v)}</b></div></div>`).join('')}</div>`;
}

/* ---------- Abas: Visão do ano, Lançamentos, Mês ---------- */
let aba = 'ano';
const FILTRO_VAZIO = { q: '', ano: '', mes: '', tipo: '', cat: '', quem: '', conta: '' };
let f = { ...FILTRO_VAZIO };
let limite = 150;
const redesenhar = () => window.dispatchEvent(new Event('atualizar-tela'));
const MES_CURTO = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
const nomeMesCap = (ym) => { const n = mesNome(Number(ym.slice(5)) - 1); return n[0].toUpperCase() + n.slice(1); };
const ENTRA = { receita: true, aporte: true };
const ROT_TIPO = { receita: 'Receita', despesa: 'Despesa', retirada: 'Retirada das sócias', aporte: 'Aporte das sócias' };
const quemDe = (l) => (l.clienteId && store.obter('cliente', l.clienteId)?.nome) || l.clienteNome || '';

function anosComDados() {
  const s = new Set(store.todos('lancamento').map((l) => Number(String(l.data || '').slice(0, 4))).filter(Boolean));
  s.add(anoAtual());
  return [...s].filter((a) => a <= anoAtual()).sort((x, y) => x - y);
}

function irLancamentos(filtro) {
  f = { ...FILTRO_VAZIO, ...filtro };
  limite = 150;
  aba = 'lanc';
  redesenhar();
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

/* Gráfico de barras: receita e despesa de cada mês. Cada mês é clicável. */
function grafico(p) {
  const W = 960, H = 250, topo = 18, base = 210, larg = W / 12;
  const max = Math.max(1, ...p.meses.map((r) => Math.max(r.receita, r.custos)));
  const y = (v) => base - (v / max) * (base - topo);
  const linhas = [0.25, 0.5, 0.75, 1].map((k) => `<line x1="0" x2="${W}" y1="${y(max * k).toFixed(1)}" y2="${y(max * k).toFixed(1)}" stroke="rgba(41,43,45,.08)"/>`).join('');
  const grupos = Array.from({ length: 12 }, (_, i) => {
    const ym = `${p.ano}-${String(i + 1).padStart(2, '0')}`;
    const r = p.meses.find((x) => x.ym === ym);
    const x0 = i * larg + larg * 0.18, bw = larg * 0.3;
    const rot = `<text x="${(i * larg + larg / 2).toFixed(1)}" y="${base + 22}" text-anchor="middle" font-size="13" fill="${r ? '#292B2D' : 'rgba(41,43,45,.35)'}" font-weight="${r ? 700 : 400}">${MES_CURTO[i]}</text>`;
    if (!r) return rot;
    const est = !r.realizado;
    return `<g class="fin-g" data-act="ver-mes" data-ym="${ym}"><title>${nomeMesCap(ym)}: receita ${brl(r.receita)}, despesas ${brl(r.custos)}, resultado ${brl(r.resultado)}${r.semDados ? ' (sem extrato)' : est ? ' (estimado)' : ''}</title>
      <rect x="${i * larg}" y="0" width="${larg}" height="${H}" fill="transparent"/>
      <rect x="${x0.toFixed(1)}" y="${y(r.receita).toFixed(1)}" width="${bw.toFixed(1)}" height="${(base - y(r.receita)).toFixed(1)}" rx="5" fill="#23BB84" ${est ? 'fill-opacity=".35"' : ''}/>
      <rect x="${(x0 + bw + 4).toFixed(1)}" y="${y(r.custos).toFixed(1)}" width="${bw.toFixed(1)}" height="${(base - y(r.custos)).toFixed(1)}" rx="5" fill="#E96A6A" ${est ? 'fill-opacity=".35"' : ''}/>${rot}</g>`;
  }).join('');
  return `<div class="fin-graf"><svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Receita e despesas por mês">${linhas}<line x1="0" x2="${W}" y1="${base}" y2="${base}" stroke="rgba(41,43,45,.2)"/>${grupos}</svg></div>
    <div class="fin-leg"><span><i style="background:var(--verde)"></i>Receita</span><span><i style="background:var(--coral)"></i>Despesas</span><span class="lbl">Toque em um mês para ver o detalhe</span></div>`;
}

function linhaClicavel({ act, dados, titulo, sub, valor, pct, cor }) {
  const attrs = Object.entries(dados).map(([k, v]) => `data-${k}="${esc(v)}"`).join(' ');
  return `<button class="fin-li" data-act="${act}" ${attrs}><div class="fin-li-t"><b>${esc(titulo)}</b><span>${esc(sub)}</span></div>
    <div class="fin-li-r"><b class="num">${brl(valor)}</b><div class="fin-mini ${cor}"><i style="width:${Math.max(3, pct).toFixed(1)}%"></i></div></div><span class="fin-li-seta">${ic('chev')}</span></button>`;
}

function abaAno() {
  const a = ano || anoAtual();
  const p = panoramaAno(a);
  const lancsAno = store.todos('lancamento').filter((l) => String(l.data || '').startsWith(String(a)));
  const anos = anosComDados();
  const seletor = `<div class="seg" role="tablist" aria-label="Ano">${anos.map((x) => `<button class="seg-b ${x === a ? 'on' : ''}" data-act="escolher-ano" data-ano="${x}">${x}</button>`).join('')}</div>`;
  if (!p.meses.some((r) => r.receita || r.custos)) {
    return `${seletor}<div class="card"><div class="empty" style="padding:32px 8px">${flor()}<h2 style="font-size:17px">Ainda não há movimentação de ${a} no painel</h2><p>Os números entram quando o arquivo de extratos é carregado em Configurações, “Restaurar de um backup”.</p></div></div>`;
  }
  const totCat = p.categorias.reduce((s, [, v]) => s + v, 0) || 1;
  const maxCat = p.categorias[0]?.[1] || 1;
  const cats = p.categorias.map(([c, v]) => linhaClicavel({ act: 'filtrar-cat', dados: { cat: c, ano: a }, titulo: c, sub: `${Math.round((v / totCat) * 100)}% das despesas · ${lancsAno.filter((l) => l.tipo === 'despesa' && (l.categoria || 'Outros') === c).length} lançamentos`, valor: v, pct: (v / maxCat) * 100, cor: 'coral' })).join('');
  const clientes = p.clientes.filter(([, v]) => v > 0);
  const maxCli = clientes[0]?.[1] || 1;
  const linhaCli = ([n, v]) => linhaClicavel({ act: 'filtrar-quem', dados: { quem: n, ano: a }, titulo: n, sub: `${Math.round((v / (p.receita || 1)) * 100)}% da receita · ${lancsAno.filter((l) => l.tipo === 'receita' && quemDe(l) === n).length} pagamentos`, valor: v, pct: (v / maxCli) * 100, cor: 'verde' });
  const cli = clientes.slice(0, 8).map(linhaCli).join('') + (clientes.length > 8 ? `<details class="fin-mais"><summary>Ver todos os ${clientes.length} clientes</summary>${clientes.slice(8).map(linhaCli).join('')}</details>` : '');
  const contas = {};
  for (const l of lancsAno) {
    const k = l.conta || 'Lançado à mão';
    const c = (contas[k] ||= { entra: 0, sai: 0, n: 0 });
    if (ENTRA[l.tipo]) c.entra += l.valor; else c.sai += l.valor;
    c.n++;
  }
  const blocosConta = Object.entries(contas).sort((x, y) => y[1].n - x[1].n).map(([k, c]) => `<button class="fin-conta" data-act="filtrar-conta" data-conta="${esc(k)}" data-ano="${a}"><b>${esc(k)}</b><span>${c.n} lançamentos</span>
    <div class="fin-conta-v"><span class="ent num">+ ${brl(c.entra)}</span><span class="sai num">− ${brl(c.sai)}</span></div></button>`).join('');
  const linhas = p.meses.map((r) => `<tr class="click" data-act="ver-mes" data-ym="${r.ym}"><td>${esc(nomeMesCap(r.ym))}${r.semDados ? ' <span class="chip mute">sem extrato</span>' : r.realizado ? '' : ' <span class="chip info">estimado</span>'}</td>
    <td class="num">${brl(r.receita)}</td><td class="num">${brl(r.custos)}</td><td class="num" style="${r.resultado < 0 ? 'color:var(--coral-ink)' : ''}">${brl(r.resultado)}</td><td class="num">${r.receita ? r.margem + '%' : '–'}</td><td class="num">${brl(r.retiradas - r.aportes)}</td></tr>`).join('');
  return `${seletor}<div class="grid">
    <div class="card hl stat"><div><div class="lbl">Receita em ${a}</div><div class="big num">${brl(p.receita)}</div><div class="hint">${p.realizados} ${p.realizados === 1 ? 'mês fechado' : 'meses fechados'} com extrato</div></div></div>
    <div class="card stat tone-coral"><div><div class="lbl">Despesas em ${a}</div><div class="big num">${brl(p.custos)}</div><div class="hint">Média de ${brl(p.custos / (p.meses.length || 1))} por mês</div></div><span class="stat-ic">${ic('receipt')}</span></div>
    <div class="card stat tone-verde"><div><div class="lbl">Resultado</div><div class="big num" style="${p.resultado < 0 ? 'color:var(--coral-ink)' : ''}">${brl(p.resultado)}</div><div class="hint">Margem de ${p.margem}%</div></div><span class="stat-ic">${ic('wallet')}</span></div>
    <div class="card stat tone-creme"><div><div class="lbl">Retiradas das sócias</div><div class="big num">${brl(p.retiradas - p.aportes)}</div><div class="hint">Fora de receita e despesa</div></div><span class="stat-ic">${ic('users')}</span></div>

    <div class="card c4"><div class="card-h"><div><h2>Mês a mês</h2><p class="sub">Receita e despesas de cada mês de ${a}</p></div><button class="btn sec sm" data-act="filtrar-ano" data-ano="${a}">${ic('receipt')}Ver todos os lançamentos</button></div>
      ${grafico(p)}
      <div class="fin-tabela"><table><thead><tr><th>Mês</th><th>Receita</th><th>Despesas</th><th>Resultado</th><th>Margem</th><th>Retiradas</th></tr></thead><tbody>${linhas}</tbody>
      <tfoot><tr><td>Total</td><td class="num">${brl(p.receita)}</td><td class="num">${brl(p.custos)}</td><td class="num">${brl(p.resultado)}</td><td class="num">${p.receita ? p.margem + '%' : '–'}</td><td class="num">${brl(p.retiradas - p.aportes)}</td></tr></tfoot></table></div></div>

    <div class="card c2"><div class="card-h"><div><h2>Para onde foi o dinheiro</h2><p class="sub">Despesas por categoria. Toque para ver cada lançamento.</p></div></div>
      <div class="fin-lista">${cats || '<p class="lbl">Sem despesas neste ano.</p>'}</div></div>
    <div class="card c2"><div class="card-h"><div><h2>Quem pagou</h2><p class="sub">Receita por cliente. Toque para ver os pagamentos.</p></div></div>
      <div class="fin-lista">${cli || '<p class="lbl">Sem receitas neste ano.</p>'}</div></div>
    ${blocosConta ? `<div class="card c4"><div class="card-h"><div><h2>Por conta</h2><p class="sub">Entradas e saídas de cada conta em ${a}</p></div></div><div class="fin-contas">${blocosConta}</div></div>` : ''}
  </div>`;
}

/* ---------- Lançamentos: consulta com filtros ---------- */
function filtrados() {
  const q = norm(f.q);
  return store.todos('lancamento').filter((l) => {
    const d = String(l.data || '');
    if (f.ano && !d.startsWith(f.ano)) return false;
    if (f.mes && d.slice(5, 7) !== f.mes) return false;
    if (f.tipo === 'retiradas' ? !['retirada', 'aporte'].includes(l.tipo) : f.tipo && l.tipo !== f.tipo) return false;
    if (f.cat && (l.categoria || 'Outros') !== f.cat) return false;
    if (f.quem && quemDe(l) !== f.quem) return false;
    if (f.conta && (l.conta || 'Lançado à mão') !== f.conta) return false;
    if (q && !norm([l.descricao, l.categoria, quemDe(l), l.obs, l.conta, brl(l.valor)].join(' ')).includes(q)) return false;
    return true;
  }).sort((a, b) => String(b.data).localeCompare(String(a.data)) || b.valor - a.valor);
}

function htmlResultados() {
  const lista = filtrados();
  const ent = sum(lista.filter((l) => l.tipo === 'receita').map((l) => l.valor));
  const sai = sum(lista.filter((l) => l.tipo === 'despesa').map((l) => l.valor));
  const ret = sum(lista.filter((l) => l.tipo === 'retirada').map((l) => l.valor)) - sum(lista.filter((l) => l.tipo === 'aporte').map((l) => l.valor));
  let mesAtual = '';
  const linhas = lista.slice(0, limite).map((l) => {
    const m = String(l.data).slice(0, 7);
    const cab = m !== mesAtual ? `<tr class="fin-sep"><td colspan="6">${esc(nomeMesCap(m))} de ${m.slice(0, 4)}</td></tr>` : '';
    mesAtual = m;
    const entra = ENTRA[l.tipo];
    return `${cab}<tr class="click" data-act="editar-lanc" data-id="${esc(l.id)}"><td>${dataBR(l.data)}</td>
      <td class="fin-desc"><b>${esc(l.descricao)}</b>${l.obs ? `<small>${esc(l.obs)}</small>` : ''}</td>
      <td><span class="chip ${l.tipo === 'despesa' ? 'mute' : l.tipo === 'receita' ? 'ok' : 'info'}">${esc(l.tipo === 'despesa' || l.tipo === 'receita' ? (l.categoria || 'Outros') : ROT_TIPO[l.tipo])}</span></td>
      <td>${esc(quemDe(l)) || '<span class="lbl">–</span>'}</td><td>${esc(l.conta || 'Lançado à mão')}</td>
      <td class="num" style="color:${entra ? 'var(--verde-ink)' : l.tipo === 'despesa' ? 'var(--coral-ink)' : 'var(--ink)'};font-weight:700">${entra ? '+' : '−'} ${brl(l.valor)}</td></tr>`;
  }).join('');
  return `<div class="fin-tot">
      <div><span class="lbl">Receitas</span><b class="num" style="color:var(--verde-ink)">${brl(ent)}</b></div>
      <div><span class="lbl">Despesas</span><b class="num" style="color:var(--coral-ink)">${brl(sai)}</b></div>
      <div><span class="lbl">Resultado</span><b class="num">${brl(ent - sai)}</b></div>
      <div><span class="lbl">Retiradas das sócias</span><b class="num">${brl(ret)}</b></div>
      <div><span class="lbl">Lançamentos</span><b class="num">${lista.length}</b></div></div>
    ${lista.length ? `<div class="fin-tabela fin-lanc"><table><thead><tr><th>Data</th><th>Descrição</th><th>Categoria</th><th>Cliente</th><th>Conta</th><th>Valor</th></tr></thead><tbody>${linhas}</tbody></table></div>
    ${lista.length > limite ? `<div style="text-align:center;margin-top:12px"><button class="btn sec" data-act="mais-lanc">Mostrar mais (${lista.length - limite} restantes)</button></div>` : ''}`
    : `<div class="empty" style="padding:28px 8px">${flor()}<h2 style="font-size:17px">Nada encontrado</h2><p>Mude os filtros ou limpe a busca.</p></div>`}`;
}

function abaLancamentos() {
  const todos = store.todos('lancamento');
  const opc = (vals, atual, vazio) => `<option value="">${vazio}</option>` + vals.map(([v, t]) => `<option value="${esc(v)}" ${v === atual ? 'selected' : ''}>${esc(t)}</option>`).join('');
  const uniq = (fn) => [...new Set(todos.map(fn).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'pt'));
  const anos = anosComDados().reverse().map((a) => [String(a), String(a)]);
  const meses = MES_CURTO.map((_, i) => [String(i + 1).padStart(2, '0'), nomeMesCap(`2000-${String(i + 1).padStart(2, '0')}`)]);
  const algum = Object.entries(f).some(([k, v]) => v && k !== 'q') || f.q;
  return `<div class="card"><div class="hi-filtros fin-filtros">
      <input type="search" id="fin-busca" placeholder="Buscar: descrição, cliente, fornecedor, valor…" value="${esc(f.q)}" aria-label="Buscar lançamentos">
      <select data-filtro="ano" aria-label="Ano">${opc(anos, f.ano, 'Todos os anos')}</select>
      <select data-filtro="mes" aria-label="Mês">${opc(meses, f.mes, 'Todos os meses')}</select>
      <select data-filtro="tipo" aria-label="Tipo">${opc([['receita', 'Receitas'], ['despesa', 'Despesas'], ['retiradas', 'Retiradas e aportes']], f.tipo, 'Tudo')}</select>
      <select data-filtro="cat" aria-label="Categoria">${opc(uniq((l) => l.categoria || 'Outros').map((c) => [c, c]), f.cat, 'Todas as categorias')}</select>
      <select data-filtro="quem" aria-label="Cliente">${opc(uniq(quemDe).map((c) => [c, c]), f.quem, 'Todos os clientes')}</select>
      <select data-filtro="conta" aria-label="Conta">${opc(uniq((l) => l.conta || 'Lançado à mão').map((c) => [c, c]), f.conta, 'Todas as contas')}</select>
      ${algum ? `<button class="btn ghost sm" data-act="limpar-filtros">Limpar filtros</button>` : ''}
      <button class="btn sec sm" data-act="baixar-csv">${ic('download')}Baixar planilha</button>
    </div><div id="fin-res">${htmlResultados()}</div></div>`;
}

const cabeca = {
  titulo: () => 'Financeiro',
  sub: () => 'Receitas, despesas e resultado da Bôdhi Marketing, mês a mês e ano a ano.',

  render() {
    const abas = [['ano', 'Visão do ano'], ['lanc', 'Lançamentos'], ['mes', 'Mês a mês']];
    const topo = `<div class="toolbar fin-topo"><div class="seg" role="tablist">${abas.map(([k, t]) => `<button class="seg-b ${aba === k ? 'on' : ''}" role="tab" aria-selected="${aba === k}" data-act="fin-aba" data-aba="${k}">${t}</button>`).join('')}</div>
      <div class="actions"><button class="btn sec" data-act="nova-receita">${ic('plus')}Receita</button><button class="btn pri" data-act="nova-despesa">${ic('plus')}Despesa</button></div></div>`;
    return topo + (aba === 'ano' ? abaAno() : aba === 'lanc' ? abaLancamentos() : abaMes());
  },
};

function abaMes() {
    const s = ym();
    const r = resumoMes(s);
    const m = metricas();
    const itens = m.ativos.map((c) => ({ nome: c.nome, valor: c.mensalidade }));
    const legenda = itens.map((it, i) => `<div class="lg"><span class="sw" style="background:${CORES[i % CORES.length]}"></span><div><b>${esc(it.nome)}</b><small class="num">${brl(it.valor)} por mês</small></div><span class="pct num">${Math.round((it.valor / m.mrr) * 100)}%</span></div>`).join('');
    const negativo = r.resultado < 0;

    const mensalidades = r.fixos.map((c) => `<div class="li click" data-act="ir" data-rota="clientes" data-ref="${c.id}"><span class="li-ic ic-verde">${ic('users')}</span>
      <div class="li-t"><b>Mensalidade, ${esc(c.nome)}</b><span>Contrato${c.status === 'encerrando' ? ' · encerrando' : ''}</span></div>
      <div class="li-r"><b class="num" style="font:700 15px var(--ui)">${brl(c.mensalidade)}</b><br><span class="chip ${c.status === 'encerrando' ? 'warn' : 'mute'}">${c.status === 'encerrando' ? 'Encerrando' : 'Contrato'}</span></div></div>`).join('');

    const resultadoCli = r.porCliente.map((x) => `<div class="li"><span class="li-ic ic-pet">${ic('users')}</span>
      <div class="li-t"><b>${esc(x.nome)}</b><span>Receita ${brl(x.receita)} · custos atribuídos ${brl(x.custo)}</span></div>
      <div class="li-r"><b class="num" style="font:700 15px var(--ui)">${brl(x.resultado)}</b><br><span class="chip ${x.resultado >= 0 ? 'ok' : 'warn'}">${x.margem}% de margem</span></div></div>`).join('');

    return `<div class="toolbar">
      <div class="mes"><button class="iconbtn" data-act="mes-anterior" aria-label="Mês anterior"><span style="display:grid;transform:scaleX(-1)">${ic('chev')}</span></button>
        <b>${esc(rotuloMes(s))}</b><button class="iconbtn" data-act="mes-proximo" aria-label="Próximo mês">${ic('chev')}</button>
        ${s !== ymAtual() ? '<button class="btn ghost sm" data-act="mes-hoje">Mês atual</button>' : ''}</div>
      <button class="btn sec sm" data-act="filtrar-mes" data-ym="${s}">${ic('receipt')}Ver lançamentos do mês</button>
    </div>

    <div class="grid">
      <div class="card hl stat" style="align-items:flex-start"><div><div class="lbl">Receita do mês</div><div class="big num">${brl(r.receita)}</div><div class="hint">${r.realizado ? 'O que entrou de verdade, pelos extratos' : `Mensalidades ${brl(r.receitaFixa)}${r.receita - r.receitaFixa ? ` + extras ${brl(r.receita - r.receitaFixa)}` : ''}`}</div></div></div>
      <div class="card stat tone-coral"><div><div class="lbl">Despesas do mês</div><div class="big num">${brl(r.custos)}</div><div class="hint">Fixas ${brl(r.fixas)} · variáveis ${brl(r.variaveis)}</div></div><span class="stat-ic">${ic('receipt')}</span></div>
      <div class="card stat tone-verde"><div><div class="lbl">Resultado</div><div class="big num" style="${negativo ? 'color:var(--coral-ink)' : ''}">${brl(r.resultado)}</div><div class="hint">Receitas menos despesas${r.retiradas ? ` · retiradas das sócias ${brl(r.retiradas - r.aportes)}` : ''}</div></div><span class="stat-ic">${ic('wallet')}</span></div>
      <div class="card stat tone-creme"><div><div class="lbl">Margem</div><div class="big num">${r.receita ? r.margem + '%' : '–'}</div><div class="hint">Quanto sobra de cada real que entra</div></div><span class="stat-ic">${ic('bars')}</span></div>

      <div class="card c2">
        <div class="card-h"><div><h2>Receitas do mês</h2><p class="sub">${r.realizado ? 'Recebimentos de clientes no banco e no Asaas' : 'Mensalidades dos contratos e receitas extras'}</p></div><button class="btn sec sm" data-act="nova-receita">${ic('plus')}Receita</button></div>
        <div class="list">${mensalidades}${r.receitasExtras.map(linhaLanc).join('') || ''}</div>
        ${!r.fixos.length && !r.receitasExtras.length ? '<p class="lbl">Nenhuma receita neste mês.</p>' : ''}
        <div class="hintbox">${r.realizado ? 'Mês fechado: a receita vem dos extratos importados, não das mensalidades dos contratos.' : 'Os valores das mensalidades vêm da ficha de cada cliente. Para mudar, use “Editar ficha” em Clientes.'}</div>
      </div>

      <div class="card c2">
        <div class="card-h"><div><h2>Despesas do mês</h2><p class="sub">Fixas se repetem todo mês; as outras valem só para este mês</p></div><button class="btn pri sm" data-act="nova-despesa">${ic('plus')}Despesa</button></div>
        ${r.despesas.length ? `${blocoCategorias(r)}${r.realizado && r.despesas.length > 8 ? `<details class="ft-mais" style="margin-top:10px"><summary>Ver os ${r.despesas.length} lançamentos</summary><div class="list">${r.despesas.map(linhaLanc).join('')}</div></details>` : `<div class="list">${r.despesas.map(linhaLanc).join('')}</div>`}` : `<div class="empty" style="padding:24px 8px">${flor()}<h2 style="font-size:17px">Nenhuma despesa registrada</h2><p>Comece pelas fixas: ferramentas, impostos, contador e pró-labore. Assim o resultado mostra o lucro de verdade.</p><button class="btn pri sm" data-act="nova-despesa">${ic('plus')}Registrar despesa</button></div>`}
      </div>

      <div class="card c2"><h2>Receita por cliente</h2><p class="sub">Participação de cada contrato fixo</p>
        ${m.mrr ? `<div class="row-flex"><div class="donut">${donut(itens, m.mrr)}<div class="d-c"><b class="num">${brl(m.mrr)}</b><span>por mês</span></div></div><div class="legend">${legenda}</div></div>` : '<p class="lbl">Cadastre clientes com valor mensal.</p>'}
        <div class="hintbox">Ticket médio ${brl(m.ticket)} por cliente${m.maior ? ` · maior contrato: ${esc(m.maior.nome)} (${m.maiorParte}% da receita fixa${m.maiorParte >= 60 ? ', atenção: depende muito de um cliente' : ''})` : ''}.${m.encerrando.length ? ` ${esc(m.encerrando.map((c) => `${c.nome} contribuiu ${brl(c.mensalidade)} por mês`).join('; '))} até o encerramento e não entra na receita recorrente.` : ''}</div>
      </div>
      <div class="card c2" data-asaas><p class="lbl">Carregando…</p></div>

      <div class="card c4"><h2>Resultado por cliente</h2><p class="sub">Receita menos as despesas atribuídas a cada cliente em ${esc(rotuloMes(s))}</p>
        <div class="list">${resultadoCli || '<p class="lbl">Sem clientes com receita neste mês.</p>'}</div>
        <div class="hintbox">Ao registrar uma despesa, escolha “Custo de um cliente” para ver a margem real de cada um.</div>
      </div>
    </div>`;
}

const tela = {

  async montar(el, forcar = false) {
    const res = el.querySelector('#fin-res');
    if (res) {
      const atualizar = () => { limite = 150; res.innerHTML = htmlResultados(); };
      el.querySelector('#fin-busca')?.addEventListener('input', debounce((e) => { f.q = e.target.value; atualizar(); }, 180));
      el.querySelectorAll('[data-filtro]').forEach((sel) => sel.addEventListener('change', () => { f[sel.dataset.filtro] = sel.value; redesenhar(); }));
    }
    const alvo = el.querySelector('[data-asaas]');
    if (!alvo) return;
    const r = await asaas.resumo(forcar);
    if (alvo.isConnected) alvo.innerHTML = cartaoAsaas(r);
  },

  acoes: {
    'mes-anterior': () => trocarMes(-1),
    'mes-proximo': () => trocarMes(1),
    'mes-hoje': () => { mes = null; window.dispatchEvent(new HashChangeEvent('hashchange')); },
    'ver-mes': (el) => { mes = el.dataset.ym; aba = 'mes'; redesenhar(); window.scrollTo({ top: 0, behavior: 'smooth' }); },
    'fin-aba': (el) => { aba = el.dataset.aba; redesenhar(); },
    'escolher-ano': (el) => { ano = Number(el.dataset.ano); redesenhar(); },
    'filtrar-cat': (el) => irLancamentos({ ano: el.dataset.ano, tipo: 'despesa', cat: el.dataset.cat }),
    'filtrar-quem': (el) => irLancamentos({ ano: el.dataset.ano, tipo: 'receita', quem: el.dataset.quem }),
    'filtrar-conta': (el) => irLancamentos({ ano: el.dataset.ano, conta: el.dataset.conta }),
    'filtrar-ano': (el) => irLancamentos({ ano: el.dataset.ano }),
    'filtrar-mes': (el) => irLancamentos({ ano: el.dataset.ym.slice(0, 4), mes: el.dataset.ym.slice(5, 7) }),
    'filtrar-cat-mes': (el) => irLancamentos({ ano: el.dataset.ym.slice(0, 4), mes: el.dataset.ym.slice(5, 7), tipo: 'despesa', cat: el.dataset.cat }),
    'limpar-filtros': () => irLancamentos({}),
    'mais-lanc': () => { limite += 300; const r = document.querySelector('#fin-res'); if (r) r.innerHTML = htmlResultados(); },
    'baixar-csv': () => {
      const q = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
      const linhas = filtrados().map((l) => [dataBR(l.data), ROT_TIPO[l.tipo] || l.tipo, l.descricao, l.categoria || '', quemDe(l), l.conta || '', (ENTRA[l.tipo] ? 1 : -1) * l.valor, l.obs || ''].map((v, i) => (i === 6 ? String(v.toFixed(2)).replace('.', ',') : q(v))).join(';'));
      baixar(`lancamentos-bodhi.csv`, '\ufeff' + ['Data;Tipo;Descrição;Categoria;Cliente;Conta;Valor;Observações', ...linhas].join('\n'), 'text/csv;charset=utf-8');
    },
    'nova-receita': () => abrirLancamento('receita'),
    'nova-despesa': () => abrirLancamento('despesa'),
    'editar-lanc': (el) => { const l = store.obter('lancamento', el.dataset.id); if (l) abrirLancamento(l.tipo, l); },
    'pagar-lanc': async (el) => {
      const l = store.obter('lancamento', el.dataset.id);
      await store.salvar('lancamento', { ...l, status: 'pago' });
      toast(l.tipo === 'despesa' ? 'Marcada como paga' : 'Marcada como recebida');
    },
    'asaas-atualizar': async () => {
      asaas.limpar();
      const alvo = document.querySelector('[data-asaas]');
      if (alvo) alvo.innerHTML = '<p class="lbl">Atualizando…</p>';
      const r = await asaas.resumo(true);
      if (alvo?.isConnected) alvo.innerHTML = cartaoAsaas(r);
    },
    'nova-cobranca': () => {
      const clientes = store.todos('cliente').filter((c) => c.status !== 'inativo');
      formulario({
        titulo: 'Nova cobrança', subtitulo: 'A cobrança é criada direto no Asaas.',
        campos: [
          { nome: 'clienteId', rotulo: 'Cliente', tipo: 'select', cheio: true, opcoes: clientes.map((c) => ({ v: c.id, t: c.nome })) },
          { nome: 'valor', rotulo: 'Valor (R$)', tipo: 'dinheiro', obrigatorio: true },
          { nome: 'vencimento', rotulo: 'Vencimento', tipo: 'data', obrigatorio: true },
          { nome: 'forma', rotulo: 'Forma de pagamento', tipo: 'select', opcoes: [{ v: 'PIX', t: 'Pix' }, { v: 'BOLETO', t: 'Boleto' }, { v: 'UNDEFINED', t: 'Cliente escolhe' }] },
          { nome: 'descricao', rotulo: 'Descrição', placeholder: 'Mensalidade de…' },
        ],
        valores: { clienteId: clientes[0]?.id, vencimento: hojeISO(), forma: 'PIX' },
        salvarTexto: 'Criar cobrança',
        async aoSalvar(v) {
          const c = store.obter('cliente', v.clienteId);
          await asaas.criarCobranca({ nome: c.empresa?.razao || c.nome, cpfCnpj: (c.empresa?.cnpj || '').replace(/\D/g, ''), valor: v.valor, vencimento: v.vencimento, forma: v.forma, descricao: v.descricao || `Bôdhi Marketing, ${c.nome}` });
          toast('Cobrança criada no Asaas');
          asaas.limpar();
          document.dispatchEvent(new CustomEvent('acionar', { detail: { acao: 'asaas-atualizar', dados: {} } }));
        },
      });
    },
  },
};

export default { ...cabeca, ...tela };
