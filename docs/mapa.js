// Mapa interativo de chutes. Lê dados.json, gerado por analise/40_painel.py.
// O campo segue o padrão da StatsBomb: 120 x 80, com o gol em x = 120 e y entre 36 e 44.
const NS = "http://www.w3.org/2000/svg";
const $ = (id) => document.getElementById(id);
const cor = (nome) => getComputedStyle(document.documentElement).getPropertyValue(`--${nome}`).trim();
const num = (v, casas = 1) => v.toLocaleString("pt-BR", { minimumFractionDigits: casas, maximumFractionDigits: casas });
const ESCALA = 10;
const INICIO = 74; // só o campo de ataque
const px = (y) => y * ESCALA;
const py = (x) => (120 - x) * ESCALA + 26;

function svg(pai, tag, atributos = {}, texto) {
  const e = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(atributos)) e.setAttribute(k, v);
  if (texto !== undefined) e.textContent = texto;
  pai.append(e);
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
  const b = document.createElement("b");
  b.textContent = titulo;
  d.replaceChildren(b, ...linhas.flatMap((l) => [document.createTextNode(l), document.createElement("br")]));
  d.style.opacity = 1;
  const { width, height } = d.getBoundingClientRect();
  d.style.left = `${Math.max(8, Math.min(e.clientX + 16, innerWidth - width - 8))}px`;
  d.style.top = `${Math.max(8, e.clientY - height - 14)}px`;
}
const esconderDica = () => { $("dica").style.opacity = 0; };

fetch("dados.json").then((r) => r.json()).then(iniciar);

function iniciar(dados) {
  const chutes = dados.chutes.map((linha) => Object.fromEntries(dados.colunas.map((c, i) => [c, linha[i]])));
  iniciarMapa(dados, chutes);
}

function iniciarMapa({ times, jogadores }, chutes) {
  const s = $("mapa");
  const opcao = (valor, nome) => new Option(nome, valor);
  const comChute = [...new Set(chutes.map((c) => c.time))].sort((a, b) => times[a].localeCompare(times[b], "pt-BR"));
  $("time").replaceChildren(opcao("", "Todas"), ...comChute.map((t) => opcao(t, times[t])));

  function listarJogadores() {
    const atual = $("jogador").value;
    const doTime = [...new Set(chutes.filter((c) => $("time").value === "" || c.time === +$("time").value).map((c) => c.jogador))];
    doTime.sort((a, b) => jogadores[a].localeCompare(jogadores[b], "pt-BR"));
    $("jogador").replaceChildren(opcao("", "Todos"), ...doTime.map((j) => opcao(j, jogadores[j])));
    if (doTime.includes(+atual) && atual !== "") $("jogador").value = atual;
  }

  function atualizar() {
    const passa = (id, v) => $(id).value === "" || +$(id).value === v;
    const base = chutes.filter((c) => passa("ano", c.ano) && passa("time", c.time));
    const lista = base.filter((c) => passa("jogador", c.jogador));
    const gols = lista.reduce((t, c) => t + c.gol, 0);
    $("t-chutes").textContent = lista.length.toLocaleString("pt-BR");
    $("t-gols").textContent = gols;
    $("t-xg").textContent = num(lista.reduce((t, c) => t + c.xg, 0));

    s.replaceChildren();
    desenharCampo(s);
    const muitos = lista.length > 400;
    const raio = (c) => 4 + Math.sqrt(c.xg) * (muitos ? 13 : 20);
    for (const c of [...lista].sort((a, b) => a.gol - b.gol)) {
      if (c.x < INICIO) continue;
      const visual = c.gol ? { fill: cor("gol"), "fill-opacity": 0.8, stroke: "#fff" } : { fill: "none", stroke: cor("erro"), "stroke-opacity": muitos ? 0.35 : 0.8 };
      svg(s, "circle", { cx: px(c.y), cy: py(c.x), r: raio(c), "stroke-width": 1.5, ...visual });
    }
    s.onpointermove = (e) => {
      const p = noCampo(s, e);
      let perto = null;
      let menor = 4;
      for (const c of lista) {
        const d = (c.x - p.x) ** 2 + (c.y - p.y) ** 2 - (c.gol ? 0.05 : 0);
        if (d < menor) [menor, perto] = [d, c];
      }
      if (!perto) return esconderDica();
      mostrarDica(e, jogadores[perto.jogador], [
        `${times[perto.time]} contra ${times[perto.adversario]}, ${perto.ano}, ${perto.minuto + 1}º minuto`,
        `${perto.gol ? "Gol" : "Não foi gol"}, com ${perto.xg < 0.01 ? "menos de 1" : Math.round(perto.xg * 100)}% de chance`]);
    };
    s.onpointerleave = esconderDica;
    preencherTabela(base);
  }

  function preencherTabela(base) {
    const soma = new Map();
    for (const c of base) {
      const t = soma.get(c.jogador) || { chave: c.jogador, gols: 0, xg: 0 };
      t.gols += c.gol;
      t.xg += c.xg;
      soma.set(c.jogador, t);
    }
    const linhas = [...soma.values()].sort((a, b) => b.gols - b.xg - (a.gols - a.xg)).slice(0, 8);
    $("tabela").replaceChildren(...linhas.map((l) => {
      const tr = document.createElement("tr");
      const nome = document.createElement("td");
      const botao = document.createElement("button");
      botao.textContent = jogadores[l.chave];
      botao.addEventListener("click", () => { $("jogador").value = l.chave; atualizar(); });
      nome.append(botao);
      const saldo = l.gols - l.xg;
      const valores = [l.gols, num(l.xg), `${saldo >= 0 ? "+" : "−"}${num(Math.abs(saldo))}`].map((v) => {
        const td = document.createElement("td");
        td.className = "n";
        td.textContent = v;
        return td;
      });
      tr.append(nome, ...valores);
      return tr;
    }));
  }

  $("time").addEventListener("change", () => { listarJogadores(); atualizar(); });
  ["ano", "jogador"].forEach((id) => $(id).addEventListener("change", atualizar));
  $("limpar").addEventListener("click", () => {
    ["ano", "time"].forEach((id) => { $(id).value = ""; });
    listarJogadores();
    $("jogador").value = "";
    atualizar();
  });
  listarJogadores();
  atualizar();
}
