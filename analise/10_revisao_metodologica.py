#!/usr/bin/env python3
"""Análise revisada. Executar sem importar scripts históricos com efeitos colaterais.
Unidades SB 120x80 (não metros); imputação exclusivamente dentro de cada treino;
parte do corpo observada, sem pé dominante inferido com eventos futuros.
"""
import os
for v in ('OMP_NUM_THREADS','OPENBLAS_NUM_THREADS','MKL_NUM_THREADS'): os.environ[v]='1'
from pathlib import Path
import json
import numpy as np
import pandas as pd
import statsmodels.api as sm
import statsmodels.formula.api as smf
from scipy.special import expit
from sklearn.pipeline import Pipeline
from sklearn.compose import ColumnTransformer
from sklearn.impute import SimpleImputer
from sklearn.preprocessing import OneHotEncoder,StandardScaler,SplineTransformer
from sklearn.linear_model import LogisticRegression
from sklearn.ensemble import HistGradientBoostingClassifier
from sklearn.model_selection import GroupKFold,GridSearchCV
from sklearn.metrics import brier_score_loss,log_loss,roc_auc_score
from patsy import build_design_matrices
import matplotlib
matplotlib.use('Agg')
import matplotlib.pyplot as plt
ROOT=Path(__file__).resolve().parent
OUT=ROOT/'resultados'/'revisao';OUT.mkdir(exist_ok=True)
SCALE=.9144 # desfaz a convenção histórica; NÃO converte SB em metros
GEOM=['distancia_sb','angulo_graus']
DEF=['def_no_cone','def_ate_2sb','def_dist_min_sb','gk_dist_gol_sb','gk_fora_linha_sb']
FLAGS=['sob_pressao','primeira','falta_direta']
CAT=['corpo_obs','assistencia']
# Fórmula da regressão principal (inferência). def_dist_min_sb entrou na revisão de 20/11/2026:
# com ela o ajuste melhora (AIC 1590,6 -> 1584,3); def_ate_2sb fica de fora por repetir a mesma informação (Spearman -0,84).
RHS=("dist5 + ang10 + C(corpo_obs, Treatment('pe')) + sob_pressao + primeira + def_no_cone + def_dist_min_sb"
     " + gk_dist_gol_sb + gk_fora_linha_sb + falta_direta + ano2022")

def carregar_revisado():
    d=pd.read_csv(ROOT/'dados/chutes_features.csv')
    d=d[(d.period<=4)&(d.tipo_chute!='Penalty')].copy().reset_index(drop=True)
    for new,old in [('distancia_sb','distancia_m'),('def_dist_min_sb','def_dist_min'),('gk_dist_gol_sb','gk_dist_gol'),('gk_fora_linha_sb','gk_fora_linha_chute')]: d[new]=d[old]/SCALE
    # a contagem histórica <=2m usava 2/.9144 SB; recalcular com as posições observadas
    import gzip
    seq=json.loads(gzip.decompress((ROOT/'dados/sequencias.json.gz').read_bytes()))
    d['def_ate_2sb']=[sum(not p['teammate'] and p.get('position',{}).get('name')!='Goalkeeper' and np.linalg.norm(np.array(p['location'])-np.array([r.x,r.y]))<=2 for p in seq[r.event_id]['freeze_frame']) for r in d.itertuples()]
    d['corpo_obs']=d.parte_corpo.map({'Head':'cabeca','Left Foot':'pe','Right Foot':'pe'}).fillna('outro')
    d['falta_direta']=(d.tipo_chute=='Free Kick').astype(int)
    d['ano2022']=(d.year==2022).astype(int)
    return d

def pipeline(kind):
    nums=GEOM+(DEF if kind!='geometria' else [])
    numsteps=[('imputar',SimpleImputer(strategy='median',add_indicator=True))]
    if kind=='splines':
        numsteps+=[('splines',SplineTransformer(n_knots=4,degree=3,include_bias=False)),('escala',StandardScaler())]
    else:numsteps+=[('escala',StandardScaler())]
    tr=[('num',Pipeline(numsteps),nums)]
    if kind!='geometria':tr += [('flags','passthrough',FLAGS),('cat',OneHotEncoder(handle_unknown='ignore',sparse_output=False),CAT)]
    model=HistGradientBoostingClassifier(max_iter=150,early_stopping=False,random_state=26) if kind=='boosting' else LogisticRegression(max_iter=3000)
    return Pipeline([('p',ColumnTransformer(tr)),('m',model)])

def ajustar(kind,tr):
    grid={'m__learning_rate':[.03,.06],'m__max_leaf_nodes':[4,8],'m__min_samples_leaf':[30]} if kind=='boosting' else {'m__C':[.03,.1,1]}
    return GridSearchCV(pipeline(kind),grid,scoring='neg_log_loss',cv=GroupKFold(3),n_jobs=2).fit(tr,tr.goal,groups=tr.match_id).best_estimator_

def metrics(y,p):
    y=np.asarray(y);p=np.clip(np.asarray(p),1e-6,1-1e-6);z=np.log(p/(1-p))
    it=float(sm.GLM(y,np.ones((len(y),1)),family=sm.families.Binomial(),offset=z).fit().params[0])
    slope=float(sm.GLM(y,sm.add_constant(z,has_constant='add'),family=sm.families.Binomial()).fit().params[1]) if np.ptp(z)>1e-9 else None
    return dict(brier=float(brier_score_loss(y,p)),log_loss=float(log_loss(y,p)),auc=float(roc_auc_score(y,p)),intercepto_calibracao=it,inclinacao=slope,gols=int(y.sum()),esperados=float(p.sum()))

def boot_delta(d,a,b,B=1500):
    rng=np.random.default_rng(26);ms=d.match_id.unique();idx={m:np.flatnonzero(d.match_id.values==m) for m in ms}
    loss=(a-d.goal.values)**2-(b-d.goal.values)**2
    v=[loss[np.concatenate([idx[m] for m in rng.choice(ms,len(ms))])].mean() for _ in range(B)]
    return dict(diferenca=float(loss.mean()),ic95=np.quantile(v,[.025,.975]).tolist())

def main():
    d=carregar_revisado();kinds=['geometria','logistica','splines','boosting'];result={};rows=[]
    for name,tr,te in [('A_2018_2022',d[d.year==2018],d[d.year==2022]),('B_2022_2018',d[d.year==2022],d[d.year==2018])]:
        preds={};models={}
        for k in kinds:
            est=ajustar(k,tr);p=est.predict_proba(te)[:,1];preds[k]=p;models[k]=est
            rows.append(dict(desenho=name,modelo=k,**metrics(te.goal,p)));print(name,k,rows[-1]['brier'],flush=True)
        preds['statsbomb']=te.statsbomb_xg.values
        rows.append(dict(desenho=name,modelo='statsbomb',**metrics(te.goal,preds['statsbomb'])))
        result[name]={k:boot_delta(te,p,preds['logistica']) for k,p in preds.items()}
        out=te[['event_id','match_id','goal','statsbomb_xg']].copy()
        for k,p in preds.items():out[k]=p
        out.to_csv(OUT/f'predicoes_{name}.csv',index=False)
        if name.startswith('A'):
            # Mesmo ajuste e a mesma previsão usados na demo, sem reajustar hiperparâmetros lá.
            import joblib
            joblib.dump(models,OUT/'modelos_2018.joblib')
            X=models['logistica'].named_steps['p'].transform(tr)
            baseline=X.mean(axis=0);names=models['logistica'].named_steps['p'].get_feature_names_out()
            m=models['logistica'].named_steps['m']; explanations={}
            cols=GEOM+DEF+FLAGS+CAT
            for r in te.itertuples():
                one=te[te.event_id==r.event_id];xi=models['logistica'].named_steps['p'].transform(one)[0]
                c=(xi-baseline)*m.coef_[0];groups={}
                for n,v in zip(names,c):
                    raw=n.split('__',1)[1];col=next((q for q in cols if raw==q or raw.startswith(q+'_')),raw)
                    groups[col]=groups.get(col,0)+float(v)
                explanations[r.event_id]=dict(probabilidade=float(models['logistica'].predict_proba(one)[0,1]),base_logit=float(m.intercept_[0]+baseline@m.coef_[0]),contribuicoes=groups)
                assert np.isclose(expit(explanations[r.event_id]['base_logit']+sum(groups.values())),explanations[r.event_id]['probabilidade'])
            (OUT/'explicacoes_2022.json').write_text(json.dumps(explanations,ensure_ascii=False,indent=1))
    # CV externa por partida: cada chute avaliado uma vez, busca interna também por partida.
    cv=GroupKFold(5,shuffle=True,random_state=26);preds={k:np.zeros(len(d)) for k in kinds}
    splits=list(cv.split(d,d.goal,d.match_id))
    for fi,(ti,vi) in enumerate(splits):
        assert not set(d.iloc[ti].match_id)&set(d.iloc[vi].match_id)
        for k in kinds:preds[k][vi]=ajustar(k,d.iloc[ti]).predict_proba(d.iloc[vi])[:,1]
        print('CV',fi+1,flush=True)
    preds['statsbomb']=d.statsbomb_xg.values
    for k,p in preds.items():rows.append(dict(desenho='C_cv_partida',modelo=k,**metrics(d.goal,p)))
    result['C_cv_partida']={k:boot_delta(d,p,preds['logistica']) for k,p in preds.items()}
    pd.DataFrame(rows).to_csv(OUT/'metricas.csv',index=False)
    inferencia(d,result)


def inferencia(d,result):
    """Regressão principal (casos completos), interações com a Copa, não linearidade e contrastes. Atualiza auditoria.json."""
    # casos completos: 1 exclusão por goleiro ausente
    di=d.dropna(subset=DEF).copy();di['dist5']=di.distancia_sb/5;di['ang10']=di.angulo_graus/10
    rhs=RHS
    fit=lambda f: smf.logit(f,di).fit(disp=False,maxiter=200,cov_type='cluster',cov_kwds={'groups':di.match_id})
    m=fit('goal ~ '+rhs);ci=m.conf_int()
    tab=pd.DataFrame(dict(OR=np.exp(m.params),IC_inf=np.exp(ci[0]),IC_sup=np.exp(ci[1]),p=m.pvalues));tab.to_csv(OUT/'inferencia_compacta.csv')
    core=['dist5','ang10','def_no_cone'];mi=fit('goal ~ '+rhs+' + '+' + '.join(v+':ano2022' for v in core));ns=[n for n in mi.params.index if ':ano2022' in n]
    w=mi.wald_test(np.eye(len(mi.params))[[mi.params.index.get_loc(n) for n in ns]],scalar=True)
    # Adiciona componentes não lineares ortogonais ao intercepto e à tendência linear.
    from patsy import dmatrix
    extra=[]
    for v in ['distancia_sb','angulo_graus']:
        B=np.asarray(dmatrix(f'bs({v},df=4,include_intercept=False)-1',di));A=np.column_stack([np.ones(len(di)),di[v]])
        residual=B-A@np.linalg.lstsq(A,B,rcond=None)[0];u,s,_=np.linalg.svd(residual,full_matrices=False)
        for j in range(int((s>1e-8).sum())):n=f'nl_{v}_{j}';di[n]=u[:,j];extra.append(n)
    ms=fit('goal ~ '+rhs+' + '+' + '.join(extra));wn=ms.wald_test(np.eye(len(ms.params))[[ms.params.index.get_loc(n) for n in extra]],scalar=True)
    # Contrastes padronizados e IC delta com covariância robusta. Categoria muda no dado inteiro,
    # não trata dummy como variável contínua; contagem aumenta em uma unidade.
    info=m.model.data.design_info
    def contrast(a,b):
        xa=np.asarray(build_design_matrices([info],a)[0]);xb=np.asarray(build_design_matrices([info],b)[0]);pa=expit(xa@m.params);pb=expit(xb@m.params)
        val=float((pb-pa).mean());grad=((pb*(1-pb))[:,None]*xb-(pa*(1-pa))[:,None]*xa).mean(axis=0)
        se=float(np.sqrt(grad@m.cov_params()@grad));return dict(efeito_pp=100*val,ic95_pp=[100*(val-1.96*se),100*(val+1.96*se)])
    contrasts={}
    for c in ['pe','cabeca']:
        a=di.copy();a.corpo_obs='pe';b=di.copy();b.corpo_obs=c
        if c!='pe':contrasts['cabeca_vs_pe']=contrast(a,b)
    a=di.copy();b=di.copy();b.def_no_cone+=1;contrasts['mais_um_defensor']=contrast(a,b)
    # Não interpretar como intervenção causal nem derivada válida para 5m em todos os pontos.
    result['inferencia']=dict(n=len(di),excluidos=len(d)-len(di),parametros=len(m.params),partidas=int(di.match_id.nunique()),interacoes=dict(wald=float(w.statistic),gl=len(ns),p=float(w.pvalue)),nao_linearidade=dict(wald=float(wn.statistic),gl=len(extra),p=float(wn.pvalue)),contrastes=contrasts)
    (OUT/'auditoria.json').write_text(json.dumps(result,indent=2,ensure_ascii=False))
    # Figura para leitura (OR de termos selecionados; em unidades SB).
    labs={'dist5':'Distância (+5 unidades SB)','ang10':'Abertura do gol (+10°)','def_no_cone':'Defensor no cone (+1)',"C(corpo_obs, Treatment('pe'))[T.cabeca]":'Cabeça vs pé','sob_pressao':'Sob pressão','primeira':'De primeira','ano2022':'2022 vs 2018'}
    t=tab.loc[list(labs)].iloc[::-1];fig,ax=plt.subplots(figsize=(8,4.6));ax.errorbar(t.OR,range(len(t)),xerr=[t.OR-t.IC_inf,t.IC_sup-t.OR],fmt='o',capsize=3,color='#167c80');ax.axvline(1,ls='--',color='gray');ax.set_xscale('log');ax.set_yticks(range(len(t)),[labs[x] for x in t.index]);ax.set_xlabel('Odds ratio e IC 95% robusto por partida');fig.tight_layout();fig.savefig(OUT/'associacoes_revisadas.png',dpi=180);plt.close(fig)
    print(json.dumps(result['inferencia'],ensure_ascii=False,indent=2),flush=True)


if __name__=='__main__':
    import sys
    if '--so-inferencia' in sys.argv:  # refaz só a inferência, sem reajustar os modelos de previsão
        inferencia(carregar_revisado(),json.loads((OUT/'auditoria.json').read_text()))
    else:
        main()
