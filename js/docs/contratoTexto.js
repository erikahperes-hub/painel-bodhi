import { logo } from '../logo.js?v=244';
import { esc, brl, extenso, dataBR, dataExtenso, parseData } from '../util.js?v=244';

// Monta o contrato a partir só dos dados recebidos (sem ler o painel). Usado pelo painel (Contratos)
// e pela página do cliente (assinar.html), para os dois mostrarem exatamente o mesmo texto.

export const CSS_CONTRATO = `
@page{size:A4;margin:20mm 20mm 22mm}
.doc{width:210mm;margin:10mm auto;background:#fff;padding:20mm;font-size:10.8pt;line-height:1.6;box-shadow:0 2px 18px rgba(0,0,0,.12)}
@media print{html,body{background:none}.doc{width:auto;margin:0;padding:0;box-shadow:none}}
.top{display:flex;justify-content:space-between;align-items:center;border-bottom:1px solid rgba(41,43,45,.16);padding-bottom:10px;margin-bottom:22px}
.top .logo-svg{width:34mm}
.top span{font:700 8pt 'Arial Nova',sans-serif;letter-spacing:.16em;text-transform:uppercase;color:#23BB84}
h1{font:700 19pt/1.2 'Roca Two',serif;text-align:center;margin:0 0 20px}
p{margin:0 0 10px;text-align:justify}
.cl{break-inside:avoid;page-break-inside:avoid;margin-top:14px}
.cl h2{font:700 10.5pt 'Arial Nova',sans-serif;margin:0 0 4px}
.cl ul{margin:4px 0 8px 0;padding-left:20px}
.cl li{margin-bottom:3px}
.ass{break-inside:avoid;page-break-inside:avoid;margin-top:34px}
.ass .data{margin-bottom:38px}
.ass .duas{display:grid;grid-template-columns:1fr 1fr;gap:18mm}
.ass .lin{border-top:1px solid #292B2D;padding-top:6px;font-size:10pt}
.ass .lin b{font:700 10pt 'Arial Nova',sans-serif;display:block}
.ass.com-rub .data{margin-bottom:8mm}
.ass .rub{height:20mm;display:flex;align-items:flex-end;gap:4mm;margin-bottom:1.5mm}
.ass .rub img{max-height:20mm;max-width:48%;object-fit:contain}
.reg{break-inside:avoid;page-break-inside:avoid;margin-top:12mm;border:1px solid rgba(41,43,45,.16);border-radius:3mm;padding:5mm 6mm;font:400 8.5pt/1.5 'Arial Nova',sans-serif;color:#63676A}
.reg b{color:#292B2D}
.reg p{text-align:left;margin:0 0 3px}
.reg code{font:400 7.5pt monospace;word-break:break-all}
`;

const docFmt = (d) => {
  const n = String(d || '').replace(/\D/g, '');
  if (n.length === 14) return n.replace(/^(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})$/, '$1.$2.$3/$4-$5');
  if (n.length === 11) return n.replace(/^(\d{3})(\d{3})(\d{3})(\d{2})$/, '$1.$2.$3-$4');
  return String(d || '');
};
export const documentoFormatado = docFmt;

// c: contrato (campos do registro "contrato"); empresa: dados da Bôdhi Marketing (CONTRATADA).
export function variaveisContrato(c, empresa = {}) {
  const ini = c.inicio ? dataBR(c.inicio) : '';
  const fim = c.fim ? dataBR(c.fim) : '';
  const meses = c.prazoMeses || (c.inicio && c.fim ? Math.max(1, Math.round((parseData(c.fim) - parseData(c.inicio)) / 2629800000)) : '');
  return {
    contratante: c.contratanteRazao || '',
    contratante_cnpj: docFmt(c.contratanteCnpj),
    contratante_endereco: c.contratanteEndereco || '',
    contratante_representante: c.contratanteRepresentante || '',
    contratada: empresa.razao || '', contratada_cnpj: empresa.cnpj || '', contratada_endereco: empresa.endereco || '', contratada_representante: empresa.representante || '',
    objeto: c.objeto || '', escopo: (c.escopo || []).join('; '),
    inicio: ini, fim, prazo_meses: meses || '',
    valor: c.valor ? brl(c.valor) : '', valor_extenso: c.valor ? extenso(c.valor) : '',
    dia_pagamento: c.diaPagamento || '', forma_pagamento: c.formaPagamento || '', condicoes_pagamento: c.condicoesPagamento || '',
    carencia: c.diasCarencia ? `${c.diasCarencia} dias úteis` : '', multa_atraso: c.multaAtrasoPct ?? '', juros_atraso: c.jurosAtrasoPct ?? '',
    aviso_previo: c.avisoPrevioDias || '', propriedade: c.propriedade || '',
    permanencia: c.permanenciaMinimaMeses || '', multa_rescisoria: c.multaRescisoria || '', reajuste: c.reajuste || '',
    foro: c.foro || '',
  };
}

// Projeto avulso: prazo e pagamento mudam de texto, e saem as cláusulas que só fazem sentido no mensal.
const PROJETO = {
  vigencia: { titulo: 'Do prazo', texto: 'O projeto será realizado de {{inicio}} a {{fim}}, e o contrato se encerra com a entrega dos serviços descritos acima.' },
  pagamento: { titulo: 'Do valor e do pagamento', texto: 'Pelos serviços prestados, a CONTRATANTE pagará à CONTRATADA o valor total de {{valor}} ({{valor_extenso}}), {{condicoes_pagamento}}, por {{forma_pagamento}}.' },
};
const SO_MENSAL = ['permanencia', 'multa', 'reajuste'];
export function clausulasDoContrato(c, modelo) {
  if (c.tipo !== 'avulso') return modelo.clausulas;
  return modelo.clausulas.filter((cl) => !SO_MENSAL.includes(cl.id)).map((cl) => (PROJETO[cl.id] ? { ...cl, ...PROJETO[cl.id] } : cl));
}

const preencher = (txt, v) => String(txt).replace(/\{\{(\w+)\}\}/g, (_, k) => (k in v && v[k] !== '' && v[k] !== null ? String(v[k]) : `[${k}]`));

function textoHTML(txt, v, escopo) {
  const partes = String(txt).split('\n').map((l) => l.trim()).filter(Boolean);
  return partes.map((l) => {
    if (l === '{{escopo}}') return escopo.length ? `<ul>${escopo.map((e) => `<li>${esc(e)}</li>`).join('')}</ul>` : '<p>[escopo]</p>';
    return `<p>${esc(preencher(l, v))}</p>`;
  }).join('');
}

const horaBR = (iso) => { const d = new Date(iso); return Number.isNaN(d.getTime()) ? '' : `${d.toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo' })}, às ${d.toLocaleTimeString('pt-BR', { timeZone: 'America/Sao_Paulo', hour: '2-digit', minute: '2-digit' })}`; };
export const dataHoraBR = horaBR;

// assinaturas (opcional): { cliente: {nome, img, quando, ip, aparelho, hash}, bodhi: [{nome, img, quando}] }
export function montarContrato(c, empresa, modelo, assinaturas = null) {
  const v = variaveisContrato(c, empresa);
  const escopo = c.escopo || [];
  let n = 0;
  const lista = clausulasDoContrato(c, modelo);
  const clausulas = lista.filter((cl) => !cl.quando || (v[cl.quando] !== '' && v[cl.quando] != null)).map((cl) => {
    n += 1;
    return `<section class="cl"><h2>Cláusula ${n}ª. ${esc(cl.titulo)}</h2>${textoHTML(cl.texto, v, escopo)}</section>`;
  }).join('');
  const cidade = c.cidadeAssinatura || 'São Paulo';
  const data = c.dataAssinatura ? dataExtenso(parseData(c.dataAssinatura)) : dataExtenso();
  const a = assinaturas || {};
  const rub = (lista) => (assinaturas ? `<div class="rub">${lista.map((x) => `<img src="${esc(x.img)}" alt="Assinatura de ${esc(x.nome)}">`).join('')}</div>` : '');
  const cli = a.cliente?.img ? [a.cliente] : [];
  const bod = (a.bodhi || []).filter((x) => x.img);
  const registro = a.cliente?.quando ? `<div class="reg"><p><b>Registro da assinatura eletrônica</b></p>
      <p>Contratante: ${esc(a.cliente.nome)}${a.cliente.cpf ? `, CPF ${esc(docFmt(a.cliente.cpf))}` : ''}, em ${esc(horaBR(a.cliente.quando))} (horário de Brasília)${a.cliente.ip ? `, IP ${esc(a.cliente.ip)}` : ''}${a.cliente.aparelho ? `, aparelho: ${esc(a.cliente.aparelho)}` : ''}.</p>
      ${bod.map((x) => `<p>Contratada: ${esc(x.nome)}, em ${esc(horaBR(x.quando))}.</p>`).join('')}
      ${a.cliente.hash ? `<p>Código de verificação do texto (SHA-256): <code>${esc(a.cliente.hash)}</code></p>` : ''}
      <p>As partes concordam com a assinatura eletrônica deste contrato, nos termos do art. 10, § 2º, da MP 2.200-2/2001.</p></div>` : '';
  const html = `<div class="doc">
    <div class="top">${logo('verde', '#ffffff')}<span>Contrato</span></div>
    <h1>Contrato de Prestação de Serviços</h1>
    <p>${esc(preencher(modelo.preambulo, v))}</p>
    ${clausulas}
    <div class="ass${assinaturas ? ' com-rub' : ''}"><p class="data">${esc(cidade)}, ${esc(data)}.</p>
      <div class="duas">
        <div>${rub(cli)}<div class="lin"><b>${esc(v.contratante || 'CONTRATANTE')}</b>${v.contratante_cnpj ? `${v.contratante_cnpj.length > 14 ? 'CNPJ' : 'CPF'} ${esc(v.contratante_cnpj)}<br>` : ''}${esc(v.contratante_representante)}<br>CONTRATANTE</div></div>
        <div>${rub(bod)}<div class="lin"><b>${esc(v.contratada || 'CONTRATADA')}</b>CNPJ ${esc(v.contratada_cnpj)}<br>${esc(v.contratada_representante)}<br>CONTRATADA</div></div>
      </div></div>
    ${registro}
  </div>`;
  // Texto puro (sem imagens nem registro): é o que o cliente assina e o que gera o código SHA-256.
  const texto = [
    'CONTRATO DE PRESTAÇÃO DE SERVIÇOS',
    preencher(modelo.preambulo, v),
    ...(() => { let k = 0; return lista.filter((cl) => !cl.quando || (v[cl.quando] !== '' && v[cl.quando] != null)).map((cl) => {
      k += 1;
      const corpo = String(cl.texto).split('\n').map((l) => l.trim()).filter(Boolean).map((l) => (l === '{{escopo}}' ? escopo.map((e) => `- ${e}`).join('\n') : preencher(l, v))).join('\n');
      return `Cláusula ${k}ª. ${cl.titulo}\n${corpo}`;
    }); })(),
    `${cidade}, ${data}.`,
    `CONTRATANTE: ${v.contratante}, ${v.contratante_cnpj}, ${v.contratante_representante}`,
    `CONTRATADA: ${v.contratada}, CNPJ ${v.contratada_cnpj}, ${v.contratada_representante}`,
  ].join('\n\n');
  return { html, texto, variaveis: v };
}
