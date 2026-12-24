// Quem chutou nas duas Copas: saldo de 2018 na horizontal, saldo de 2022 na vertical.
// O ponto central do campo é o zero dos dois.
import { $, COR, comSinal, plural, preso, suave, animar, preparar, carimbar, aoEntrar, aoMudarLargura, parado } from "./gramado.js";

const LIMITE = 3.45;
const NOMEADOS = ["Kylian Mbappé", "Cristiano Ronaldo", "Harry Kane", "Romelu Lukaku", "Neymar"];

export function criarCopas({ jogadores, resumo, curto, dica, escolher }) {
  const tela = $("duas");
  const duas = jogadores.map((g) => {
    const [a, b] = [2018, 2022].map((ano) => globalThis.resumir(g.chutes.filter((c) => c.ano === ano)));
    return { g, a, b };
  }).filter((p) => p.a.n && p.b.n).sort((p, q) => q.a.saldo - p.a.saldo);
  const dez = new Set(duas.slice(0, 10));
  const r = resumo.duas_copas;
  let escolhido = null;
  let sob = null;
  let subida = 1;
  let P;
  let parar = () => {};

  $("copas-texto").textContent = `${r.jogadores} jogadores chutaram nas duas Copas. As bolas cheias são os 10 maiores saldos de 2018. Em 2022, só ${r.dez_melhores_acima_em_2022} deles ficaram acima do esperado, Mbappé entre eles. São ${10 * r.dez_melhores_acima_em_2022}%, quase a mesma proporção que se vê em todos os ${r.jogadores} (${Math.round((100 * r.acima_em_2022) / r.jogadores)}%).`;
  $("copas-frase").textContent = `A correlação entre as duas Copas, que vai de −1 a 1, é ${String(r.correlacao).replace(".", ",").replace("-", "−")}. Isso não descarta o talento: uma Copa tem poucos chutes para medi-lo.`;
  tela.setAttribute("aria-label", `Saldo de ${r.jogadores} jogadores em 2018 e em 2022, sem relação entre os dois. Mbappé ficou bem acima nas duas.`);

  function planejar() {
    const W = tela.parentElement.getBoundingClientRect().width;
    const estreita = W < 560;
    const H = Math.round(preso(W * 0.86, 360, Math.max(480, Math.min(innerHeight - 150, 680))));
    const m = 2;
    P = { W, H, estreita, m, x: (v) => m + ((v + LIMITE) / (2 * LIMITE)) * (W - 2 * m), y: (v) => H - m - ((v + LIMITE) / (2 * LIMITE)) * (H - 2 * m) };
  }

  function desenhar() {
    const { W, H, x, y, m, estreita } = P;
    tela.style.height = `${H}px`;
    const c = preparar(tela, W, H);
    // campo
    c.strokeStyle = "rgba(244,247,234,.88)"; c.lineWidth = 4;
    c.strokeRect(m, m, W - 2 * m, H - 2 * m);
    c.beginPath(); c.moveTo(x(0), m); c.lineTo(x(0), H - m); c.moveTo(m, y(0)); c.lineTo(W - m, y(0)); c.stroke();
    c.beginPath(); c.ellipse(x(0), y(0), x(1) - x(0), y(0) - y(1), 0, 0, 7); c.stroke();

    c.fillStyle = COR.cal; c.textBaseline = "alphabetic";
    const t = estreita ? 17 : 23;
    c.font = `${t}px Placar`;
    const canto = (linhas, direita, embaixo) => {
      c.textAlign = direita ? "right" : "left";
      linhas.forEach((l, i) => c.fillText(l, direita ? W - m - 14 : m + 14, embaixo ? H - m - 14 - (linhas.length - 1 - i) * t * 1.12 : m + 10 + t + i * t * 1.12));
    };
    c.textAlign = "left";
    (estreita ? ["Bem nas", "duas"] : ["Bem nas duas"]).forEach((l, i) => c.fillText(l, x(0) + (estreita ? 26 : 34), m + 10 + t + (estreita ? 24 + i * t * 1.12 : 0))); canto(["Bem só", "em 2022"], false, false);
    canto(["Bem só", "em 2018"], true, true); canto(["Mal nas duas"], false, true);

    // eixos
    c.font = `600 ${estreita ? 14 : 16}px Texto`;
    c.fillStyle = "rgba(244,247,234,.95)";
    for (const v of estreita ? [] : [-2, 2]) {
      c.textAlign = "center"; c.fillText(comSinal(v, 0), x(v), y(0) + 20);
      c.textAlign = "right"; c.fillText(comSinal(v, 0), x(0) - 9, y(v) + 5);
    }
    c.textAlign = "right"; c.fillText(estreita ? "saldo 2018" : "saldo em 2018", W - m - (estreita ? 7 : 12), y(0) + (estreita ? 18 : 20));
    c.save(); c.translate(x(0) + 18, m + 12); c.rotate(-Math.PI / 2); c.fillText(estreita ? "saldo 2022" : "saldo em 2022", 0, 0); c.restore();

    const onde = (p, i) => {
      const q = suave(preso(subida * 1.5 - (i / duas.length) * 0.5));
      return [x(p.a.saldo), y(p.b.saldo * q)];
    };
    const grande = estreita ? 6.5 : 9;
    const pequena = estreita ? 3.4 : 4.6;
    [...duas.keys()].reverse().forEach((i) => {
      const p = duas[i];
      const [px, py] = onde(p, i);
      const forte = dez.has(p);
      if (forte) { c.strokeStyle = "rgba(255,212,0,.5)"; c.lineWidth = 2; c.beginPath(); c.moveTo(px, y(0)); c.lineTo(px, py); c.stroke(); }
      carimbar(c, px, py, forte ? grande : pequena, "ouro");
    });

    c.shadowColor = "#06200e"; c.shadowBlur = 7;
    duas.forEach((p, i) => {
      const marcado = p.g === escolhido || p.g === sob;
      if (!marcado && (subida < 1 || !NOMEADOS.includes(p.g.nome))) return;
      const [px, py] = onde(p, i);
      const raio = dez.has(p) ? grande : pequena;
      if (marcado) { c.strokeStyle = COR.cal; c.lineWidth = 3; c.beginPath(); c.arc(px, py, raio + 4, 0, 7); c.stroke(); }
      c.fillStyle = COR.cal;
      c.font = `${estreita ? 16 : 20}px Placar`;
      const nome = curto(p.g);
      const largo = c.measureText(nome).width;
      const cobertas = (de, ate) => duas.filter((o) => o !== p && x(o.a.saldo) > de && x(o.a.saldo) < ate && Math.abs(y(o.b.saldo) - py) < 14).length;
      const cabe = px + raio + 10 + largo < W - m - 6 && (estreita || cobertas(px, px + raio + 14 + largo) <= cobertas(px - raio - 14 - largo, px));
      const emCima = estreita && Math.abs(py - y(0)) < 16; // na tela pequena o nome ao lado cobriria o eixo
      c.textAlign = emCima ? "center" : cabe ? "left" : "right";
      const lx = emCima ? px + 9 : cabe ? px + raio + 8 : px - raio - 8;
      const ly = emCima ? py - raio - 6 : py + 7;
      c.strokeStyle = "#0f3f1e"; c.lineWidth = 6; c.lineJoin = "round"; c.strokeText(nome, lx, ly);
      c.fillText(nome, lx, ly);
    });
    c.shadowBlur = 0;
  }

  const achar = (e) => {
    const q = tela.getBoundingClientRect();
    let melhor = null;
    let menor = 20;
    for (const p of duas) { const d = Math.hypot(P.x(p.a.saldo) - e.clientX + q.left, P.y(p.b.saldo) - e.clientY + q.top); if (d < menor) { menor = d; melhor = p; } }
    return melhor;
  };
  tela.addEventListener("pointermove", (e) => {
    const p = achar(e);
    tela.style.cursor = p ? "pointer" : "";
    if (sob !== (p?.g || null)) { sob = p?.g || null; if (subida === 1) desenhar(); }
    if (!p) { dica.esconder(); return; }
    dica.mostrar(e.clientX, e.clientY, p.g.nome, [["2018", p.a], ["2022", p.b]].map(([ano, s]) => `${ano}: ${plural(s.gols, "gol", "gols")} em ${plural(s.n, "chute", "chutes")}, saldo ${comSinal(s.saldo)}`));
  });
  tela.addEventListener("pointerleave", () => { dica.esconder(); if (sob) { sob = null; desenhar(); } });
  tela.addEventListener("click", (e) => { const p = achar(e); if (p) escolher(p.g); });

  let visto = false;
  function subir() {
    parar();
    if (parado) { subida = 1; desenhar(); return; }
    subida = 0; desenhar();
    const espera = setTimeout(() => { parar = animar(1500, (p) => { subida = p; desenhar(); }); }, 650);
    parar = () => clearTimeout(espera);
  }
  $("copas-rever").addEventListener("click", subir);
  aoMudarLargura(() => { planejar(); desenhar(); });
  aoEntrar(tela, () => { visto = true; subir(); });
  return {
    mostrar(g) { parar(); subida = visto || parado ? 1 : 0; escolhido = g; planejar(); desenhar(); },
  };
}
