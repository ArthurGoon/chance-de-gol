// Contas da página, separadas do desenho para poderem ser testadas (tests/test_mapa.py).

// Probabilidade de fazer 0, 1, 2... gols quando cada chute tem a sua chance.
// Soma um chute de cada vez, sem sorteio.
function distribuicao(chances) {
  let p = [1];
  for (const c of chances) {
    const q = new Array(p.length + 1).fill(0);
    p.forEach((v, k) => { q[k] += v * (1 - c); q[k + 1] += v * c; });
    p = q;
  }
  return p;
}

// Faixa que contém 95% dos resultados de um finalizador médio com estes chutes.
function faixaDaSorte(chances) {
  const p = distribuicao(chances);
  const quantil = (alvo) => {
    let soma = 0;
    for (let k = 0; k < p.length; k++) if ((soma += p[k]) >= alvo) return k;
    return p.length - 1;
  };
  return [quantil(0.025), quantil(0.975)];
}

// Chance de o finalizador médio fazer pelo menos (ou no máximo) tantos gols.
function peloMenos(chances, gols) { return distribuicao(chances).slice(gols).reduce((a, b) => a + b, 0); }
function noMaximo(chances, gols) { return distribuicao(chances).slice(0, gols + 1).reduce((a, b) => a + b, 0); }

// Gerador com semente (mulberry32): a mesma semente repete o mesmo sorteio.
function gerador(semente) {
  let a = semente >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Repete os mesmos chutes: em cada repetição, cada chute entra ou não conforme a chance dele.
// Devolve, por repetição, quais chutes entraram.
function sortear(chances, repeticoes, semente) {
  const acaso = gerador(semente);
  return Array.from({ length: repeticoes }, () => chances.reduce((dentro, c, i) => {
    if (acaso() < c) dentro.push(i);
    return dentro;
  }, []));
}

// Distância até o meio do gol e abertura entre as traves, em graus. São duas das medidas que o modelo usa.
// No campo da StatsBomb (120 x 80), a unidade perto do gol é a jarda: gol de 8, pênalti a 12.
function medidas({ x, y }) {
  const [a, b] = [Math.atan2(36 - y, 120 - x), Math.atan2(44 - y, 120 - x)];
  return { metros: Math.hypot(120 - x, 40 - y) * 0.9144, graus: (Math.abs(b - a) * 180) / Math.PI };
}

function resumir(chutes) {
  const gols = chutes.reduce((t, c) => t + c.gol, 0);
  const xg = chutes.reduce((t, c) => t + c.xg, 0);
  return { n: chutes.length, gols, xg, saldo: gols - xg };
}

if (typeof module !== "undefined") module.exports = { distribuicao, faixaDaSorte, peloMenos, noMaximo, sortear, medidas, resumir };
