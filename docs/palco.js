// A primeira tela: o campo em perspectiva, os chutes e o replay de cada lance.
// Medidas da StatsBomb: campo de 120 x 80, gol em x = 120 entre y = 36 e 44, altura z na mesma unidade.
import { COR, parado, preso, mistura, suave, chega, animar, preparar, novaTela, grama, carimbar } from "./gramado.js";

const PX = 8; // pixels por unidade nas texturas de grama e de arquibancada
const LADO = 60; // quanto a textura passa de cada lateral
const FUNDO = 126; // onde começa a arquibancada
const RAMPA = 0.62;
const TRAVE = 2.67;

/* ---------- câmera ----------
   Descrita pelo que se vê: horizonte, altura da linha do gol na tela, escala nela e um ponto perto. */
function montar(c) {
  const altura = (c.gol - c.horizonte) / c.escala;
  const razao = (c.pertoTela - c.horizonte) / (c.gol - c.horizonte);
  const recuo = ((120 - c.pertoX) * razao) / (razao - 1); // distância da câmera até a linha do gol
  const foco = c.escala * recuo;
  return {
    ...c, altura, recuo, foco,
    ver(x, y, z = 0) {
      const d = Math.max(0.5, recuo + x - 120);
      const k = foco / d;
      return [c.eixo + (y - c.lado) * k, c.horizonte + (altura - z) * k, k, Math.min(1, altura / d)];
    },
  };
}
const entreCameras = (a, b, t) => {
  const c = {};
  for (const k of ["horizonte", "gol", "escala", "pertoTela", "pertoX", "eixo", "lado"]) c[k] = mistura(a[k], b[k], t);
  return montar(c);
};

function cameraGeral(W, H) {
  if (W < 760) return montar({ horizonte: -H * 0.62, gol: Math.max(H * 0.4, 292), escala: W / 55, pertoTela: Math.max(H * 0.735, 480), pertoX: 84, eixo: W / 2, lado: 40 });
  return montar({ horizonte: -H * 0.18, gol: H * 0.435, escala: Math.min(W / 74, H / 44), pertoTela: H * 0.89, pertoX: 86, eixo: W * 0.63, lado: 40 });
}

// Atrás do chute, com ele e o gol inteiros na parte da tela que fica livre de texto.
function cameraDoLance(W, H, chute) {
  const estreita = W < 760;
  const longe = Math.max(11, 120 - chute.x);
  const abertura = 40 - chute.y;
  const escala = Math.min(estreita ? 15 : 36, (W * (estreita ? 0.6 : 0.4)) / Math.max(4, Math.abs(abertura)));
  return montar({
    horizonte: H * (estreita ? 0.2 : 0.13), gol: H * (estreita ? 0.43 : 0.42), escala, pertoTela: H * (estreita ? 0.63 : 0.82),
    pertoX: 120 - longe, eixo: W * (estreita ? 0.5 : 0.68) - (abertura * escala) / 2, lado: chute.y,
  });
}

/* ---------- texturas ---------- */
function texturaDoCampo() {
  const t = novaTela((80 + 2 * LADO) * PX, 90 * PX);
  const c = t.getContext("2d");
  c.fillStyle = "#1b6a33";
  c.fillRect(0, 0, t.width, t.height);
  const faixa = 5.5;
  for (let i = -8; i < 24; i++) {
    if (i % 2) continue;
    c.fillStyle = "rgba(120,200,70,.2)";
    c.fillRect((i * faixa + 1.25 + LADO) * PX, 0, faixa * PX, t.height);
  }
  for (let i = 0; i < 9; i++) {
    c.fillStyle = i % 2 ? "rgba(0,40,14,.16)" : "rgba(160,220,90,.05)";
    c.fillRect(0, i * 12 * PX, t.width, 12 * PX);
  }
  c.fillStyle = c.createPattern(grama(256, 3), "repeat");
  c.fillRect(0, 0, t.width, t.height);
  return t;
}

function texturaDaTorcida() {
  const t = novaTela((80 + 2 * LADO) * PX, 34 * PX);
  const c = t.getContext("2d");
  c.fillStyle = "#0a1c10";
  c.fillRect(0, 0, t.width, t.height);
  const acaso = globalThis.gerador(11);
  const roupas = ["#dfe6d2", "#8fa587", "#4d6b50", "#c9b98d", "#6f8a6c", "#2f4a35", "#a9b59a", "#3b5a41"];
  for (let fila = 0; fila < 34; fila++) {
    const y = t.height - fila * PX - 8;
    c.fillStyle = "rgba(0,0,0,.35)";
    c.fillRect(0, y + 5, t.width, 3);
    for (let x = (fila % 2) * 4; x < t.width; x += 0.8 * PX) {
      if (acaso() < 0.1 || Math.abs((x % 400) - 200) < 7) continue; // cadeiras vazias e corredores
      const dx = x + acaso() * 3;
      c.globalAlpha = 0.35 + acaso() * 0.5;
      c.fillStyle = roupas[Math.floor(acaso() * roupas.length)];
      c.fillRect(dx, y, 5, 6);
      c.fillStyle = ["#b98a66", "#8a5f43", "#d7ab86", "#5f4030"][Math.floor(acaso() * 4)];
      c.fillRect(dx + 1, y - 3, 3, 3);
    }
  }
  c.globalAlpha = 1;
  return t;
}

/* ---------- o lance ---------- */
// Começo e fim são os dos dados. A altura no meio do caminho é só desenho.
function trajetoria(chute) {
  const dx = chute.fim_x - chute.x;
  const dy = chute.fim_y - chute.y;
  const longe = Math.hypot(dx, dy);
  const alto = chute.fim_z ?? 0.15;
  const arco = Math.min(2.4, longe * 0.055) * (chute.cabeca ? 1.2 : 1);
  return (t) => [chute.x + dx * t, chute.y + dy * t, alto * t + arco * 4 * t * (1 - t)];
}
const duracao = (chute) => 300 + Math.hypot(chute.fim_x - chute.x, chute.fim_y - chute.y) * 14;
const raioDa = (xg, W) => (W < 760 ? 3.4 + Math.sqrt(xg) * 12 : 5 + Math.sqrt(xg) * 21);

export function criarPalco({ fundo, frente, areaDoTexto, aoPontuar, aoLance }) {
  const campo = texturaDoCampo();
  const torcida = texturaDaTorcida();
  let W = 0;
  let H = 0;
  let geral;
  let camera;
  let chutes = [];
  let marcas = []; // o que está desenhado agora: { x, y, xg, ouro, alfa, chute }
  let caminhos = []; // por chute, quanto da trajetória já aparece
  let voo = null; // bola no ar: { chute, t }
  let foco = null; // chute sob o mouse ou em replay
  let emLance = false;
  let balanco = null; // rede balançando
  let clarao = null; // celulares na torcida depois do gol
  let parar = [];
  let pedido = 0;

  const interromper = () => { parar.forEach((f) => f()); parar = []; };
  const pedir = () => { if (!pedido) pedido = requestAnimationFrame(() => { pedido = 0; desenharFrente(); }); };

  /* fundo: gramado, linhas, placas e torcida. Só muda quando a câmera muda. */
  function desenharFundo(rapido) {
    const c = preparar(fundo, W, H);
    const { horizonte, altura, foco: f, recuo, eixo, lado } = camera;
    const passo = rapido ? 2 : 1;
    c.fillStyle = COR.noite;
    c.fillRect(0, 0, W, H);
    // Cada linha da tela está a uma distância só da câmera, então basta esticar uma tira da textura.
    const tira = (textura, sy, d, linha, grossura) => {
      const k = f / d;
      const fonteX = (lado - eixo / k + LADO) * PX;
      c.drawImage(textura, fonteX, linha, (W / k) * PX, Math.max(1, grossura), 0, sy, W, passo + 0.6);
    };
    const yFundo = camera.ver(FUNDO, 40, 0)[1];
    for (let sy = Math.floor(yFundo); sy < H; sy += passo) {
      const d = (altura * f) / (sy - horizonte);
      const linha = (130 - (120 + d - recuo)) * PX;
      if (linha < 0) continue;
      tira(campo, sy, d, Math.min(linha, campo.height - 2), ((d * d) / (altura * f)) * passo * PX);
    }
    const dFundo = recuo + FUNDO - 120;
    const base = 1.6;
    const topo = Math.floor(horizonte + (altura - base) * (f / dFundo));
    let fim = 0; // onde a última fila da arquibancada encontra o escuro
    for (let sy = topo; sy > -passo; sy -= passo) {
      const d = (f * (altura - base + RAMPA * dFundo)) / (sy - horizonte + f * RAMPA);
      const fila = d - dFundo;
      if (fila > 33 || d < 0) { fim = sy; break; }
      tira(torcida, sy, d, torcida.height - fila * PX, 6);
    }
    if (fim > 0) {
      const some = c.createLinearGradient(0, fim, 0, fim + (topo - fim) * 0.6);
      some.addColorStop(0, COR.noite); some.addColorStop(1, "rgba(6,20,11,0)");
      c.fillStyle = some;
      c.fillRect(0, fim - 2, W, topo - fim);
    }
    const sombra = c.createLinearGradient(0, 0, 0, topo);
    sombra.addColorStop(0, "rgba(4,16,8,.93)"); sombra.addColorStop(0.55, "rgba(4,16,8,.72)"); sombra.addColorStop(1, "rgba(4,16,8,.3)");
    c.fillStyle = sombra;
    c.fillRect(0, 0, W, topo + 1);
    placas(c);
    linhas(c);
    luz(c);
  }

  function placas(c) {
    const [x0, y0, k] = camera.ver(125, -40, 0);
    const alto = 1.5 * k;
    const textos = ["3.068 CHUTES", "RÚSSIA 2018", "723 JOGADORES", "CATAR 2022"];
    const largura = 14.5 * k;
    const [golE] = camera.ver(125, 35);
    const [golD] = camera.ver(125, 45);
    const legivel = alto * 0.74 >= 12;
    c.font = `${alto * 0.74}px Placar`;
    c.textAlign = "center";
    c.textBaseline = "middle";
    for (let i = 0, x = x0; x < W; i++, x += largura) {
      if (x + largura < 0) continue;
      const clara = i % 2 === 0;
      c.fillStyle = !clara ? "#0c3b1d" : legivel ? "#dfe8d3" : "#7f9c82";
      c.fillRect(x, y0 - alto, largura - 1.5, alto);
      c.fillStyle = clara ? "#0c3b1d" : "#e9f0dd";
      if (legivel && (x > golD || x + largura < golE)) c.fillText(textos[i % 4], x + largura / 2, y0 - alto * 0.46, largura * 0.92);
    }
    const chao = c.createLinearGradient(0, y0, 0, y0 + alto * 1.4);
    chao.addColorStop(0, "rgba(0,20,6,.6)"); chao.addColorStop(1, "rgba(0,20,6,0)");
    c.fillStyle = chao;
    c.fillRect(0, y0, W, alto * 1.4);
    if (W >= 760 && W > H && !emLance) { // o texto da página fica sobre este canto
      const canto = c.createLinearGradient(W * 0.28, 0, W * 0.47, 0);
      canto.addColorStop(0, "rgba(5,20,10,.96)"); canto.addColorStop(1, "rgba(5,20,10,0)");
      c.fillStyle = canto;
      c.fillRect(0, y0 - alto - 1, W * 0.47, alto + 1);
    }
  }

  function linhas(c) {
    // Cada linha de cal é um polígono no chão, para afinar com a distância.
    const l = 0.2;
    c.fillStyle = "rgba(246,250,236,.88)";
    const faixa = (x1, y1, x2, y2) => {
      const p = [[x1, y1], [x1, y2], [x2, y2], [x2, y1]].map(([x, y]) => camera.ver(Math.max(x, 120 - camera.recuo + 1), y));
      c.beginPath();
      p.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)));
      c.fill();
    };
    const transversal = (x, a, b) => faixa(x - l, a, x + l, b);
    const comprida = (y, a, b) => faixa(a, y - l, b, y + l);
    transversal(120, 0, 80); comprida(0, 40, 120); comprida(80, 40, 120);
    transversal(102, 18, 62); comprida(18, 102, 120); comprida(62, 102, 120);
    transversal(114, 30, 50); comprida(30, 114, 120); comprida(50, 114, 120);
    const [mx, my, mk, mf] = camera.ver(108, 40);
    c.beginPath(); c.ellipse(mx, my, 0.45 * mk, 0.45 * mk * mf, 0, 0, 7); c.fill();
    const arco = (cx, cy, r, a, b) => {
      const pontos = [];
      for (let i = 0; i <= 40; i++) pontos.push(mistura(a, b, i / 40));
      const borda = (q, raio) => camera.ver(cx + Math.cos(q) * raio, cy + Math.sin(q) * raio);
      c.beginPath();
      pontos.forEach((q, i) => { const [x, y] = borda(q, r + l); if (i) c.lineTo(x, y); else c.moveTo(x, y); });
      pontos.reverse().forEach((q) => { const [x, y] = borda(q, r - l); c.lineTo(x, y); });
      c.fill();
    };
    const meia = Math.acos(6 / 10);
    arco(108, 40, 10, Math.PI - meia, Math.PI + meia);
    if (120 - camera.recuo < 58) arco(60, 40, 10, -Math.PI / 2, Math.PI / 2);
  }

  function luz(c) {
    const [gx, gy] = emLance ? [W * 0.58, H * 0.56] : camera.ver(108, 40);
    const poca = c.createRadialGradient(gx, gy, 0, gx, gy, Math.max(W, H) * 0.75);
    poca.addColorStop(0, "rgba(255,255,205,.17)"); poca.addColorStop(0.42, "rgba(170,215,110,.04)");
    poca.addColorStop(0.75, "rgba(2,18,7,.42)"); poca.addColorStop(1, "rgba(2,14,6,.82)");
    c.fillStyle = poca;
    c.fillRect(0, 0, W, H);
    if (W >= 760 && W > H && !emLance) { // descanso para o texto que fica sobre o campo
      const descanso = c.createRadialGradient(W * 0.12, H * 0.44, 0, W * 0.12, H * 0.44, W * 0.27);
      descanso.addColorStop(0, "rgba(4,20,9,.92)"); descanso.addColorStop(0.66, "rgba(4,20,9,.8)"); descanso.addColorStop(1, "rgba(4,20,9,0)");
      c.fillStyle = descanso;
      c.fillRect(0, 0, W * 0.42, H);
    }
    // refletores na cobertura, com a luz se espalhando pela torcida
    const lampada = Math.max(3, Math.min(W, 1500) * 0.0036);
    for (const [cx, cy] of W < 760 ? [] : [[W * 0.655, 34], [W * 0.93, 46]]) {
      const halo = c.createRadialGradient(cx, cy, 0, cx, cy, lampada * 62);
      halo.addColorStop(0, "rgba(255,250,214,.5)"); halo.addColorStop(0.14, "rgba(255,248,205,.2)"); halo.addColorStop(0.5, "rgba(220,235,170,.06)"); halo.addColorStop(1, "rgba(220,235,170,0)");
      c.fillStyle = halo;
      c.fillRect(cx - lampada * 62, 0, lampada * 124, cy + lampada * 62);
      for (let i = 0; i < 24; i++) {
        c.fillStyle = "#fffdf0";
        c.beginPath(); c.arc(cx + ((i % 8) - 3.5) * lampada * 3, cy + (Math.floor(i / 8) - 1) * lampada * 3, lampada, 0, 7); c.fill();
      }
    }
  }

  /* frente: gol, trajetórias, marcas e bola */
  function gol(c) {
    const { ver } = camera;
    const forca = balanco ? balanco.forca : 0;
    const empurra = (y, z) => (forca ? 1.5 * forca * Math.exp(-((y - balanco.y) ** 2 + (z - balanco.z) ** 2) / 1.6) : 0);
    const malha = (de, ate, passo, ponto) => {
      for (let u = de; u <= ate + 1e-6; u += passo) {
        c.beginPath();
        ponto(u).forEach(([x, y, z], i) => { const p = ver(x, y, z); if (i) c.lineTo(p[0], p[1]); else c.moveTo(p[0], p[1]); });
        c.stroke();
      }
    };
    c.lineWidth = 0.8;
    c.strokeStyle = "rgba(244,247,234,.42)";
    const passos = [0, 0.2, 0.4, 0.6, 0.8, 1];
    const fundoDaRede = (z) => 122.2 - (z / TRAVE) * 0.9;
    malha(36, 44, 0.5, (y) => passos.map((q) => { const z = TRAVE * q; return [fundoDaRede(z) + empurra(y, z), y, z]; }));
    malha(0, TRAVE, TRAVE / 6, (z) => Array.from({ length: 17 }, (_, i) => { const y = 36 + i / 2; return [fundoDaRede(z) + empurra(y, z), y, z]; }));
    malha(36, 44, 0.5, (y) => [[120, y, TRAVE], [fundoDaRede(TRAVE) + empurra(y, TRAVE), y, TRAVE]]);
    for (const y of [36, 44]) malha(0, TRAVE, TRAVE / 6, (z) => [[120, y, z], [fundoDaRede(z), y, z]]);
    c.strokeStyle = "#fbfdf4";
    c.lineCap = "round";
    c.lineWidth = Math.max(2.4, camera.escala * 0.2);
    c.beginPath();
    [[36, 0], [36, TRAVE], [44, TRAVE], [44, 0]].forEach(([y, z], i) => { const p = ver(120, y, z); if (i) c.lineTo(p[0], p[1]); else c.moveTo(p[0], p[1]); });
    c.stroke();
  }

  function caminho(c, chute, ate, estilo, grossura) {
    const onde = trajetoria(chute);
    c.strokeStyle = estilo;
    c.lineWidth = grossura;
    c.lineCap = "round";
    c.beginPath();
    for (let i = 0; i <= 18; i++) {
      const [x, y] = camera.ver(...onde((i / 18) * ate));
      if (i) c.lineTo(x, y); else c.moveTo(x, y);
    }
    c.stroke();
  }

  function desenharFrente() {
    const c = preparar(frente, W, H);
    const muitos = marcas.length > 400;
    const texto = areaDoTexto();
    const alfaGeral = emLance ? 0.13 : 1;
    if (emLance && foco) abertura(c, foco);
    if (clarao) {
      for (const l of clarao.luzes) {
        const brilho = 1 - Math.abs(clarao.p - l.hora - 0.15) / 0.15;
        if (brilho <= 0) continue;
        const [x, y] = camera.ver(FUNDO + l.fila, l.y, 1.6 + l.fila * RAMPA);
        c.fillStyle = `rgba(255,255,240,${brilho * 0.95})`;
        c.beginPath(); c.arc(x, y, 2.6, 0, 7); c.fill();
        c.fillStyle = `rgba(255,255,220,${brilho * 0.16})`;
        c.beginPath(); c.arc(x, y, 9, 0, 7); c.fill();
      }
    }
    gol(c);
    if (!muitos) {
      chutes.forEach((chute, i) => {
        if (!caminhos[i] || chute === foco) return;
        c.globalAlpha = alfaGeral;
        caminho(c, chute, caminhos[i], chute.gol ? "rgba(255,212,0,.62)" : "rgba(244,247,234,.2)", chute.gol ? 2 : 1.2);
      });
    }
    for (const m of marcas) {
      if (m.x < 120 - camera.recuo + 3) continue;
      const [x, y, , achata] = camera.ver(m.x, m.y);
      const r = raioDa(m.xg, W) * (muitos ? 0.62 : 1) * (m.pulso || 1);
      const alto = r * preso(achata * 1.2, 0.5, 0.92);
      const sobTexto = !emLance && x < texto.direita && y < texto.baixo;
      c.globalAlpha = m.alfa * (m.chute === foco ? 1 : sobTexto ? 0.25 : alfaGeral);
      c.beginPath(); c.ellipse(x, y, r, alto, 0, 0, 7);
      if (m.ouro > 0.5) {
        c.fillStyle = muitos ? "rgba(255,212,0,.85)" : "rgba(255,212,0,.93)";
        c.fill();
        c.lineWidth = 1.2; c.strokeStyle = "rgba(40,34,0,.75)"; c.stroke();
      } else {
        c.fillStyle = "rgba(244,247,234,.1)";
        if (!muitos) c.fill();
        c.lineWidth = muitos ? 0.9 : 1.7; c.strokeStyle = muitos ? "rgba(244,247,234,.5)" : "rgba(244,247,234,.9)"; c.stroke();
      }
      if (m.chute && m.chute === foco) {
        c.globalAlpha = 1;
        c.lineWidth = 2.5; c.strokeStyle = COR.cal;
        c.beginPath(); c.ellipse(x, y, r + 6, alto + 5, 0, 0, 7); c.stroke();
      }
    }
    c.globalAlpha = 1;
    if (foco && !voo) caminho(c, foco, 1, foco.gol ? COR.ouro : COR.cal, 3);
    if (emLance && foco && !voo) fim(c, foco);
    if (voo) voando(c);
  }

  // Onde a bola parou, quando alguém a parou.
  function fim(c, chute) {
    const [x, y] = camera.ver(...trajetoria(chute)(1));
    const texto = { defendido: "defendido aqui", bloqueado: "bloqueado aqui", trave: "bateu na trave", torto: "acabou aqui" }[chute.desfecho];
    if (!texto || x < 12 || x > W - 12) return; // a bola parou fora do quadro
    c.strokeStyle = COR.cal; c.lineWidth = 4; c.lineCap = "round";
    c.beginPath(); c.moveTo(x - 8, y - 8); c.lineTo(x + 8, y + 8); c.moveTo(x + 8, y - 8); c.lineTo(x - 8, y + 8); c.stroke();
    c.font = `${W < 760 ? 17 : 22}px Placar`;
    const largura = c.measureText(texto).width + 18;
    const esquerda = x + 18 + largura > W - 8 ? x - 18 - largura : x + 18;
    c.fillStyle = "rgba(6,20,11,.9)"; c.fillRect(esquerda, y - 17, largura, 34);
    c.fillStyle = COR.cal; c.textAlign = "left"; c.textBaseline = "middle"; c.fillText(texto, esquerda + 9, y + 1);
  }

  // O gol que o chutador enxerga: o triângulo entre a bola e as duas traves.
  function abertura(c, chute) {
    const p = [[chute.x, chute.y], [120, 36], [120, 44]].map(([x, y]) => camera.ver(x, y));
    const cor = c.createLinearGradient(p[0][0], p[0][1], (p[1][0] + p[2][0]) / 2, p[1][1]);
    cor.addColorStop(0, "rgba(244,247,234,.42)"); cor.addColorStop(1, "rgba(244,247,234,.12)");
    c.fillStyle = cor;
    c.beginPath(); p.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y))); c.closePath(); c.fill();
    c.strokeStyle = "rgba(244,247,234,.55)"; c.lineWidth = 1.4;
    c.beginPath(); c.moveTo(p[1][0], p[1][1]); c.lineTo(p[0][0], p[0][1]); c.lineTo(p[2][0], p[2][1]); c.stroke();
  }

  function voando(c) {
    const { chute, t } = voo;
    const onde = trajetoria(chute);
    const cor = chute.gol ? "255,212,0" : "244,247,234";
    for (let i = 0; i < 14; i++) { // rastro
      const a = preso(t - i * 0.022);
      const b = preso(t - (i + 1) * 0.022);
      const [x1, y1] = camera.ver(...onde(a));
      const [x2, y2] = camera.ver(...onde(b));
      c.strokeStyle = `rgba(${cor},${0.75 * (1 - i / 14)})`;
      c.lineWidth = 5 * (1 - i / 16);
      c.beginPath(); c.moveTo(x1, y1); c.lineTo(x2, y2); c.stroke();
    }
    const [x, y, z] = onde(t);
    const [sx, sy, k, f] = camera.ver(x, y, 0);
    const raio = Math.max(W < 760 ? 4.5 : 6, k * 0.2);
    c.fillStyle = "rgba(0,16,5,.45)";
    c.beginPath(); c.ellipse(sx, sy, raio, raio * f * 0.7, 0, 0, 7); c.fill();
    const [bx, by] = camera.ver(x, y, z + 0.12);
    carimbar(c, bx, by, raio, "cal");
  }

  function balancar(chute) {
    if (!chute.gol) return;
    const estado = { y: chute.fim_y, z: chute.fim_z ?? 1, forca: 0 };
    balanco = estado;
    const luzes = Array.from({ length: 46 }, () => ({ y: -20 + Math.random() * 120, fila: 2 + Math.random() * 24, hora: Math.random() * 0.6 }));
    const flashes = { luzes, p: 0 };
    clarao = flashes;
    animar(900, (p) => { flashes.p = p; pedir(); }, () => { if (clarao === flashes) clarao = null; pedir(); });
    animar(620, (p) => { estado.forca = Math.sin(p * Math.PI * 3) * (1 - p); pedir(); }, () => { if (balanco === estado) balanco = null; pedir(); });
  }

  /* ---------- roteiros ---------- */
  function chutar(chute, ms) {
    return new Promise((pronto) => {
      parar.push(animar(ms, (t) => { voo = { chute, t }; pedir(); }, () => { voo = null; balancar(chute); pronto(); }));
    });
  }
  const esperar = (ms) => new Promise((pronto) => { const id = setTimeout(pronto, ms); parar.push(() => clearTimeout(id)); });

  const placarCheio = () => aoPontuar(chutes.length, true);

  // Mostra os chutes na ordem em que aconteceram. O placar anda junto.
  async function emOrdem() {
    interromper();
    voltarCamera(0);
    if (parado || chutes.length > 400) { tudoPronto(); return; }
    caminhos = chutes.map(() => 0);
    marcas = chutes.map((c) => ({ x: c.x, y: c.y, xg: c.xg, ouro: 0, alfa: 0.28, chute: c }));
    aoPontuar(0);
    const ritmo = preso(3900 / chutes.length, 40, 560);
    const lote = parar;
    for (let i = 0; i < chutes.length; i++) {
      const c = chutes[i];
      const devagar = i < 2 ? 2 : 1;
      await chutar(c, Math.min(duracao(c), ritmo * 1.7) * devagar);
      if (lote !== parar) return;
      caminhos[i] = 1;
      const m = marcas[i];
      m.alfa = 1; m.ouro = c.gol;
      animar(320, (p) => { m.pulso = 1 + 0.7 * (1 - chega(p)); pedir(); });
      aoPontuar(i + 1);
      await esperar(c.gol ? 130 : ritmo * 0.1);
      if (lote !== parar) return;
    }
    aoPontuar(chutes.length, true);
  }

  function tudoPronto() {
    caminhos = chutes.map(() => 1);
    marcas = chutes.map((c) => ({ x: c.x, y: c.y, xg: c.xg, ouro: c.gol, alfa: 1, chute: c }));
    voo = null;
    placarCheio();
    pedir();
  }

  // Troca de jogador: cada marca viaja do desenho antigo para o novo.
  function trocar(novos) {
    interromper();
    voltarCamera(0);
    foco = null; voo = null;
    const antes = marcas.length ? marcas : [{ x: 108, y: 40, xg: 0.1, ouro: 0, alfa: 0 }];
    const livres = [...antes];
    const pares = novos.map((chute, i) => {
      let de;
      if (novos.length > 400 || antes.length > 400 || !livres.length) de = antes[(i * 7) % antes.length];
      else {
        let menor = Infinity; let qual = 0;
        livres.forEach((m, k) => { const d = (m.x - chute.x) ** 2 + (m.y - chute.y) ** 2; if (d < menor) { menor = d; qual = k; } });
        [de] = livres.splice(qual, 1);
      }
      return { de: { ...de }, chute, atraso: (i % 24) / 24 };
    });
    const sobras = livres.length && antes.length <= 400 ? livres.map((m) => ({ ...m })) : [];
    chutes = novos;
    caminhos = novos.map(() => 0);
    placarCheio();
    parar.push(animar(820, (p) => {
      marcas = pares.map(({ de, chute, atraso }) => {
        const t = suave((p * 1.3 - atraso * 0.3));
        return { x: mistura(de.x, chute.x, t), y: mistura(de.y, chute.y, t), xg: mistura(de.xg, chute.xg, t), ouro: t > 0.5 ? chute.gol : de.ouro, alfa: mistura(de.alfa, 1, t), chute };
      });
      for (const s of sobras) if (p < 0.6) marcas.push({ ...s, alfa: s.alfa * (1 - p / 0.6), chute: null });
      pedir();
    }, () => {
      parar.push(animar(700, (p) => {
        caminhos = chutes.map((_, i) => chega(p * 1.6 - (i / chutes.length) * 0.6));
        pedir();
      }));
    }));
  }

  function voltarCamera(ms = 650) {
    if (!emLance) return;
    emLance = false; foco = null; voo = null;
    aoLance(null);
    const de = camera;
    parar.push(animar(ms, (p) => { camera = entreCameras(de, geral, suave(p)); desenharFundo(p < 1); pedir(); }));
  }

  // Replay: a câmera desce para trás do chute, a bola sai e a câmera fica ali até a pessoa sair.
  async function replay(chute) {
    interromper();
    if (marcas.length !== chutes.length || caminhos.some((v) => v < 1)) tudoPronto();
    emLance = true; foco = chute; voo = { chute, t: 0 };
    aoLance(chute, false);
    const de = camera;
    const para = cameraDoLance(W, H, chute);
    const lote = parar;
    await new Promise((pronto) => parar.push(animar(720, (p) => { camera = entreCameras(de, para, suave(p)); desenharFundo(p < 1); pedir(); }, pronto)));
    if (lote !== parar) return;
    if (!parado) await esperar(420); // tempo de ver a abertura antes de a bola sair
    if (lote !== parar) return;
    await chutar(chute, Math.max(650, duracao(chute) * 1.35));
    if (lote !== parar) return;
    aoLance(chute, true);
    pedir();
  }

  function perto(px, py, alcance) {
    let achado = null;
    let menor = alcance;
    for (const m of marcas) {
      if (!m.chute || m.alfa < 0.2) continue;
      const [x, y] = camera.ver(m.x, m.y);
      const d = Math.max(0, Math.hypot(x - px, (y - py) * 1.3) - raioDa(m.xg, W) * 0.7) - (m.ouro ? 2 : 0);
      if (d < menor) { menor = d; achado = m.chute; }
    }
    return achado;
  }

  function medir() {
    const r = frente.getBoundingClientRect();
    if (!r.width || (r.width === W && r.height === H)) return;
    W = r.width; H = r.height;
    geral = cameraGeral(W, H);
    camera = emLance && foco ? cameraDoLance(W, H, foco) : geral;
    desenharFundo();
    desenharFrente();
  }
  new ResizeObserver(medir).observe(frente);
  medir();

  return {
    comecar(lista) { chutes = lista; emOrdem(); },
    trocar, emOrdem, replay, perto,
    sair() { interromper(); if (caminhos.some((v) => v < 1)) tudoPronto(); voltarCamera(); },
    pular() { interromper(); tudoPronto(); },
    realcar(chute) { if (!emLance && foco !== chute) { foco = chute; pedir(); } },
    onde: (chute) => camera.ver(chute.x, chute.y),
    redesenhar() { desenharFundo(); desenharFrente(); },
    get emLance() { return emLance; },
    get andando() { return caminhos.some((v) => v < 1); },
  };
}
