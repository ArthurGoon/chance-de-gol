#!/usr/bin/env python3
"""Gera docs/dados.json, usado pelo mapa interativo (docs/index.html).

A chance de cada chute vem da regressão logística do projeto, prevista fora da amostra com partidas separadas.

Uso:
    python 40_painel.py
"""
import importlib
import json

import numpy as np
from sklearn.metrics import roc_auc_score
from sklearn.model_selection import GroupKFold

revisao = importlib.import_module("10_revisao_metodologica")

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


def main():
    d = revisao.carregar_revisado()
    y = d.goal.to_numpy()
    xg = np.zeros(len(d))
    for treino, teste in GroupKFold(5, shuffle=True, random_state=26).split(d, y, d.match_id):
        xg[teste] = revisao.ajustar("logistica", d.iloc[treino]).predict_proba(d.iloc[teste])[:, 1]

    times = sorted({PAISES.get(t, t) for t in d.team} | {PAISES.get(t, t) for t in d.opponent})
    jogadores = sorted(d.player.unique())
    chutes = [
        [round(float(r.x), 1), round(float(r.y), 1), int(r.goal), round(float(p), 3), times.index(PAISES.get(r.team, r.team)),
         times.index(PAISES.get(r.opponent, r.opponent)), jogadores.index(r.player), int(r.year), int(r.minute), int(r.corpo_obs == "cabeca")]
        for r, p in zip(d.itertuples(), xg)
    ]
    saida = {
        "colunas": ["x", "y", "gol", "xg", "time", "adversario", "jogador", "ano", "minuto", "cabeca"],
        "times": times, "jogadores": jogadores, "chutes": chutes,
    }
    destino = revisao.ROOT.parent / "docs" / "dados.json"
    destino.write_text(json.dumps(saida, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    print(f"{len(chutes)} chutes, {int(y.sum())} gols, {xg.sum():.0f} esperados")
    print(f"AUC fora da amostra: {roc_auc_score(y, xg):.3f}")


if __name__ == "__main__":
    main()
