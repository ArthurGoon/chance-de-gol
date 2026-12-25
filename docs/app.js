// Liga os dados às cenas. dados.json é gerado por analise/40_painel.py.
import { $, num, comSinal, chance, plural, grama, aoEntrar, parado } from "./gramado.js";
import { criarPalco } from "./palco.js";
import { criarSorteio } from "./sorte.js";
import { criarLideres } from "./lideres.js";
import { criarCopas } from "./copas.js";
import { baixar } from "./baixar.js";

const DESTAQUES = ["Kylian Mbappé", "Neymar", "Lionel Messi", "Cristiano Ronaldo", "Harry Kane", "Denis Cheryshev", "Brasil", "Argentina", "Todos os chutes"];
const CURTO = { "Kylian Mbappé": "Mbappé", "Lionel Messi": "Messi", "Harry Kane": "Kane", "Denis Cheryshev": "Cheryshev", "Cristiano Ronaldo": "Cristiano", "Romelu Lukaku": "Lukaku", "Todos os chutes": "Todos" };
const DESFECHO = { gol: "Gol", defendido: "Defesa do goleiro", bloqueado: "Bloqueado", fora: "Para fora", torto: "Errou o alvo", trave: "Na trave" };
const ANUNCIO = { gol: "Gol", defendido: "Defesa", bloqueado: "Bloqueado", fora: "Para fora", torto: "Errou", trave: "Na trave" };
const POUCOS = 10;

const semAcento = (t) => t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[øØ]/g, "o").replace(/[łŁ]/g, "l").replace(/[ðÐ]/g, "d").toLowerCase();
const el = (tag, classe, texto) => {
  const e = document.createElement(tag);
  if (classe) e.className = classe;
  if (texto !== undefined) e.textContent = texto;
  return e;
};

Promise.all([
  baixar("dados.json"),
  document.fonts.load("20px Placar").catch(() => {}), document.fonts.load("20px Texto").catch(() => {}),
]).then(async ([dados]) => {
  await new Promise((pronto) => { requestAnimationFrame(() => setTimeout(pronto)); setTimeout(pronto, 100); }); // o título aparece antes do campo
  iniciar(dados);
}).catch((erro) => { $("conteudo").hidden = true; $("falha").hidden = false; console.error(erro); });

function iniciar({ colunas, times, jogadores, resumo, modelos, chutes: linhas }) {
  const chutes = linhas.map((linha) => Object.fromEntries(colunas.map((c, i) => [c, linha[i]])));
  const grupo = (tipo, nome, lista, detalhe) => ({ tipo, nome, detalhe, chutes: lista, ...globalThis.resumir(lista) });
  const separar = (campo) => {
    const g = new Map();
    for (const c of chutes) (g.get(c[campo]) || g.set(c[campo], []).get(c[campo])).push(c);
    return g;
  };
  const deJogador = [...separar("jogador")].map(([j, lista]) => grupo("jogador", jogadores[j], lista, times[lista[0].time]));
  const deTime = [...separar("time")].map(([t, lista]) => grupo("time", times[t], lista, "Seleção"));
  const todos = grupo("todos", "Todos os chutes", chutes, "723 jogadores");
  const catalogo = [...deJogador, ...deTime, todos];
  for (const g of catalogo) g.busca = semAcento(`${g.nome} ${g.tipo === "jogador" ? g.detalhe : ""}`);
  const achar = (nome) => catalogo.find((g) => g.nome === nome);
  const lider = deJogador.reduce((a, b) => (b.saldo > a.saldo ? b : a));
  const esperado = (v) => num(v, v > 0 && v < 0.095 ? 2 : 1);
  const curto = (g) => CURTO[g.nome] || g.nome;
  let atual = lider;

  /* ---------- dica ---------- */
  const dica = {
    mostrar(x, y, titulo, linhasDaDica) {
      const d = $("dica");
      d.replaceChildren(el("b", "", titulo), ...linhasDaDica.map((l) => el("div", "", l)));
      const { width, height } = d.getBoundingClientRect();
      d.style.transform = `translate(${Math.max(8, Math.min(x + 18, innerWidth - width - 8))}px,${y - height - 16 < 8 ? y + 22 : y - height - 16}px)`;
      d.style.opacity = 1;
    },
    esconder() { $("dica").style.opacity = 0; },
  };
  addEventListener("scroll", dica.esconder, { passive: true });

  /* ---------- palco ---------- */
  const jogo = (c) => `${times[c.time]} contra ${times[c.adversario]}, ${c.ano}, ${c.minuto} min`;
  const resultado = (c) => `${DESFECHO[c.desfecho]}${c.cabeca && c.gol ? " de cabeça" : ""}`;
  const palco = criarPalco({
    fundo: $("palco-fundo"), frente: $("palco-frente"),
    areaDoTexto() { const r = $("resposta"); const t = r.parentElement; return { direita: t.offsetLeft + r.offsetWidth, baixo: t.offsetTop + r.offsetTop + r.offsetHeight }; },
    aoPontuar(ate, cheio) {
      const r = globalThis.resumir(cheio ? atual.chutes : atual.chutes.slice(0, ate));
      placar(r, !cheio);
      detalhar(cheio ? 0 : ate);
      $("lance-texto").setAttribute("aria-live", cheio ? "polite" : "off"); // o leitor de tela não narra a entrada dos chutes
      const c = !cheio && ate ? atual.chutes[ate - 1] : null;
      if (c) falar(c); else if (cheio) convite();
    },
    aoLance(c, acabou) {
      $("palco").classList.toggle("em-lance", !!c);
      anunciar(c, acabou);
      $("replay").textContent = c ? "Voltar ao campo" : "Rever em ordem";
      if (!c) convite(); else falar(c, !acabou);
    },
  });

  // Enquanto os chutes entram, o placar é parcial e diz em que chute está.
  function detalhar(ate = 0) {
    document.querySelector("[data-detalhe]").textContent = ate ? `Até o chute ${ate} de ${atual.n}` : atual.tipo === "todos" ? "Copas de 2018 e 2022" : `${atual.detalhe}, ${plural(atual.n, "chute", "chutes")}`;
  }
  // Só o placar do campo conta aos poucos. O da barra fixa acompanha cenas que já usam o total.
  function placar(r, pulsa) {
    document.querySelector("#fixo [data-gols]").textContent = atual.gols;
    document.querySelector("#fixo [data-xg]").textContent = esperado(atual.xg);
    for (const b of document.querySelectorAll("#placar [data-gols]")) {
      const novo = String(r.gols);
      if (b.textContent !== novo && pulsa && r.gols) { b.classList.remove("bateu"); void b.offsetWidth; b.classList.add("bateu"); }
      b.textContent = novo;
    }
    document.querySelector("#placar [data-xg]").textContent = esperado(r.xg);
  }
  function causa(c, acabou) {
    const m = globalThis.medidas(c);
    const defesa = c.defensores === null ? "" : c.defensores ? ` e ${plural(c.defensores, "defensor", "defensores")} no caminho` : " e nenhum defensor no caminho";
    const metros = Math.max(1, Math.round(m.metros));
    const graus = Math.round(m.graus);
    const onde = `a ${metros === 1 ? "cerca de 1 metro" : `uns ${metros} metros`}, com ${graus ? plural(graus, "grau", "graus") : "menos de 1 grau"} de abertura entre as traves${defesa}.`;
    return acabou ? `Era um chute com ${chance(c.xg)} de chance, ${onde}` : `de chance de gol, ${onde}`;
  }
  // No replay o título dá lugar ao lance: primeiro a chance, depois o que aconteceu.
  function anunciar(c, acabou) {
    if (!c) return;
    $("anuncio-grande").textContent = acabou ? ANUNCIO[c.desfecho] : chance(c.xg);
    $("anuncio-grande").classList.toggle("foi-gol", acabou && !!c.gol);
    $("anuncio-linha").textContent = causa(c, acabou);
  }
  function falar(c, suspense) {
    const b = el("b", "", suspense ? `${chance(c.xg)} de chance` : ANUNCIO[c.desfecho]);
    const quem = atual.tipo === "jogador" ? "Contra" : `${jogadores[c.jogador]} contra`; // o time já está no placar
    $("lance-texto").replaceChildren(b, suspense ? "" : `, ${chance(c.xg)}${c.xg < 0.01 ? "" : " de chance"}`, el("br"), `${quem} ${times[c.adversario]}, ${c.ano}, ${c.minuto} min`);
  }
  const convite = () => { $("lance-texto").textContent = atual.n > 1 ? "Toque em um chute no campo para rever o lance." : "Toque no chute para rever o lance."; };

  let vez = -1;
  const reverLance = (c) => { vez = atual.chutes.indexOf(c); dica.esconder(); palco.replay(c); };
  const passar = (d) => { vez = (vez + d + atual.n) % atual.n; palco.replay(atual.chutes[vez]); };
  $("anterior").addEventListener("click", () => passar(vez < 0 ? 0 : -1));
  $("proximo").addEventListener("click", () => passar(1));
  $("replay").addEventListener("click", () => { if (palco.emLance) palco.sair(); else palco.emOrdem(); });
  addEventListener("keydown", (e) => { if (e.key === "Escape" && palco.emLance && !$("escolha").open) palco.sair(); });

  const frente = $("palco-frente");
  const sob = (e) => { const r = frente.getBoundingClientRect(); return palco.perto(e.clientX - r.left, e.clientY - r.top, e.pointerType === "touch" ? 26 : 12); };
  frente.addEventListener("pointermove", (e) => {
    if (e.pointerType === "touch" || palco.emLance || palco.andando) return;
    const c = sob(e);
    frente.classList.toggle("tocavel", !!c);
    palco.realcar(c);
    if (c) dica.mostrar(e.clientX, e.clientY, jogadores[c.jogador], [jogo(c), `${resultado(c)}. Chance de ${chance(c.xg)}`]);
    else dica.esconder();
  });
  frente.addEventListener("pointerleave", () => { dica.esconder(); palco.realcar(null); });
  frente.addEventListener("click", (e) => {
    if (palco.emLance) { palco.sair(); return; }
    if (palco.andando) palco.pular();
    const c = sob(e);
    if (c) reverLance(c);
  });

  /* ---------- a resposta em palavras ---------- */
  // Devolve a resposta curta e a explicação.
  function responder(g) {
    const [de, ate] = globalThis.faixaDaSorte(g.chutes.map((c) => c.xg));
    const faixa = de === ate ? plural(de, "gol", "gols") : `de ${de} a ${plural(ate, "gol", "gols")}`;
    if (g.tipo === "todos") return ["No total, a conta fecha.", `Os ${g.n.toLocaleString("pt-BR")} chutes das Copas de 2018 e 2022 viraram ${g.gols} gols. A soma das chances dá ${esperado(g.xg)}. O que varia é de jogador para jogador.`];
    const nome = curto(g);
    const time = g.tipo === "time";
    const chutesIguais = g.n === 1 ? "com o mesmo chute" : "com os mesmos chutes";
    const medio = time ? `finalizadores médios fariam ${esperado(g.xg)}` : `um finalizador médio faria ${esperado(g.xg)}`;
    if (g === lider) return [`A sorte explica mal os ${g.gols} gols de ${nome}.`, `Nas Copas de 2018 e 2022, ${medio} ${chutesIguais}. Escolha outro jogador na barra de baixo.`];
    if (g.gols > ate || g.gols < de) {
      const resposta = `${nome} ${g.gols > ate ? "passou da" : "ficou abaixo da"} faixa da sorte.`;
      return [resposta, `Fez ${plural(g.gols, "gol", "gols")}. ${medio[0].toUpperCase()}${medio.slice(1)} ${chutesIguais}, e a faixa ${de === ate ? "é de" : "vai"} ${faixa}. ${time ? `Das ${resumo.selecoes.total} seleções, ${resumo.selecoes.fora_da_faixa} saíram da faixa, para cima ou para baixo. Por acaso, seria ${Math.round(resumo.selecoes.fora_por_acaso)}.` : "Mas, entre 723 jogadores, uns 5 passam dela só por acaso."}`];
    }
    const feito = time ? `${nome}: a sorte basta para explicar ${g.gols === 1 ? "o único gol" : g.gols ? `os ${g.gols} gols` : "o zero"}.`
      : g.gols ? `A sorte basta para explicar ${g.gols === 1 ? "o único gol" : `os ${g.gols} gols`} de ${nome}.` : `A sorte basta para explicar por que ${nome} não fez gol.`;
    const cabe = de === ate || g.n === 1 ? "" : `, e qualquer total ${faixa} cabe na sorte`;
    return [feito, `Nas Copas de 2018 e 2022, ${medio} ${chutesIguais}${cabe}.${g.n < POUCOS ? ` ${g.n === 1 ? "É um chute só" : `São só ${g.n} chutes`}, muito pouco para avaliar alguém.` : ""}`];
  }

  /* ---------- escolha ---------- */
  const cenas = [];
  function identificar() {
    document.querySelectorAll("[data-nome]").forEach((e) => { e.textContent = e.closest(".placar-mini") ? curto(atual) : atual.nome; });
    detalhar();
    const [resposta, porque] = responder(atual);
    $("resposta").replaceChildren(el("strong", "", resposta), porque);
    document.querySelectorAll("#jogos-lista button").forEach((b) => b.setAttribute("aria-pressed", b.dataset.quem === atual.nome));
  }
  function escolher(g) {
    dica.esconder();
    if (g !== atual) {
      atual = g; vez = -1;
      identificar();
      palco.trocar(g.chutes);
      cenas.forEach((c) => c.mostrar(g));
    }
  }

  $("jogos-lista").replaceChildren(...DESTAQUES.map(achar).map((g) => {
    const b = el("button");
    b.type = "button"; b.dataset.quem = g.nome;
    const n = el("b");
    n.append(el("i", "", g.gols), ` × ${num(g.xg)}`);
    b.append(curto(g), n);
    b.setAttribute("aria-label", `${g.nome}: ${plural(g.gols, "gol", "gols")}, ${num(g.xg)} esperados`);
    b.addEventListener("click", () => { if (g === atual) palco.emOrdem(); else escolher(g); });
    return b;
  }));

  const janela = $("escolha");
  let aba = "acima";
  const LISTAS = {
    acima: () => deJogador.filter((g) => g.saldo > 0).sort((a, b) => b.saldo - a.saldo).slice(0, 40),
    abaixo: () => deJogador.filter((g) => g.saldo < 0).sort((a, b) => a.saldo - b.saldo).slice(0, 40),
    times: () => [...deTime].sort((a, b) => b.saldo - a.saldo),
  };
  function listar() {
    const termo = semAcento($("busca").value.trim());
    const lista = termo
      ? catalogo.filter((g) => termo.split(/\s+/).every((p) => g.busca.includes(p))).sort((a, b) => (b.tipo !== "jogador") - (a.tipo !== "jogador") || b.n - a.n).slice(0, 60)
      : LISTAS[aba]();
    $("abas").hidden = !!termo;
    $("sem-opcao").hidden = lista.length > 0;
    $("opcoes").replaceChildren(...lista.map((g) => {
      const li = el("li");
      const b = el("button");
      b.type = "button";
      const d = el("div");
      d.append(el("strong", "", g.nome), el("small", "", `${g.detalhe}, saldo ${comSinal(g.saldo)}`));
      b.append(d, el("b", "g", g.gols), el("b", "", esperado(g.xg)));
      b.setAttribute("aria-label", `${g.nome}, ${g.detalhe}: ${plural(g.gols, "gol", "gols")}, ${num(g.xg)} esperados`);
      b.addEventListener("click", () => { janela.close(); escolher(g); });
      li.append(b);
      return li;
    }));
    $("opcoes").scrollTop = 0;
  }
  document.querySelectorAll("[data-buscar]").forEach((b) => b.addEventListener("click", () => { $("busca").value = ""; listar(); janela.showModal(); $("busca").focus(); }));
  $("busca").addEventListener("input", listar);
  $("busca").addEventListener("keydown", (e) => {
    if (e.key === "Enter" || e.key === "ArrowDown") { e.preventDefault(); const b = $("opcoes").querySelector("button"); if (e.key === "Enter") b?.click(); else b?.focus(); }
  });
  $("opcoes").addEventListener("keydown", (e) => {
    const d = { ArrowDown: "nextElementSibling", ArrowUp: "previousElementSibling" }[e.key];
    if (!d) return;
    e.preventDefault();
    const alvo = document.activeElement.closest("li")?.[d]?.firstElementChild;
    if (alvo) alvo.focus(); else if (e.key === "ArrowUp") $("busca").focus();
  });
  $("fechar").addEventListener("click", () => janela.close());
  janela.addEventListener("click", (e) => { if (e.target === janela) janela.close(); });
  $("abas").addEventListener("click", (e) => {
    const b = e.target.closest("button");
    if (!b) return;
    aba = b.dataset.lista;
    $("abas").querySelectorAll("button").forEach((o) => o.setAttribute("aria-pressed", o === b));
    listar();
  });

  // A barra do escolhido acompanha só as cenas que mudam com a escolha.
  let depoisDoPalco = false;
  let noModelo = false;
  const barra = () => $("fixo").classList.toggle("visivel", depoisDoPalco && !noModelo);
  new IntersectionObserver(([e]) => { depoisDoPalco = !e.isIntersecting; barra(); }, { rootMargin: "-25% 0px 0px" }).observe($("palco"));
  new IntersectionObserver(([e]) => { noModelo = e.isIntersecting || e.boundingClientRect.top < 0; barra(); }, { rootMargin: "0px 0px -80%" }).observe($("modelo"));

  /* ---------- modelo contra modelo: um telão em que cada ponto conta uma unidade ---------- */
  const quadros = [
    { v: modelos.auc.map((v) => Math.round(v * 100)), total: 100, titulo: "Qual dos dois chutes foi gol?", texto: "Cem perguntas. Em cada uma, dois chutes de 2022: um entrou, o outro não. Ponto aceso, o modelo deu mais chance ao que entrou. No cara ou coroa, seriam 50." },
    { v: modelos.esperados.map(Math.round), total: modelos.gols, falta: true, titulo: "Quantos gols sairiam?", texto: `Saíram ${modelos.gols} em 2022, um por ponto. Os acesos são quantos o modelo previu no total. Os amarelos, quantos faltaram.` },
  ];
  const NS = "http://www.w3.org/2000/svg";
  function pontos(q, valor) {
    const filas = 5;
    const colunas = Math.ceil(q.total / filas);
    const s = document.createElementNS(NS, "svg");
    s.setAttribute("viewBox", `0 0 ${colunas * 10} ${filas * 10}`);
    s.setAttribute("aria-hidden", "true");
    for (let i = 0; i < q.total; i++) {
      const c = document.createElementNS(NS, "circle");
      const coluna = Math.floor(i / filas);
      c.setAttribute("cx", coluna * 10 + 5);
      c.setAttribute("cy", (i % filas) * 10 + 5);
      c.setAttribute("r", 3.7);
      c.setAttribute("class", i < valor ? "aceso" : q.falta ? "faltou" : "apagado");
      c.style.transitionDelay = `${(coluna / colunas) * 700}ms`;
      s.append(c);
    }
    return s;
  }
  $("estatisticas").append(...quadros.flatMap((q) => {
    const legenda = el("div", "legenda");
    legenda.append(el("h3", "", q.titulo), el("p", "", q.texto));
    return [legenda, ...["Este projeto", "StatsBomb"].map((nome, k) => {
      const lado = el("div", "lado");
      const topo = el("p", "quem");
      topo.append(el("b", "", q.v[k]), `${nome}`);
      lado.append(topo, pontos(q, q.v[k]));
      return lado;
    })];
  }));
  $("modelo-frase").textContent = `Na ordem dos chutes, a diferença cabe na margem de erro. No total de gols, a StatsBomb foi melhor. O resto desta página treina com as duas Copas, sempre sem a partida do chute. Assim o total fica perto do real, como era de esperar: ${num(todos.xg)} gols esperados, ${todos.gols} marcados.`;
  if (!parado) {
    $("estatisticas").classList.add("espera");
    aoEntrar($("estatisticas"), () => $("estatisticas").classList.remove("espera"));
  }

  /* ---------- começo ---------- */
  identificar();
  palco.comecar(atual.chutes);
  // O campo aparece primeiro. As cenas de baixo são montadas logo depois.
  setTimeout(() => {
    document.documentElement.style.setProperty("--fios", `url(${grama(256).toDataURL()})`);
    cenas.push(
      criarSorteio({ curto, dica }),
      criarLideres({ jogadores: deJogador, resumo, curto, dica, escolher }),
      criarCopas({ jogadores: deJogador, resumo, curto, dica, escolher }),
    );
    cenas.forEach((c) => c.mostrar(atual));
  }, 120);
}
