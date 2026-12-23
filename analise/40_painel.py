#!/usr/bin/env python3
"""Gera docs/dados.json, usado pelo mapa interativo (docs/index.html).

A chance de cada chute é a da validação cruzada do script 10: regressão logística ajustada nas duas
Copas sem a partida do chute. Os nomes de jogadores vêm de dados/nomes.json, que usa o nome mais
conhecido (escalações da StatsBomb, com ajustes para a grafia usual no Brasil).

Uso:
    python 40_painel.py
"""
import importlib
import json

import numpy as np
import pandas as pd

revisao = importlib.import_module("10_revisao_metodologica")

FIM_DO_TEMPO = {1: 45, 2: 90, 3: 105, 4: 120}
PAISES = {
    "Saudi Arabia": "Arábia Saudita", "Russia": "Rússia", "Nigeria": "Nigéria", "Croatia": "Croácia", "France": "França",
    "Australia": "Austrália", "Iceland": "Islândia", "Peru": "Peru", "Denmark": "Dinamarca", "Switzerland": "Suíça",
    "Brazil": "Brasil", "Mexico": "México", "Germany": "Alemanha", "Serbia": "Sérvia", "Belgium": "Bélgica",
    "Panama": "Panamá", "England": "Inglaterra", "Tunisia": "Tunísia", "Sweden": "Suécia", "South Korea": "Coreia do Sul",
    "Poland": "Polônia", "Egypt": "Egito", "Japan": "Japão", "Colombia": "Colômbia", "Morocco": "Marrocos",
    "Spain": "Espanha", "Iran": "Irã", "Uruguay": "Uruguai", "Cameroon": "Camarões", "Wales": "País de Gales",
    "Ecuador": "Equador", "Canada": "Canadá", "United States": "Estados Unidos", "Netherlands": "Holanda",
    "Qatar": "Catar", "Ghana": "Gana",
}


def minuto(periodo, minuto_jogado):
    """Minuto como na súmula: o primeiro minuto é 1, e os acréscimos aparecem como 45+2."""
    m, fim = minuto_jogado + 1, FIM_DO_TEMPO[periodo]
    return str(m) if m <= fim else f"{fim}+{m - fim}"


def distribuicao(chances):
    """Probabilidade de fazer 0, 1, 2... gols quando cada chute tem a sua chance."""
    p = np.ones(1)
    for c in chances:
        p = np.convolve(p, [1 - c, c])
    return p


def faixa(chances):
    """Faixa que contém 95% dos resultados de um finalizador médio com esses chutes."""
    acumulada = np.cumsum(distribuicao(chances))
    return int(np.searchsorted(acumulada, 0.025)), int(np.searchsorted(acumulada, 0.975))


def resumo_da_sorte(d, xg, simulacoes=20000):
    """O quanto os saldos observados se parecem com os de finalizadores médios com os mesmos chutes."""
    codigo, _ = pd.factorize(d.player_id)
    n = codigo.max() + 1
    gols, esperados = np.bincount(codigo, d.goal), np.bincount(codigo, xg)
    acima = esperado_acima = 0
    for k in range(n):
        chances = xg[codigo == k]
        teto = faixa(chances)[1]
        acima += int(gols[k] > teto)
        esperado_acima += distribuicao(chances)[teto + 1:].sum()
    rng = np.random.default_rng(26)
    maiores = np.array([(np.bincount(codigo, rng.random(len(d)) < xg, minlength=n) - esperados).max() for _ in range(simulacoes)])
    saldo = pd.Series(d.goal.to_numpy() - xg).groupby([d.player_id.to_numpy(), d.year.to_numpy()]).sum().unstack().dropna()
    r = saldo.corr().iloc[0, 1]
    margem = 1.96 / np.sqrt(len(saldo) - 3)
    return {
        "jogadores": int(n), "acima_da_faixa": acima, "acima_por_acaso": round(float(esperado_acima), 1),
        "maior_saldo": round(float((gols - esperados).max()), 1),
        "maior_saldo_por_acaso": [round(float(q), 1) for q in np.quantile(maiores, [0.05, 0.5, 0.95])],
        "prob_maior_saldo_por_acaso": round(float((maiores >= (gols - esperados).max()).mean()), 3),
        "duas_copas": {"jogadores": len(saldo), "correlacao": round(float(r), 2),
                       "ic95": [round(float(np.tanh(np.arctanh(r) + s * margem)), 2) for s in (-1, 1)]},
    }


def main():
    d = revisao.carregar_revisado()
    previsao = pd.read_csv(revisao.OUT / "predicoes_C_cv_partida.csv").set_index("event_id")
    xg = previsao.loc[d.event_id, "logistica"].to_numpy().round(3)
    nomes = json.loads((revisao.ROOT / "dados" / "nomes.json").read_text(encoding="utf-8"))
    nome = d.player_id.astype(str).map(nomes)
    time, adversario = d.team.replace(PAISES), d.opponent.replace(PAISES)
    times, jogadores = sorted({*time, *adversario}), sorted(set(nome))
    assert len(jogadores) == d.player_id.nunique()

    chutes = [
        [round(float(r.x), 1), round(float(r.y), 1), int(r.goal), float(p), times.index(t), times.index(a), jogadores.index(j),
         int(r.year), minuto(r.period, r.minute), int(r.corpo_obs == "cabeca")]
        for r, p, t, a, j in zip(d.itertuples(), xg, time, adversario, nome)
    ]
    saida = {
        "colunas": ["x", "y", "gol", "xg", "time", "adversario", "jogador", "ano", "minuto", "cabeca"],
        "times": times, "jogadores": jogadores, "resumo": resumo_da_sorte(d, xg), "chutes": chutes,
    }
    destino = revisao.ROOT.parent / "docs" / "dados.json"
    destino.write_text(json.dumps(saida, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    print(f"{len(chutes)} chutes, {int(d.goal.sum())} gols, {xg.sum():.1f} esperados")
    conferencia = {"modelo_do_projeto": saida["resumo"], "xg_da_statsbomb": resumo_da_sorte(d, d.statsbomb_xg.to_numpy())}
    (revisao.OUT / "saldo_por_jogador.json").write_text(json.dumps(conferencia, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(json.dumps(conferencia, ensure_ascii=False, indent=1))


if __name__ == "__main__":
    main()
