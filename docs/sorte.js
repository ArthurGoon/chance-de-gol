// A faixa da sorte: os mesmos chutes repetidos 1.000 vezes, uma bola por repetição.
// As faixas de corte do gramado são as colunas: 0, 1, 2... gols.
import { $, COR, num, plural, preso, mistura, suave, chega, animar, preparar, carimbar, novaTela, aoEntrar, aoMudarLargura, parado } from "./gramado.js";

const VEZES = 1000;
const porcento = (p) => (p < 0.001 ? "menos de 0,1%" : `${num(p * 100, p < 0.1 ? 1 : 0)}%`);

export function criarSorteio({ curto, dica }) {
  const tela = $("sorteio");
  let g; // jogador ou seleção
  let plano; // geometria e destino de cada bola
  let semente = 2018;
  let parar = () => {};
  let visto = false;

  function planejar() {
    const chances = g.chutes.map((c) => c.xg);
    const p = globalThis.distribuicao(chances);
    const [de, ate] = globalThis.faixaDaSorte(chances);
    const W = tela.parentElement.getBoundingClientRect().width;
    const estreita = W < 760;
    const H = estreita ? 470 : Math.round(preso(innerHeight * 0.58, 430, 600));

    // colunas
    let acumulado = 0;
    let menor = 0;
    let maior = p.length - 1;
    p.some((v, k) => { acumulado += v; menor = k; return acumulado > 0.0008; });
    acumulado = 0;
    p.some((v, k) => { acumulado += v; maior = k; return acumulado > 0.9992; });
    menor = Math.max(0, Math.min(menor, g.gols) - 1);
    if (menor < 4) menor = 0;
    maior = Math.max(maior, g.gols, menor + (estreita ? 5 : 7)) + 1;
    const largo = Math.ceil((maior - menor + 1) / (estreita ? 15 : 30)); // gols por coluna
    const n = Math.ceil((maior - menor + 1) / largo);
    const margem = estreita ? 10 : Math.max(40, W * 0.044);
    const passo = (W - 2 * margem) / n;
    const coluna = (gols) => preso(Math.floor((gols - menor) / largo), 0, n - 1);
    const meio = (gols) => margem + (coluna(gols) + 0.5) * passo;

    // repetições
    const rodadas = globalThis.sortear(chances, VEZES, semente);
    const contagem = new Array(n).fill(0);
    rodadas.forEach((r) => { contagem[coluna(r.length)]++; });
    const cheia = Math.max(...contagem);
    const base = H - (estreita ? 104 : 126);
    const teto = estreita ? 170 : 176;
    let d = estreita ? 9 : 15;
    const cabe = () => Math.max(1, Math.floor((passo * 0.9) / d));
    while (d > 2.4 && Math.ceil(cheia / cabe()) * d * 0.88 > base - teto) d -= 0.25;
    const porFila = cabe();
    const pilha = new Array(n).fill(0);
    const bolas = rodadas.map((r) => {
      const c = coluna(r.length);
      const i = pilha[c]++;
      const fila = Math.floor(i / porFila);
      const vaga = i % porFila;
      const nestaFila = Math.min(porFila, contagem[c] - fila * porFila);
      // de dentro para fora, para a pilha crescer pelo meio
      const lugar = (vaga % 2 ? 1 : -1) * Math.ceil(vaga / 2) + (nestaFila % 2 ? 0 : 0.5);
      return { x: margem + (c + 0.5) * passo + lugar * d + (fila % 2 && porFila > 2 ? d * 0.25 : -d * 0.25), y: base - d / 2 - fila * d * 0.88, gols: r.length };
    });
    return { W, H, estreita, n, menor, largo, margem, passo, coluna, meio, contagem, rodadas, bolas, d, base, de, ate, chances, topoEm: (x) => base - Math.ceil((contagem[Math.floor((x - margem) / passo)] || 0) / porFila) * d * 0.88 };
  }

  // Durante o sorteio a conta anda junto com as bolas. A chance exata só aparece no fim.
  function escrever(ja = VEZES) {
    const { de, ate, chances, rodadas } = plano;
    const serve = g.saldo >= 0 ? (r) => r.length >= g.gols : (r) => r.length <= g.gols;
    let extremo = 0;
    for (let i = 0; i < ja; i++) extremo += serve(rodadas[i]);
    const varios = g.tipo !== "jogador";
    const alcance = de === ate ? plural(de, "gol", "gols") : `de ${de} a ${plural(ate, "gol", "gols")}`;
    $("sorte-titulo").textContent = `Com ${g.n === 1 ? "o mesmo chute" : `os mesmos ${g.n.toLocaleString("pt-BR")} chutes`}, ${varios ? "finalizadores médios fariam" : "um finalizador médio faria"} ${alcance}`;
    const exata = g.saldo >= 0 ? globalThis.peloMenos(chances, g.gols) : globalThis.noMaximo(chances, g.gols);
    const b = document.createElement("b");
    b.textContent = `${extremo.toLocaleString("pt-BR")} de ${ja.toLocaleString("pt-BR")}`;
    const feito = g.saldo >= 0 ? `chegar a ${plural(g.gols, "gol", "gols")}${g.gols < g.n ? " ou mais" : ""}` : g.gols ? `ficar em ${plural(g.gols, "gol", "gols")} ou menos` : "não fazer nenhum gol";
    const real = g.tipo === "todos" ? `Saíram ${g.gols} gols.` : `${curto(g)} fez ${plural(g.gols, "gol", "gols")}.`;
    $("sorte-frase").setAttribute("aria-live", ja < VEZES ? "off" : "polite"); // o leitor de tela só ouve o fim da conta
    if (!ja) $("sorte-frase").textContent = `${real} E só com a sorte, em quantas repetições isso acontece?`;
    else $("sorte-frase").replaceChildren(`${real} Só com a sorte, ${feito} aconteceu em `, b, ja < VEZES ? ` ${ja === 1 ? "repetição" : "repetições"}.` : ` repetições. Pela conta exata, a chance é de ${porcento(exata)}.`);
    tela.setAttribute("aria-label", `Mil repetições dos mesmos chutes, empilhadas pelo total de gols. Pelo menos 95% ficam ${alcance}. O resultado real foi ${plural(g.gols, "gol", "gols")}.`);
  }

  // Desenha uma vez e guarda. Durante o sorteio só mudam as bolas no ar e a fila de chutes.
  function guardar(desenho) {
    const t = novaTela(1, 1);
    desenho(preparar(t, plano.W, plano.H));
    return t;
  }

  // tempo(i) diz em que ponto da queda está a bola i: 0 ou menos ainda não saiu, 1 já parou.
  function desenhar(tempo) {
    const P = plano;
    tela.style.height = `${P.H}px`;
    const c = preparar(tela, P.W, P.H);
    P.cenario ||= guardar(cenario);
    P.marca ||= guardar(bandeira);
    c.drawImage(P.cenario, 0, 0, P.W, P.H);
    if (!P.assentadas) { P.assentadas = guardar(() => {}); P.paradas = new Uint8Array(VEZES); }
    const chao = P.assentadas.getContext("2d");
    const noAr = [];
    for (let i = 0; i < VEZES; i++) {
      const t = P.paradas[i] ? 1 : tempo(i);
      if (t >= 1) { if (!P.paradas[i]) { P.paradas[i] = 1; carimbar(chao, P.bolas[i].x, P.bolas[i].y, P.d / 2 - 0.3, "cal"); } } else if (t > 0) noAr.push([i, t]);
    }
    c.drawImage(P.assentadas, 0, 0, P.W, P.H);
    for (const [i, t] of noAr) {
      const b = P.bolas[i];
      carimbar(c, mistura(P.W / 2 + (b.x - P.W / 2) * 0.82, b.x, chega(t * 1.5)), mistura(P.estreita ? 112 : 118, b.y, t * t * (0.6 + 0.4 * t)), P.d / 2 - 0.3, "cal");
    }
    c.drawImage(P.marca, 0, 0, P.W, P.H);
    const caidas = P.paradas.reduce((a, b) => a + b, 0);
    chutesEmFila(c, tempo, caidas);
    if (caidas !== P.contadas) { P.contadas = caidas; escrever(caidas); }
  }

  function cenario(c) {
    const P = plano;
    const { base, passo, margem, estreita } = P;

    // faixas de corte
    for (let k = -Math.ceil(margem / passo); k < P.n + Math.ceil(margem / passo); k++) {
      const x = margem + k * passo;
      const primeiro = P.menor + k * P.largo;
      const dentro = primeiro + P.largo - 1 >= P.de && primeiro <= P.ate;
      const claro = c.createLinearGradient(0, 60, 0, P.H);
      const cor = k % 2 ? "0,30,10" : "150,215,95";
      const forca = k % 2 ? (dentro ? 0.12 : 0.36) : dentro ? 0.26 : 0.07;
      claro.addColorStop(0, `rgba(${cor},0)`); claro.addColorStop(0.45, `rgba(${cor},${forca})`); claro.addColorStop(0.88, `rgba(${cor},${forca})`); claro.addColorStop(1, `rgba(${cor},0)`);
      c.fillStyle = claro;
      c.fillRect(x, 0, passo + 0.5, P.H);
    }

    // linha do gol e números pintados
    c.fillStyle = "rgba(244,247,234,.94)";
    c.fillRect(0, base, P.W, 5);
    const corpo = Math.min(estreita ? 30 : 58, passo * (P.largo > 1 ? 0.42 : 0.78));
    const salto = Math.ceil((P.largo > 1 ? 44 : 20) / passo);
    c.textAlign = "center"; c.textBaseline = "alphabetic";
    for (let k = 0; k < P.n; k++) {
      const v = P.menor + k * P.largo;
      const real = k === P.coluna(g.gols);
      if (k % salto && !real) continue;
      if (!real && salto > 1 && Math.abs(k - P.coluna(g.gols)) < salto) continue;
      c.font = `${Math.max(corpo, 15)}px Placar`;
      c.fillStyle = real ? COR.ouro : "rgba(244,247,234,.94)";
      c.fillText(real ? g.gols : v, margem + (k + 0.5) * passo, base + 14 + Math.max(corpo, 15) * 0.8);
    }

    // colchete de cal
    const yb = base + (estreita ? 62 : 80);
    const x1 = margem + P.coluna(P.de) * passo + 4;
    const x2 = margem + (P.coluna(P.ate) + 1) * passo - 4;
    c.strokeStyle = COR.cal; c.lineWidth = 4; c.lineJoin = "miter"; c.lineCap = "butt";
    c.beginPath(); c.moveTo(x1, yb - 10); c.lineTo(x1, yb); c.lineTo(x2, yb); c.lineTo(x2, yb - 10); c.stroke();
    c.font = `600 ${estreita ? 16 : 19}px Texto`;
    c.fillStyle = COR.cal;
    const frase = P.de === P.ate ? `Faixa da sorte: ${plural(P.de, "gol", "gols")}, em pelo menos 95% das vezes` : `Faixa da sorte: de ${P.de} a ${plural(P.ate, "gol", "gols")}, ${P.estreita ? "95%" : "pelo menos 95%"} das vezes`;
    const meiaFrase = c.measureText(frase).width / 2 + 10;
    c.fillText(frase, preso((x1 + x2) / 2, meiaFrase, P.W - meiaFrase), yb + (estreita ? 24 : 29));
  }

  // Os chutes em fila, do tamanho da chance. Na repetição da vez, os que entraram acendem.
  function chutesEmFila(c, tempo, caidas) {
    const P = plano;
    let vez = caidas - 1;
    if (caidas <= LENTAS) for (vez = LENTAS - 1; vez > 0 && tempo(vez) <= -1;) vez--;
    const entraram = new Set(P.rodadas[vez]);
    const y = P.estreita ? 62 : 58;
    c.textBaseline = "alphabetic"; c.textAlign = "center";
    if (P.chances.length <= 200) {
      const folga = P.W - 2 * Math.max(P.margem, 18);
      const maior = P.estreita ? 9 : 15;
      const tamanho = (xg) => 0.24 + 0.76 * Math.sqrt(xg);
      const soma = P.chances.reduce((t, x) => t + 2 * tamanho(x), 0);
      const r = Math.min(maior, folga / (soma * 1.18));
      const vao = Math.min(9, (folga - soma * r) / P.chances.length);
      let x = P.W / 2 - (soma * r + vao * (P.chances.length - 1)) / 2;
      P.chances.forEach((xg, i) => {
        const raio = tamanho(xg) * r;
        c.beginPath(); c.arc(x + raio, y, Math.max(0.8, raio - 0.8), 0, 7);
        if (entraram.has(i)) { c.fillStyle = COR.cal; c.fill(); } else { c.strokeStyle = "rgba(244,247,234,.72)"; c.lineWidth = 1.4; c.stroke(); }
        x += 2 * raio + vao;
      });
    }
    c.fillStyle = COR.cal;
    c.font = `${P.estreita ? 20 : 25}px Placar`;
    c.fillText(`Repetição ${(vez + 1).toLocaleString("pt-BR")}: ${plural(entraram.size, "gol", "gols")}`, P.W / 2, y + (P.estreita ? 37 : 44));
    if (P.chances.length <= 200) {
      c.font = `${P.estreita ? 15 : 17}px Texto`;
      c.fillText(P.estreita ? "Círculo maior, chance maior. Cheio, entrou." : "Os chutes, do tamanho da chance de cada um. Cheios, os que entraram nesta repetição", P.W / 2, 26);
    }
  }

  // A bandeira de escanteio marca o que aconteceu de verdade.
  function bandeira(c) {
    const P = plano;
    const x = P.meio(g.gols);
    const e = P.estreita ? 0.72 : 1;
    const vira = x > P.W * 0.62 ? -1 : 1;
    const l = 74 * e; const a = 56 * e;
    c.font = `${P.estreita ? 17 : 23}px Placar`;
    const nome = g.tipo === "todos" ? "Resultado" : curto(g);
    const alcance = l + 11 * e + Math.max(c.measureText(nome).width, c.measureText("de verdade").width);
    // a bandeira sobe até passar das pilhas que o texto dela cobriria
    let pilhas = P.base - 58 * e;
    for (let q = 0; q < alcance + P.passo / 2; q += P.passo / 2) pilhas = Math.min(pilhas, P.topoEm(x + vira * Math.min(q, alcance + 6)));
    const topo = Math.max(P.estreita ? 112 : 122, pilhas - 92 * e);
    c.fillStyle = "rgba(0,20,6,.4)";
    c.beginPath(); c.ellipse(x + 9, P.base + 1, 15, 4, 0, 0, 7); c.fill();
    c.fillStyle = "rgba(255,212,0,.16)";
    c.fillRect(x - P.passo / 2, topo, P.passo, P.base - topo);
    c.fillStyle = "#fffdf0"; c.fillRect(x - 2.5, topo, 5, P.base - topo + 3);
    c.fillStyle = COR.ouro;
    c.beginPath();
    c.moveTo(x, topo);
    c.bezierCurveTo(x + vira * l * 0.35, topo - 8 * e, x + vira * l * 0.62, topo + 9 * e, x + vira * l, topo + 1);
    c.lineTo(x + vira * l, topo + a + 1);
    c.bezierCurveTo(x + vira * l * 0.62, topo + a + 9 * e, x + vira * l * 0.35, topo + a - 8 * e, x, topo + a);
    c.fill();
    c.fillStyle = "#10240f"; c.textAlign = "center"; c.textBaseline = "alphabetic";
    c.font = `${(g.gols > 99 ? 34 : 46) * e}px Placar`;
    c.fillText(g.gols, x + (vira * l) / 2, topo + 45 * e);
    c.fillStyle = COR.cal;
    c.font = `${P.estreita ? 17 : 23}px Placar`;
    c.textAlign = vira > 0 ? "left" : "right";
    const fim = x + vira * (l + 4 * e);
    const largo = alcance - l + 8;
    c.fillStyle = "rgba(6,24,12,.86)"; c.fillRect(vira > 0 ? fim : fim - largo, topo + 1, largo, a);
    c.fillStyle = COR.cal;
    [nome, "de verdade"].forEach((t, i) => c.fillText(t, x + vira * (l + 11 * e), topo + 24 * e + i * (P.estreita ? 19 : 26)));
  }

  const LENTAS = 4;
  const pronto = () => 1;
  const aindaNao = () => -1; // antes de a cena entrar na tela
  function rodar() {
    parar();
    plano.assentadas = null;
    if (parado) { desenhar(pronto); return; }
    // As quatro primeiras repetições saem devagar. Depois o ritmo acelera até 1.000.
    const ms = 6200;
    const saida = (i) => (i < LENTAS ? 150 + i * 560 : 150 + LENTAS * 560 + 2900 * ((i - LENTAS) / (VEZES - LENTAS)) ** 0.62);
    parar = animar(ms, (p) => {
      const agora = p * ms;
      desenhar(p >= 1 ? pronto : (i) => { const t = agora - saida(i); return t < 0 ? -1 : t < 200 && i < LENTAS ? -0.5 : preso((t - (i < LENTAS ? 200 : 0)) / 620, 0.0001); });
    });
  }

  // Trocar de jogador: as bolas viajam da pilha antiga para a nova.
  function mostrar(novo) {
    parar();
    const antes = plano;
    g = novo;
    plano = planejar();
    escrever();
    if (!visto || parado) { desenhar(visto || parado ? pronto : aindaNao); return; }
    const destino = plano.bolas;
    parar = animar(900, (p) => {
      plano.assentadas = null;
      if (p >= 1) { plano.bolas = destino; desenhar(pronto); return; }
      plano.bolas = destino.map((b, i) => { const t = suave(p * 1.35 - (i % 35) / 100); return { ...b, x: mistura(antes.bolas[i].x, b.x, t), y: mistura(antes.bolas[i].y, b.y, t) }; });
      desenhar(pronto);
    });
  }

  $("sortear").addEventListener("click", () => { visto = true; semente += 1; plano = planejar(); escrever(); rodar(); });
  tela.addEventListener("pointermove", (e) => {
    const r = tela.getBoundingClientRect();
    const k = Math.floor((e.clientX - r.left - plano.margem) / plano.passo);
    const y = e.clientY - r.top;
    if (k < 0 || k >= plano.n || y < 130) { dica.esconder(); return; }
    const a = plano.menor + k * plano.largo;
    const titulo = plano.largo > 1 ? `De ${a} a ${a + plano.largo - 1} gols` : plural(a, "gol", "gols");
    dica.mostrar(e.clientX, e.clientY, titulo, [`${plural(plano.contagem[k], "repetição", "repetições")} em 1.000`]);
  });
  tela.addEventListener("pointerleave", dica.esconder);
  aoMudarLargura(() => { parar(); plano = planejar(); desenhar(visto || parado ? pronto : aindaNao); });
  aoEntrar(tela, () => { visto = true; rodar(); });
  return { mostrar };
}
