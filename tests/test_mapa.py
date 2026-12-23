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
    return painel.revisao.carregar_revisado()


def test_mesmos_chutes_e_gols(chutes, base):
    assert len(chutes) == len(base) == 3068
    assert (chutes.gol == base.goal).all()
    assert np.allclose(chutes.x, base.x, atol=0.06) and np.allclose(chutes.y, base.y, atol=0.06)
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


def test_minuto_dos_acrescimos():
    assert [painel.minuto(1, 0), painel.minuto(1, 44), painel.minuto(1, 45), painel.minuto(2, 45), painel.minuto(4, 121)] == ["1", "45", "45+1", "46", "120+2"]
