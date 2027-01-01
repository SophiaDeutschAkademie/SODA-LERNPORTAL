"""시험마다 말하기 과제 → nunchikochi/daten/s-<시험>.json. daten.sh로 실행합니다
 y: p 상대와 대화, m 혼자 말하기 / f: 상대 역할이 따를 진행 / q,s: 과제문 / p: 쓸 만한 표현 / z: 말할 시간(초)"""
import json, re, os, glob
from eigen import GA1, GC1
E = json.load(open('sprechen.json', encoding='utf-8')); OUT = os.environ['OUT']; LW = os.environ['LW']
VB = [('질문합니다', '질문해요'), ('이야기합니다', '이야기해요'), ('계획합니다', '계획해요'), ('정리합니다', '정리해요'), ('결정합니다', '결정해요'), ('발표합니다', '발표해요'), ('토론합니다', '토론해요'), ('합의합니다', '합의해요'), ('대답합니다', '대답해요'), ('준비합니다', '준비해요'), ('약속했습니다', '약속했어요'), ('초대했습니다', '초대했어요'), ('조직합니다', '조직해요'), ('말합니다', '말해요'), ('답합니다', '답해요'), ('정합니다', '정해요'), ('묻습니다', '물어요'), ('듣습니다', '들어요'), ('세웁니다', '세워요'), ('없습니다', '없어요'), ('놓쳤습니다', '놓쳤어요'), ('않습니다', '않아요'), ('받았습니다', '받았어요'), ('있습니다', '있어요'), ('반입니다', '반이에요'), ('다닙니다', '다녀요'), ('모읍니다', '모아요'), ('합니다', '해요')]
def ko(s, mono=False):
    S = re.split(r'(?<=\.)\s+', s)
    if mono: S = [x for x in S if not re.search('시험관|파트너', x)] or S[:1]
    t = ' '.join(S).replace('파트너', '상대').replace('(1A)', '').replace('(1B)', '')
    for a, b in VB: t = t.replace(a, b)
    assert '니다' not in t, t
    return re.sub(r'\s+', ' ', t).strip()
def sheet(T):
    o = []
    for b in T.get('sheet') or []:
        s = b.get('s', '')
        if re.search('[가-힣]', s): continue
        if b['t'] in ('redemittel', 'foto') or s.startswith('Ablauf:') or s.startswith('Nach dem Vortrag') or s.startswith('Dafür (+)') or s.startswith('So geht es') or s.startswith('Danach stell') or s.startswith('Sie stellen sich nacheinander') or s.startswith('Die Prüfenden können'): continue
        if b['t'] == 'ul' and b.get('items') and b['items'][0].startswith('Machen Sie sich Notizen, während'): continue
        if s: s = re.sub(r'\s*\((Teilnehmende/-r|Teilnehmer/in) A\)', '', s).replace(' → Fragen danach', '').replace('Teil B: Erzählen Sie', 'Erzählen Sie'); b = {**b, 's': s}
        if b['t'] == 'sched': o.append({'t': 'sched', 's': re.sub(r'\s*·\s*Teilnehmende/-r A', '', b['title']), 'rows': b['rows']})
        elif b['t'] == 'zitat': o.append({'t': 'z', 's': s, 'w': b['wer']})
        elif b['t'] == 'folien': o.append({'t': 'ul', 'items': [x[1] for x in b['items']]})
        else: o.append({k: b[k] for k in ('t', 's', 'items') if k in b})
    return o
ph = lambda T: [[x[0]] for x in (T.get('phrases') or []) if x and x[0]]
def base(e, T, xk, suf=''):
    i = f"{xk}-{e['mdt']}-{T['n']}{suf}"; q = '' if re.search('[가-힣]', T.get('instruction') or '') else (T.get('instruction') or '')
    return {'i': i, 'n': T['no'], 'd': T['name'], 't': re.sub(r'\(.*?\)', '', T['ko']).strip(), 'q': q}
def dialog(e, T, xk):
    f = T['flow']['partner']; o = base(e, T, xk); ch = T.get('choice'); S = sheet(T)
    if ch and ch.get('partnerFor'):
        it = ch['items'][(e['mdt'] - 1) % len(ch['items'])]; pf = ch['partnerFor'][it['id']]; f = f.replace('{C}', it['de']).replace('{OD}', pf['desc'])
        S = [b for b in S if b['t'] != 'cards'] + [{'t': 'cards', 'items': [x.strip() for x in it['de'].split('·')]}]
    if T.get('stance') or T.get('stanceOptions'):
        op = T.get('stanceOptions') or ['pro', 'contra', 'gemischt']; op = [x if isinstance(x, str) else x.get('id') or x.get('de') for x in op]; f = f.replace('{STANCE}', op[(e['mdt'] - 1) % len(op)])
    f = f.replace('{N}', 'Mila'); assert '{' not in f, (o['i'], re.findall(r'\{\w+\}', f))
    f = re.sub(r'\s*\(skip_turn\)', '', f).replace('Auf „Bitte beginnen Sie.“ ', 'Du beginnst: ')
    return {**o, 'y': 'p', 'u': ko(T['summary_ko']), 's': S, 'p': ph(T), 'f': f}
def mono(e, T, xk, it, z, suf, kw={}):
    o = base(e, T, xk, suf); S = [x for x in sheet(T) if not (x['t'] == 'h' and re.match('Die fünf Folien|Teil 1B|Ablauf', x['s']))]
    if it:
        h = [{'t': 'h', 's': it['de']}]
        if it.get('keys'): h.append({'t': 'cards', 'items': [k[0] for k in it['keys']]})
        elif it.get('hint'): h.append({'t': 'ul', 'items': [re.sub(r'^\d\s*', '', x).strip() for x in re.split(r'\s*·\s*', it['hint'])]} if '·' in it['hint'] else {'t': 'p', 's': it['hint']})
        S = h + S
    tk = re.sub(r'^(카드 [AB] · )?(Thema \d · |[ABC]·주제 \d · )?', '', it['ko']) if it else ''
    if QM.get(xk): o['q'] = QM[xk]
    return {**o, 'y': 'm', 'z': z, 'u': kw.get('u') or ko(T['summary_ko'], True), 's': S, 'p': ph(T), **({'k': tk} if tk else {})}
QM = {'gb1': 'Präsentieren Sie Ihren Zuhörern ein aktuelles Thema. Gehen Sie nacheinander auf die fünf Punkte ein.', 'gb2': 'Halten Sie einen kurzen Vortrag mit Einleitung, Hauptteil und Schluss. Sprechen Sie circa 4 Minuten.',
      'tb2': 'Berichten Sie über Ihre Erfahrungen zu diesem Thema. Die Stichpunkte helfen Ihnen. Sie haben dazu circa 1½ Minuten Zeit.', 'tc1': 'Halten Sie ein Kurzreferat von circa 3 Minuten. Denken Sie an eine Einleitung und an einen Schluss. Ihr Vortrag soll gut gegliedert sein.',
      'ga2': 'Sie bekommen eine Karte und erzählen etwas über Ihr Leben. Die vier Stichwörter helfen Ihnen. Sprechen Sie circa 2 Minuten.'}
by = lambda o, l: sorted([e for e in E if e['org'] == o and e['level'] == l], key=lambda e: e['mdt'])
tl = lambda e, n: next(t for t in e['teile'] if t['n'] == n)
F = {'ga1': GA1, 'gc1': GC1}
F['ga2'] = [x for e in by('Goethe', 'A2') for x in (dialog(e, tl(e, 3), 'ga2'), mono(e, tl(e, 2), 'ga2', tl(e, 2)['choice']['items'][0], 120, 'a', {'u': '카드의 질문에 대해 2분쯤 혼자 이야기해요. 낱말 네 개를 모두 넣어요.'}), dialog(e, tl(e, 1), 'ga2'), mono(e, tl(e, 2), 'ga2', tl(e, 2)['choice']['items'][1], 120, 'b', {'u': '카드의 질문에 대해 2분쯤 혼자 이야기해요. 낱말 네 개를 모두 넣어요.'}))]
F['ta2'] = [mono(by('telc', 'A2')[0], tl(by('telc', 'A2')[0], 1), 'ta2', None, 60, '', {'u': '카드의 낱말 일곱 개로 나를 소개해요. 낱말 하나에 한 문장씩 말하면 돼요.'})] + [x for e in by('telc', 'A2') for x in (dialog(e, tl(e, 3), 'ta2'), dialog(e, tl(e, 2), 'ta2'))]
def foto(e, j):
    T = tl(e, 2); it = T['choice']['items'][j]; o = mono(e, T, 'dtz', None, 90, 'ab'[j], {'u': '사진을 보고 무엇이 보이는지, 어떤 상황인지 말해요. 그다음 내 경험을 이야기해요.'})
    return {**o, 'q': 'Sie haben in einer Zeitschrift ein Foto gefunden. Berichten Sie kurz:', 'img': it['img'], 'alt': it['alt'], 'bd': it['desc']}
D = [e for e in E if e['id'].startswith('dtz')]; D.sort(key=lambda e: e['mdt'])
F['dtz'] = [mono(D[0], tl(D[0], 1), 'dtz', None, 90, '', {'u': '종이에 있는 여섯 가지로 나를 소개해요. 항목마다 한두 문장이면 돼요.'})] + [x for e in D for x in (dialog(e, tl(e, 3), 'dtz'), foto(e, 0), foto(e, 1))]
U_B1 = '다섯 단계를 차례로 따라 3분쯤 발표해요. 주제 소개, 내 경험, 우리나라의 상황, 장단점과 내 생각, 마무리 순서예요.'
F['gb1'] = [x for e in by('Goethe', 'B1') for x in (dialog(e, tl(e, 1), 'gb1'), mono(e, tl(e, 2), 'gb1', tl(e, 2)['choice']['items'][(e['mdt'] - 1) % 2], 180, 'a', {'u': U_B1}))] + [mono(e, tl(e, 2), 'gb1', tl(e, 2)['choice']['items'][e['mdt'] % 2], 180, 'b', {'u': U_B1}) for e in by('Goethe', 'B1')]
F['tb1'] = [x for e in by('telc', 'B1') for x in (dialog(e, tl(e, 3), 'tb1'), dialog(e, tl(e, 2), 'tb1'))]
F['gb2'] = [x for e in by('Goethe', 'B2') for x in (dialog(e, tl(e, 2), 'gb2'), mono(e, tl(e, 1), 'gb2', tl(e, 1)['choice']['items'][0], 240, 'a', {'u': '도입, 본문, 마무리 순서로 4분쯤 발표해요. 카드의 세 항목을 모두 다뤄요.'}), mono(e, tl(e, 1), 'gb2', tl(e, 1)['choice']['items'][1], 240, 'b', {'u': '도입, 본문, 마무리 순서로 4분쯤 발표해요. 카드의 세 항목을 모두 다뤄요.'}))]
F['tb2'] = [x for e in by('telc', 'B2') for x in (dialog(e, tl(e, 3), 'tb2'), mono(e, tl(e, 1), 'tb2', tl(e, 1)['choice']['items'][(e['mdt'] * 2 - 2) % 7], 90, 'a', {'u': '내 경험을 1분 30초쯤 이야기해요. 괄호 안의 말은 도움말이에요.'}), dialog(e, tl(e, 2), 'tb2'), mono(e, tl(e, 1), 'tb2', tl(e, 1)['choice']['items'][(e['mdt'] * 2 - 1) % 7], 90, 'b', {'u': '내 경험을 1분 30초쯤 이야기해요. 괄호 안의 말은 도움말이에요.'}))]
F['tc1'] = [x for e in by('telc', 'C1') for x in (dialog(e, tl(e, 2), 'tc1'), mono(e, tl(e, 1), 'tc1', tl(e, 1)['choice']['items'][(e['mdt'] - 1) % 6], 180, 'a', {'u': '주제에 대해 3분쯤 발표해요. 도입, 본론, 결론으로 나눠 말해요.'}))]
# TestDaF: 그림이 없는 과제만
TF = []; WF = []; TN = {'Rat geben': '조언하기', 'Optionen abwägen': '장단점 따지기', 'Text zusammenfassen': '글 요약해 말하기', 'Informationen abgleichen und Stellung nehmen': '정보 비교하고 의견 말하기', 'Thema präsentieren': '주제 발표하기', 'Argumente wiedergeben und Stellung nehmen': '논거 전하고 의견 말하기', 'Maßnahmen kritisieren': '대책 비판하기'}
h2 = lambda s: re.sub(r'<[^>]+>', '', re.sub(r'</p>\s*<p>|<br\s*/?>', '\n', s or '')).strip()
SKIP = set()
for n in range(1, 6):
    d = json.load(open(f'{LW}testdaf/digital-src/data/mt{n}.json', encoding='utf-8'))
    for a in d['sprechen']:
        if a.get('grafik'): SKIP.add(a['typ']); continue
        keys = set(a) - {'folie', 'aushang', 'beitrag', 'beitrag_audio', 'beitrag_dur', 'beitrag_sprecher', 'id', 'typ', 'thema', 'einleitung', 'situation', 'aufgabe', 'phasen', 'frage', 'frage_sprecher', 'frage_audio', 'narr', 'narrDur', 'muster', 'check', 'lesetitel', 'lesetext'}
        if keys: SKIP.add((a['typ'], tuple(sorted(keys)))); continue
        z = next(p[1] for p in a['phasen'] if p[0] == 'sprechen'); s = [{'t': 'p', 's': a['situation']}]
        if a.get('lesetext'): s += [{'t': 'h', 's': a['lesetitel']}, {'t': 'p', 's': a['lesetext']}]
        if a.get('folie'): s += [{'t': 'h', 's': a['folie']['titel']}, {'t': 'ul', 'items': a['folie']['punkte']}]
        if a.get('aushang'): s += [{'t': 'h', 's': a['aushang']['titel']}, {'t': 'p', 's': a['aushang']['text']}]
        if a.get('beitrag'): s += [{'t': 'i', 's': a['beitrag_sprecher'] + ':'}, {'t': 'p', 's': '„' + a['beitrag'] + '“'}]
        s += [{'t': 'p', 's': x} for x in h2(a['aufgabe']).split('\n') if x and 'lang zu sehen' not in x]
        if a.get('frage'): s.append({'t': 'i', 's': f"{a['frage_sprecher']}: „{a['frage']}“"})
        TF.append({'i': f"tdf-{n}-{a['id'][2:]}", 'n': 'Aufgabe ' + a['id'][2:], 'd': a['typ'], 't': TN[a['typ']], 'y': 'm', 'z': z, 'u': {45: '상황을 읽고 45초쯤 말해요.', 60: '상황을 읽고 1분쯤 말해요.', 90: '상황을 읽고 1분 30초쯤 말해요.', 120: '글을 읽고 덮은 다음, 2분쯤 말해요.' if a.get('lesetext') else '상황을 읽고 2분쯤 말해요.', 150: '상황을 읽고 2분 30초쯤 말해요.'}.get(z, f'상황을 읽고 {z}초쯤 말해요.'), 'q': '', 's': s, 'p': [], 'mu': a['muster']})
    for a in d['schreiben']:
        if a['typ'] != 'forum': continue
        L = h2(a['anweisung']).split('\n'); L = [x for x in L if x]
        WF.append({'n': 100 + n, 't': a['feldtitel'], 'x': 'f', 'm': [a['min'], a['min'] + 60], 'r': [], 'a': {'lead': '\n'.join(L), 'punkte': [f'{w}: {t}' for w, t in a['statements']]}, 'c': ['찬성과 반대의 근거를 모두 썼어요.', '토론방의 두 의견을 글에 넣었어요.', '내 생각을 이유와 함께 밝혔어요.', '문단을 나누고 이어 주는 말을 썼어요.', f"{a['min']}단어를 넘겼어요."], 'z': {'de': a['muster'].split('\n'), 'ko': []}, 'f': []})
F['tdf'] = TF
for k, v in F.items():
    ids = [x['i'] for x in v]; assert len(set(ids)) == len(ids), k
    o = {'s': v}
    if k == 'tdf': o['w'] = WF
    json.dump(o, open(OUT + f's-{k}.json', 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
    print(k, len(v), 'p', sum(x['y'] == 'p' for x in v), 'm', sum(x['y'] == 'm' for x in v), os.path.getsize(OUT + f's-{k}.json') // 1024, 'KB', max(len(x.get('f', '')) for x in v), max(len(json.dumps(x['s'], ensure_ascii=False)) for x in v))
print('tdf skip', SKIP); print('tdf w', len(WF))
