#!/usr/bin/env python3
"""Onde cada chute terminou, para desenhar os lances na página.

O destino só se conhece depois do chute. Por isso fica em uma tabela à parte, usada apenas pelo
script 40 no desenho, e nenhum modelo a lê. A StatsBomb registra a altura só quando a bola chega
à linha do gol ou ao goleiro. Em chute bloqueado ou muito torto ela fica vazia.

Usa os mesmos eventos do script 01, conferidos pelo hash.
Saídas: dados/brutos/destinos.csv, que não vai para o repositório porque é dado da StatsBomb, e
dados/datas.csv, com o dia de cada partida, para mostrar os lances na ordem em que aconteceram.
"""
import importlib

import pandas as pd

extrair = importlib.import_module("01_extrair_features")

DESFECHOS = {
    "Goal": "gol", "Saved": "defendido", "Saved to Post": "defendido", "Saved Off Target": "defendido",
    "Blocked": "bloqueado", "Off T": "fora", "Wayward": "torto", "Post": "trave",
}


def destinos():
    for arquivo in extrair.COPAS.values():
        for partida in extrair.carregar(arquivo):
            for e in extrair.carregar(f"events_{partida['match_id']}.json.gz"):
                if e["type"]["name"] == "Shot":
                    x, y, *z = e["shot"]["end_location"]
                    yield dict(event_id=e["id"], match_id=partida["match_id"], data=partida["match_date"], desfecho=DESFECHOS[e["shot"]["outcome"]["name"]], fim_x=x, fim_y=y, fim_z=z[0] if z else None)


if __name__ == "__main__":
    revisao = importlib.import_module("10_revisao_metodologica")
    d = pd.DataFrame(destinos()).set_index("event_id").loc[revisao.carregar_revisado().event_id]
    d.groupby("match_id").data.first().to_csv(revisao.ROOT / "dados" / "datas.csv")
    d.drop(columns=["match_id", "data"]).to_csv(revisao.ROOT / "dados" / "brutos" / "destinos.csv")
    print(d.desfecho.value_counts())
