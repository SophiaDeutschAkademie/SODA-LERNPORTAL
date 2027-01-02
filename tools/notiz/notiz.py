#!/usr/bin/env python3
"""선생님용 Explikation의 자료를 챕터마다 「수업 노트」 PDF로 만들어 잠급니다. 본문을 문장마다 칸별 직역과 함께 싣고, 그 문장에 나온 문법과 낱말, 표현을 바로 아래에 정리합니다. 선생님용 화면의 「수업 노트 PDF」 버튼이 내려받는 파일입니다.

  python3 tools/notiz/notiz.py make  ../SODA-B1 [03 05 …] --passwords 비밀번호.html   # 'NN notiz.bin'. 번호를 적지 않으면 모든 챕터
  python3 tools/notiz/notiz.py make  ../ZdZ [01 b2-08 …] --passwords 비밀번호.html    # lehrer/<텍스트 이름>.notiz.bin
  python3 tools/notiz/notiz.py check ../SODA-B1 --passwords 비밀번호.html             # 자료가 바뀌어 다시 만들어야 하는 챕터, 노트의 글이 아직 없는 챕터가 있는지
  python3 tools/notiz/notiz.py band  ../SODA-B1 --out 폴더 --passwords 비밀번호.html  # 모든 챕터를 한 권으로(표지 · 차례 · 찾아보기). 저장소에는 넣지 않습니다
  python3 tools/notiz/notiz.py unpack ../SODA-B1 03 b1-03-nz.json --passwords 비밀번호.html # 노트에만 나오는 글(nz)을 글 파일로
  python3 tools/notiz/notiz.py pack   ../SODA-B1 03 b1-03-nz.json --passwords 비밀번호.html # 고친 글 파일을 검사해 다시 잠금. 그다음 make

--out 폴더를 주면 잠그지 않은 PDF도 그 폴더에 둡니다. 잠그지 않은 PDF에는 본문이 들어 있으므로 저장소에 올리지 않습니다.
비밀번호는 tools/kurs-lehrer.py 와 같이 --passwords(관리자 화면에 등록하는 챕터 비밀번호 HTML) 또는 --password 로 줍니다. ZdZ는 --passwords 만 됩니다.
바뀌지 않은 챕터는 건너뜁니다(PDF의 Keywords 에 자료의 지문을 적어 둡니다). 쪽 모양은 notiz.js · notiz.css, 글꼴은 schrift/ 이고, 모양을 바꾸면 아래 STAND 를 올립니다. 글(nz)의 형식은 kurs/README.md 「수업 노트 PDF」에 있습니다.
필요한 것: Chrome, pip install cryptography playwright pypdf
"""
import argparse, collections, glob, hashlib, importlib.util, io, json, os, re, secrets, shutil, sys, tempfile
from cryptography.hazmat.primitives.ciphers.aead import AESGCM

sys.dont_write_bytecode = True
STAND = 7
HIER = os.path.dirname(os.path.abspath(__file__)); KURS = os.path.join(HIER, '..', '..', 'kurs')


def modul(n):
    s = importlib.util.spec_from_file_location(n.replace('-', '_'), os.path.join(HIER, '..', n + '.py')); m = importlib.util.module_from_spec(s); s.loader.exec_module(m)
    return m


K, Z = modul('kurs-lehrer'), modul('zdz-lehrer')
LET, spots, voll = K.LET, K.spots, K.voll
# 과정마다: 이름, 큰 글자, 쪽 위의 이름, 표지의 작은 글, 색, 옅은 색
INFO = {'A2': ('SODA A2', 'A2', 'A2', 'A2 과정 본문 해설', '#3B6785', '#E1EAF0'),
        'B1': ('SODA B1', 'B1', 'B1', 'B1 과정 본문 해설', '#2C6E5D', '#E0EFE9'),
        'B2': ('SODA B2', 'B2', 'B2', 'B2 과정 본문 해설', '#64507C', '#EAE4F0'),
        'C1': ('SODA C1', 'C1', 'C1', 'C1 과정 본문 해설', '#1C6A7A', '#DDEBEE'),
        'ZdZ A2-B1': ('Zwischen den Zeilen A2–B1', 'ZdZ', 'ZdZ A2–B1', 'A2–B1 텍스트 해설', '#3F4F87', '#E5E8F3'),
        'ZdZ B2': ('Zwischen den Zeilen B2', 'ZdZ', 'ZdZ B2', 'B2 텍스트 해설', '#84476A', '#F1E4EB')}


# ---------- 선생님용 자료 → 노트의 내용 ----------
WA = ['동사', '명사', '형용사', '부사', '접속사', '전치사', '대명사']
# 문장 첫머리라서 대문자로 적힌 말 가운데 명사가 아닌 것. 이 챕터 안에 소문자로 나온 적이 없어도 소문자로 적는다
KLEIN = set('''ab aber achten als am an anders angesichts anstatt atmen auch auf aufgrund aus außer bei beim besonders bevor bis bitte da damit dann darüber das dass davon dem den denn der des deshalb
    die doch durch echte egal ein eine einem einen einer einerseits eines entscheidend entweder er erst es etwas falls folgen für gegen gelassen genau gewonnen haben hätte hätten hinter ich ihr ihre ihren im immer
    in indem infolge ist je jede jeder jedes kaum kein keine keinen klingt kurz kurze lange laut man mehr mein meine mir mit nach nachdem neben neue nicht nichts nie noch nur nächste ob obwohl oder ohne praktisch
    produziert rot sein seine seit seitdem sich sie sind so sobald solange sowohl statt traurig trotz um und unter vergeblich viele von vor was weder wegen weil weiter wenn wer werden wie wieder wir wird wo wusste
    während wäre zu zum zur zwar zwischen über'''.split())


def zeichen(t):
    """곧은 따옴표를 화면의 다른 글처럼 둥글게: '…' → ‘…’, waren's → waren’s"""
    return re.sub(r"'([^']+)'", r'‘\1’', re.sub(r"(?<=[A-Za-zÄÖÜäöüß])'(?=[A-Za-zäöüß])", '’', t))


def kern(v): return bool(v[3] or v[4] or v[5])


def doppelt(x, w, v):
    """결합 설명이 같은 자리에서 이미 말하는 뜻뿐인 설명인지"""
    if v[11] or v[6] or v[9] or not re.match(r"^[^.]*[은는] ‘[^’]*’(?:이)?입니다\.$", v[2].replace(' … ', ' ')): return False
    kopf = v[2].split(' ‘')[0]; R = spots(x['d'], w[1])
    for y in x.get('c', []):
        cr = spots(x['d'], y[-1]); t = [q for q in re.findall(r'[A-Za-zÄÖÜäöüß]+', y[1]) if len(q) > 3 and q not in ('sich', 'etwas', 'einen', 'seinen', 'jemanden')]
        if all(any(a < d and c < b for c, d in cr) for a, b in R) and t and all(q in kopf for q in t): return True
    return False


def inhalt(S):
    """S = {'1': 문장, …} → kern(핵심 낱말), vor(전철), komb(전치사 결합), nvv, gram(나머지 설명)"""
    klein = KLEIN | {t for x in S.values() for t in re.findall(r'(?<![\w-])[a-zäöü][a-zäöüß]*', x['d'])}
    def anfang(w, a):
        m = re.match(r'[A-ZÄÖÜ][a-zäöüß]*', w)
        if a == '명사' or not m or ' ' in w and m.group(0).lower() not in klein or m.group(0) in ('Sie', 'Ihr', 'Ihre', 'Ihnen'): return w
        return w[0].lower() + w[1:]
    KE, V, P, N, G = [], collections.OrderedDict(), collections.OrderedDict(), collections.OrderedDict(), []
    for n in sorted(S, key=int):
        x = S[n]; ni = int(n)
        for w in x.get('w', []):
            v = voll(w); eig = kern(v); wort = re.sub(r'#\d+', '', v[1]); zus = ''
            if eig: KE.append({'w': v[8] or anfang(wort, v[10]), 't': wort if v[8] or anfang(wort, v[10]) != wort else '', 'a': v[10], 's': v[2], 'e': v[9], 'y': v[3], 'g': v[4], 'u': v[5], 'x': v[7], 'n': ni})
            for y in v[6]: KE.append({'w': anfang(y[0], y[7]), 't': '', 'a': y[7], 's': y[1], 'e': y[6], 'y': y[2], 'g': y[3], 'u': y[4], 'x': y[5], 'n': ni})
            if v[2] and not eig:
                if v[0] == 'n' and len(v[11]) == 1 and not v[6]: zus = v[2]
                elif gezeigt(x, w): G.append({'n': ni, 'w': wort, 'a': v[0], 's': v[2]})
            for q in v[11]:
                k = (q[5], q[6], q[7])
                if k not in V: V[k] = {'v': q[0], 'gef': q[1], 'sinn': q[2], 'ba': q[3], 'bs': q[4], 'verb': q[5], 'ko': q[6], 'mehr': q[7], 'ins': q[8], 'r': q[9], 'n': [ni], 'z': [zus] if zus else []}; continue
                if ni not in V[k]['n']: V[k]['n'].append(ni)
                if zus and zus not in V[k]['z']: V[k]['z'].append(zus)
        for y in x.get('c', []):
            L = P if y[0] == 'p' else N; k = (y[1], y[7] if y[0] == 'p' else y[2])
            if k not in L: L[k] = {'y': y[:-2], 'n': [ni], 'h': [[ni, y[-2]]] if y[-2] else []}; continue
            if ni not in L[k]['n']: L[k]['n'].append(ni)
            if y[-2] and y[-2] not in [q[1] for q in L[k]['h']]: L[k]['h'].append([ni, y[-2]])
    KE.sort(key=lambda q: WA.index(q['a']) if q['a'] in WA else 9)
    return {'kern': KE, 'vor': sorted(V.values(), key=lambda q: (q['v'], q['n'][0])), 'komb': sorted(P.values(), key=lambda q: (q['y'][3].lower(), q['n'][0])), 'nvv': list(N.values()), 'gram': G}


def schluessel(e, art):
    """표의 열쇠: 낱말 묶음은 낱말들, 나머지는 ‘표현=뜻’들을 정렬해 |로 잇는다"""
    if art == 'k': return '|'.join(sorted([e['w']] + [y[0] for y in e['y']]))
    return '|'.join(sorted(r[0] + '=' + r[1] for r in zeilen(e, art)))


def zeilen(e, art):
    """결합 p · NVV n · 분리동사 v 의 줄 [표현, 뜻, 전치사나 전철, 격이나 느낌, 뜻이나 비분리]. 첫 줄이 본문에 나온 말이다"""
    if art == 'v': return [[e['verb'], e['ko'], e['v'], e['gef'], e['ins']]] + [[z[2], z[3], z[0], z[1], z[4]] for z in e['r']]
    y = e['y']
    if art == 'p': return [[y[1], y[7], y[3], y[4], y[5]]] + [[z[0], z[4], z[1], z[2], z[3]] for z in y[9]]
    return [[y[1], y[2], '', '', '']] + [[z[0], z[1], '', '', ''] for z in y[5]]


REIHE = (('kern', 'K', 'k', 'k'), ('nvv', 'N', 'n', 'x'), ('komb', 'P', 'p', 'x'), ('vor', 'V', 'v', 'v')) # 한 문장 안의 차례: (자료, 표의 종류, 열쇠의 종류, nz의 자리)


def tafeln(I, nz):
    """설명을 처음 나온 문장에 표로 붙인다: {문장: [{a 종류, t 이름, m 뜻, d 다른 점, h 참고, z: [{w, m 뜻, t 이럴 때, n 쓰임, d 예문, k 번역, x, ist 본문의 말, ant 반의어}]}]}. nz에 글이 없으면 설명 상자의 글로 채운다"""
    T = {}
    for q, A, s, a in REIHE:
        for e in I[q]:
            x = nz.get(a, {}).get(schluessel(e, s))
            if A == 'K':
                W = [[e['w'], e['s']]] + [[y[0], y[1]] for y in e['y']]; b = (x or {}).get('b') or (e['g'][0][:2] if e['g'] else None)
                Z = [{'w': w, 'm': r[0], 't': r[1], 'n': r[2], 'd': r[3], 'k': r[4], 'x': []} for w, r in ((w, x['w'][w]) for w, _ in W)] if x else [{'w': w, 'm': ' · '.join(re.findall(r'‘([^’]+)’', s0)), 't': s0, 'n': '', 'd': '', 'k': '', 'x': []} for w, s0 in W]
                if b: Z[0]['ant'] = b
                g = {'t': x['t'], 'd': x['d'], 'h': x['h']} if x else {'t': e['w'], 'd': e['u'], 'h': ''}; n = e['n']
            else:
                L = zeilen(e, s); Z = [{'w': r[0], 'm': r[1], **dict(zip('tndk', x['w'][r[0] + '=' + r[1]] if x else ('', '', '', ''))), 'x': r[2:]} for r in L]
                g = {k: x[k] for k in 'tmdh'} if x else {'t': L[0][0], 'm': L[0][1], 'd': '', 'h': ''}; n = e['n'][0]
            Z[0]['ist'] = True; g = {'a': A, **g, 'z': Z}; L = T.setdefault(n, [])
            if not any(vereint(alt, g) for alt in L): L.append(g)
    return T


def vereint(g, h):
    """한 문장에서 거의 같은 표가 두 번 나오면(Sobald ich angehe, geht er aus) 표 h를 g에 합친다: 본문에 나온 말들을 앞에 둔다"""
    a = {(z['w'], z['m']): z for z in g['z']}; gleich = [z for z in h['z'] if (z['w'], z['m']) in a]
    if g['a'] != h['a'] or len(gleich) < min(3, len(h['z'])): return False
    z = h['z'][0]; k = (z['w'], z['m']); ist = [y for y in g['z'] if y.get('ist')]
    if h['h'] and h['h'] != g['h']: g.setdefault('h2', []).append([z['w'], h['h']])
    if k in a: a[k]['ist'] = True
    neu = [] if k in a and a[k] in ist else [a.get(k, z)]
    g['z'] = ist + neu + [y for y in g['z'] if not y.get('ist')] + [y for y in h['z'][1:] if (y['w'], y['m']) not in a]
    return True


def innen(x, w):
    """설명이 있는 자리가 결합의 자리 안에 다 들어가는지"""
    C = {i for y in x.get('c', []) for r in spots(x['d'], y[-1]) or [] for i in range(*r)}; R = spots(x['d'], w[1]) or []
    return bool(R) and all(i in C or not LET.match(x['d'][i]) for r in R for i in range(*r))


def gezeigt(x, w):
    """문법 · 말뜻 줄로 보일 설명인지: 결합의 표가 이미 말하는 한 문장짜리 뜻풀이는 뺀다"""
    v = voll(w)
    return bool(v[2]) and not kern(v) and not (v[0] == 'n' and len(v[11]) == 1 and not v[6]) and not doppelt(x, w, v) and not (innen(x, w) and re.match(r'^[^.]*[은는] [^.]*‘[^’]*’[^.]*\.$', v[2].replace(' … ', ' ')))


def marken(x):
    """본문에 표시할 자리: [[자리들, k 견주는 낱말 · x 결합과 분리동사 · g 설명이 있는 말, 낱말], …]"""
    M = []
    for w in x.get('w', []):
        v = voll(w); R = [list(r) for r in spots(x['d'], w[1]) or []]
        if not R: continue
        if kern(v): M.append([R, 'k', v[8] or re.sub(r'#\d+', '', v[1])])
        for y in v[6]: M.append([R, 'k', y[0]])
        if v[11]: M.append([R, 'x', ''])
        if gezeigt(x, w): M.append([R, 'g', ''])
    for y in x.get('c', []):
        R = [list(r) for r in spots(x['d'], y[-1]) or []]
        if R: M.append([R, 'x', ''])
    return M


def notiz(D, S, nz):
    """챕터의 자료 + 노트의 글(nz) → 쪽을 만드는 데 쓰는 구조. D = id, no, titel, unter, abs(문단마다 문장 번호), luecken"""
    I = inhalt(S); A, G, X = nz.get('a') or [[i, i, '%d문단' % i, ''] for i in range(1, len(D['abs']) + 1)], {}, {}
    for g in I['gram']: G.setdefault(g['n'], []).append([g['w'], g['s'], g['a']])
    for g in D.pop('luecken', []): X.setdefault(g['n'], []).append(g)
    s = {}
    for n in S:
        x = S[n]; c, l = (nz.get('s', {}).get(n) or '').split(' / '), x['l'].split(' / ')
        if ' '.join(c) != x['d'] or len(c) != len(l): c, l = [x['d']], [x['l'].replace(' / ', ' ')]
        s[n] = {'d': x['d'], 'c': c, 'l': l, 'k': x['k'], 'm': marken(x), **({'g': x['g']} if x.get('g') else {})}
    return {**D, 'ko': nz.get('t', ''), 'stueck': any(a != b for a, b, *_ in A), 'abs': [{'t': t, 's': z, 'n': [n for p in D['abs'][a - 1:b] for n in p], 'p': D['abs'][a - 1:b]} for a, b, t, z in A],
            'saetze': s, 'gram': G, 'luecken': X, 'lz': bool(X), 'tafeln': tafeln(I, nz), 'H': [{'t': g[0], 'f': g[1], 's': g[2], 'z': g[3]} for g in nz.get('g', [])]}


class Kurs:
    """과정 저장소의 챕터 하나"""
    def __init__(self, repo, m, pw):
        self.k = K.Kapitel(repo, m, pw); self.no = m['no']; self.kurs = re.search(r'(A2|B1|B2|C1)', m['aad']).group(1)
        self.path = os.path.join(repo, re.sub(r'text\.bin$', 'notiz.bin', m['text'])); self.aad = (m['aad'] + '-notiz').encode(); self.aes = self.k.k

    def lesen(self): return self.k.read()
    def schreiben(self, J): self.k.write(J)

    def roh(self):
        """(챕터의 틀, 문장마다의 자료, 노트의 글)"""
        J, D = self.lesen(), self.k.data
        if not J: return None
        return {'id': self.kurs.lower() + '-' + self.no, 'no': self.no, 'titel': D['title'], 'unter': D.get('subtitle') or '', 'abs': D['paragraphs']}, J['s'], J.get('nz') or {}


class Zdz:
    """ZdZ 저장소의 텍스트 하나"""
    def __init__(self, repo, no, k):
        self.t = Z.Text(repo, no); self.key = k; self.b2 = no.startswith('b2'); self.kurs = 'ZdZ B2' if self.b2 else 'ZdZ A2-B1'; self.no = no.split('-')[-1]
        self.path = os.path.join(repo, 'lehrer', self.t.name + '.notiz.bin'); self.aad = ('zdz-notiz|' + self.t.name).encode(); self.aes = AESGCM(k)

    def lesen(self): return self.t.read(self.key)
    def schreiben(self, J): self.t.write(self.key, J)

    def roh(self):
        J = self.lesen(); s = self.t.src
        if not J: return None
        S = J['s']; i = s.index('<script>var DATA=') + 17; T1 = json.loads(s[i:s.index('</script>', i)].rstrip().rstrip(';'))['t1']; gap = []
        for n in sorted(S, key=int):
            for g in S[n].get('g', []):
                q = T1[str(g[0])]; gap.append({'g': g[0], 'n': int(n), 'w': q['o'][q['a']], 's': zeichen(q['e']), 'o': [o for i, o in enumerate(q['o']) if i != q['a']]})
        gap.sort(key=lambda q: q['g'])
        unter = zeichen(re.sub(r'\s+', ' ', K.html.unescape(re.sub(r'<[^>]+>', '', re.search(r'<p class="genre">(.*?)</p>', s, re.S).group(1)))).strip())
        return {'id': ('zb2-' if self.b2 else 'za-') + self.no, 'no': self.no.zfill(2), 'titel': self.t.s[0]['d'], 'unter': unter, 'abs': [list(range(p[1], p[2] + 1)) for p in J['p']], 'luecken': gap}, S, J.get('nz') or {}


def daten(q):
    r = q.roh()
    return notiz(*r) if r else None


# ---------- PDF ----------
class Druck:
    """Chrome으로 PDF를 만든다. with Druck() as d: d.pdf(과정, 챕터들, 하나인지, 제목, 지문)"""
    def __enter__(self):
        from playwright.sync_api import sync_playwright
        self.w = tempfile.mkdtemp(prefix='notiz-')
        for f in ('notiz.js', 'notiz.css'): shutil.copy(os.path.join(HIER, f), self.w)
        shutil.copy(os.path.join(KURS, 'logo.png'), self.w); shutil.copytree(os.path.join(HIER, 'schrift'), os.path.join(self.w, 'schrift'))
        F = [('EInter', 'inter', w) for w in (400, 500, 600, 700, 800)] + [('ELora', 'lora', w) for w in (400, 500, 600, 700)] + [('EPre', 'pretendard', w) for w in (400, 500, 600, 700)]
        open(os.path.join(self.w, 'schrift.css'), 'w').write('\n'.join('@font-face{font-family:%s;font-weight:%d;src:url(schrift/%s-%d.woff2)}' % (a, w, b, w) for a, b, w in F))
        c = os.environ.get('CHROME') or shutil.which('google-chrome') or shutil.which('chromium') or None
        self.p = sync_playwright().start(); self.b = self.p.chromium.launch(executable_path=c, args=['--no-sandbox', '--allow-file-access-from-files', '--disable-background-networking', '--disable-component-update', '--disable-sync'])
        return self

    def __exit__(self, *a): self.b.close(); self.p.stop(); shutil.rmtree(self.w)

    def pdf(self, kurs, kap, einzeln, titel, marke):
        from pypdf import PdfReader, PdfWriter
        t, gross, kurz, unter, a, a2 = INFO[kurs]; D = {'titel': t, 'gross': gross, 'kurz': kurz, 'unter': unter, 'zdz': kurs.startswith('ZdZ'), 'kap': kap, 'einzeln': einzeln}
        f = os.path.join(self.w, 'notiz.html')
        open(f, 'w', encoding='utf-8').write('<!doctype html><html lang="ko"><head><meta charset="utf-8"><title>수업 노트</title><link rel="stylesheet" href="schrift.css"><link rel="stylesheet" href="notiz.css"><style>:root{--akz:%s;--akz2:%s}</style></head><body><script>window.DATEN=%s</script><script src="notiz.js"></script></body></html>' % (a, a2, json.dumps(D, ensure_ascii=False).replace('</', '<\\/')))
        g = self.b.new_page(viewport={'width': 794, 'height': 1123}); g.set_default_timeout(0); err = []; g.on('pageerror', lambda e: err.append(str(e))); g.goto('file://' + f); r = g.evaluate('LOS()')
        W = PdfWriter(clone_from=PdfReader(io.BytesIO(g.pdf(prefer_css_page_size=True, print_background=True)))); g.close()
        for q in r['prob'] + err: print('   ! 쪽 모양:', titel, q)
        if len(W.pages) != r['n']: sys.exit('쪽수가 맞지 않습니다: %s %d/%d' % (titel, len(W.pages), r['n']))
        def rein(L, m):
            for o in L: rein(o.get('k', []), W.add_outline_item(o['t'], o['s'] - 1, parent=m, is_open=False))
        rein(r['out'], None)
        W.add_metadata({'/Title': titel, '/Author': 'Sophia Deutsch Akademie', '/Subject': unter, '/Keywords': marke})
        W.page_mode = '/UseOutlines'; W.compress_identical_objects(remove_duplicates=True, remove_unreferenced=True); W.pdf_header = '%PDF-1.7'
        out = io.BytesIO(); W.write(out); self.leer = r['leer']; self.prob = r['prob'] + err
        return out.getvalue(), r['n']


def ohne(D):
    """글꼴에 없는 글자(한글은 KS X 1001의 글자만 들어 있다)"""
    import importlib.util as u; s = u.spec_from_file_location('schrift', os.path.join(HIER, 'schrift.py')); m = u.module_from_spec(s); s.loader.exec_module(m)
    return ''.join(sorted(set(re.sub(r'[\n]', '', ''.join(re.findall(r'[^\x00-\x1f]', json.dumps(D, ensure_ascii=False))))) - set(m.LATEIN + m.KOREAN)))


def name(*t): return re.sub(r'\s+', ' ', re.sub(r'[^\w .\-]|_', ' ', ' '.join(t))).strip()
def marke(D): return 'soda-notiz ' + hashlib.sha256(json.dumps([STAND, D], ensure_ascii=False, sort_keys=True).encode()).hexdigest()[:20]


def alt(q):
    """이미 있는 노트의 지문. 없거나 풀리지 않으면 ''"""
    from pypdf import PdfReader
    try: d = open(q.path, 'rb').read(); return (PdfReader(io.BytesIO(q.aes.decrypt(d[:12], d[12:], q.aad))).metadata or {}).get('/Keywords', '')
    except Exception: return ''


def sichern(q, p):
    iv = secrets.token_bytes(12); open(q.path, 'wb').write(iv + q.aes.encrypt(iv, p, q.aad)); d = open(q.path, 'rb').read()
    assert q.aes.decrypt(d[:12], d[12:], q.aad) == p


def offen(q):
    """노트의 글에서 아직 없거나 자료와 맞지 않는 것. {'k': {열쇠: [낱말, …]}, 'x' · 'v': {열쇠: [표현=뜻, …]}, 's': {문장: 직역 칸}, 'ta': …}"""
    D, S, nz = q.roh(); I = inhalt(S); o = {'k': {}, 'x': {}, 'v': {}, 's': {}}
    for a, A, s, b in REIHE:
        for e in I[a]:
            k = schluessel(e, s)
            if k not in nz.get(b, {}): o[b][k] = [e['w']] + [y[0] for y in e['y']] if A == 'K' else [r[0] + '=' + r[1] for r in zeilen(e, s)]
    for n in S:
        c = (nz.get('s', {}).get(n) or '').split(' / ')
        if ' '.join(c) != S[n]['d'] or len(c) != len(S[n]['l'].split(' / ')): o['s'][n] = S[n]['d'] + '  ||  ' + S[n]['l']
    if not nz.get('t') or not nz.get('a') or [i for a in nz['a'] for i in range(a[0], a[1] + 1)] != list(range(1, len(D['abs']) + 1)): o['ta'] = '한국어 제목 t와 문단 제목 · 요약 a (문단 %d개)' % len(D['abs'])
    return {a: L for a, L in o.items() if L}


def pruefen(nz):
    """노트의 글 형식. 잘못된 것의 목록을 돌려준다"""
    T, err = str, []
    def text(x, wo):
        for t in x.values() if type(x) is dict else x if type(x) is list else []: text(t, wo)
        if type(x) is T and ("'" in x or '"' in x or '„' in x and '“' not in x): err.append('따옴표를 확인하십시오: %s %s' % (wo, x))
    zeile = lambda z, n: type(z) is list and len(z) == n and all(type(t) is T for t in z) and z[n - 4].endswith('때')
    F = {'k': lambda k, x: {'t', 'd', 'h', 'w'} <= set(x) <= {'t', 'd', 'h', 'w', 'b'} and '|'.join(sorted(x['w'])) == k and all(zeile(z, 5) for z in x['w'].values()),
         'x': lambda k, x: set(x) == {'t', 'm', 'd', 'h', 'w'} and '|'.join(sorted(x['w'])) == k and all(zeile(z, 4) for z in x['w'].values()), 's': lambda k, x: type(x) is T and k.isdigit()}
    F['v'] = F['x']
    if set(nz) - set('taskxvg'): err.append('모르는 자리: %s' % (set(nz) - set('taskxvg')))
    for a in 'kxvs':
        for k, x in nz.get(a, {}).items():
            try: ok = F[a](k, x)
            except Exception: ok = False
            if not ok: err.append('형식이 맞지 않습니다: %s %s' % (a, k))
            if a != 's': text(x, a + ' ' + k)
    for i, x in enumerate(nz.get('a', [])):
        if not (len(x) == 4 and type(x[0]) is type(x[1]) is int and type(x[2]) is type(x[3]) is T): err.append('형식이 맞지 않습니다: a %d' % i)
    for i, x in enumerate(nz.get('g', [])):
        if not (len(x) == 4 and all(type(t) is T for t in x[:3]) and all(len(z) == 3 and all(type(t) is T for t in z) for z in x[3])): err.append('형식이 맞지 않습니다: g %d' % i)
    text(nz.get('a', []), 'a'); text(nz.get('g', []), 'g')
    return err


def texte(was, q, f):
    """수업 노트에만 나오는 글(nz)을 JSON 글 파일로 꺼내거나(unpack), 고친 파일을 검사해 다시 잠근다(pack). 설명 상자의 글은 바뀌지 않는다"""
    J = q.lesen()
    if not J: sys.exit('선생님용 자료가 없습니다.')
    if was == 'unpack':
        json.dump({'아직 없음': offen(q), **(J.get('nz') or {})}, open(f, 'w', encoding='utf-8'), ensure_ascii=False, indent=1); print(q.kurs, q.no, f); return
    nz = json.load(open(f, encoding='utf-8')); nz.pop('아직 없음', None); err = pruefen(nz)
    if err: sys.exit('\n'.join(err))
    J['nz'] = nz; q.schreiben(J); o = offen(q)
    print(q.kurs, q.no, '잠갔습니다. 수업 노트 PDF도 다시 만드십시오(make).', '아직 없는 글 %d개' % sum(len(L) for L in o.values()) if o else '')


def lauf(was, Q, out=None):
    """Q = 챕터(Kurs · Zdz) 목록"""
    L = [(q, daten(q)) for q in Q]; n = neu = 0
    for q, D in L:
        if not D: print(q.kurs, q.no, '선생님용 자료가 없습니다.')
    L = [(q, D) for q, D in L if D]
    x = ohne([D for _, D in L])
    if x: print('글꼴에 없는 글자:', x)
    if out: os.makedirs(out, exist_ok=True)
    if was == 'band':
        with Druck() as d:
            for kurs in INFO:
                kap = [D for q, D in L if q.kurs == kurs]
                if not kap: continue
                p, s = d.pdf(kurs, kap, False, '수업 노트 ' + INFO[kurs][0], marke(kap)); f = os.path.join(out, name('수업 노트', kurs if kurs.startswith('ZdZ') else 'SODA ' + kurs) + '.pdf')
                open(f, 'wb').write(p); print(os.path.basename(f), s, '쪽', len(p) // 1024, 'KB', flush=True)
        return
    M = [(q, D, marke(D)) for q, D in L]; M = [(q, D, k) for q, D, k in M if was == 'make' and out or alt(q) != k]
    if was == 'check':
        for q, D, k in M: print(q.kurs, q.no, D['titel'], '노트를 다시 만들어야 합니다.' if os.path.exists(q.path) else '노트가 없습니다.')
        for q, D in L:
            o = offen(q)
            if o: print(q.kurs, q.no, D['titel'], '노트의 글이 아직 없는 것', sum(len(v) if type(v) is dict else 1 for v in o.values()), '개(unpack 으로 꺼내 쓰십시오)')
        print('챕터', len(L), '· 다시 만들 것', len(M)); return
    if M:
        with Druck() as d:
            for q, D, k in M:
                t = '수업 노트 %s %s %s' % (INFO[q.kurs][0], q.no, D['titel']); p, s = d.pdf(q.kurs, [D], True, t, k)
                if alt(q) != k: sichern(q, p); neu += 1
                if out: open(os.path.join(out, name('수업 노트', q.kurs if q.kurs.startswith('ZdZ') else 'SODA ' + q.kurs, q.no, D['titel']) + '.pdf'), 'wb').write(p)
                print(q.kurs, q.no, D['titel'], '·', s, '쪽', len(p) // 1024, 'KB', flush=True)
    print('챕터', len(L), '· 새로 잠근 노트', neu, '· 그대로', len(L) - neu)


def main():
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument('was', choices=['make', 'check', 'band', 'unpack', 'pack']); p.add_argument('repo'); p.add_argument('no', nargs='*'); p.add_argument('--passwords'); p.add_argument('--password'); p.add_argument('--out'); a = p.parse_args()
    if a.was == 'band' and not a.out: sys.exit('band 에는 --out 폴더가 필요합니다.')
    f = a.no.pop() if a.was in ('unpack', 'pack') and len(a.no) == 2 else ''
    if a.was in ('unpack', 'pack') and not f: sys.exit('챕터 번호와 JSON 파일이 필요합니다.')
    if os.path.exists(os.path.join(a.repo, 'lehrer', 'key.json')):
        if not a.passwords: sys.exit('--passwords 가 필요합니다.')
        k = Z.open_key(a.repo, [Z.passwords(a.passwords)]); F = [re.match(r'(b2-\d+|\d+)-', os.path.basename(f)) for f in glob.glob(os.path.join(a.repo, 'texte', '*.html'))]
        Q = [Zdz(a.repo, no, k) for no in a.no or sorted((m.group(1) for m in F if m), key=lambda t: (t.startswith('b2'), t))]
    else:
        Q = []
        for m in K.meta(a.repo):
            if a.no and m['no'] not in a.no: continue
            pw = K.password(a, m)
            if pw: Q.append(Kurs(a.repo, m, pw))
            else: print(m['no'], '비밀번호가 목록에 없습니다.')
    if f:
        for q in Q: texte(a.was, q, f)
    else: lauf(a.was, Q, a.out)


if __name__ == '__main__': main()
