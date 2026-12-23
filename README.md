# Chance de gol nas Copas do Mundo: o que faz um chute virar gol?

[![CI](https://github.com/ArthurGoon/chance-de-gol/actions/workflows/ci.yml/badge.svg)](https://github.com/ArthurGoon/chance-de-gol/actions/workflows/ci.yml)

Modelo de gols esperados (xG) com os 3.068 chutes das Copas do Mundo de 2018 e 2022, sem contar pênaltis. Treinado em uma Copa e testado na outra.

**[Abrir o mapa interativo](https://arthurgoon.github.io/chance-de-gol/)**: filtre os chutes por Copa, seleção e jogador e veja quem fez mais gols do que o esperado.

[![Mapa interativo dos chutes e gols esperados por jogador](docs/painel.png)](https://arthurgoon.github.io/chance-de-gol/)

**Resultado principal.** Treinada só com 2018, a regressão logística separa bem os chutes de 2022: AUC de 0,80, contra 0,81 do modelo comercial da StatsBomb. Boosting e Random Forest não superaram o modelo simples.

**O que pesa na chance de gol**
- Cada defensor a mais no caminho da bola reduz a chance (em odds) em 32%.
- Cada 10 graus a mais de abertura para o gol aumentam em 36%.
- Até 10 unidades de distância, 24% dos chutes viram gol. Acima de 20, só 3%.

**Limite.** O modelo de 2018 previu 119 gols para 2022 e saíram 152. Ele ordena bem os chutes, mas subestima o total. O modelo da StatsBomb também subestimou (138) e teve erro menor (Brier de 0,076 contra 0,082).

Projeto da disciplina de Laboratório de Estatística Aplicada, UFSCar, 2026.

## Todos os chutes

![Todos os chutes das duas Copas; em verde, os 287 gols](docs/mapa.png)

## O que muda a chance

![Razão de chances de cada característica do chute, com intervalo de 95%](docs/or.png)

Regressão logística com erros robustos por partida. São associações, não efeitos causais.

## Comparação dos modelos

![Brier e AUC de cada modelo em 2022](docs/modelos.png)

## Métodos e ferramentas

Regressão logística, splines, gradient boosting e Random Forest; busca de hiperparâmetros com validação agrupada por partida; calibração e recalibração temporal; odds ratio com intervalo robusto. Python (pandas, statsmodels, scikit-learn) e JavaScript no mapa interativo.

## Rodar

```bash
pip install -r requirements.txt
cd analise
python 10_revisao_metodologica.py    # modelos, previsão entre Copas e regressão principal
python 17_comparar_floresta.py       # Random Forest
python 33_recalibracao_temporal.py   # recalibração com a fase de grupos
python 35_tipo_de_lance.py           # efeito por tipo de lance
python 40_painel.py                  # dados do mapa interativo em docs/
```

A tabela de chutes já vem pronta em `analise/dados/`. Para refazê-la a partir dos eventos originais, rode `01_extrair_features.py`, que baixa os arquivos da StatsBomb e confere cada um pelo hash.

<details>
<summary>English summary</summary>

Expected goals (xG) model built on the 3,068 non-penalty shots of the 2018 and 2022 World Cups. Trained on 2018 only, a logistic regression reaches an AUC of 0.80 on 2022, versus 0.81 for StatsBomb's commercial model; boosting and Random Forest did not beat it. Each extra defender in the ball's path cuts the odds of a goal by 32%. The 2018 model ranks shots well but underestimates the total: 119 expected goals versus 152 scored. [Interactive shot map](https://arthurgoon.github.io/chance-de-gol/) (in Portuguese).

</details>

## Dados

<img src="docs/statsbomb_logo.png" alt="StatsBomb" width="180">

[StatsBomb Open Data](https://github.com/statsbomb/open-data), Copas masculinas de 2018 e 2022.
