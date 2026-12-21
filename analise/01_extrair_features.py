#!/usr/bin/env python3
"""Extrai uma tabela rica de chutes das Copas 2018 e 2022 (StatsBomb Open Data).

ATENÇÃO: nomes históricos *_m usam uma convenção de escala, não metros físicos.
A análise revisada (script 10) desfaz o fator 0,9144 e usa unidades SB.

Uma linha por chute. Além da geometria, o script usa o freeze frame (posições de jogadores anotados no instante do chute; cobertura parcial), o passe que gerou o chute, a sequência
da posse, o placar no momento e o pé dominante do finalizador (inferido pelos
passes dele no torneio, nunca pelos chutes).

Fica de fora tudo que só se conhece depois do chute: desfecho, end_location,
deflected, saved_to_post, saved_off_target e o próprio xG StatsBomb (guardado
apenas como comparador).

Entrada: dados/brutos/*.json.gz. Se o cache não existir, os JSONs são baixados
da revisão fixada do repositório oficial e conferidos pelo SHA256 do manifesto.
Saídas: dados/chutes_features.csv e dados/sequencias.json.gz (posse até o chute,
usada pelo replay da dinâmica).
"""
from pathlib import Path
import gzip, json, math, collections, hashlib
import numpy as np, pandas as pd

ROOT = Path(__file__).resolve().parent
RAW = ROOT / 'dados' / 'brutos'
YD = 0.9144  # convenção numérica LEGADA; NÃO certifica metros. O script 10 desfaz este fator.
POST_L, POST_R, GOAL_X = (120.0, 36.0), (120.0, 44.0), 120.0


MANIFESTO = {Path(m['local']).name: m for m in json.loads((ROOT / 'dados' / 'manifesto.json').read_text())}


def load(name):
    """Lê do cache; se faltar, baixa da revisão fixada e confere o SHA256."""
    f = RAW / name; m = MANIFESTO[name]
    if f.exists():
        b = gzip.decompress(f.read_bytes())
    else:
        import urllib.request
        b = urllib.request.urlopen(m['url'], timeout=60).read()
        RAW.mkdir(parents=True, exist_ok=True); f.write_bytes(gzip.compress(b))
    assert hashlib.sha256(b).hexdigest() == m['sha256_uncompressed'], f'hash diferente: {name}'
    return json.loads(b)


def angle_between_posts(x, y):
    a = np.array([GOAL_X - x, POST_L[1] - y]); b = np.array([GOAL_X - x, POST_R[1] - y])
    return float(math.atan2(abs(a[0] * b[1] - a[1] * b[0]), a @ b))


def in_triangle(p, a, b, c):
    """Ponto p dentro do triângulo abc (chutador e as duas traves)."""
    def s(p1, p2, p3):
        return (p1[0] - p3[0]) * (p2[1] - p3[1]) - (p2[0] - p3[0]) * (p1[1] - p3[1])
    d1, d2, d3 = s(p, a, b), s(p, b, c), s(p, c, a)
    neg = (d1 < 0) or (d2 < 0) or (d3 < 0); pos = (d1 > 0) or (d2 > 0) or (d3 > 0)
    return not (neg and pos)


def dist_point_line(p, a, b):
    a, b, p = map(np.asarray, (a, b, p))
    ab = b - a
    t = np.clip(((p - a) @ ab) / (ab @ ab), 0, 1)
    return float(np.linalg.norm(p - (a + t * ab)))


def ts(e):
    h, m, s = e['timestamp'].split(':')
    return int(h) * 3600 + int(m) * 60 + float(s)


def freeze_features(loc, ff):
    out = dict(ff_disponivel=int(bool(ff)))
    if not ff:
        return out
    shooter = tuple(loc)
    opp = [f for f in ff if not f['teammate']]
    gk = [f for f in opp if f.get('position', {}).get('name') == 'Goalkeeper']
    defs = [f for f in opp if f.get('position', {}).get('name') != 'Goalkeeper']
    mates = [f for f in ff if f['teammate']]
    d = lambda f: math.dist(shooter, f['location']) * YD
    out['def_no_cone'] = sum(in_triangle(f['location'], shooter, POST_L, POST_R) for f in defs)
    out['comp_no_cone'] = sum(in_triangle(f['location'], shooter, POST_L, POST_R) for f in mates)
    out['def_ate_2m'] = sum(d(f) <= 2 for f in defs)
    out['def_ate_5m'] = sum(d(f) <= 5 for f in defs)
    out['def_dist_min'] = min([d(f) for f in defs], default=30.0)
    # defensores mais próximos do gol que o chutador (linha de bola)
    out['def_a_frente'] = sum(math.dist(f['location'], (120, 40)) < math.dist(shooter, (120, 40)) for f in defs)
    # bloqueio da linha de chute ao centro do gol (até 1 jarda da linha)
    out['def_na_linha'] = sum(dist_point_line(f['location'], shooter, (120, 40)) <= 1.0 for f in defs)
    if gk:
        g = gk[0]['location']
        out['gk_presente'] = 1
        out['gk_dist_gol'] = math.dist(g, (120, 40)) * YD
        out['gk_dist_chutador'] = math.dist(g, shooter) * YD
        out['gk_fora_linha_chute'] = dist_point_line(g, shooter, (120, 40)) * YD
        out['gk_no_cone'] = int(in_triangle(g, shooter, POST_L, POST_R))
        out['gk_x'], out['gk_y'] = g
    else:
        out['gk_presente'] = 0
    return out


def strong_foot_table(all_events):
    """Pé dominante: maioria dos passes com pé (>= 15 passes)."""
    cnt = collections.defaultdict(collections.Counter)
    for ev in all_events:
        for e in ev:
            if e['type']['name'] == 'Pass':
                bp = e['pass'].get('body_part', {}).get('name')
                if bp in ('Left Foot', 'Right Foot'):
                    cnt[e['player']['id']][bp] += 1
    out = {}
    for pid, c in cnt.items():
        n = c['Left Foot'] + c['Right Foot']
        if n >= 15:
            out[pid] = 'Left Foot' if c['Left Foot'] > c['Right Foot'] else 'Right Foot'
    return out


def assist_kind(p):
    if p is None:
        return 'sem_passe'
    pa = p['pass']
    t = pa.get('type', {}).get('name')
    if t in ('Corner', 'Free Kick', 'Throw-in'):
        return 'bola_parada'
    if pa.get('cut_back'):
        return 'cruzamento_rasteiro'  # passe para trás vindo da linha de fundo
    if pa.get('through_ball') or pa.get('technique', {}).get('name') == 'Through Ball':
        return 'enfiada'
    if pa.get('cross'):
        return 'cruzamento'
    h = pa.get('height', {}).get('name')
    return {'Ground Pass': 'passe_rasteiro', 'Low Pass': 'passe_baixo', 'High Pass': 'passe_alto'}.get(h, 'passe_rasteiro')


def simplify_event(e):
    t = e['type']['name']
    r = dict(id=e['id'], t=t, team=e['team']['name'], player=e.get('player', {}).get('name'),
             loc=e.get('location'), ts=round(ts(e), 2), minute=e['minute'], second=e['second'])
    sub = {'Pass': 'pass', 'Carry': 'carry', 'Shot': 'shot'}.get(t)
    if sub and sub in e:
        r['end'] = e[sub].get('end_location')
    if t == 'Pass':
        r['recipient'] = e['pass'].get('recipient', {}).get('name')
        r['height'] = e['pass'].get('height', {}).get('name')
        r['incomplete'] = 'outcome' in e['pass']
    return r


def main():
    comps = {2018: 'matches_43_3.json.gz', 2022: 'matches_43_106.json.gz'}
    matches = {y: load(f) for y, f in comps.items()}
    evs = {}
    for y, ms in matches.items():
        for m in ms:
            evs[(y, m['match_id'])] = load(f"events_{m['match_id']}.json.gz")
    foot = strong_foot_table(evs.values())
    meta = {m['match_id']: m for ms in matches.values() for m in ms}

    rows, seqs = [], {}
    for (year, mid), ev in evs.items():
        by_id = {e['id']: e for e in ev}
        m = meta[mid]
        home, away = m['home_team']['home_team_name'], m['away_team']['away_team_name']
        score = {home: 0, away: 0}
        by_poss = collections.defaultdict(list)
        for e in ev:
            by_poss[e['possession']].append(e)
        for e in ev:
            t = e['type']['name']
            if t == 'Own Goal For' and e['period'] <= 4:
                score[e['team']['name']] += 1
            if t != 'Shot':
                continue
            s, team = e['shot'], e['team']['name']
            opp_team = away if team == home else home
            x, y = e['location'][:2]
            body = s['body_part']['name']
            if body in ('Left Foot', 'Right Foot'):
                sf = foot.get(e['player']['id'])
                body_g = 'pe_desconhecido' if sf is None else ('pe_bom' if sf == body else 'pe_ruim')
            else:
                body_g = 'cabeca' if body == 'Head' else 'outro'
            tech = s['technique']['name']
            tech_g = {'Normal': 'normal', 'Half Volley': 'voleio', 'Volley': 'voleio', 'Diving Header': 'normal',
                      'Lob': 'cavadinha', 'Overhead Kick': 'acrobatico', 'Backheel': 'acrobatico'}[tech]
            pp = e['play_pattern']['name']
            pp_g = {'Regular Play': 'jogo_corrido', 'From Counter': 'contra_ataque', 'From Corner': 'escanteio',
                    'From Free Kick': 'falta', 'From Throw In': 'lateral'}.get(pp, 'outros')
            kp = by_id.get(s.get('key_pass_id'))
            poss = [p for p in by_poss[e['possession']] if p['index'] <= e['index']]
            team_poss = [p for p in poss if p['team']['name'] == team]
            prev = [p for p in team_poss if p['index'] < e['index'] and p['type']['name'] in ('Pass', 'Carry', 'Dribble', 'Ball Receipt*')]
            carry = [p for p in prev[-3:] if p['type']['name'] == 'Carry' and p['player']['id'] == e['player']['id']]
            carry_len = math.dist(carry[-1]['location'], carry[-1]['carry']['end_location']) * YD if carry else 0.0
            dur = ts(e) - ts(poss[0]) if poss and poss[0]['period'] == e['period'] else np.nan
            start_x = team_poss[0]['location'][0] if team_poss and team_poss[0].get('location') else np.nan
            row = dict(
                year=year, match_id=mid, event_id=e['id'], period=e['period'], minute=e['minute'], second=e['second'],
                team=team, opponent=opp_team, player=e['player']['name'], player_id=e['player']['id'],
                position=e['position']['name'], x=x, y=y,
                distancia_m=math.dist((x, y), (120, 40)) * YD,
                angulo_graus=math.degrees(angle_between_posts(x, y)),
                desvio_central_m=abs(y - 40) * YD,
                parte_corpo=body, corpo=body_g, tecnica=tech, tecnica_g=tech_g,
                tipo_chute=s['type']['name'], padrao_jogada=pp, padrao_g=pp_g,
                sob_pressao=int(e.get('under_pressure', False)), primeira=int(s.get('first_time', False)),
                um_contra_um=int(s.get('one_on_one', False)), disputa_aerea=int(s.get('aerial_won', False)),
                apos_drible=int(s.get('follows_dribble', False)), gol_aberto=int(s.get('open_goal', False)),
                desvio_de_chute=int(s.get('redirect', False)),
                assistencia=assist_kind(kp),
                passe_comp_m=(kp['pass']['length'] * YD if kp else 0.0),
                passe_alto=int(bool(kp) and kp['pass'].get('height', {}).get('name') == 'High Pass'),
                conducao_m=carry_len,
                n_passes_posse=sum(p['type']['name'] == 'Pass' for p in team_poss),
                duracao_posse_s=dur, inicio_posse_x=start_x,
                placar_saldo=score[team] - score[opp_team], prorrogacao=int(e['period'] >= 3),
                goal=int(s['outcome']['name'] == 'Goal'), outcome=s['outcome']['name'],
                statsbomb_xg=s.get('statsbomb_xg'),
            )
            row.update(freeze_features(e['location'], s.get('freeze_frame')))
            rows.append(row)
            # sequência para o replay: posse até o chute (últimos 25 eventos com localização)
            chain = [simplify_event(p) for p in poss if p.get('location') and p['type']['name'] in
                     ('Pass', 'Carry', 'Dribble', 'Shot', 'Ball Recovery', 'Interception', 'Clearance', 'Duel', 'Goal Keeper', 'Miscontrol', 'Block')]
            seqs[e['id']] = dict(chain=chain[-25:], freeze_frame=s.get('freeze_frame', []),
                                 end_location=s.get('end_location'), outcome=s['outcome']['name'],
                                 home=home, away=away, score_before=dict(score),
                                 stage=m.get('competition_stage', {}).get('name'), date=m['match_date'])
            if s['outcome']['name'] == 'Goal' and e['period'] <= 4:
                score[team] += 1
    df = pd.DataFrame(rows).sort_values(['year', 'match_id', 'period', 'minute', 'second']).reset_index(drop=True)
    df.to_csv(ROOT / 'dados' / 'chutes_features.csv', index=False)
    (ROOT / 'dados' / 'sequencias.json.gz').write_bytes(gzip.compress(json.dumps(seqs).encode()))
    print(df.shape, df.groupby('year').goal.agg(['size', 'sum']))
    print(df.corpo.value_counts(), df.assistencia.value_counts(), sep='\n')
    print(df.isna().sum()[lambda s: s > 0])


if __name__ == '__main__':
    main()
