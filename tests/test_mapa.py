"""O mapa interativo precisa mostrar os mesmos chutes e a mesma previsão da análise."""
import json
import sys
from pathlib import Path

import numpy as np
import pytest

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "analise"))


@pytest.fixture(scope="module")
def chutes():
    dados = json.loads((ROOT / "docs" / "dados.json").read_text(encoding="utf-8"))
    return {c: np.array([linha[i] for linha in dados["chutes"]]) for i, c in enumerate(dados["colunas"])}


@pytest.fixture(scope="module")
def base():
    import importlib

    return importlib.import_module("10_revisao_metodologica").carregar_revisado()


def test_mesmos_chutes_e_gols(chutes, base):
    assert len(chutes["gol"]) == len(base) == 3068
    assert (chutes["gol"] == base.goal.to_numpy()).all()
    assert np.allclose(chutes["x"], base.x, atol=0.06) and np.allclose(chutes["y"], base.y, atol=0.06)


def test_chances_sao_plausiveis(chutes):
    assert ((chutes["xg"] >= 0) & (chutes["xg"] <= 1)).all()
    assert abs(chutes["xg"].sum() - chutes["gol"].sum()) < 10
    distancia = np.hypot(120 - chutes["x"], 40 - chutes["y"])
    assert chutes["xg"][distancia < 6].mean() > 0.3
    assert chutes["xg"][distancia > 30].mean() < 0.04
