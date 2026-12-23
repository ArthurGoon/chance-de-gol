// Contas do mapa, separadas do desenho para poderem ser testadas (tests/test_mapa.py).

// Faixa que contém 95% dos resultados de um finalizador médio com estes chutes.
// p[k] é a probabilidade de k gols, somando um chute de cada vez.
function faixaDaSorte(chances) {
  let p = [1];
  for (const c of chances) {
    const q = new Array(p.length + 1).fill(0);
    p.forEach((v, k) => { q[k] += v * (1 - c); q[k + 1] += v * c; });
    p = q;
  }
  const quantil = (alvo) => {
    let soma = 0;
    for (let k = 0; k < p.length; k++) if ((soma += p[k]) >= alvo) return k;
    return p.length - 1;
  };
  return [quantil(0.025), quantil(0.975)];
}

function resumir(chutes) {
  const gols = chutes.reduce((t, c) => t + c.gol, 0);
  const xg = chutes.reduce((t, c) => t + c.xg, 0);
  return { n: chutes.length, gols, xg, saldo: gols - xg };
}

if (typeof module !== "undefined") module.exports = { faixaDaSorte, resumir };
