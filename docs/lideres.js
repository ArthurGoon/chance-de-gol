// Os 723 jogadores e, no mesmo eixo, o primeiro colocado de 100 repetições em que todos finalizam igual.
import { $, COR, comSinal, plural, num, preso, chega, animar, preparar, carimbar, aoEntrar, aoMudarLargura, parado } from "./gramado.js";

const EIXO = [-3.4, 6.9];
const NOMEADOS = ["Kylian Mbappé", "Neymar", "Denis Cheryshev"];

export function criarLideres({ jogadores, resumo, curto, dica, escolher }) {
  const tela = $("saldos");
  let visto = false;
  const lista = jogadores.map((g) => ({ g, saldo: g.saldo, fora: g.gols > globalThis.faixaDaSorte(g.chutes.map((c) => c.xg))[1] }));
  const lider = lista.reduce((a, b) => (b.saldo > a.saldo ? b : a));
  const igualam = resumo.lideres_por_acaso.filter((v) => v >= +lider.saldo.toFixed(2)).length;
  const pertoDeZero = lista.filter((l) => Math.abs(l.saldo) < 0.5).length;
  let escolhido = lider.g;
  let sob = null;
  let P;
  let parar = () => {};
  let tempo = 1;

  $("lideres-texto").textContent = `Em cima, o saldo de cada um: gols menos gols esperados. Embaixo, 100 bolas resumem 20.000 repetições em que todos finalizam igual: cada uma é o saldo do primeiro da lista. Em ${igualam} de cada 100, a sorte sozinha chega ao saldo de ${curto(lider.g)}.`;
  $("lideres-frase").textContent = `${resumo.acima_da_faixa} jogadores, as bolas grandes à direita, passaram da própria faixa da sorte. Se todos finalizassem igual, uns ${Math.round(resumo.acima_por_acaso)} passariam por acaso. Isso não prova talento de ${curto(lider.g)}, mas o saldo é o único maior do que a sorte costuma dar ao primeiro da lista.`;
  tela.setAttribute("aria-label", `Saldo de ${resumo.jogadores} jogadores, de ${comSinal(Math.min(...lista.map((l) => l.saldo)))} a ${comSinal(lider.saldo)}. Quase todos perto de zero. Quando todos finalizam igual, o primeiro da lista fica quase sempre entre ${comSinal(resumo.maior_saldo_por_acaso[0])} e ${comSinal(resumo.maior_saldo_por_acaso[2])}.`);

  // Empilha bolas em colunas estreitas sobre uma base. As maiores entram primeiro e as outras desviam.
  // Com âncora, as colunas começam nela e nenhuma bola troca de lado.
  function empilhar(itens, x, raio, base, ancora) {
    const postas = [];
    for (const it of [...itens].sort((a, b) => raio(b) - raio(a) || Math.abs(a.saldo) - Math.abs(b.saldo))) {
      const r = raio(it);
      const passo = 2 * r;
      const cx = ancora !== undefined ? ancora + (Math.floor((x(it.saldo) - ancora) / passo + 1e-6) + 0.5) * passo : r < 5 ? Math.round(x(it.saldo) / passo) * passo : x(it.saldo);
      const perto = postas.filter((b) => Math.abs(b.x - cx) < b.r + r - 0.05).sort((a, b) => b.y - a.y);
      let y = base - r;
      for (const b of perto) {
        const dy = Math.sqrt((b.r + r) ** 2 - (b.x - cx) ** 2);
        if (y > b.y - dy && y < b.y + dy) y = b.y - dy;
      }
      postas.push({ ...it, x: cx, y, r });
    }
    return postas;
  }

  function planejar() {
    const W = tela.parentElement.getBoundingClientRect().width;
    const estreita = W < 700;
    const eixo = estreita ? 330 : Math.round(preso(innerHeight * 0.36, 264, 372));
    const H = eixo + (estreita ? 176 : 164);
    const chao = H - (estreita ? 34 : 18);
    const x = (v) => 6 + ((v - EIXO[0]) / (EIXO[1] - EIXO[0])) * (W - 12);
    const raio = (l) => (l === lider || l.g === lider.g ? (estreita ? 9 : 14) : l.fora ? (estreita ? 5.5 : 8.5) : NOMEADOS.includes(l.g.nome) || l.g === escolhido ? (estreita ? 5.5 : 8.5) : pequeno);
    let pequeno = estreita ? 2.2 : 4;
    let bolas;
    do { bolas = empilhar(lista, x, raio, eixo - 20); pequeno -= 0.2; } while (Math.min(...bolas.map((b) => b.y - b.r)) < 40 && pequeno > 0.9);
    let daSorte = estreita ? 4 : 7.2;
    let sorte;
    do { daSorte -= 0.2; sorte = empilhar(resumo.lideres_por_acaso.map((saldo) => ({ saldo })), x, () => daSorte, chao, x(+lider.saldo.toFixed(2))); } while (Math.min(...sorte.map((b) => b.y - b.r)) < eixo + 24);
    P = { W, H, chao, estreita, x, eixo, bolas, sorte };
  }

  function desenhar() {
    const { W, H, chao, x, eixo, bolas, sorte, estreita } = P;
    tela.style.height = `${H}px`;
    const c = preparar(tela, W, H);
    // eixo: a linha de cal no meio, com os números pintados
    c.fillStyle = "rgba(244,247,234,.92)";
    c.fillRect(0, eixo - 19, W, 3); c.fillRect(0, eixo + 19, W, 3);
    c.textAlign = "center"; c.textBaseline = "middle";
    c.font = `${estreita ? 18 : 25}px Placar`;
    for (let v = -3; v <= 6; v++) c.fillText(v ? comSinal(v, 0) : "0", x(v), eixo + 1.5);

    // marca do líder atravessa as duas fileiras
    const m = bolas.find((b) => b.g === lider.g);
    c.fillStyle = COR.ouro;
    c.fillRect(m.x - 1.5, m.y, 3, eixo - 17 - m.y);
    c.fillRect(m.x - 1.5, eixo + 19, 3, chao - 19 - eixo);
    c.fillStyle = "rgba(255,212,0,.13)";
    c.fillRect(m.x, eixo + 22, W - m.x, chao - eixo - 22);

    bolas.forEach((b, i) => {
      const t = preso(tempo * 2.1 - (i / bolas.length) * 0.8);
      if (!t) return;
      const y = b.y - (1 - chega(t)) * (eixo * 0.7);
      c.globalAlpha = b.r > 5 || b.fora || b.g === lider.g ? 1 : 0.8;
      carimbar(c, b.x, y, b.r, "ouro");
    });
    c.globalAlpha = 1;
    sorte.forEach((b, i) => {
      const t = preso(tempo * 2.1 - 0.9 - (i / sorte.length) * 0.25);
      if (t) carimbar(c, b.x, b.y - (1 - chega(t)) * 130, b.r - 0.3, "cal");
    });

    c.shadowColor = "#06200e"; c.shadowBlur = 7;
    c.textBaseline = "alphabetic"; c.textAlign = "left"; c.fillStyle = COR.cal;
    c.font = `${estreita ? 18 : 25}px Placar`;
    const titulo = (texto, y) => texto.split("|").forEach((l, i) => c.fillText(l, estreita ? 0 : 6, y + i * (estreita ? 20 : 28)));
    titulo(estreita ? "Os 723|de verdade" : "Os 723 jogadores,|de verdade", 26);
    titulo(estreita ? "O primeiro|da lista, só|com a sorte" : "O primeiro da lista|quando só há sorte", eixo + (estreita ? 50 : 58));

    if (!estreita) {
      const px = x(0.35);
      c.fillText(`${pertoDeZero} deles ficaram a menos`, px, 104); c.fillText("de meio gol do esperado", px, 132);
    }

    // nomes
    const nomes = new Set([...NOMEADOS, escolhido.nome, sob?.nome]);
    for (const b of bolas) {
      if (!b.g || !nomes.has(b.g.nome)) continue;
      const grande = b.g === lider.g;
      if (b.g === escolhido || b.g === sob) {
        c.strokeStyle = COR.cal; c.lineWidth = 3;
        c.beginPath(); c.arc(b.x, b.y, b.r + 4, 0, 7); c.stroke();
      }
      const alto = grande ? (estreita ? 20 : 30) : estreita ? 15 : 19;
      c.fillStyle = COR.cal; c.textAlign = "center";
      c.font = `${alto}px Placar`;
      const texto = curto(b.g);
      const meia = c.measureText(texto).width / 2 + 2;
      const cx = preso(b.x, meia, W - meia);
      const muro = Math.abs(b.saldo) < 1 ? 60 : 0; // no meio da multidão o nome sobe por cima dela
      const y = muro ? Math.min(b.y - b.r - 12, topoEm(b.x, meia) - 26) : b.y - b.r - (grande ? 38 : 30);
      c.fillText(texto, cx, y);
      c.font = `600 ${estreita ? 14 : 17}px Texto`;
      c.fillText(comSinal(b.saldo), cx, y + (grande && !estreita ? 22 : 17));
    }
    c.textAlign = "left"; c.font = `${estreita ? 17 : 25}px Placar`;
    if (W < 1200 && !estreita) { c.fillText(`${igualam} em 100`, m.x + 12, eixo + 52); c.fillText("chegam lá", m.x + 12, eixo + 80); } else if (estreita) { c.fillText(`${igualam} em`, m.x + 8, eixo + 48); c.fillText("100", m.x + 8, eixo + 67); } else c.fillText(`${igualam} em 100 chegam lá`, m.x + 12, eixo + 56);
    c.shadowBlur = 0;
  }
  const topoEm = (cx, meia) => Math.min(...P.bolas.filter((b) => Math.abs(b.x - cx) < meia).map((b) => b.y - b.r));

  const achar = (e) => {
    const r = tela.getBoundingClientRect();
    const px = e.clientX - r.left;
    const py = e.clientY - r.top;
    let melhor = null;
    let menor = 18;
    for (const b of [...P.bolas, ...P.sorte]) { const d = Math.hypot(b.x - px, b.y - py) - b.r; if (d < menor) { menor = d; melhor = b; } }
    return melhor;
  };
  tela.addEventListener("pointermove", (e) => {
    const b = achar(e);
    tela.style.cursor = b?.g ? "pointer" : "";
    if (sob !== (b?.g || null)) { sob = b?.g || null; if (tempo === 1) desenhar(); }
    if (!b) dica.esconder();
    else if (b.g) dica.mostrar(e.clientX, e.clientY, b.g.nome, [`${b.g.detalhe}, ${plural(b.g.n, "chute", "chutes")}`, `${plural(b.g.gols, "gol", "gols")}, ${num(b.g.xg)} esperados, saldo ${comSinal(b.saldo)}`]);
    else dica.mostrar(e.clientX, e.clientY, `Líder com ${comSinal(b.saldo)}`, ["Quando todos finalizam igual"]);
  });
  tela.addEventListener("pointerleave", () => { dica.esconder(); if (sob) { sob = null; desenhar(); } });
  tela.addEventListener("click", (e) => { const b = achar(e); if (b?.g) escolher(b.g); });

  aoMudarLargura(() => { planejar(); desenhar(); });
  aoEntrar(tela, () => { visto = true; if (!parado) parar = animar(1900, (p) => { tempo = p; desenhar(); }); });
  return {
    mostrar(g) { escolhido = g.tipo === "jogador" ? g : lider.g; parar(); tempo = visto || parado ? 1 : 0; planejar(); desenhar(); },
  };
}
