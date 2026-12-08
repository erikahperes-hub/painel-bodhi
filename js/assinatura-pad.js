// Área para assinar com o dedo ou o mouse. Usada pela página do cliente (assinar.html) e pelo painel (assinatura da Bôdhi).
// caixa: elemento com position relative e altura definida; dentro dele é criado o <canvas>.
export function ligarPad(caixa, aoMudar = () => {}) {
  const cv = caixa.querySelector('canvas') || caixa.appendChild(document.createElement('canvas'));
  const ctx = cv.getContext('2d');
  const r = Math.min(2, window.devicePixelRatio || 1);
  let tem = false; let desenhando = false; let ult = null;
  const cor = '#1b2a3a';
  const marcar = (v) => { tem = v; caixa.classList.toggle('tem', v); aoMudar(v); };
  const ajustar = () => { const b = caixa.getBoundingClientRect(); cv.width = Math.max(1, b.width * r); cv.height = Math.max(1, b.height * r); ctx.setTransform(r, 0, 0, r, 0, 0); ctx.lineWidth = 2.4; ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.strokeStyle = cor; ctx.fillStyle = cor; marcar(false); };
  const pos = (e) => { const b = cv.getBoundingClientRect(); return [e.clientX - b.left, e.clientY - b.top]; };
  cv.addEventListener('pointerdown', (e) => { e.preventDefault(); try { cv.setPointerCapture(e.pointerId); } catch { /* ok */ } desenhando = true; ult = pos(e); ctx.beginPath(); ctx.arc(ult[0], ult[1], 1.1, 0, Math.PI * 2); ctx.fill(); });
  cv.addEventListener('pointermove', (e) => {
    if (!desenhando) return; e.preventDefault();
    const p = pos(e); ctx.beginPath(); ctx.moveTo(ult[0], ult[1]); ctx.lineTo(p[0], p[1]); ctx.stroke(); ult = p;
    if (!tem) marcar(true);
  });
  const parar = () => { desenhando = false; };
  ['pointerup', 'pointercancel', 'pointerleave'].forEach((ev) => cv.addEventListener(ev, parar));
  ajustar();
  let largura = caixa.getBoundingClientRect().width;
  const aoRedimensionar = () => { const w = caixa.getBoundingClientRect().width; if (Math.abs(w - largura) > 2 && !tem) { largura = w; ajustar(); } };
  window.addEventListener('resize', aoRedimensionar);
  return {
    tem: () => tem,
    limpar() { ctx.clearRect(0, 0, cv.width, cv.height); marcar(false); },
    // Recorta só a parte desenhada e reduz para no máximo 600 px de largura (imagem leve).
    imagem() {
      const px = ctx.getImageData(0, 0, cv.width, cv.height).data;
      let x0 = cv.width; let y0 = cv.height; let x1 = 0; let y1 = 0;
      for (let y = 0; y < cv.height; y++) for (let x = 0; x < cv.width; x++) if (px[(y * cv.width + x) * 4 + 3] > 10) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
      if (x1 <= x0 || y1 <= y0) return '';
      const m = 8 * r; x0 = Math.max(0, x0 - m); y0 = Math.max(0, y0 - m); x1 = Math.min(cv.width, x1 + m); y1 = Math.min(cv.height, y1 + m);
      const k = Math.min(1, 600 / (x1 - x0));
      const out = document.createElement('canvas'); out.width = Math.round((x1 - x0) * k); out.height = Math.round((y1 - y0) * k);
      out.getContext('2d').drawImage(cv, x0, y0, x1 - x0, y1 - y0, 0, 0, out.width, out.height);
      return out.toDataURL('image/png');
    },
    desligar() { window.removeEventListener('resize', aoRedimensionar); },
  };
}
