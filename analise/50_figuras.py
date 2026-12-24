#!/usr/bin/env python3
"""Figuras do README, a partir das tabelas em resultados/revisao/.

Uso:
    python 50_figuras.py
"""
import json
from pathlib import Path

import matplotlib
import pandas as pd

matplotlib.use("Agg")
import matplotlib.pyplot as plt

ROOT = Path(__file__).resolve().parent
OUT, DOCS = ROOT / "resultados" / "revisao", ROOT.parent / "docs"
ACIMA, ABAIXO, TINTA, LEVE, FUNDO, FIO = "#ffd400", "#f4f7ea", "#f4f7ea", "#9fbba4", "#0d3219", "#2c5a3b"
plt.rcParams.update({"text.color": TINTA, "axes.labelcolor": LEVE, "xtick.color": LEVE, "ytick.color": TINTA,
                     "axes.spines.top": False, "axes.spines.right": False, "axes.spines.left": False, "axes.edgecolor": FIO, "figure.facecolor": FUNDO, "axes.facecolor": FUNDO, "savefig.facecolor": FUNDO,
                     "font.family": ["Ubuntu Sans", "DejaVu Sans"], "font.size": 14})
virgula = lambda v, casas=2: f"{v:.{casas}f}".replace(".", ",")

CABECA, OUTRO = ("C(corpo_obs, Treatment('pe'))[T.%s]" % c for c in ("cabeca", "outro"))
ROTULOS = {
    "dist5": "5 unidades mais longe do gol (uns 4,5 metros)", "ang10": "10 graus a mais de abertura para o gol",
    "def_no_cone": "1 defensor a mais no caminho", "def_dist_min_sb": "Defensor mais próximo 1 unidade mais longe",
    "gk_dist_gol_sb": "Goleiro 1 unidade mais longe do gol", "gk_fora_linha_sb": "Goleiro 1 unidade fora da linha do chute",
    CABECA: "De cabeça, em vez de pé", OUTRO: "Outra parte do corpo, em vez de pé", "sob_pressao": "Sob pressão",
    "primeira": "De primeira", "falta_direta": "Falta direta", "ano2022": "Copa de 2022, em vez de 2018",
}


def razoes_de_chance():
    t = pd.read_csv(OUT / "inferencia_compacta.csv", index_col=0).loc[list(ROTULOS)].iloc[::-1]
    fig, ax = plt.subplots(figsize=(11, 6))
    for k, (nome, r) in enumerate(t.iterrows()):
        cor = LEVE if r.IC_inf < 1 < r.IC_sup else ACIMA if r.OR > 1 else ABAIXO
        ax.plot([r.IC_inf, r.IC_sup], [k, k], color=cor, lw=3, solid_capstyle="round")
        ax.plot(r.OR, k, "o", color=cor, ms=10, mec=FUNDO)
        ax.text(13.5, k, virgula(r.OR), va="center", ha="right", weight="bold")
    ax.axvline(1, color=LEVE, lw=1)
    ax.set_xscale("log")
    ax.set_xlim(0.06, 14)
    ax.set_xticks([0.1, 0.25, 0.5, 1, 2, 4], ["0,1", "0,25", "0,5", "1", "2", "4"])
    ax.minorticks_off()
    ax.set_yticks(range(len(t)), [ROTULOS[n] for n in t.index])
    ax.tick_params(axis="y", length=0)
    fig.supxlabel("Razão de chances com o resto do lance igual. Abaixo de 1, menos gols. Acima de 1, mais gols.\nApagado: a margem de erro inclui 1, então pode não haver diferença.", fontsize=12, color=LEVE)
    fig.tight_layout()
    fig.savefig(DOCS / "or.png", dpi=160)


def modelos():
    m = pd.concat([pd.read_csv(OUT / "metricas.csv"), pd.read_csv(OUT / "expansao" / "metricas_adicionais.csv")])
    m = m[m.desenho == "A_2018_2022"].set_index("modelo")
    nomes = {"statsbomb": "StatsBomb (comercial)", "logistica": "Regressão logística", "splines": "Logística com curvas",
             "floresta": "Random Forest", "boosting": "Gradient boosting", "geometria": "Só distância e abertura"}
    t = m.loc[list(nomes)].iloc[::-1]
    fig, eixos = plt.subplots(1, 2, figsize=(11, 3.9), sharey=True)
    for ax, col, titulo, (a, b) in zip(eixos, ["auc", "brier"], ["AUC: maior é melhor", "Brier: menor é melhor"], [(0.74, 0.83), (0.074, 0.090)]):
        for k, (nome, v) in enumerate(t[col].items()):
            cor = ACIMA if nome == "logistica" else ABAIXO if nome == "statsbomb" else LEVE
            ax.plot(v, k, "o", color=cor, ms=11)
            ax.annotate(virgula(v, 3), (v, k), xytext=(11, 0), textcoords="offset points", va="center", weight="bold" if nome == "logistica" else "normal",
                        bbox={"fc": FUNDO, "ec": "none", "pad": 2})
        ax.set_xlim(a, b)
        ax.set_title(titulo, loc="left", fontsize=13)
        ax.grid(axis="y", color=FIO)
        ax.set_axisbelow(True)
        ax.tick_params(axis="y", length=0)
        ax.set_xticks([0.76, 0.78, 0.80, 0.82] if col == "auc" else [0.076, 0.080, 0.084, 0.088])
        ax.xaxis.set_major_formatter(lambda v, _, casas=2 if col == "auc" else 3: virgula(v, casas))
    eixos[0].set_yticks(range(len(t)), [nomes[n] for n in t.index])
    fig.tight_layout(w_pad=3)
    fig.savefig(DOCS / "modelos.png", dpi=160)


if __name__ == "__main__":
    razoes_de_chance()
    modelos()
    a = json.loads((OUT / "auditoria.json").read_text())["A_2018_2022"]["comparacao_statsbomb"]
    print({k: [round(v["valor"], 3), [round(x, 3) for x in v["ic95"]]] for k, v in a.items()})
