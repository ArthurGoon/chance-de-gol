// Mapa interativo de chutes. Lê dados.json, gerado por analise/40_painel.py.
// O campo segue o padrão da StatsBomb: 120 x 80, com o gol em x = 120 e y entre 36 e 44.
const NS = "http://www.w3.org/2000/svg";
const $ = (id) => document.getElementById(id);
const cor = (nome) => getComputedStyle(document.documentElement).getPropertyValue(`--${nome}`).trim();
const num = (v, casas = 1) => v.toLocaleString("pt-BR", { minimumFractionDigits: casas, maximumFractionDigits: casas });
const comSinal = (v) => {
  const texto = num(Math.abs(v));
  return texto === "0,0" ? texto : `${v > 0 ? "+" : "−"}${texto}`;
};
const chance = (v) => (v < 0.01 ? "menos de 1%" : v > 0.99 ? "mais de 99%" : `${Math.round(v * 100)}%`);
const plural = (n, um, varios) => `${n.toLocaleString("pt-BR")} ${n === 1 ? um : varios}`;
const ESCALA = 10;
const INICIO = 74; // o desenho mostra só o campo de ataque
const POUCOS = 10;
const LINHAS = 10;
const px = (y) => y * ESCALA;
const py = (x) => (120 - x) * ESCALA + 26;

function svg(pai, tag, atributos = {}, texto) {
  const e = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(atributos)) e.setAttribute(k, v);
  if (texto !== undefined) e.textContent = texto;
  pai.append(e);
  return e;
}

function el(tag, classe, texto) {
  const e = document.createElement(tag);
  if (classe) e.className = classe;
  if (texto !== undefined) e.textContent = texto;
  return e;
}

function desenharCampo(s) {
  s.setAttribute("viewBox", `0 0 800 ${py(INICIO)}`);
  const traco = { fill: "none", stroke: cor("traco"), "stroke-width": 2.5 };
  svg(s, "rect", { x: px(18), y: py(120), width: 440, height: 180, ...traco });
  svg(s, "rect", { x: px(30), y: py(120), width: 200, height: 60, ...traco });
  svg(s, "path", { d: `M${px(32)} ${py(102)} A100 100 0 0 0 ${px(48)} ${py(102)}`, ...traco });
  svg(s, "line", { x1: 0, x2: 800, y1: py(120), y2: py(120), ...traco });
  svg(s, "circle", { cx: 400, cy: py(108), r: 3.5, fill: cor("traco") });
  svg(s, "rect", { x: px(36), y: py(120) - 16, width: 80, height: 16, fill: "#fff", stroke: cor("tinta"), "stroke-width": 3 });
}

const noCampo = (s, e) => {
  const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(s.getScreenCTM().inverse());
  return { x: 120 - (p.y - 26) / ESCALA, y: p.x / ESCALA };
};

function mostrarDica(e, titulo, linhas) {
  const d = $("dica");
  d.replaceChildren(el("b", "", titulo), ...linhas.map((l) => el("div", "", l)));
  d.style.opacity = 1;
  const { width, height } = d.getBoundingClientRect();
  d.style.left = `${Math.max(8, Math.min(e.clientX + 16, innerWidth - width - 8))}px`;
  d.style.top = `${e.clientY - height - 14 < 8 ? e.clientY + 18 : e.clientY - height - 14}px`;
}
const esconderDica = () => { $("dica").style.opacity = 0; };
addEventListener("scroll", esconderDica, { passive: true });

function comDica(elemento, aoPassar) {
  elemento.onpointermove = aoPassar;
  elemento.onpointerdown = aoPassar;
  elemento.onpointerleave = (e) => { if (e.pointerType !== "touch") esconderDica(); };
}

fetch("dados.json")
  .then((r) => (r.ok ? r.json() : Promise.reject(new Error(r.status))))
  .then((dados) => { $("painel").hidden = false; iniciar(dados); })
  .catch((erro) => { $("painel").hidden = true; $("falha").hidden = false; console.error(erro); });

function iniciar({ colunas, times, jogadores, resumo, chutes: linhas }) {
  const chutes = linhas.map((linha) => Object.fromEntries(colunas.map((c, i) => [c, linha[i]])));
  const timeDe = new Map(chutes.map((c) => [c.jogador, times[c.time]]));
  const s = $("mapa");
  const opcao = (valor, nome) => new Option(nome, valor);
  let ordem = 1;

  const comChute = [...new Set(chutes.map((c) => c.time))].sort((a, b) => times[a].localeCompare(times[b], "pt-BR"));
  $("time").replaceChildren(opcao("", "Todas"), ...comChute.map((t) => opcao(t, times[t])));

  const passa = (id, v) => $(id).value === "" || +$(id).value === v;
  const doFiltro = () => chutes.filter((c) => passa("ano", c.ano) && passa("time", c.time));

  function listarJogadores() {
    const atual = $("jogador").value;
    const ids = [...new Set(doFiltro().map((c) => c.jogador))];
    ids.sort((a, b) => jogadores[a].localeCompare(jogadores[b], "pt-BR"));
    $("jogador").replaceChildren(opcao("", "Todos"), ...ids.map((j) => opcao(j, jogadores[j])));
    $("jogador").value = atual !== "" && ids.includes(+atual) ? atual : "";
  }

  function atualizar() {
    esconderDica();
    const base = doFiltro();
    const lista = base.filter((c) => passa("jogador", c.jogador));
    desenharMapa(lista);
    preencherNumeros(lista);
    preencherExemplos(lista);
    desenharRanking(base);
    desenharCopas();
  }

  const jogo = (c) => `${times[c.time]} contra ${times[c.adversario]}, ${c.ano}, ${c.minuto} min`;

  function desenharMapa(lista) {
    s.replaceChildren();
    desenharCampo(s);
    const muitos = lista.length > 400;
    const raio = (c) => 4 + Math.sqrt(c.xg) * (muitos ? 13 : 20);
    for (const c of [...lista].sort((a, b) => a.gol - b.gol || b.xg - a.xg)) {
      if (c.x < INICIO) continue;
      const visual = c.gol ? { fill: cor("gol"), "fill-opacity": 0.8, stroke: "#fff" } : { fill: "none", stroke: cor("erro"), "stroke-opacity": muitos ? 0.35 : 0.8 };
      svg(s, "circle", { cx: px(c.y), cy: py(c.x), r: raio(c), "stroke-width": 1.5, ...visual });
    }
    const longe = lista.filter((c) => c.x < INICIO).length;
    $("longe").textContent = longe ? `${plural(longe, "chute", "chutes")} de mais longe, sem gol, ${longe === 1 ? "não aparece" : "não aparecem"} no desenho.` : "";
    comDica(s, (e) => {
      const p = noCampo(s, e);
      let perto = null;
      let menor = e.pointerType === "touch" ? 12 : 4;
      for (const c of lista) {
        const d = (c.x - p.x) ** 2 + (c.y - p.y) ** 2 - (c.gol ? 0.05 : 0);
        if (d < menor) [menor, perto] = [d, c];
      }
      if (!perto) return esconderDica();
      mostrarDica(e, jogadores[perto.jogador], [jogo(perto), `${perto.gol ? "Gol" : "Não foi gol"}${perto.cabeca ? ", de cabeça" : ""}. Chance: ${chance(perto.xg)}`]);
    });
  }

  function preencherNumeros(lista) {
    const r = resumir(lista);
    $("t-chutes").textContent = r.n.toLocaleString("pt-BR");
    $("t-gols").textContent = r.gols;
    $("t-xg").textContent = num(r.xg);
    $("t-chutes-nome").textContent = r.n === 1 ? "chute" : "chutes";
    $("t-gols-nome").textContent = r.gols === 1 ? "gol" : "gols";
    const [de, ate] = faixaDaSorte(lista.map((c) => c.xg));
    const lugar = r.gols > ate ? "ficou acima dessa faixa" : r.gols < de ? "ficou abaixo dessa faixa" : "está dentro dessa faixa: a sorte basta para explicar a diferença";
    const alcance = de === ate ? `faria ${plural(de, "gol", "gols")}` : `faria de ${de} a ${plural(ate, "gol", "gols")}`;
    const quem = $("jogador").value !== "" ? "um finalizador médio" : "um grupo de finalizadores médios";
    $("veredito").textContent = `Com ${r.n === 1 ? "esse chute" : "esses mesmos chutes"}, ${quem} ${alcance} em 95% das vezes. O resultado real, ${plural(r.gols, "gol", "gols")}, ${lugar}.`;
    $("poucos").textContent = r.n < POUCOS ? `Atenção: ${r.n === 1 ? "é só 1 chute" : `são só ${r.n} chutes`}, muito pouco para avaliar alguém.` : "";
  }

  function preencherExemplos(lista) {
    const gols = lista.filter((c) => c.gol);
    const perdidos = lista.filter((c) => !c.gol);
    const itens = [];
    if (gols.length) itens.push(["Gol mais difícil", gols.reduce((a, b) => (b.xg < a.xg ? b : a))]);
    if (perdidos.length) itens.push(["Maior chance perdida", perdidos.reduce((a, b) => (b.xg > a.xg ? b : a))]);
    $("exemplos").replaceChildren(...itens.map(([titulo, c]) => {
      const li = el("li");
      const texto = el("div");
      texto.append(el("span", "nota", titulo), el("strong", "", jogadores[c.jogador]), el("span", "nota", jogo(c)));
      li.append(texto, el("b", "", chance(c.xg)));
      return li;
    }));
  }

  function desenharRanking(base) {
    const grupos = Map.groupBy ? Map.groupBy(base, (c) => c.jogador) : base.reduce((m, c) => m.set(c.jogador, [...(m.get(c.jogador) || []), c]), new Map());
    const todos = [...grupos].map(([j, cs]) => ({ j, cs, ...resumir(cs) })).filter((l) => l.saldo * ordem > 0).sort((a, b) => ordem * (b.saldo - a.saldo));
    const linhas = todos.slice(0, LINHAS);
    linhas.forEach((l) => { l.faixa = faixaDaSorte(l.cs.map((c) => c.xg)); });
    const maximo = Math.max(3, ...linhas.map((l) => Math.max(l.gols, l.faixa[1])));
    const escolhido = $("jogador").value;
    $("ranking").replaceChildren(...linhas.map((l) => {
      const tr = el("tr", String(l.j) === escolhido ? "ativo" : "");
      const nome = el("td");
      const botao = el("button", "", jogadores[l.j]);
      botao.type = "button";
      botao.setAttribute("aria-pressed", String(l.j) === escolhido);
      botao.addEventListener("click", () => {
        $("jogador").value = String(l.j) === escolhido ? "" : l.j;
        atualizar();
      });
      nome.append(botao, el("span", "nota", `${timeDe.get(l.j)}, ${plural(l.n, "chute", "chutes")}`));
      const celula = el("td", "faixa");
      const W = innerWidth > 820 ? 200 : 90;
      const g = svg(celula, "svg", { viewBox: `0 0 ${W} 26`, preserveAspectRatio: "xMinYMid", role: "img", "aria-label": `Faixa da sorte de ${l.faixa[0]} a ${l.faixa[1]} gols` });
      const x = (v) => 8 + (v / maximo) * (W - 16);
      svg(g, "line", { x1: x(0), x2: x(maximo), y1: 13, y2: 13, stroke: cor("linha"), "stroke-width": 1 });
      svg(g, "rect", { x: x(l.faixa[0]) - 5, y: 7, width: x(l.faixa[1]) - x(l.faixa[0]) + 10, height: 12, rx: 6, fill: cor("faixa") });
      svg(g, "rect", { x: x(l.xg) - 1.5, y: 4, width: 3, height: 18, fill: cor("bola") });
      svg(g, "circle", { cx: x(l.gols), cy: 13, r: 6, fill: cor("gol"), stroke: "#fff", "stroke-width": 1.5 });
      comDica(celula, (e) => mostrarDica(e, jogadores[l.j], [`${plural(l.gols, "gol", "gols")} em ${plural(l.n, "chute", "chutes")}, ${num(l.xg)} esperados`, `Faixa da sorte: de ${l.faixa[0]} a ${plural(l.faixa[1], "gol", "gols")}`]));
      tr.append(nome, celula, ...[l.gols, num(l.xg), comSinal(l.saldo)].map((v) => el("td", "n", v)));
      return tr;
    }));
    $("ranking-vazio").hidden = linhas.length > 0;
  }

  // Saldo de 2018 contra saldo de 2022, para quem chutou nas duas Copas.
  const porCopa = new Map();
  for (const c of chutes) {
    const j = porCopa.get(c.jogador) || {};
    (j[c.ano] ||= []).push(c);
    porCopa.set(c.jogador, j);
  }
  const duas = [...porCopa].filter(([, c]) => c[2018] && c[2022]).map(([j, c]) => ({ j, a: resumir(c[2018]), b: resumir(c[2022]) }));

  function desenharCopas() {
    const g = $("copas");
    const L = Math.max(280, Math.round(g.getBoundingClientRect().width));
    const A = Math.min(380, Math.round(L * 0.82));
    g.replaceChildren();
    g.setAttribute("viewBox", `0 0 ${L} ${A}`);
    g.setAttribute("height", A);
    const x = (v) => 42 + ((v + 3) / 6) * (L - 60);
    const y = (v) => A - 48 - ((v + 3) / 6) * (A - 62);
    for (const v of [-2, 0, 2]) {
      const fio = { stroke: v ? cor("linha") : "#9aa39c", "stroke-width": 1 };
      svg(g, "line", { x1: x(v), x2: x(v), y1: y(-3), y2: y(3), ...fio });
      svg(g, "line", { y1: y(v), y2: y(v), x1: x(-3), x2: x(3), ...fio });
      svg(g, "text", { x: x(v), y: A - 28, "text-anchor": "middle" }, v > 0 ? `+${v}` : v < 0 ? `−${-v}` : "0");
      svg(g, "text", { x: x(-3) - 8, y: y(v) + 5, "text-anchor": "end" }, v > 0 ? `+${v}` : v < 0 ? `−${-v}` : "0");
    }
    svg(g, "text", { x: (x(-3) + x(3)) / 2, y: A - 6, "text-anchor": "middle" }, "Saldo em 2018");
    svg(g, "text", { x: x(-3) + 4, y: 12 }, "Saldo em 2022");
    const escolhido = $("jogador").value;
    const marcado = (p) => String(p.j) === escolhido;
    for (const p of [...duas].sort((a, b) => marcado(a) - marcado(b))) {
      svg(g, "circle", { cx: x(p.a.saldo), cy: y(p.b.saldo), r: marcado(p) ? 8 : 5, fill: marcado(p) ? cor("gol") : cor("bola"), "fill-opacity": marcado(p) ? 1 : 0.6, stroke: "#fff", "stroke-width": 1.5 });
    }
    const nomear = duas.filter((p) => marcado(p) || (escolhido === "" && Math.max(Math.abs(p.a.saldo), Math.abs(p.b.saldo)) > 2));
    for (const p of nomear) {
      const direita = x(p.a.saldo) > L * 0.65;
      svg(g, "text", { x: x(p.a.saldo) + (direita ? -11 : 11), y: y(p.b.saldo) + 5, "text-anchor": direita ? "end" : "start", class: "nome" }, jogadores[p.j]);
    }
    comDica(g, (e) => {
      const q = new DOMPoint(e.clientX, e.clientY).matrixTransform(g.getScreenCTM().inverse());
      const d2 = (p) => (x(p.a.saldo) - q.x) ** 2 + (y(p.b.saldo) - q.y) ** 2;
      const p = duas.reduce((a, b) => (d2(b) < d2(a) ? b : a));
      if (d2(p) > 400) return esconderDica();
      mostrarDica(e, jogadores[p.j], [["2018", p.a], ["2022", p.b]].map(([ano, r]) => `${ano}: ${plural(r.gols, "gol", "gols")} em ${plural(r.n, "chute", "chutes")}, saldo ${comSinal(r.saldo)}`));
    });
  }

  const inteiro = (v) => Math.round(v);
  $("t-acima").textContent = `Na base inteira, ${resumo.acima_da_faixa} dos ${resumo.jogadores} jogadores passaram da faixa da sorte. Se todos finalizassem igual, uns ${inteiro(resumo.acima_por_acaso)} passariam por acaso, e o maior saldo da lista ficaria perto de ${comSinal(resumo.maior_saldo_por_acaso[1])}. O de Mbappé é ${comSinal(resumo.maior_saldo)}.`;
  $("t-duas").textContent = `${resumo.duas_copas.jogadores} jogadores chutaram nas duas Copas. Se o saldo medisse só qualidade, quem foi bem em 2018 iria bem em 2022, e os pontos subiriam da esquerda para a direita. A correlação, que vai de −1 a 1, é ${num(resumo.duas_copas.correlacao, 2).replace("-", "−")}.`;

  $("time").addEventListener("change", () => { listarJogadores(); atualizar(); });
  $("ano").addEventListener("change", () => { listarJogadores(); atualizar(); });
  $("jogador").addEventListener("change", atualizar);
  $("limpar").addEventListener("click", () => {
    ["ano", "time", "jogador"].forEach((id) => { $(id).value = ""; });
    listarJogadores();
    atualizar();
  });
  const abas = document.querySelectorAll("[data-ordem]");
  abas.forEach((b) => b.addEventListener("click", () => {
    ordem = +b.dataset.ordem;
    abas.forEach((o) => o.setAttribute("aria-pressed", o === b));
    atualizar();
  }));
  let largura = innerWidth;
  addEventListener("resize", () => { if (innerWidth !== largura) { largura = innerWidth; atualizar(); } });
  listarJogadores();
  atualizar();
}
