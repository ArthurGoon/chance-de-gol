#!/usr/bin/env python3
"""Monta a tabela de chutes das Copas de 2018 e 2022 a partir da StatsBomb Open Data.

Uma linha por chute, com o que já se sabia no instante do chute: posição, parte do corpo,
passe que gerou o lance e onde estavam defensores e goleiro.

Desfecho e xG da StatsBomb ficam na tabela só como resposta e como comparação. Nenhum modelo
usa os dois como entrada. Campos preenchidos depois do chute (trajetória, desvio, defesa)
não são extraídos.

Distâncias em unidades do campo da StatsBomb, que tem sempre 120 x 80. Perto do gol a unidade é a
jarda (0,91 m): o gol mede 8, a grande área 18 e a marca do pênalti fica a 12.

Os arquivos vêm da revisão fixada em dados/manifesto.json e são conferidos pelo SHA256.
Saída: dados/chutes_features.csv
"""
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
import gzip
import hashlib
import json
import math
import urllib.request

import numpy as np
import pandas as pd

ROOT = Path(__file__).resolve().parent
RAW = ROOT / "dados" / "brutos"
TRAVE_E, TRAVE_D, CENTRO = (120.0, 36.0), (120.0, 44.0), (120.0, 40.0)
COPAS = {2018: "matches_43_3.json.gz", 2022: "matches_43_106.json.gz"}
MANIFESTO = {Path(m["local"]).name: m for m in json.loads((ROOT / "dados" / "manifesto.json").read_text())}


def baixar(url, tentativas=5):
    for i in range(tentativas):
        try:
            return urllib.request.urlopen(url, timeout=60).read()
        except OSError:
            if i == tentativas - 1:
                raise
        except Exception:  # conexão cortada no meio do arquivo
            if i == tentativas - 1:
                raise


def carregar(nome):
    """Lê do cache. Se faltar, baixa da revisão fixada. Sempre confere o SHA256."""
    arquivo, m = RAW / nome, MANIFESTO[nome]
    if arquivo.exists():
        conteudo = gzip.decompress(arquivo.read_bytes())
    else:
        conteudo = baixar(m["url"])
        RAW.mkdir(parents=True, exist_ok=True)
        arquivo.write_bytes(gzip.compress(conteudo))
    assert hashlib.sha256(conteudo).hexdigest() == m["sha256_uncompressed"], f"hash diferente: {nome}"
    return json.loads(conteudo)


def angulo_entre_traves(x, y):
    a, b = np.array([120.0 - x, TRAVE_E[1] - y]), np.array([120.0 - x, TRAVE_D[1] - y])
    return math.degrees(math.atan2(abs(a[0] * b[1] - a[1] * b[0]), a @ b))


def no_triangulo(p, a, b, c):
    """O ponto p está dentro do triângulo abc (chutador e as duas traves)?"""
    def lado(p1, p2, p3):
        return (p1[0] - p3[0]) * (p2[1] - p3[1]) - (p2[0] - p3[0]) * (p1[1] - p3[1])
    d = lado(p, a, b), lado(p, b, c), lado(p, c, a)
    return not (min(d) < 0 and max(d) > 0)


def distancia_ao_segmento(p, a, b):
    a, b, p = map(np.asarray, (a, b, p))
    t = np.clip(((p - a) @ (b - a)) / ((b - a) @ (b - a)), 0, 1)
    return float(np.linalg.norm(p - (a + t * (b - a))))


def posicoes(chutador, quadro):
    """Defensores e goleiro no instante do chute (freeze frame)."""
    vazio = dict.fromkeys(["def_no_cone", "def_ate_2sb", "def_dist_min_sb", "gk_dist_gol_sb", "gk_fora_linha_sb"], np.nan)
    if not quadro:
        return vazio
    goleiro = lambda j: j.get("position", {}).get("name") == "Goalkeeper"
    adversarios = [j for j in quadro if not j["teammate"]]
    defesa = [j["location"] for j in adversarios if not goleiro(j)]
    distancias = [math.dist(chutador, p) for p in defesa]
    saida = dict(vazio, def_no_cone=sum(no_triangulo(p, chutador, TRAVE_E, TRAVE_D) for p in defesa),
                 def_ate_2sb=sum(d <= 2 for d in distancias), def_dist_min_sb=min(distancias, default=33.0))
    gol = next((j["location"] for j in adversarios if goleiro(j)), None)
    if gol:
        saida.update(gk_dist_gol_sb=math.dist(gol, CENTRO), gk_fora_linha_sb=distancia_ao_segmento(gol, chutador, CENTRO))
    return saida


def tipo_de_passe(evento):
    if evento is None:
        return "sem_passe"
    p = evento["pass"]
    if p.get("type", {}).get("name") in ("Corner", "Free Kick", "Throw-in"):
        return "bola_parada"
    if p.get("cut_back"):
        return "cruzamento_rasteiro"  # passe para trás vindo da linha de fundo
    if p.get("through_ball") or p.get("technique", {}).get("name") == "Through Ball":
        return "enfiada"
    if p.get("cross"):
        return "cruzamento"
    return {"Low Pass": "passe_baixo", "High Pass": "passe_alto"}.get(p.get("height", {}).get("name"), "passe_rasteiro")


def chutes_da_partida(ano, partida):
    eventos = carregar(f"events_{partida['match_id']}.json.gz")
    por_id = {e["id"]: e for e in eventos}
    times = [partida["home_team"]["home_team_name"], partida["away_team"]["away_team_name"]]
    for e in eventos:
        if e["type"]["name"] != "Shot":
            continue
        chute, (x, y) = e["shot"], e["location"][:2]
        yield dict(
            year=ano, match_id=partida["match_id"], fase=partida["competition_stage"]["name"], event_id=e["id"],
            period=e["period"], minute=e["minute"], second=e["second"], team=e["team"]["name"],
            opponent=next(t for t in times if t != e["team"]["name"]), player=e["player"]["name"], player_id=e["player"]["id"],
            x=x, y=y, distancia_sb=math.dist((x, y), CENTRO), angulo_graus=angulo_entre_traves(x, y),
            parte_corpo=chute["body_part"]["name"], tipo_chute=chute["type"]["name"],
            sob_pressao=int(e.get("under_pressure", False)), primeira=int(chute.get("first_time", False)),
            assistencia=tipo_de_passe(por_id.get(chute.get("key_pass_id"))),
            goal=int(chute["outcome"]["name"] == "Goal"), statsbomb_xg=chute.get("statsbomb_xg"),
            **posicoes((x, y), chute.get("freeze_frame")),
        )


def main():
    partidas = [(ano, m) for ano, arquivo in COPAS.items() for m in carregar(arquivo)]
    faltam = [f"events_{m['match_id']}.json.gz" for _, m in partidas if not (RAW / f"events_{m['match_id']}.json.gz").exists()]
    with ThreadPoolExecutor(4) as fila:
        for _ in fila.map(lambda nome: carregar(nome) and None, faltam):
            pass
    d = pd.DataFrame([c for ano, m in partidas for c in chutes_da_partida(ano, m)])
    d = d.sort_values(["year", "match_id", "period", "minute", "second"], kind="stable").reset_index(drop=True)
    d.to_csv(ROOT / "dados" / "chutes_features.csv", index=False)
    print(d.shape, d.groupby("year").goal.agg(["size", "sum"]), sep="\n")


if __name__ == "__main__":
    main()
