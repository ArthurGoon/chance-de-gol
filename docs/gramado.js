// O que todas as cenas usam: cores, texto, tempo, tela de desenho e textura de grama.

export const COR = { cal: "#f4f7ea", ouro: "#ffd400", noite: "#06140b", grama: "#1c6b33" };
export const parado = matchMedia("(prefers-reduced-motion: reduce)").matches;

export const $ = (id) => document.getElementById(id);
export const num = (v, casas = 1) => v.toLocaleString("pt-BR", { minimumFractionDigits: casas, maximumFractionDigits: casas }).replace("-", "−");
export const comSinal = (v, casas = 1) => {
  const texto = num(Math.abs(v), casas);
  return /^0,0*$/.test(texto) ? texto : `${v > 0 ? "+" : "−"}${texto}`;
};
export const chance = (v) => (v < 0.01 ? "menos de 1%" : v > 0.99 ? "mais de 99%" : `${Math.round(v * 100)}%`);
export const plural = (n, um, varios) => `${n.toLocaleString("pt-BR")} ${n === 1 ? um : varios}`;

export const preso = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
export const mistura = (a, b, t) => a + (b - a) * t;
export const suave = (t) => { const u = preso(t); return u < 0.5 ? 4 * u ** 3 : 1 - (-2 * u + 2) ** 3 / 2; };
export const chega = (t) => 1 - (1 - preso(t)) ** 3;

// Roda quadro(p) de p = 0 a 1. Devolve uma função que interrompe.
export function animar(ms, quadro, fim) {
  if (parado || ms <= 0) { quadro(1); fim?.(); return () => {}; }
  let vivo = true;
  const inicio = performance.now();
  const passo = (agora) => {
    if (!vivo) return;
    const p = preso((agora - inicio) / ms);
    quadro(p);
    if (p < 1) requestAnimationFrame(passo); else fim?.();
  };
  requestAnimationFrame(passo);
  return () => { vivo = false; };
}

// Ajusta o canvas ao tamanho na página e à densidade da tela. Devolve o contexto em pixels de CSS.
export function preparar(canvas, largura, altura) {
  const d = Math.min(devicePixelRatio || 1, 2);
  if (canvas.width !== Math.round(largura * d) || canvas.height !== Math.round(altura * d)) {
    canvas.width = Math.round(largura * d);
    canvas.height = Math.round(altura * d);
  }
  const c = canvas.getContext("2d");
  c.setTransform(d, 0, 0, d, 0, 0);
  c.clearRect(0, 0, largura, altura);
  return c;
}

export const novaTela = (w, h) => Object.assign(document.createElement("canvas"), { width: w, height: h });

// Avisa uma vez quando o elemento entra na tela, e a cada mudança de largura.
export function aoEntrar(elemento, fazer) {
  const olho = new IntersectionObserver(([e]) => { if (e.isIntersecting) { olho.disconnect(); fazer(); } }, { threshold: 0.35 });
  olho.observe(elemento);
}
export function aoMudarLargura(fazer) {
  let antes = innerWidth;
  let espera;
  addEventListener("resize", () => {
    if (innerWidth === antes) return;
    antes = innerWidth;
    clearTimeout(espera);
    espera = setTimeout(fazer, 120);
  });
}

// Fios de grama: ruído claro e escuro, usado como mosaico nas cenas e no campo em perspectiva.
export function grama(lado = 256, semente = 7) {
  const t = novaTela(lado, lado);
  const c = t.getContext("2d", { willReadFrequently: true });
  const imagem = c.createImageData(lado, lado); // pixel a pixel: bem mais rápido que milhares de retângulos
  const pixels = new Uint32Array(imagem.data.buffer);
  const acaso = globalThis.gerador(semente);
  for (let i = 0; i < lado * lado * 0.16; i++) {
    const claro = acaso() > 0.5;
    const cor = claro ? (Math.round((0.03 + acaso() * 0.08) * 255) << 24) | 0x78ebbe : (Math.round((0.05 + acaso() * 0.13) * 255) << 24) | 0x061600;
    const x = Math.floor(acaso() * lado);
    const y = Math.floor(acaso() * lado);
    for (let k = Math.floor(acaso() * 4); k >= 0; k--) pixels[((y + k) % lado) * lado + x] = cor;
  }
  c.putImageData(imagem, 0, 0);
  return t;
}

// Bola pronta para carimbar, com luz de refletor vindo de cima. cor = "cal" ou "ouro".
const bolas = new Map();
export function bola(raio, cor = "cal") {
  const chave = `${raio.toFixed(1)}${cor}`;
  if (bolas.has(chave)) return bolas.get(chave);
  const escala = 3;
  const lado = Math.ceil((raio * 2 + 4) * escala);
  const t = novaTela(lado, lado);
  const c = t.getContext("2d");
  const m = lado / 2;
  const r = raio * escala;
  c.fillStyle = "rgba(0,18,6,.45)";
  c.beginPath(); c.ellipse(m + r * 0.18, m + r * 0.28, r, r * 0.95, 0, 0, 7); c.fill();
  const luz = c.createRadialGradient(m - r * 0.35, m - r * 0.45, r * 0.1, m, m, r * 1.05);
  const tons = cor === "ouro" ? ["#fff3a8", "#ffd400", "#c79200"] : ["#ffffff", "#eef2e4", "#a9b8a4"];
  luz.addColorStop(0, tons[0]); luz.addColorStop(0.55, tons[1]); luz.addColorStop(1, tons[2]);
  c.fillStyle = luz;
  c.beginPath(); c.arc(m, m, r, 0, 7); c.fill();
  bolas.set(chave, t);
  return t;
}
export function carimbar(c, x, y, raio, cor) {
  const t = bola(raio, cor);
  const lado = t.width / 3;
  c.drawImage(t, x - lado / 2, y - lado / 2, lado, lado);
}
