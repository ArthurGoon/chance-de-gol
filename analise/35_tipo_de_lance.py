#!/usr/bin/env python3
"""O peso da geometria muda com o tipo de lance? E pé x cabeça comparando lances parecidos.

1. Agrupa a origem do chute em cinco tipos de lance (pelo chão, pelo alto, enfiada ou passe atrasado,
   sem passe, falta direta) a partir de `assistencia` e `falta_direta`.
2. Ajusta a logística compacta trocando `falta_direta` pelo tipo de lance e, uma de cada vez, a interação
   do tipo de lance com distância, abertura e defensores no caminho. Teste de Wald com covariância
   robusta por partida (128 grupos). Reporta o OR de cada variável dentro de cada tipo.
3. Pé x cabeça só em bolas pelo alto (cruzamento, passe alto, bola parada), por faixa de distância.
Saída: resultados/revisao/tipo_lance/
"""
from pathlib import Path
import importlib.util, json, warnings
import numpy as np, pandas as pd
import statsmodels.formula.api as smf

warnings.filterwarnings('ignore')
ROOT = Path(__file__).resolve().parent
OUT = ROOT / 'resultados/revisao/tipo_lance'; OUT.mkdir(parents=True, exist_ok=True)
spec = importlib.util.spec_from_file_location('rev', ROOT / '10_revisao_metodologica.py')
rev = importlib.util.module_from_spec(spec); spec.loader.exec_module(rev)
d = rev.carregar_revisado()

GRUPO = {'passe_rasteiro': 'chao', 'passe_baixo': 'chao', 'cruzamento': 'alto', 'passe_alto': 'alto', 'bola_parada': 'alto',
         'enfiada': 'enfiada_atrasado', 'cruzamento_rasteiro': 'enfiada_atrasado', 'sem_passe': 'sem_passe'}
NOME = {'chao': 'Passe pelo chão', 'alto': 'Bola pelo alto', 'enfiada_atrasado': 'Enfiada ou passe atrasado',
        'sem_passe': 'Sem passe', 'falta': 'Falta direta'}
d['lance'] = d.assistencia.map(GRUPO)
d.loc[d.falta_direta == 1, 'lance'] = 'falta'  # cobrança direta: não há passe antes
d['faixa'] = pd.cut(d.distancia_sb, [-1, 10, 20, 1e3], labels=['Até 10', '10 a 20', 'Mais de 20'])

desc = d.groupby('lance').agg(chutes=('goal', 'size'), gols=('goal', 'sum'), conversao=('goal', 'mean'),
                              distancia_mediana=('distancia_sb', 'median'), cabecadas=('corpo_obs', lambda s: (s == 'cabeca').mean()))
desc.index = desc.index.map(NOME); desc.to_csv(OUT / 'descritiva_por_tipo.csv')

alto = d[d.lance == 'alto']
pc = alto[alto.corpo_obs != 'outro'].groupby(['faixa', 'corpo_obs'], observed=True).goal.agg(chutes='size', gols='sum', conversao='mean').reset_index()
pc.to_csv(OUT / 'pe_cabeca_bola_alta.csv', index=False)

dd = d.dropna(subset=['gk_dist_gol_sb']).copy(); dd['dist5'] = dd.distancia_sb / 5; dd['ang10'] = dd.angulo_graus / 10
REF = "C(lance, Treatment('chao'))"
base = 'goal ~ ' + rev.RHS.replace(' + falta_direta', '') + ' + ' + REF  # tipo de lance no lugar do indicador de falta
kw = dict(cov_type='cluster', cov_kwds={'groups': dd.match_id})
m0 = smf.logit(base, dd).fit(disp=0, **kw)
res = dict(n=int(len(dd)), partidas=int(dd.match_id.nunique()), formula_base=base,
           or_tipo_lance={NOME[k]: dict(zip(['or', 'ic_inf', 'ic_sup'], np.exp([m0.params[n], *m0.conf_int().loc[n]]).tolist()))
                          for k in ['alto', 'enfiada_atrasado', 'sem_passe', 'falta'] for n in [f'{REF}[T.{k}]']},
           interacoes={})
linhas = []
for var, rot in [('dist5', '5 unidades mais longe'), ('ang10', '10° a mais de abertura'), ('def_no_cone', '1 defensor a mais no caminho')]:
    m1 = smf.logit(base + f' + {var}:{REF}', dd).fit(disp=0, **kw)
    termos = [n for n in m1.params.index if ':' in n]
    p = float(m1.wald_test(', '.join(f'{t} = 0' for t in termos), scalar=True).pvalue)
    Cv = m1.cov_params(); por = {}
    for k in ['chao', 'alto', 'enfiada_atrasado', 'sem_passe', 'falta']:
        if k == 'chao':
            b, v = m1.params[var], Cv.loc[var, var]
        else:
            t = f'{var}:{REF}[T.{k}]'; b = m1.params[var] + m1.params[t]; v = Cv.loc[var, var] + Cv.loc[t, t] + 2 * Cv.loc[var, t]
        por[NOME[k]] = [float(np.exp(b)), float(np.exp(b - 1.96 * v ** .5)), float(np.exp(b + 1.96 * v ** .5))]
        linhas.append(dict(variavel=var, rotulo=rot, tipo=NOME[k], chutes=int((dd.lance == k).sum()), odds_ratio=por[NOME[k]][0],
                           ic_inf=por[NOME[k]][1], ic_sup=por[NOME[k]][2], p_wald_interacao=p))
    res['interacoes'][var] = dict(rotulo=rot, p_wald=p, graus_liberdade=len(termos), or_por_tipo=por)
pd.DataFrame(linhas).to_csv(OUT / 'or_por_tipo.csv', index=False)
res['nota'] = ('Falta direta tem 128 chutes e quase nenhuma variação de distância útil: os ORs dentro dela são imprecisos. '
               'Teste de Wald conjunto das 4 interações de cada variável, covariância sandwich por partida.')
(OUT / 'interacoes.json').write_text(json.dumps(res, indent=2, ensure_ascii=False))
print(desc.round(3)); print(pc.round(3))
print({k: round(v['p_wald'], 3) for k, v in res['interacoes'].items()})
