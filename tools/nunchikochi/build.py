"""SODA-Lehrwerk의 자료 → 눈치코치의 자료(nunchikochi/daten/*.json). daten.sh로 실행합니다
 d-<레벨>.json  단어 v, 읽기 r, 듣기 h, 쓰기 w, 대화 s
 g.json         문법 1~46과
 s-<시험>.json   시험마다 말하기 과제
번호는 Lehrwerk의 번호를 그대로 씁니다. 자료가 늘어도 학생이 공부한 기록이 어긋나지 않습니다."""
import json, re, os, sys, glob, collections
from bs4 import BeautifulSoup
import a1 as A1
OUT = os.environ['OUT']; LW = os.environ['LW']
R = json.load(open('roh.json', encoding='utf-8')); E = json.load(open('sprechen.json', encoding='utf-8'))
LV = ['A1', 'A2', 'B1', 'B2', 'C1']; WARN = []
a1 = A1.make(R, LW)
cl = lambda s: re.sub(r'[ \t]+', ' ', str(s or '').replace('\u2060', '').replace('\u00ad', '').replace('\u200b', '')).strip()

# ── 단어: 시험용 단어만, 시험용 순서 그대로 ──
def words(lv):
    deck = 'a12' if lv in ('A1', 'A2') else lv.lower(); W = {w['i']: w for w in R['words'][deck]}; out = []
    for i in R['exam'][deck]:
        w = W.get(i)
        if not w: continue
        if deck == 'a12' and (a1(w) >= 2) != (lv == 'A1'): continue
        m = re.search(r'\s*·\s*\[([^\]]*)\]\s*$', w['ko']); pos = re.split(r'[·+]', m.group(1))[0] if m else ''
        ko = w['ko'][:m.start()] if m else w['ko']
        out.append([i, cl(w['de']), cl(ko), pos, cl(w.get('ex')), cl(w.get('exKo'))])
    return out

# ── 읽기 ──
FIX = {'rf': ['Richtig', 'Falsch'], 'rfn': ['Ja', 'Nein', 'Text sagt dazu nichts']}
def lesen(lv):
    out = []
    for r in R['lese'][lv]:
        P = [[cl(p['de']), cl(p['ko'])] for p in r['paragraphs']]; Q = []
        for q in r['questions']:
            o = q.get('options') or FIX.get(q['type'])
            if not o or not (0 <= q['answer'] < len(o)): WARN.append(('lese', r['id'], q['q'][:40])); continue
            ev = cl(q.get('evidence')); pi = next((i for i, p in enumerate(P) if ev and ev in p[0]), -1)
            if pi < 0 and ev:
                t = set(re.findall(r'\w{4,}', ev.lower())); sc = [len(t & set(re.findall(r'\w{4,}', p[0].lower()))) for p in P]; pi = sc.index(max(sc)) if max(sc) else -1
            Q.append([cl(q['q']), [cl(x) for x in o], q['answer'], cl(q['explain']), pi])
        out.append({'n': r['no'], 't': cl(r['title']), 'k': cl(r['titleKo']), 'y': cl(r['typeKo']), 'p': P, 'q': Q})
    return out

# ── 듣기 ──
def num(i):
    m = re.match(r'[abc][12]-(\d+)-(a1|a2|a|b|c)?', i); return int(m.group(1)) * 10 + {'a1': 0, 'a': 0, 'a2': 1, 'b': 2, 'c': 3, None: 0}[m.group(2)]
def hoeren(lv):
    out = []
    for it in R['hoer']:
        if not it['id'].startswith(lv.lower()): continue
        f = R['media'][it['audio']]; L = [[cl(l.get('sp')), cl(l['text']), cl(l['ko'])] for l in it['lines']]; Q = []
        for q in it['questions']:
            if q.get('isExample'): continue
            T = [it['lines'][e['line']]['t'] for e in q.get('evidence', []) if isinstance(e.get('line'), int) and 0 <= e['line'] < len(it['lines']) and it['lines'][e['line']].get('t')]
            o = [cl(x['t']) for x in q['options']]
            Q.append([cl(q['de']), o, q['answer'], cl(q['explain']), [round(min(t[0] for t in T), 2), round(max(t[1] for t in T), 2)] if T else 0])
        out.append({'n': num(it['id']), 't': cl(it['topic']), 'k': cl(it['topicKo']), 'f': f.replace('audio/', ''), 's': round(it['dur']), 'q': Q, 'l': L})
    ns_ = [x['n'] for x in out]; assert len(set(ns_)) == len(ns_), ns_
    return sorted(out, key=lambda x: x['n'])

# ── 쓰기: x 는 어느 시험의 과제와 같은 모양인지 (g 괴테, t telc, d DTZ, f TestDaF) ──
def schreiben(lv):
    out = []
    for s in R['schreib']:
        if s['level'] != lv: continue
        e = s['exam']; same = '같은 유형' in e or '유형' in e
        x = ''.join(k for k, w in (('g', 'Goethe'), ('t', 'telc'), ('d', 'DTZ'), ('f', 'TestDaF')) if w in e) if same and '비슷한 분량' not in e and '같은 분량' not in e else ''
        a = s['aufgabe']; A = {k: a.get(k) for k in ('lead', 'brief', 'punkte', 'close')}; A = {k: v for k, v in A.items() if v}
        if a.get('chart'): A['chart'] = a['chart']
        A['ko'] = {k: v for k, v in a['ko'].items() if v}
        out.append({'n': s['no'], 't': s['titleKo'], 'x': x, 'm': s['words'], 'r': [{'g': g['g'], 'items': g['items']} for g in s['redemittel']], 'a': A, 'c': s['check'], 'z': {'de': s['muster']['de'], 'ko': s['muster']['ko']}, 'f': [{k: f[k] for k in ('f', 'r', 'e')} for f in s['fehler']]})
    return out

# ── 대화 ──
def dialoge(lv): return [{'n': d['no'], 't': cl(d['title']), 'k': cl(d['titleKo']), 'i': cl(d['intro']), 'ro': d['roles'], 'u': [[t['r'], cl(t['de']), cl(t['ko'])] for t in d['turns']]} for d in R['dialog'][lv]]

# ── 문법 ──
def txt(el, br='\n'):
    el = BeautifulSoup(str(el), 'lxml')
    for g in el.select('.gt-tip'): g.decompose()
    for g in el.select('.qblank'): g.replace_with('____')
    for g in el.select('wbr'): g.decompose()
    for g in el.select('br'): g.replace_with(br)
    return cl(re.sub(r' *\n *', '\n', el.get_text()))
def quiz(qi):
    qq = qi.select_one('.qq'); h = qq.select_one('.qh'); ko = qq.select_one('.qko'); hint = txt(h, ' ') if h else (txt(ko, ' ') if ko else '')
    for x in (h, ko, qq.select_one('.qn')):
        if x: x.extract()
    bt = qi.select('.qg .qo'); o = [re.sub(r'^[a-e]\)\s*', '', txt(b, ' ')) for b in bt]; c = [i for i, b in enumerate(bt) if b.get('data-c') == '1']
    if len(c) != 1 or len(o) < 2 or len(set(o)) != len(o): return None
    return [txt(qq, ' '), hint, o, c[0], txt(qi.select_one('.qe'), ' ') if qi.select_one('.qe') else '']
def grammatik():
    G = {}
    for i in range(1, 47):
        d = BeautifulSoup(json.load(open(f'{LW}grammatik/lessons/L{i:02d}.json', encoding='utf-8')), 'lxml')
        t = txt(d.select_one('.lk-hd h1'), ' '); de = txt(d.select_one('.lk-de'), ' ')
        intro = d.select_one('.lk-intro'); [x.extract() for x in intro.select('.x-goals')]; intro = txt(intro)
        e = [txt(x, ' ') for x in d.select('.sum-li')]; S = []; Q = []; cur = -1
        for el in d.select('section, .quiz-block'):
            if el.name == 'section':
                h2 = el.select_one('.sh h2'); ez = el.select_one('.callout-easy')
                if h2 and ez:
                    b = ez.select_one('.co-badge'); b and b.extract(); S.append([txt(h2, ' '), txt(ez, ' ')]); cur = len(S) - 1
                elif h2: cur = -1
                for qb in el.select('.quiz-block'):
                    for qi in qb.select('.qi'):
                        q = quiz(qi)
                        if q: Q.append(q + [cur])
        u = BeautifulSoup(json.load(open(f'{LW}grammatik/uebungen/U{i:02d}.json', encoding='utf-8')), 'lxml'); n1 = len(Q)
        for qi in u.select('.qi'):
            if qi.select('.qg .qo'):
                q = quiz(qi)
                if q and q[0] not in {x[0] for x in Q}: Q.append(q + [-1])
        G[i] = {'t': t, 'd': de, 'i': intro, 'e': e, 's': S, 'q': Q}
        if n1 < 8 or len(e) < 3: WARN.append(('gram', i, n1, len(Q), len(e), len(S)))
    return G
if __name__ == '__main__':
    tot = {}
    for lv in LV:
        D = {'v': words(lv), 'r': lesen(lv), 'h': hoeren(lv), 'w': schreiben(lv), 's': dialoge(lv)}
        p = OUT + f'd-{lv.lower()}.json'; json.dump(D, open(p, 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':')); tot[lv] = {k: len(v) for k, v in D.items()} | {'KB': os.path.getsize(p) // 1024}
    G = grammatik(); p = OUT + 'g.json'; json.dump(G, open(p, 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
    print(tot); print('g', len(G), 'q', sum(len(g['q']) for g in G.values()), min(len(g['q']) for g in G.values()), 'KB', os.path.getsize(p) // 1024)
    print('WARN', len(WARN), WARN[:30])
