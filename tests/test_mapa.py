"""O mapa interativo precisa mostrar os mesmos chutes, chances e faixas da análise."""
import importlib
import json
import shutil
import subprocess
import sys
from pathlib import Path

import numpy as np
import pandas as pd
import pytest

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "analise"))
painel = importlib.import_module("40_painel")


@pytest.fixture(scope="module")
def dados():
    return json.loads((ROOT / "docs" / "dados.json").read_text(encoding="utf-8"))


@pytest.fixture(scope="module")
def chutes(dados):
    return pd.DataFrame(dados["chutes"], columns=dados["colunas"])


@pytest.fixture(scope="module")
def base():
    """Os chutes da análise, na ordem em que a página os mostra."""
    d = painel.revisao.carregar_revisado()
    return d.iloc[painel.na_ordem_dos_jogos(d)].reset_index(drop=True)


def test_mesmos_chutes_e_gols(chutes, base):
    assert len(chutes) == len(base) == 3068
    assert (chutes.gol == base.goal).all()
    assert np.allclose(chutes.x, base.x, atol=0.06) and np.allclose(chutes.y, base.y, atol=0.06)
    assert np.allclose(chutes.defensores.astype(float), base.def_no_cone, equal_nan=True)
    assert not base.tipo_chute.eq("Penalty").any() and base.period.max() <= 4


def test_chances_vem_da_previsao_por_partida(chutes, base):
    p = pd.read_csv(painel.revisao.OUT / "predicoes_C_cv_partida.csv").set_index("event_id").loc[base.event_id, "logistica"]
    assert np.allclose(chutes.xg, p, atol=0.00051)


def test_chances_sao_plausiveis(chutes):
    assert chutes.xg.between(0, 1).all()
    assert abs(chutes.xg.sum() - chutes.gol.sum()) < 10
    distancia = np.hypot(120 - chutes.x, 40 - chutes.y)
    assert chutes.xg[distancia < 6].mean() > 0.3
    assert chutes.xg[distancia > 30].mean() < 0.04


def test_nomes_e_resumo(dados, chutes, base):
    assert len(dados["jogadores"]) == base.player_id.nunique() == dados["resumo"]["jogadores"]
    assert chutes.groupby("jogador").time.nunique().max() == 1
    mbappe = chutes[chutes.jogador == dados["jogadores"].index("Kylian Mbappé")]
    assert mbappe.gol.sum() == 10 and round(mbappe.xg.sum(), 1) == 4.9
    acima = sum(g.gol.sum() > painel.faixa(g.xg)[1] for _, g in chutes.groupby("jogador"))
    assert acima == dados["resumo"]["acima_da_faixa"]


@pytest.mark.skipif(shutil.which("node") is None, reason="precisa do Node")
def test_faixa_da_sorte_igual_no_navegador(chutes):
    grupos = [g.xg.tolist() for _, g in chutes.groupby("jogador")] + [g.xg.tolist() for _, g in chutes.groupby("time")]
    grupos += [chutes.xg.tolist(), [0.5], [0.001]]
    codigo = "const {faixaDaSorte}=require('./docs/calculos.js');let t='';process.stdin.on('data',d=>t+=d).on('end',()=>console.log(JSON.stringify(JSON.parse(t).map(faixaDaSorte))))"
    saida = subprocess.run(["node", "-e", codigo], input=json.dumps(grupos), capture_output=True, text=True, cwd=ROOT, check=True)
    assert json.loads(saida.stdout) == [list(painel.faixa(g)) for g in grupos]


def test_lances_na_ordem_dos_jogos(dados, chutes):
    mbappe = chutes[chutes.jogador == dados["jogadores"].index("Kylian Mbappé")]
    de_2022 = mbappe[mbappe.ano == 2022].adversario.drop_duplicates()
    assert [dados["times"][a] for a in de_2022] == ["Austrália", "Dinamarca", "Tunísia", "Polônia", "Inglaterra", "Marrocos", "Argentina"]


def test_destino_da_bola_igual_ao_registro(chutes, base):
    arquivo = ROOT / "analise" / "dados" / "brutos" / "destinos.csv"
    if not arquivo.exists():
        pytest.skip("os eventos da StatsBomb não ficam no repositório; rode o script 05")
    destino = pd.read_csv(arquivo, index_col="event_id").loc[base.event_id]
    assert (chutes.desfecho == destino.desfecho.to_numpy()).all()
    assert np.allclose(chutes[["fim_x", "fim_y"]], destino[["fim_x", "fim_y"]])
    assert np.allclose(chutes.fim_z.astype(float), destino.fim_z, equal_nan=True)


def test_destino_da_bola_faz_sentido(chutes):
    gols = chutes[chutes.desfecho == "gol"]
    assert (chutes.gol == (chutes.desfecho == "gol")).all()
    assert gols.fim_x.between(119, 120).all() and gols.fim_y.between(35.7, 44.3).all() and gols.fim_z.between(0, 2.67).all()
    assert not {"desfecho", "fim_x", "fim_y", "fim_z"} & {*painel.revisao.GEOM, *painel.revisao.DEF, *painel.revisao.FLAGS, *painel.revisao.CAT}


def test_comparacoes_da_pagina(dados, chutes):
    resumo, modelos = dados["resumo"], dados["modelos"]
    assert modelos == painel.comparacao_entre_modelos()
    assert resumo["selecoes"] == painel.selecoes_fora_da_faixa(chutes)
    lideres = np.array(resumo["lideres_por_acaso"])
    assert len(lideres) == 100 and (np.diff(lideres) >= 0).all()
    saldo = (chutes.gol - chutes.xg).groupby([chutes.jogador, chutes.ano]).sum().unstack()
    assert abs((lideres >= round(saldo.sum(axis=1).max(), 2)).mean() - resumo["prob_maior_saldo_por_acaso"]) <= 0.01
    duas = saldo.dropna()
    assert (duas[2022] > 0).sum() == resumo["duas_copas"]["acima_em_2022"]
    assert (duas.nlargest(10, 2018)[2022] > 0).sum() == resumo["duas_copas"]["dez_melhores_acima_em_2022"]


@pytest.mark.skipif(shutil.which("node") is None, reason="precisa do Node")
def test_sorteio_da_pagina_segue_a_conta_exata(chutes, dados):
    """As repetições sorteadas no navegador precisam reproduzir a distribuição calculada sem sorteio."""
    mbappe = chutes.xg[chutes.jogador == dados["jogadores"].index("Kylian Mbappé")].tolist()
    codigo = "const c=require('./docs/calculos.js');let t='';process.stdin.on('data',d=>t+=d).on('end',()=>{const x=JSON.parse(t);console.log(JSON.stringify([c.sortear(x,40000,2018).map(r=>r.length),c.distribuicao(x),c.peloMenos(x,10),c.noMaximo(x,3)]))})"
    saida = subprocess.run(["node", "-e", codigo], input=json.dumps(mbappe), capture_output=True, text=True, cwd=ROOT, check=True)
    gols, exata, pelo_menos, no_maximo = json.loads(saida.stdout)
    p = painel.distribuicao(mbappe)
    assert np.allclose(exata, p) and np.isclose(pelo_menos, p[10:].sum()) and np.isclose(no_maximo, p[:4].sum())
    assert np.allclose(np.bincount(gols, minlength=len(p)) / len(gols), p, atol=0.01)


def test_minuto_dos_acrescimos():
    assert [painel.minuto(1, 0), painel.minuto(1, 44), painel.minuto(1, 45), painel.minuto(2, 45), painel.minuto(4, 121)] == ["1", "45", "45+1", "46", "120+2"]
