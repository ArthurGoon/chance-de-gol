# Chance de gol nas Copas do Mundo: o que faz um chute virar gol?

[![CI](https://github.com/ArthurGoon/chance-de-gol/actions/workflows/ci.yml/badge.svg)](https://github.com/ArthurGoon/chance-de-gol/actions/workflows/ci.yml)

**Mbappé fez 10 gols em chutes que renderiam 4,9 a um finalizador médio. Foi qualidade ou sorte?**

[![Os chutes de Mbappé entram um a um no campo, e 1.000 repetições dos mesmos chutes mostram o que a sorte faria](docs/painel.gif)](https://arthurgoon.github.io/chance-de-gol/)

### **[Abrir a página](https://arthurgoon.github.io/chance-de-gol/)**

Escolha um jogador ou uma seleção, reveja cada chute das Copas de 2018 e 2022 e sorteie 1.000 vezes o que um finalizador médio faria com as mesmas chances.

O placar mistura três coisas: finalizar bem, receber chances boas e ter sorte. Gols esperados (xG) ajudam a separar: cada chute recebe a chance de virar gol, e a soma é o que um finalizador médio faria. Clubes usam essa conta para avaliar jogadores sem se enganar com poucos jogos. Este projeto calcula a chance dos 3.068 chutes das duas Copas, sem pênaltis.

## O que os dados mostram

**1. Quase todo saldo de gols cabe na sorte.** Mbappé fez 10 gols em chutes que renderiam 4,9. É o único saldo maior do que a sorte costuma dar ao primeiro da lista. Entre os 723 jogadores, 8 passaram da faixa esperada, e uns 5 passariam por acaso. O saldo de 2018 também não antecipa o de 2022 (correlação de −0,01 em 114 jogadores). São poucos chutes para dizer quem finaliza melhor.

[![Mil repetições dos 37 chutes de Mbappé: um finalizador médio faria de 2 a 9 gols](docs/sorte.png)](https://arthurgoon.github.io/chance-de-gol/#sorte)

**2. Posição e defesa pesam muito.** Até 10 unidades do gol (uns 9 metros), 24% dos chutes entram. Acima de 20, só 3%. Entre chutes parecidos, um defensor a mais no caminho vem com uma chance (em odds, gols para cada erro) 32% menor. Cada 10 graus a mais de abertura para o gol vêm com 36% a mais.

![Razão de chances de cada característica do chute, com intervalo de 95%](docs/or.png)

**3. Um modelo simples ordena os chutes quase como o comercial.** Treinada só com 2018, a regressão logística teve AUC de 0,80 em 2022, contra 0,81 da StatsBomb. A AUC mede se o modelo ordena bem, de 0,5 a 1. A diferença cabe na margem de erro (de −0,03 a 0,01). No sentido inverso, com treino em 2022 e teste em 2018, foi 0,76 contra 0,78.

![AUC e Brier de cada modelo em 2022](docs/modelos.png)

## Limites

- **O total saiu baixo.** O modelo de 2018 previu 119 gols para 2022 e saíram 152. O da StatsBomb previu 138 e acertou melhor as probabilidades: Brier, o erro médio ao quadrado, de 0,076 contra 0,082. Essa diferença passa da margem de erro.
- **Associação, não causa.** Tirar um defensor do caminho não garante o ganho estimado.
- **Cabeceio.** A desvantagem em relação ao pé fica incerta quando o tipo de passe entra na conta (0,60, de 0,34 a 1,04).
- **Fora do modelo.** Altura e efeito da bola, e quem chutou.

## Como foi feito

- **Dados.** Posição do chute, dos defensores e do goleiro no instante da finalização. Nada do que acontece depois entra no modelo.
- **Teste.** Uma Copa treina e a outra testa. Na página, que usa as duas, cada chute é previsto por um modelo que não viu aquela partida.
- **Margens.** Intervalos de 95% que reamostram partidas inteiras, porque chutes do mesmo jogo não são independentes.
- **Modelos.** Regressão logística, com e sem curvas, gradient boosting e Random Forest. Nenhum dos mais complexos reduziu o erro do simples além da margem.

## Rodar

```bash
pip install -r requirements.txt pytest
cd analise
python 10_revisao_metodologica.py    # modelos, previsão entre Copas e regressão
python 17_comparar_floresta.py       # Random Forest
python 33_recalibracao_temporal.py   # ajuste do total com a fase de grupos
python 35_tipo_de_lance.py           # efeito por tipo de lance
python 40_painel.py                  # dados da página
python 50_figuras.py                 # figuras deste README
cd .. && python -m pytest tests      # confere página e análise
```

`01_extrair_features.py` refaz a tabela de chutes a partir dos eventos originais e confere cada arquivo pelo hash. `05_destino_da_bola.py` guarda onde cada chute terminou. Isso só serve para desenhar os lances na página e não entra em nenhum modelo.

Projeto da disciplina de Laboratório de Estatística Aplicada, UFSCar, 2026.

<details>
<summary>English summary</summary>

Do players who score more finish better, get better chances, or get lucky? Expected goals (xG) for the 3,068 non-penalty shots of the 2018 and 2022 World Cups.

- **Most of the gap between goals and xG fits within luck.** Mbappé scored 10 from 4.9 xG, the only gap larger than chance usually gives the top of the list. Results in 2018 do not predict 2022 (correlation of −0.01, 114 players).
- **Position and defenders matter.** Among similar shots, one more defender in the way comes with 32% lower odds of a goal.
- **A simple model ranks shots almost as well as the commercial one.** Trained on 2018 only, logistic regression reaches an AUC of 0.80 on 2022, versus 0.81 for StatsBomb (difference within the margin of error). It underestimates the total: 119 expected goals versus 152 scored, and StatsBomb has better probabilities (Brier of 0.076 versus 0.082).

[Interactive page: replay every shot and redraw the luck](https://arthurgoon.github.io/chance-de-gol/) (in Portuguese).

</details>

## Dados

<img src="docs/statsbomb_logo.png" alt="StatsBomb" width="180">

[StatsBomb Open Data](https://github.com/statsbomb/open-data), Copas masculinas de 2018 e 2022, liberados para pesquisa e análise pública com crédito à fonte. As conclusões são deste projeto e não representam a StatsBomb.
