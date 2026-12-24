#!/usr/bin/env python3
"""Gera docs/dados.json, usado pelo mapa interativo (docs/index.html).

A chance de cada chute é a da validação cruzada do script 10: regressão logística ajustada nas duas
Copas sem a partida do chute. Os nomes de jogadores vêm de dados/nomes.json, que usa o nome mais
conhecido (escalações da StatsBomb, com ajustes para a grafia usual no Brasil). O destino da bola vem
de dados/brutos/destinos.csv e serve só para desenhar o lance.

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
    melhores_de_2018 = saldo.nlargest(10, 2018)
    return {
        "jogadores": int(n), "acima_da_faixa": acima, "acima_por_acaso": round(float(esperado_acima), 1),
        "maior_saldo": round(float((gols - esperados).max()), 1),
        "maior_saldo_por_acaso": [round(float(q), 1) for q in np.quantile(maiores, [0.05, 0.5, 0.95])],
        "lideres_por_acaso": [round(float(q), 2) for q in np.quantile(maiores, (np.arange(100) + 0.5) / 100)],
        "prob_maior_saldo_por_acaso": round(float((maiores >= (gols - esperados).max()).mean()), 3),
        "duas_copas": {"jogadores": len(saldo), "correlacao": round(float(r), 2),
                       "acima_em_2022": int((saldo[2022] > 0).sum()), "dez_melhores_acima_em_2022": int((melhores_de_2018[2022] > 0).sum()),
                       "ic95": [round(float(np.tanh(np.arctanh(r) + s * margem)), 2) for s in (-1, 1)]},
    }


def selecoes_fora_da_faixa(chutes):
    """Quantas seleções saem da faixa da sorte e quantas sairiam se todas finalizassem igual."""
    fora = por_acaso = 0
    grupos = chutes.groupby("time")
    for _, g in grupos:
        (de, ate), p = faixa(g.xg), distribuicao(g.xg)
        fora += int(not de <= g.gol.sum() <= ate)
        por_acaso += p[:de].sum() + p[ate + 1:].sum()
    return {"total": len(grupos), "fora_da_faixa": fora, "fora_por_acaso": round(float(por_acaso), 1)}


def comparacao_entre_modelos():
    """O modelo treinado só com 2018 contra o da StatsBomb, nos chutes de 2022."""
    m = pd.read_csv(revisao.OUT / "metricas.csv")
    m = m[m.desenho == "A_2018_2022"].set_index("modelo").loc[["logistica", "statsbomb"]]
    diferenca = json.loads((revisao.OUT / "auditoria.json").read_text(encoding="utf-8"))["A_2018_2022"]["comparacao_statsbomb"]["auc_diferenca"]
    return {
        "auc": m.auc.round(4).tolist(), "auc_diferenca_ic95": [round(v, 2) for v in diferenca["ic95"]],
        "gols": int(m.gols.iloc[0]), "esperados": m.esperados.round(2).tolist(),
    }


def na_ordem_dos_jogos(d):
    """Posição de cada chute na linha do tempo: por data da partida e, dentro dela, na ordem do jogo."""
    datas = pd.read_csv(revisao.ROOT / "dados" / "datas.csv", index_col="match_id").data
    return np.argsort(datas.loc[d.match_id].to_numpy(dtype=str), kind="stable")


def main():
    d = revisao.carregar_revisado()
    previsao = pd.read_csv(revisao.OUT / "predicoes_C_cv_partida.csv").set_index("event_id")
    xg = previsao.loc[d.event_id, "logistica"].to_numpy().round(3)
    nomes = json.loads((revisao.ROOT / "dados" / "nomes.json").read_text(encoding="utf-8"))
    nome = d.player_id.astype(str).map(nomes)
    time, adversario = d.team.replace(PAISES), d.opponent.replace(PAISES)
    times, jogadores = sorted({*time, *adversario}), sorted(set(nome))
    assert len(jogadores) == d.player_id.nunique()
    destino = pd.read_csv(revisao.ROOT / "dados" / "brutos" / "destinos.csv", index_col="event_id").loc[d.event_id].astype(object)
    destino = destino.where(destino.notna(), None)

    chutes = [
        [round(float(r.x), 1), round(float(r.y), 1), int(r.goal), float(p), times.index(t), times.index(a), jogadores.index(j),
         int(r.year), minuto(r.period, r.minute), int(r.corpo_obs == "cabeca"), b.desfecho, b.fim_x, b.fim_y, b.fim_z,
         None if np.isnan(r.def_no_cone) else int(r.def_no_cone)]
        for r, p, t, a, j, b in zip(d.itertuples(), xg, time, adversario, nome, destino.itertuples())
    ]
    chutes = [chutes[i] for i in na_ordem_dos_jogos(d)]
    saida = {
        "colunas": ["x", "y", "gol", "xg", "time", "adversario", "jogador", "ano", "minuto", "cabeca", "desfecho", "fim_x", "fim_y", "fim_z", "defensores"],
        "times": times, "jogadores": jogadores, "resumo": resumo_da_sorte(d, xg), "modelos": comparacao_entre_modelos(), "chutes": chutes,
    }
    saida["resumo"]["selecoes"] = selecoes_fora_da_faixa(pd.DataFrame(chutes, columns=saida["colunas"]))
    arquivo = revisao.ROOT.parent / "docs" / "dados.json"
    arquivo.write_text(json.dumps(saida, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    print(f"{len(chutes)} chutes, {int(d.goal.sum())} gols, {xg.sum():.1f} esperados")
    conferencia = {"modelo_do_projeto": saida["resumo"], "xg_da_statsbomb": resumo_da_sorte(d, d.statsbomb_xg.to_numpy())}
    for resumo in conferencia.values():
        resumo.pop("lideres_por_acaso")  # só para o desenho
    (revisao.OUT / "saldo_por_jogador.json").write_text(json.dumps(conferencia, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(json.dumps(conferencia, ensure_ascii=False, indent=1))


if __name__ == "__main__":
    main()
