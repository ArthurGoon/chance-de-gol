#!/usr/bin/env python3
"""Comparação adicional: floresta aleatória e prevalência, sem reusar teste na seleção.

Mesmo recorte, atributos e dobras por partida da revisão. Resultados exploratórios:
2022 foi observado antes, e os ICs condicionam nos ajustes realizados.
"""
import os
for key in ('OMP_NUM_THREADS','OPENBLAS_NUM_THREADS','MKL_NUM_THREADS'):
    os.environ[key]='1'
from pathlib import Path
import importlib.util
import json
import numpy as np
import pandas as pd
from sklearn.base import clone
from sklearn.dummy import DummyClassifier
from sklearn.ensemble import RandomForestClassifier
from sklearn.model_selection import GroupKFold, GridSearchCV

ROOT=Path(__file__).resolve().parent
OUT=ROOT/'resultados/revisao/expansao'; OUT.mkdir(parents=True,exist_ok=True)
spec=importlib.util.spec_from_file_location('revisao',ROOT/'10_revisao_metodologica.py')
rev=importlib.util.module_from_spec(spec);spec.loader.exec_module(rev)
d=rev.carregar_revisado()
model=rev.pipeline('logistica')
model.set_params(m=RandomForestClassifier(n_estimators=150,random_state=26,n_jobs=1))
grid={'m__min_samples_leaf':[15,40],'m__max_features':[.7,1.]}
def fit_forest(train):
    search=GridSearchCV(clone(model),grid,scoring='neg_log_loss',cv=GroupKFold(3),n_jobs=2)
    search.fit(train,train.goal,groups=train.match_id)
    return search.best_estimator_,search.best_params_
rows=[];params={};comparacoes={};cv_pred={}
for name,train,test in [('A_2018_2022',d[d.year==2018],d[d.year==2022]),('B_2022_2018',d[d.year==2022],d[d.year==2018])]:
    forest,params[name]=fit_forest(train)
    for label,p in [('floresta',forest.predict_proba(test)[:,1]),('prevalencia',np.full(len(test),train.goal.mean()))]:
        rows.append(dict(desenho=name,modelo=label,**rev.metrics(test.goal,p)))
        fixed=pd.read_csv(ROOT/f'resultados/revisao/predicoes_{name}.csv').set_index('event_id').loc[test.event_id,'logistica'].to_numpy()
        comparacoes[f'{name}_{label}_menos_logistica']=rev.boot_delta(test,p,fixed)
        cv_pred[f'{name}_{label}']=p
    print(name,params[name],flush=True)
cv=GroupKFold(5,shuffle=True,random_state=26)
preds=np.zeros(len(d));base=np.zeros(len(d));logistic=np.zeros(len(d));params['C_cv_partida']=[]
for n,(ti,vi) in enumerate(cv.split(d,d.goal,d.match_id),1):
    tr,te=d.iloc[ti],d.iloc[vi]
    assert not set(tr.match_id)&set(te.match_id)
    forest,best=fit_forest(tr);params['C_cv_partida'].append(best)
    preds[vi]=forest.predict_proba(te)[:,1];base[vi]=tr.goal.mean()
    logistic[vi]=rev.ajustar('logistica',tr).predict_proba(te)[:,1]
    print('CV',n,best,flush=True)
for label,p in [('floresta',preds),('prevalencia',base)]:
    rows.append(dict(desenho='C_cv_partida',modelo=label,**rev.metrics(d.goal,p)))
    comparacoes[f'C_cv_partida_{label}_menos_logistica']=rev.boot_delta(d,p,logistic)
pd.DataFrame(rows).to_csv(OUT/'metricas_adicionais.csv',index=False)
pd.DataFrame(dict(event_id=d.event_id,match_id=d.match_id,goal=d.goal,floresta=preds,prevalencia=base,logistica=logistic)).to_csv(OUT/'predicoes_cv.csv',index=False)
(OUT/'comparacoes.json').write_text(json.dumps(dict(parametros=params,comparacoes=comparacoes,grade=grid,n_arvores=150,observacao='IC pareado por partida condicional aos modelos ajustados; teste 2022 já inspecionado.'),indent=2,ensure_ascii=False)+'\n')
print('FINALIZADO',OUT,flush=True)
