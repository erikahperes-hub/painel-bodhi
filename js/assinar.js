import { config } from './config.js?v=245';
import { logo } from './logo.js?v=245';
import { esc, brl, dataBR } from './util.js?v=245';
import { flor, ic } from './icons.js?v=245';
import { verOrcamento, responderOrcamento, contratoDoOrcamento, valorDoOrcamento, cpfFmt } from './orcamento.js?v=245';
import { montarContrato, CSS_CONTRATO, dataHoraBR } from './docs/contratoTexto.js?v=245';
import { ligarPad } from './assinatura-pad.js?v=245';

// Página pública da proposta: o cliente vê a proposta, aceita, preenche os dados e assina o contrato com o dedo.
// Não tem login: o código do link (depois do #) identifica a proposta. O banco só entrega a cópia congelada que a
// Bôdhi Marketing enviou e só aceita as respostas previstas (supabase/orcamento.sql).
const SB_CDN = 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.45.4/+esm';
const app = document.getElementById('app');
const token = location.hash.replace(/^#\/?/, '').trim();
const local = location.hostname === 'localhost' && location.search.includes('local');
const previa = location.search.includes('previa'); // "Ver como o cliente", no painel: não conta visualização nem grava nada
const PASSOS = ['Proposta', 'Aceite', 'Dados', 'Assinatura'];

let sb = null;
let d = null; // o que o banco devolve
let passo = 1;
let pacote = null;
let conversa = false;
let erro = '';

function aviso(titulo, texto) {
  app.innerHTML = `<div class="setup"><div class="card empty">${flor()}<h2>${esc(titulo)}</h2><p>${esc(texto)}</p></div></div>`;
}

const t = () => d.termos || {};
const prop = () => t().proposta || {};
const ctr = () => t().contrato || {};
const valor = () => valorDoOrcamento(t(), pacote ?? d.pacote);
const zap = () => String(t().empresa?.whatsapp || '').replace(/\D/g, '');
const linkZap = (msg) => (zap() ? `https://wa.me/${zap().length <= 11 ? '55' + zap() : zap()}?text=${encodeURIComponent(msg)}` : '');
const projeto = () => ctr().tipo === 'avulso';
const porMes = () => (projeto() ? '' : '/mês');
// Mensal: "Contrato de 6 meses"; projeto: "Projeto de 10/01/2027 a 10/02/2027".
const prazoTxt = () => (projeto() ? (ctr().inicio && ctr().fim ? `Projeto de ${dataBR(ctr().inicio)} a ${dataBR(ctr().fim)}` : '') : meses() ? `Contrato de ${meses()}` : '');
const meses = () => ctr().prazoMeses ? `${ctr().prazoMeses} ${Number(ctr().prazoMeses) === 1 ? 'mês' : 'meses'}` : '';
const pagamentoTxt = () => [ctr().formaPagamento ? ctr().formaPagamento.charAt(0).toUpperCase() + ctr().formaPagamento.slice(1) : '', projeto() ? ctr().condicoesPagamento || '' : ctr().diaPagamento ? `todo dia ${ctr().diaPagamento}` : ''].filter(Boolean).join(', ');
// Primeira cobrança: o primeiro dia de pagamento a partir do início do contrato.
const primeiraCobranca = () => {
  const c = ctr(); if (projeto()) return '';
  const dia = Number(c.diaPagamento); if (!c.inicio || !dia) return '';
  const [y, m, dd] = c.inicio.split('-').map(Number); const d1 = new Date(y, m - 1, dia);
  if (dd > dia) d1.setMonth(d1.getMonth() + 1);
  return d1.toLocaleDateString('pt-BR');
};

// ---------- validação ----------
const so = (s) => String(s || '').replace(/\D/g, '');
function cpfValido(c) {
  c = so(c); if (c.length !== 11 || /^(\d)\1+$/.test(c)) return false;
  const dv = (n) => { let s = 0; for (let i = 0; i < n; i++) s += Number(c[i]) * (n + 1 - i); const r = (s * 10) % 11; return r === 10 ? 0 : r; };
  return dv(9) === Number(c[9]) && dv(10) === Number(c[10]);
}
function cnpjValido(c) {
  c = so(c); if (c.length !== 14 || /^(\d)\1+$/.test(c)) return false;
  const dv = (n) => { const p = n === 12 ? [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2] : [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2]; const s = p.reduce((a, x, i) => a + x * Number(c[i]), 0); const r = s % 11; return r < 2 ? 0 : 11 - r; };
  return dv(12) === Number(c[12]) && dv(13) === Number(c[13]);
}
const mascaraDoc = (v) => { const n = so(v).slice(0, 14); return n.length <= 11 ? n.replace(/(\d{3})(\d)/, '$1.$2').replace(/(\d{3})(\d)/, '$1.$2').replace(/(\d{3})(\d{1,2})$/, '$1-$2') : n.replace(/^(\d{2})(\d)/, '$1.$2').replace(/^(\d{2})\.(\d{3})(\d)/, '$1.$2.$3').replace(/\.(\d{3})(\d)/, '.$1/$2').replace(/(\d{4})(\d)/, '$1-$2'); };
const mascaraCpf = (v) => mascaraDoc(so(v).slice(0, 11));
const mascaraCep = (v) => so(v).slice(0, 8).replace(/^(\d{5})(\d)/, '$1-$2');
const mascaraTel = (v) => { const n = so(v).slice(0, 11); return n.length > 10 ? n.replace(/^(\d{2})(\d{5})(\d{0,4})/, '($1) $2-$3') : n.replace(/^(\d{2})(\d{4})(\d{0,4})/, '($1) $2-$3').replace(/^(\d{2})(\d{0,4})$/, '($1) $2'); };

function aparelho() {
  const ua = navigator.userAgent;
  const sist = /iPhone/.test(ua) ? 'iPhone' : /iPad/.test(ua) ? 'iPad' : /Android/.test(ua) ? 'Android' : /Mac OS X/.test(ua) ? 'Mac' : /Windows/.test(ua) ? 'Windows' : 'outro sistema';
  const nav = /Edg\//.test(ua) ? 'Edge' : /CriOS|Chrome\//.test(ua) ? 'Chrome' : /FxiOS|Firefox\//.test(ua) ? 'Firefox' : /Safari\//.test(ua) ? 'Safari' : 'navegador';
  return `${sist}, ${nav} (${ua})`.slice(0, 300);
}
const peloAparelho = (a) => (/^(iPhone|Android)/.test(a || '') ? 'pelo celular' : /^iPad/.test(a || '') ? 'pelo tablet' : a ? 'pelo computador' : '');

// ---------- moldura ----------
function moldura(corpo, rodape, { topo = '', barra = true } = {}) {
  const atual = Math.min(passo, 4);
  return `<div class="orc">
    <header class="orc-topo"><span class="orc-logo">${logo('verde', '#FFFCF6')}</span><small>${esc(topo)}</small></header>
    ${barra ? `<div class="orc-passos" aria-hidden="true">${PASSOS.map((_, i) => `<i class="${i + 1 < atual || passo === 5 ? 'ok' : i + 1 === atual ? 'at' : ''}"></i>`).join('')}</div>
    ${passo < 5 ? `<ol class="orc-pnome" aria-label="Passos">${PASSOS.map((n, i) => `<li${i + 1 === atual ? ' aria-current="step"' : ''}>${n}</li>`).join('')}</ol>` : ''}` : ''}
    ${previa ? '<p class="orc-previa">Prévia: é assim que o cliente vê. Nada do que você tocar aqui é gravado.</p>' : ''}
    <main class="orc-corpo">${corpo}</main>
    ${rodape ? `<div class="orc-pe">${erro ? `<p class="orc-erro" role="alert">${esc(erro)}</p>` : ''}${rodape}</div>` : ''}
    <p class="orc-marca">Bôdhi Marketing</p>
  </div>`;
}

// ---------- passo 1: proposta ----------
function telaProposta() {
  const p = prop();
  const alt = p.pacotesModo === 'alternativas' && (p.pacotes || []).length > 1;
  const sel = pacote ?? d.pacote;
  const preco = alt ? '' : `<div class="orc-cx"><div class="orc-preco">${esc(brl(valor()))}${projeto() ? '' : '<small> /mês</small>'}</div><p class="orc-muted">${esc([prazoTxt(), pagamentoTxt() ? `pagamento por ${pagamentoTxt()}` : ''].filter(Boolean).join(' · '))}</p></div>`;
  const opcoes = alt ? `<h2>Escolha o pacote</h2><div class="orc-pacotes" role="radiogroup" aria-label="Pacotes">${p.pacotes.map((x, i) => `<label class="orc-pac${sel === i ? ' on' : ''}"><input type="radio" name="pacote" value="${i}"${sel === i ? ' checked' : ''}><span><b>${esc(x.nome)}</b>${x.desc ? `<small>${esc(x.desc)}</small>` : ''}</span><em>${esc(brl(x.preco))}${porMes() ? `<small>${porMes()}</small>` : ''}</em></label>`).join('')}</div><p class="orc-muted">${esc([prazoTxt(), pagamentoTxt() ? `pagamento por ${pagamentoTxt()}` : ''].filter(Boolean).join(' · '))}</p>` : '';
  const itens = (p.entregas || []).length ? `<h2>O que está incluso</h2><ul class="orc-lista">${p.entregas.map((e) => `<li>${esc(e)}</li>`).join('')}</ul>` : '';
  const como = (p.operacao || []).length ? `<h2>Como funciona na prática</h2><ul class="orc-lista">${p.operacao.map((e) => `<li>${esc(e)}</li>`).join('')}</ul>` : '';
  const pdf = /^https:\/\//.test(p.arquivoUrl || '') ? `<p><a class="orc-lnk" href="${esc(p.arquivoUrl)}" target="_blank" rel="noopener noreferrer">Ver a proposta completa</a></p>` : '';
  const corpo = `<div class="orc-eb">Proposta para ${esc(p.clienteNome || '')}</div>
    <h1>${esc(p.titulo || 'Proposta')}</h1>
    ${t().preparadaPor ? `<p class="orc-muted">Preparada por ${esc(t().preparadaPor)}, Bôdhi Marketing</p>` : ''}
    ${p.resumo ? `<p>${esc(p.resumo)}</p>` : ''}
    ${preco}${opcoes}
    ${p.escopo ? `<h2>Nossa proposta</h2><p>${esc(p.escopo)}</p>` : ''}
    ${itens}${como}
    ${p.obs ? `<div class="orc-nota-cx">${esc(p.obs)}</div>` : ''}
    ${pdf}
    ${conversa ? caixaConversa() : ''}`;
  const rodape = d.conversarEm && conversa === 'enviado' ? '' : `<button class="orc-bt pri" data-ir="aceite"${alt && sel == null ? ' disabled' : ''}>Aceitar proposta</button>${conversa ? '' : '<button class="orc-bt sec" data-ir="conversar">Quero conversar antes</button>'}`;
  return moldura(corpo, rodape, { topo: d.validade ? `Válida até ${dataBR(d.validade).slice(0, 5)}` : '' });
}

function caixaConversa() {
  if (conversa === 'enviado') {
    const z = linkZap(`Olá! Vi a proposta "${prop().titulo || ''}" e queria conversar.`);
    return `<div class="orc-ok-cx" role="status"><b>Recebemos!</b> A Bôdhi Marketing vai falar com você. ${z ? '' : 'Se preferir, responda pela conversa em que recebeu este link.'}</div>${z ? `<a class="orc-bt sec" href="${esc(z)}" target="_blank" rel="noopener noreferrer">Chamar no WhatsApp agora</a>` : ''}`;
  }
  return `<div class="orc-conv"><label for="orc-msg">O que você quer conversar? (opcional)</label><textarea id="orc-msg" rows="3" maxlength="1000" placeholder="Ex.: quero entender melhor o pacote, mudar a data de início…"></textarea><button class="orc-bt sec" data-ir="enviar-conversa">Enviar</button></div>`;
}

// ---------- passo 2: aceite ----------
function telaAceite() {
  const p = prop(); const c = ctr();
  const alt = p.pacotesModo === 'alternativas';
  const linhas = [
    ['Serviço', p.titulo],
    alt ? ['Pacote', p.pacotes?.[pacote ?? d.pacote]?.nome] : null,
    ['Valor', valor() ? `${brl(valor())}${projeto() ? ' (valor total)' : ' por mês'}` : ''],
    ['Prazo', projeto() ? '' : meses()],
    ['Início', c.inicio ? dataBR(c.inicio) : ''],
    ['Entrega', projeto() && c.fim ? dataBR(c.fim) : ''],
    ['Pagamento', pagamentoTxt()],
  ].filter((x) => x && x[1]);
  const corpo = `<div class="orc-eb">Confirme o combinado</div><h1>Está tudo certo?</h1>
    <div class="orc-cx">${linhas.map(([k, v]) => `<div class="orc-lin"><span>${esc(k)}</span><b>${esc(v)}</b></div>`).join('')}</div>
    <label class="orc-ck"><input type="checkbox" id="orc-ok1"><span>Li a proposta e aceito as condições acima.</span></label>
    <p class="orc-nota">No próximo passo você preenche os dados que vão no contrato. Nada é cobrado agora.</p>`;
  return moldura(corpo, `<button class="orc-bt pri" data-ir="aceitar" disabled>Aceitar e continuar</button><button class="orc-bt sec" data-ir="voltar1">Voltar</button>`, { topo: 'Passo 2 de 4' });
}

// ---------- passo 3: dados ----------
function telaDados() {
  const x = d.dados || {};
  const campo = (id, rot, val, extra = '') => `<div class="orc-f"><label for="f-${id}">${rot}</label><input id="f-${id}" name="${id}" value="${esc(val || '')}" ${extra}><small class="orc-f-erro" data-erro="${id}"></small></div>`;
  const corpo = `<div class="orc-eb">Dados do contrato</div><h1>Quem contrata</h1>
    <form id="orc-form" novalidate>
      ${campo('razao', 'Razão social ou nome completo', x.razao, 'autocomplete="organization" required')}
      <div class="orc-dup">${campo('documento', 'CNPJ ou CPF', mascaraDoc(x.documento), 'inputmode="numeric" required')}${campo('cep', 'CEP', mascaraCep(x.cep), 'inputmode="numeric" autocomplete="postal-code"')}</div>
      ${campo('endereco', 'Endereço completo', x.endereco, 'autocomplete="street-address" required placeholder="Rua, número, complemento, bairro, cidade e estado"')}
      <h2>Quem assina</h2>
      <div class="orc-dup">${campo('representante', 'Nome completo', x.representante, 'autocomplete="name" required')}${campo('representanteCpf', 'CPF', mascaraCpf(x.representanteCpf), 'inputmode="numeric" required')}</div>
      <div class="orc-dup">${campo('email', 'E-mail', x.email, 'type="email" autocomplete="email" required')}${campo('whatsapp', 'WhatsApp', mascaraTel(x.whatsapp), 'type="tel" inputmode="tel" autocomplete="tel"')}</div>
      <p class="orc-nota">Usamos esses dados só para o contrato e para falar com você sobre o trabalho.</p>
    </form>`;
  return moldura(corpo, '<button class="orc-bt pri" data-ir="salvar-dados">Ver o contrato</button>', { topo: 'Passo 3 de 4' });
}

// ---------- passo 4: assinatura ----------
let contratoAtual = null;
function telaAssinatura() {
  contratoAtual = montarContrato(contratoDoOrcamento({ termos: t(), pacote: pacote ?? d.pacote, dados: d.dados }), t().empresa || {}, t().modelo || { preambulo: '', clausulas: [] });
  const x = d.dados || {};
  const corpo = `<div class="orc-eb">Contrato de prestação de serviços</div><h1>Leia e assine</h1>
    <iframe class="orc-contrato" title="Contrato" id="orc-frame"></iframe>
    <button class="orc-lnk orc-lnk-b" data-ir="ver-contrato">Abrir o contrato em tela cheia</button>
    <div class="orc-ass-h"><label for="orc-canvas">Assine com o dedo${matchMedia('(pointer:fine)').matches ? ' ou com o mouse' : ''}</label><button class="orc-lnk orc-lnk-b" data-ir="limpar">Limpar</button></div>
    <div class="orc-ass"><canvas id="orc-canvas" aria-label="Área para assinar" role="img"></canvas><span class="orc-ass-ph">Assine aqui</span></div>
    <label class="orc-ck"><input type="checkbox" id="orc-ok2"><span>Li o contrato e concordo. Assino como ${esc(x.representante)}, CPF ${esc(cpfFmt(x.representanteCpf))}, e aceito a assinatura eletrônica.</span></label>
    <button class="orc-lnk orc-lnk-b" data-ir="voltar3">Corrigir meus dados</button>`;
  return moldura(corpo, '<button class="orc-bt verde" data-ir="assinar" disabled>Assinar contrato</button>', { topo: 'Passo 4 de 4' });
}

// ---------- pronto ----------
function telaPronto() {
  const a = d.assinatura || {};
  const c = ctr();
  const passos = (prop().proximosPassos || []).length ? prop().proximosPassos : [
    'Reunião de início com a equipe',
    primeiraCobranca() ? `Primeira cobrança em ${primeiraCobranca()}` : projeto() && ctr().condicoesPagamento ? `Pagamento: ${ctr().condicoesPagamento}` : 'Primeira cobrança conforme o combinado',
    projeto() ? 'Primeiras entregas para você aprovar' : 'Primeiro planejamento para você aprovar',
  ];
  const z = linkZap(`Olá! Acabei de assinar o contrato com a Bôdhi Marketing (${d.dados?.razao || ''}).`);
  const bodhi = d.bodhi || [];
  const corpo = `<div class="orc-ok-ic">${ic('check')}</div>
    <h1>Contrato assinado!</h1>
    <p class="orc-muted">Bem-vindos à Bôdhi Marketing. Agora é com a gente.</p>
    <div class="orc-selo"><b>Assinado em ${esc(dataHoraBR(d.assinadaEm))}</b>por ${esc(a.nome || '')}${peloAparelho(a.aparelho) ? `, ${peloAparelho(a.aparelho)}` : ''}. Guardamos a data, a hora e o aparelho como registro.</div>
    ${bodhi.length ? `<div class="orc-selo">${bodhi.map((b) => `<b>${esc(b.nome)} assinou pela Bôdhi Marketing</b>${esc(dataHoraBR(b.quando))}`).join('<br>')}</div>` : '<p class="orc-nota">A Bôdhi Marketing assina em seguida. A cópia final, com todas as assinaturas, fica neste mesmo link.</p>'}
    <h2>Próximos passos</h2>
    <ol class="orc-prox">${passos.map((p) => `<li>${esc(p)}</li>`).join('')}</ol>`;
  return moldura(corpo, `<button class="orc-bt pri" data-ir="copia">${ic('download')}Baixar cópia do contrato (PDF)</button>${z ? `<a class="orc-bt sec" href="${esc(z)}" target="_blank" rel="noopener noreferrer">Falar com a Bôdhi no WhatsApp</a>` : ''}`, { topo: 'Concluído' });
}

// ---------- desenhar ----------
function pintar() {
  if (d.assinadaEm) passo = 5;
  app.innerHTML = passo === 1 ? telaProposta() : passo === 2 ? telaAceite() : passo === 3 ? telaDados() : passo === 4 ? telaAssinatura() : telaPronto();
  erro = '';
  window.scrollTo(0, 0);
  if (passo === 4) ligarAssinatura();
  if (passo === 3) ligarDados();
  const ok1 = document.getElementById('orc-ok1');
  if (ok1) ok1.onchange = () => { app.querySelector('[data-ir="aceitar"]').disabled = !ok1.checked; };
  app.querySelectorAll('input[name="pacote"]').forEach((r) => { r.onchange = () => { pacote = Number(r.value); pintar(); }; });
}

function docCopia(html, titulo) {
  const base = new URL('./', location.href).href;
  const fontes = `@font-face{font-family:'Roca Two';src:url(assets/fonts/RocaTwo-Bold.ttf) format('truetype');font-weight:700}
@font-face{font-family:'Arial Nova';src:url(assets/fonts/ArialNova-Regular.ttf) format('truetype');font-weight:400}
@font-face{font-family:'Arial Nova';src:url(assets/fonts/ArialNova-Bold.ttf) format('truetype');font-weight:700}
@font-face{font-family:'Argent CF';src:url(assets/fonts/ArgentCF-Regular.otf) format('opentype');font-weight:400}
*{box-sizing:border-box;-webkit-print-color-adjust:exact;print-color-adjust:exact}
html,body{margin:0;background:#E4DED1}body{font-family:'Argent CF',Georgia,serif;color:#292B2D}
@media (max-width:820px){.doc{width:auto!important;margin:0!important;padding:22px 18px!important;box-shadow:none!important}html,body{background:#fff}.ass .duas{grid-template-columns:1fr!important;gap:10mm!important}}`;
  return `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><base href="${esc(base)}"><title>${esc(titulo)}</title><style>${fontes}${CSS_CONTRATO}</style></head><body>${html}</body></html>`;
}

function abrirCopia(html, titulo, imprimir) {
  const w = window.open('', '_blank');
  if (!w) { erro = 'O navegador bloqueou a nova janela. Permita pop-ups para este site e tente de novo.'; pintar(); return; }
  w.document.open(); w.document.write(docCopia(html, titulo)); w.document.close();
  if (imprimir) {
    const ir = () => { try { w.focus(); w.print(); } catch { /* o cliente imprime pelo menu */ } };
    (w.document.fonts?.ready || Promise.resolve()).then(() => setTimeout(ir, 300));
  }
}

function ligarAssinatura() {
  const frame = document.getElementById('orc-frame');
  frame.srcdoc = docCopia(contratoAtual.html, 'Contrato');
  const caixa = document.querySelector('.orc-ass');
  const conferir = () => { const b = app.querySelector('[data-ir="assinar"]'); if (b) b.disabled = !(pad?.tem() && document.getElementById('orc-ok2')?.checked); };
  pad?.desligar();
  pad = ligarPad(caixa, conferir);
  document.getElementById('orc-ok2').onchange = conferir;
  app.querySelector('[data-ir="limpar"]').onclick = () => pad.limpar();
}
let pad = null;
const pegarAssinatura = () => pad?.imagem() || '';

function ligarDados() {
  const f = document.getElementById('orc-form');
  const masc = { documento: mascaraDoc, representanteCpf: mascaraCpf, cep: mascaraCep, whatsapp: mascaraTel };
  Object.entries(masc).forEach(([k, fn]) => { const el = f.elements[k]; el.oninput = () => { el.value = fn(el.value); }; });
  f.elements.cep.addEventListener('input', async () => {
    const cep = so(f.elements.cep.value);
    if (cep.length !== 8 || f.elements.endereco.value.trim()) return;
    try {
      const r = await fetch(`https://viacep.com.br/ws/${cep}/json/`).then((x) => x.json());
      if (r && !r.erro && !f.elements.endereco.value.trim()) { f.elements.endereco.value = `${r.logradouro || ''}, nº , ${r.bairro || ''}, ${r.localidade || ''}/${r.uf || ''}`.replace(/^, /, ''); f.elements.endereco.focus(); const i = f.elements.endereco.value.indexOf('nº ') + 3; f.elements.endereco.setSelectionRange(i, i); }
    } catch { /* sem internet ou CEP não achado: a pessoa digita */ }
  });
  f.onsubmit = (e) => { e.preventDefault(); app.querySelector('[data-ir="salvar-dados"]').click(); };
}

function lerDados() {
  const f = document.getElementById('orc-form');
  const v = Object.fromEntries(['razao', 'documento', 'cep', 'endereco', 'representante', 'representanteCpf', 'email', 'whatsapp'].map((k) => [k, f.elements[k].value.trim()]));
  const erros = {};
  if (!v.razao) erros.razao = 'Preencha a razão social ou o nome.';
  const doc = so(v.documento);
  if (doc.length === 11 ? !cpfValido(doc) : doc.length === 14 ? !cnpjValido(doc) : true) erros.documento = 'Confira o CNPJ ou o CPF.';
  if (v.endereco.length < 8) erros.endereco = 'Preencha o endereço completo.';
  if (v.representante.split(/\s+/).length < 2) erros.representante = 'Nome e sobrenome de quem assina.';
  if (!cpfValido(v.representanteCpf)) erros.representanteCpf = 'Confira o CPF.';
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v.email)) erros.email = 'Confira o e-mail.';
  f.querySelectorAll('[data-erro]').forEach((el) => { el.textContent = erros[el.dataset.erro] || ''; f.elements[el.dataset.erro].setAttribute('aria-invalid', erros[el.dataset.erro] ? 'true' : 'false'); });
  const primeiro = Object.keys(erros)[0];
  if (primeiro) { f.elements[primeiro].focus(); return null; }
  return { ...v, documento: doc, cep: so(v.cep), representanteCpf: so(v.representanteCpf) };
}

const MSG = {
  vencida: 'Esta proposta passou da validade. Fale com a Bôdhi Marketing para receber uma nova.',
  assinado: 'Este contrato já foi assinado.',
  dados: 'Confira os dados e tente de novo.',
  assinatura: 'Não consegui ler a assinatura. Toque em Limpar e assine de novo.',
  pacote: 'Escolha um dos pacotes.',
};

async function responder(acao, dados) {
  if (previa) return { ok: true };
  return responderOrcamento(sb, token, acao, dados);
}

async function recarregar() { d = await verOrcamento(sb, token, false); }

app.addEventListener('click', async (e) => {
  const b = e.target.closest('[data-ir]');
  if (!b || b.disabled) return;
  const ir = b.dataset.ir;
  if (ir === 'aceite') { const alt = prop().pacotesModo === 'alternativas'; if (alt && (pacote ?? d.pacote) == null) return; passo = 2; return pintar(); }
  if (ir === 'voltar1') { passo = 1; return pintar(); }
  if (ir === 'voltar3') { passo = 3; return pintar(); }
  if (ir === 'conversar') { conversa = true; pintar(); document.getElementById('orc-msg')?.focus(); return; }
  if (ir === 'ver-contrato') return abrirCopia(contratoAtual.html, 'Contrato', false);
  if (ir === 'copia') {
    const a = d.assinatura || {};
    const c = contratoDoOrcamento({ termos: t(), pacote: d.pacote, dados: d.dados, dataAssinatura: new Date(d.assinadaEm).toLocaleDateString('en-CA', { timeZone: 'America/Sao_Paulo' }) });
    const { html } = montarContrato(c, t().empresa || {}, t().modelo, { cliente: { ...a, quando: d.assinadaEm }, bodhi: d.bodhi || [] });
    return abrirCopia(html, `Contrato Bôdhi Marketing - ${d.dados?.razao || ''}`, true);
  }
  if (ir === 'limpar') return;
  b.disabled = true; const txt = b.innerHTML; b.innerHTML = 'Enviando…';
  try {
    let r = { ok: true };
    if (ir === 'enviar-conversa') {
      r = await responder('conversar', { msg: document.getElementById('orc-msg')?.value || '' });
      if (r.ok) { conversa = 'enviado'; if (!previa) await recarregar(); return pintar(); }
    } else if (ir === 'aceitar') {
      r = await responder('aceitar', { pacote: pacote ?? d.pacote });
      if (r.ok) { if (!previa) await recarregar(); else d.aceitaEm = new Date().toISOString(); passo = 3; return pintar(); }
    } else if (ir === 'salvar-dados') {
      const v = lerDados();
      if (!v) { b.disabled = false; b.innerHTML = txt; return; }
      r = await responder('dados', v);
      if (r.ok) { if (!previa) await recarregar(); else d.dados = v; passo = 4; return pintar(); }
    } else if (ir === 'assinar') {
      const img = pegarAssinatura();
      if (!img) { r = { ok: false, erro: 'assinatura' }; } else {
        r = await responder('assinar', { img, texto: contratoAtual.texto, aparelho: aparelho() });
        if (r.ok) {
          if (!previa) await recarregar();
          else { d.assinadaEm = new Date().toISOString(); d.assinatura = { nome: d.dados.representante, cpf: d.dados.representanteCpf, img, aparelho: aparelho() }; }
          return pintar();
        }
      }
    }
    if (!r.ok) {
      if (r.erro === 'assinado' || r.erro === 'link') { await recarregar().catch(() => {}); if (!d) return aviso('Este link não está mais ativo', 'Peça um novo link para a Bôdhi Marketing.'); }
      erro = MSG[r.erro] || 'Não foi possível enviar agora. Tente de novo em instantes.';
      if (passo === 4 && r.erro !== 'assinado') {
        const p = app.querySelector('.orc-pe'); const el = document.createElement('p'); el.className = 'orc-erro'; el.setAttribute('role', 'alert'); el.textContent = erro; p.querySelector('.orc-erro')?.remove(); p.prepend(el); erro = '';
        b.disabled = false; b.innerHTML = txt; return;
      }
      pintar();
    }
  } catch (err) {
    console.error(err);
    b.disabled = false; b.innerHTML = txt;
    const p = app.querySelector('.orc-pe'); if (p) { p.querySelector('.orc-erro')?.remove(); const el = document.createElement('p'); el.className = 'orc-erro'; el.setAttribute('role', 'alert'); el.textContent = 'Sem conexão agora. Confira a internet e tente de novo.'; p.prepend(el); }
  }
});

async function iniciar() {
  if (!/^[0-9A-Za-z]{16,}$/.test(token)) return aviso('Link incompleto', 'Confira se você copiou o link inteiro ou peça um novo para a Bôdhi Marketing.');
  if (!local) {
    const { createClient } = await import(SB_CDN);
    sb = createClient(config.supabaseUrl, config.supabaseKey, { auth: { persistSession: false, autoRefreshToken: false } });
  }
  d = await verOrcamento(sb, token, !previa);
  if (!d) return aviso('Este link não está mais ativo', 'Peça um novo link para a Bôdhi Marketing.');
  if (d.vencida && !previa) return aviso('Esta proposta passou da validade', 'Fale com a Bôdhi Marketing para receber uma proposta atualizada.');
  document.title = `${prop().titulo || 'Proposta'} · Bôdhi Marketing`;
  passo = d.assinadaEm ? 5 : !d.aceitaEm ? 1 : !d.dados ? 3 : 4;
  if (d.pacote != null) pacote = d.pacote;
  pintar();
}

iniciar().catch((err) => {
  console.error(err);
  aviso('Não consegui abrir a página', 'Verifique sua conexão com a internet e tente de novo em instantes. Se continuar, avise a Bôdhi Marketing.');
});
