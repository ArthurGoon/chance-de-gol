#!/usr/bin/env python3
"""A calibração se corrige com dados do próprio torneio, sem vazamento?

Usa as previsões já salvas da logística treinada em 2018 (sem retreinar). Ajusta
só o intercepto (e, como sensibilidade, intercepto + inclinação) nos chutes da
FASE DE GRUPOS de 2022 e avalia no MATA-MATA de 2022, que vem depois no tempo.
IC das diferenças por bootstrap de partidas do mata-mata, com recalibração fixa.
"""
from pathlib import Path
import gzip, json
import numpy as np, pandas as pd
import statsmodels.api as sm
from scipy.special import expit, logit
from sklearn.metrics import brier_score_loss, log_loss, roc_auc_score

ROOT = Path(__file__).resolve().parent
OUT = ROOT / 'resultados/revisao/recalibracao'; OUT.mkdir(parents=True, exist_ok=True)
pred = pd.read_csv(ROOT / 'resultados/revisao/predicoes_A_2018_2022.csv')
def partidas_2022():
    """Lê do cache; se faltar, baixa da revisão fixada e confere o SHA256 do manifesto."""
    import hashlib, urllib.request
    f = ROOT / 'dados/brutos/matches_43_106.json.gz'
    m = next(x for x in json.loads((ROOT / 'dados/manifesto.json').read_text()) if x['local'].endswith('matches_43_106.json.gz'))
    if f.exists():
        b = gzip.decompress(f.read_bytes())
    else:
        b = urllib.request.urlopen(m['url'], timeout=60).read(); f.parent.mkdir(parents=True, exist_ok=True); f.write_bytes(gzip.compress(b))
    assert hashlib.sha256(b).hexdigest() == m['sha256_uncompressed'], 'hash diferente'
    return json.loads(b)
fase = {m['match_id']: m['competition_stage']['name'] for m in partidas_2022()}
pred['grupos'] = pred.match_id.map(fase).eq('Group Stage')
g, k = pred[pred.grupos], pred[~pred.grupos]
z = lambda p: logit(np.clip(p, 1e-6, 1 - 1e-6))

# só intercepto (inclinação fixa em 1) e intercepto + inclinação
a = sm.GLM(g.goal, np.ones((len(g), 1)), family=sm.families.Binomial(), offset=z(g.logistica)).fit().params.iloc[0]
ab = sm.GLM(g.goal, sm.add_constant(z(g.logistica)), family=sm.families.Binomial()).fit().params.to_numpy()
P = {'logistica_original': k.logistica.to_numpy(),
     'logistica_intercepto_grupos': np.asarray(expit(z(k.logistica) + a)),
     'logistica_intercepto_inclinacao_grupos': np.asarray(expit(ab[0] + ab[1] * z(k.logistica))),
     'statsbomb': k.statsbomb_xg.to_numpy()}
y = k.goal.to_numpy()
rows = [dict(modelo=n, n=len(y), gols=int(y.sum()), esperados=float(p.sum()), brier=brier_score_loss(y, p),
             log_loss=log_loss(y, p), auc=roc_auc_score(y, p)) for n, p in P.items()]
rng = np.random.default_rng(33); ms = k.match_id.unique(); idx = {m: np.flatnonzero(k.match_id.values == m) for m in ms}
def delta(p, q, B=2000):
    l = (p - y) ** 2 - (q - y) ** 2
    v = [l[np.concatenate([idx[m] for m in rng.choice(ms, len(ms))])].mean() for _ in range(B)]
    return dict(dif=float(l.mean()), ic95=np.quantile(v, [.025, .975]).tolist())

# IC em dois estágios: reamostra partidas da fase de grupos e reajusta a recalibração,
# depois reamostra partidas do mata-mata. Incorpora a incerteza do intercepto (e da inclinação).
mg = g.match_id.unique(); idg = {m: np.flatnonzero(g.match_id.values == m) for m in mg}
zg, yg, zk = z(g.logistica).to_numpy(), g.goal.to_numpy(), z(k.logistica).to_numpy()
p0 = k.logistica.to_numpy(); se0 = (p0 - y) ** 2
d2 = {'logistica_intercepto_grupos': [], 'logistica_intercepto_inclinacao_grupos': []}
rng2 = np.random.default_rng(3302)
for _ in range(1000):
    ig = np.concatenate([idg[m] for m in rng2.choice(mg, len(mg))])
    ik = np.concatenate([idx[m] for m in rng2.choice(ms, len(ms))])
    ab_ = sm.GLM(yg[ig], np.ones((len(ig), 1)), family=sm.families.Binomial(), offset=zg[ig]).fit().params[0]
    c_ = sm.GLM(yg[ig], sm.add_constant(zg[ig]), family=sm.families.Binomial()).fit().params
    for nome, pk in [('logistica_intercepto_grupos', expit(zk + ab_)), ('logistica_intercepto_inclinacao_grupos', expit(c_[0] + c_[1] * zk))]:
        d2[nome].append(((pk - y) ** 2)[ik].mean() - se0[ik].mean())
ic_dois_estagios = {n: np.quantile(v, [.025, .975]).tolist() for n, v in d2.items()}
res = dict(chutes_grupos=len(g), gols_grupos=int(g.goal.sum()), esperados_grupos=float(g.logistica.sum()),
           partidas_mata_mata=len(ms), intercepto_ajustado=float(a), intercepto_inclinacao=ab.tolist(),
           metricas=rows, deltas={n: delta(P[n], P['logistica_original']) for n in P if n != 'logistica_original'},
           ic95_dois_estagios=ic_dois_estagios,
           nota='deltas.ic95: recalibração fixa (só incerteza do mata-mata); ic95_dois_estagios: também reajusta a recalibração em reamostras da fase de grupos (preferível).')
(OUT / 'recalibracao_temporal.json').write_text(json.dumps(res, indent=2, ensure_ascii=False))
print(json.dumps(res, indent=1, ensure_ascii=False))
