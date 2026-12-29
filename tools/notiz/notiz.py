#!/usr/bin/env python3
"""선생님용 Explikation의 설명(팝업)을 챕터마다 「수업 노트」 PDF로 만들어 잠급니다. 선생님용 화면의 「수업 노트 PDF」 버튼이 내려받는 파일입니다.

  python3 tools/notiz/notiz.py make  ../SODA-B1 [03 05 …] --passwords 비밀번호.html   # 'NN notiz.bin'. 번호를 적지 않으면 모든 챕터
  python3 tools/notiz/notiz.py make  ../ZdZ [01 b2-08 …] --passwords 비밀번호.html    # lehrer/<텍스트 이름>.notiz.bin
  python3 tools/notiz/notiz.py check ../SODA-B1 --passwords 비밀번호.html             # 설명이 바뀌어 다시 만들어야 하는 챕터가 있는지
  python3 tools/notiz/notiz.py band  ../SODA-B1 --out 폴더 --passwords 비밀번호.html  # 모든 챕터를 한 권으로(표지 · 차례 · 찾아보기). 저장소에는 넣지 않습니다

--out 폴더를 주면 잠그지 않은 PDF도 그 폴더에 둡니다. 잠그지 않은 PDF에는 본문이 들어 있으므로 저장소에 올리지 않습니다.
비밀번호는 tools/kurs-lehrer.py 와 같이 --passwords(관리자 화면에 등록하는 챕터 비밀번호 HTML) 또는 --password 로 줍니다. ZdZ는 --passwords 만 됩니다.
바뀌지 않은 챕터는 건너뜁니다(PDF의 Keywords 에 자료의 지문을 적어 둡니다). 쪽 모양은 notiz.js · notiz.css 이고, 모양을 바꾸면 아래 STAND 를 올립니다.
필요한 것: Chrome, 시스템 글꼴 Noto Sans CJK, pip install cryptography fonttools playwright pypdf (brotli 모듈이 없으면 node 로 대신합니다)
"""
import argparse, collections, glob, hashlib, importlib.util, io, json, os, re, secrets, shutil, subprocess, sys, tempfile, types
from cryptography.hazmat.primitives.ciphers.aead import AESGCM

sys.dont_write_bytecode = True
STAND = 2
HIER = os.path.dirname(os.path.abspath(__file__)); KURS = os.path.join(HIER, '..', '..', 'kurs')


def modul(n):
    s = importlib.util.spec_from_file_location(n.replace('-', '_'), os.path.join(HIER, '..', n + '.py')); m = importlib.util.module_from_spec(s); s.loader.exec_module(m)
    return m


K, Z = modul('kurs-lehrer'), modul('zdz-lehrer')
LET, spots, voll = K.LET, K.spots, K.voll
# 과정마다: 이름, 큰 글자, 쪽 위의 이름, 표지의 작은 글, 색, 옅은 색
INFO = {'A2': ('SODA A2', 'A2', 'A2', 'A2 과정 본문 해설', '#3B6785', '#E1EAF0'),
        'B1': ('SODA B1', 'B1', 'B1', 'B1 과정 본문 해설', '#386A5B', '#E0ECE7'),
        'B2': ('SODA B2', 'B2', 'B2', 'B2 과정 본문 해설', '#64507C', '#EAE4F0'),
        'C1': ('SODA C1', 'C1', 'C1', 'C1 과정 본문 해설', '#1F5661', '#DEEAEC'),
        'ZdZ A2-B1': ('Zwischen den Zeilen A2–B1', 'A2–B1', 'ZdZ A2–B1', 'A2–B1 텍스트 해설', '#3F4F87', '#E5E8F3'),
        'ZdZ B2': ('Zwischen den Zeilen B2', 'B2', 'ZdZ B2', 'B2 텍스트 해설', '#2D3560', '#E2E4EE')}


# ---------- 선생님용 자료 → 노트의 내용 ----------
ZUS = {'am': 'an', 'im': 'in', 'beim': 'bei', 'vom': 'von', 'zur': 'zu'}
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


def praep(t, p):
    """본문의 낱말이 전치사 p 인지: für, fürs, dafür, wofür, füreinander"""
    return ZUS.get(t.lower()) == p or bool(re.match(r'^((da|wo|hier)r?)?' + p + r'([msn]|r?einander)?$', t.lower()))


def farbe(d, y, r):
    """결합에서 글자 색을 달리할 자리: NVV는 자리 모두, 나머지는 전치사만"""
    if y[0] == 'n': return [r]
    t = d[r[0]:r[1]]
    return [(r[0] + m.start(), r[0] + m.end()) for m in re.finditer(r'[A-Za-zÀ-ÖØ-öø-ÿ]+', t) if praep(m.group(0), y[3]) and not (m.group(0).lower() == 'zu' and m.end() < len(t))]


def kern(v): return bool(v[3] or v[4] or v[5])


def markiert(x):
    """문장 → [[글, 밑줄 · 배경, 글자 색, 빈칸 번호], …]. 선생님용 화면과 같은 색을 쓴다"""
    d = x['d']; n = len(d); bg = [''] * n; col = [''] * n; gap = [0] * n
    for w in x.get('w', []):
        v = voll(w)
        for a, b in spots(d, w[1]) or []:
            for i in range(a, b): bg[i] = 'k' if kern(v) or v[6] else v[0]
    for y in x.get('c', []):
        for r in spots(d, y[-1]) or []:
            for i in range(*r): bg[i] = bg[i] or 'c'
            for a, b in farbe(d, y, r):
                for i in range(a, b): col[i] = 'b'
            a = r[0]
            while a < r[1] and bg[a] == 'c' and not LET.match(d[a]): bg[a] = ''; a += 1
    for w in x.get('w', []):
        for v in voll(w)[11]:
            if not v[8]:
                for i in range(*v[10]): col[i] = 'v'
    for g in x.get('g', []):
        for i in range(g[1], g[2]): gap[i] = g[0]
    out = []
    for i in range(n):
        c = (bg[i], col[i], gap[i])
        if out and out[-1][1] == c: out[-1][0] += d[i]
        else: out.append([d[i], c])
    return [[t, *c] for t, c in out]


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
                elif not doppelt(x, w, v): G.append({'n': ni, 'w': wort, 'b': v[8], 'a': v[0], 's': v[2], 'e': v[9]})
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


class Kurs:
    """과정 저장소의 챕터 하나"""
    def __init__(self, repo, m, pw):
        self.k = K.Kapitel(repo, m, pw); self.no = m['no']; self.kurs = re.search(r'(A2|B1|B2|C1)', m['aad']).group(1)
        self.path = os.path.join(repo, re.sub(r'text\.bin$', 'notiz.bin', m['text'])); self.aad = (m['aad'] + '-notiz').encode(); self.aes = self.k.k

    def daten(self):
        J, D = self.k.read(), self.k.data
        if not J: return None
        S = J['s']
        return {'id': self.kurs.lower() + '-' + self.no, 'no': self.no, 'titel': D['title'], 'unter': D.get('subtitle') or '', 'abs': D['paragraphs'], 'saetze': {n: markiert(S[n]) for n in S}, **inhalt(S)}


class Zdz:
    """ZdZ 저장소의 텍스트 하나"""
    def __init__(self, repo, no, k):
        self.t = Z.Text(repo, no); self.key = k; self.b2 = no.startswith('b2'); self.kurs = 'ZdZ B2' if self.b2 else 'ZdZ A2-B1'; self.no = no.split('-')[-1]
        self.path = os.path.join(repo, 'lehrer', self.t.name + '.notiz.bin'); self.aad = ('zdz-notiz|' + self.t.name).encode(); self.aes = AESGCM(k)

    def daten(self):
        J = self.t.read(self.key); s = self.t.src
        if not J: return None
        S = J['s']; i = s.index('<script>var DATA=') + 17; T1 = json.loads(s[i:s.index('</script>', i)].rstrip().rstrip(';'))['t1']; gap = []
        for n in sorted(S, key=int):
            for g in S[n].get('g', []):
                q = T1[str(g[0])]; gap.append({'g': g[0], 'n': int(n), 'w': q['o'][q['a']], 'b': 'abcdefgh'[q['a']], 's': zeichen(q['e']), 'o': [['abcdefgh'[i], o] for i, o in enumerate(q['o']) if i != q['a']]})
        gap.sort(key=lambda q: q['g'])
        unter = re.sub(r'\s+', ' ', K.html.unescape(re.sub(r'<[^>]+>', '', re.search(r'<p class="genre">(.*?)</p>', s, re.S).group(1)))).strip(); unter = zeichen(unter)
        return {'id': ('zb2-' if self.b2 else 'za-') + self.no, 'no': self.no.zfill(2), 'titel': self.t.s[0]['d'], 'unter': unter, 'abs': [list(range(p[1], p[2] + 1)) for p in J['p']], 'saetze': {n: markiert(S[n]) for n in S}, 'luecken': gap, **inhalt(S)}


# ---------- 글꼴: 나오는 글자만 담은 TrueType. 가변 글꼴이나 CFF를 그대로 쓰면 Chrome이 PDF에 Type 3로 넣는다 ----------
def _brotli():
    try: import brotli  # noqa
    except ImportError:
        m = types.ModuleType('brotli'); m.error = type('error', (Exception,), {}); m.MODE_FONT = 2
        js = 'const z=require("zlib"),c=[];process.stdin.on("data",d=>c.push(d));process.stdin.on("end",()=>process.stdout.write(z.brotliDecompressSync(Buffer.concat(c))))'
        m.decompress = lambda d: subprocess.run(['node', '-e', js], input=bytes(d), capture_output=True, check=True).stdout
        sys.modules['brotli'] = m


def schriften(ziel, text):
    _brotli()
    from fontTools import subset
    from fontTools.pens.cu2quPen import Cu2QuPen
    from fontTools.pens.ttGlyphPen import TTGlyphPen
    from fontTools.ttLib import TTCollection, TTFont, newTable
    from fontTools.varLib import instancer
    z = {c for c in set(text) | {chr(i) for i in range(32, 127)} if ord(c) >= 32}; os.makedirs(ziel, exist_ok=True); da = set()
    for gew, name in ((400, 'Regular'), (500, 'Medium'), (700, 'Bold')):
        q = glob.glob('/usr/share/fonts/**/NotoSansCJK-%s.ttc' % name, recursive=True)
        if not q: sys.exit('시스템 글꼴 NotoSansCJK-%s.ttc 가 없습니다(apt install fonts-noto-cjk fonts-noto-cjk-extra).' % name)
        f = next(x for x in TTCollection(q[0]).fonts if x['name'].getDebugName(6).startswith('NotoSansCJKkr'))
        o = subset.Options(); o.layout_features = ['kern', 'palt', 'liga', 'locl', 'ccmp']; o.notdef_outline = o.glyph_names = True; o.drop_tables += ['vhea', 'vmtx', 'VORG', 'BASE']
        s = subset.Subsetter(o); s.populate(unicodes=[ord(c) for c in z]); s.subset(f)
        gs, order, gl = f.getGlyphSet(), f.getGlyphOrder(), {}
        for n in order: p = TTGlyphPen(gs); gs[n].draw(Cu2QuPen(p, 0.8, reverse_direction=True)); gl[n] = p.glyph()
        f['loca'] = newTable('loca'); g = f['glyf'] = newTable('glyf'); g.glyphOrder, g.glyphs = order, gl
        m = f['maxp']; m.tableVersion = 0x00010000
        for k in 'maxTwilightPoints maxStorage maxFunctionDefs maxInstructionDefs maxStackElements maxSizeOfInstructions maxComponentElements maxPoints maxContours maxCompositePoints maxCompositeContours maxComponentDepth'.split(): setattr(m, k, 0)
        m.maxZones = 1; p = f['post']; p.formatType, p.extraNames, p.mapping, p.glyphOrder = 2.0, [], {}, order
        del f['CFF ']; f.sfntVersion = '\000\001\000\000'
        for n in order:
            if hasattr(gl[n], 'recalcBounds'): gl[n].recalcBounds(g)
        for r in f['name'].names:
            if r.nameID in (1, 16): r.string = 'SODA Noto KR'
            if r.nameID == 4: r.string = 'SODA Noto KR %d' % gew
            if r.nameID == 6: r.string = 'SODANotoKR-%d' % gew
        da |= set(f.getBestCmap()); f.save(os.path.join(ziel, 'noto-%d.ttf' % gew))
    for gew in (400, 600, 700):
        for q, x in (('source-serif-011.woff2', ''), ('source-serif-010.woff2', 'x')):
            f = TTFont(os.path.join(KURS, 'fonts', q)); f.flavor = None
            if 'fvar' in f: f = instancer.instantiateVariableFont(f, {'wght': gew})
            for r in f['name'].names:
                if r.nameID in (1, 16): r.string = 'SODA Serif'
                if r.nameID == 4: r.string = 'SODA Serif %d%s' % (gew, x)
                if r.nameID == 6: r.string = 'SODASerif-%d%s' % (gew, x)
            da |= set(f.getBestCmap()); f.save(os.path.join(ziel, 'serif-%d%s.ttf' % (gew, x)))
    fehlt = sorted(c for c in z if ord(c) not in da and c not in '\u00ad\u2060')
    if fehlt: print('글꼴에 없는 글자:', ''.join(fehlt))


# ---------- PDF ----------
class Druck:
    """Chrome으로 PDF를 만든다. with Druck(글) as d: d.pdf(자료, 이름, 지문)"""
    def __init__(self, text): self.text = text

    def __enter__(self):
        from playwright.sync_api import sync_playwright
        self.w = tempfile.mkdtemp(prefix='notiz-')
        for f in ('notiz.js', 'notiz.css'): shutil.copy(os.path.join(HIER, f), self.w)
        shutil.copy(os.path.join(KURS, 'logo.png'), self.w)
        schriften(os.path.join(self.w, 'schrift'), self.text + ''.join(open(os.path.join(HIER, f), encoding='utf-8').read() for f in ('notiz.js', 'notiz.css', 'notiz.py')))
        c = os.environ.get('CHROME') or shutil.which('google-chrome') or shutil.which('chromium') or None
        self.p = sync_playwright().start(); self.b = self.p.chromium.launch(executable_path=c, args=['--no-sandbox', '--allow-file-access-from-files', '--disable-background-networking', '--disable-component-update', '--disable-sync'])
        return self

    def __exit__(self, *a): self.b.close(); self.p.stop(); shutil.rmtree(self.w)

    def seite(self, D, a, a2):
        f = os.path.join(self.w, 'notiz.html')
        open(f, 'w', encoding='utf-8').write('<!doctype html><html lang="ko"><head><meta charset="utf-8"><title>수업 노트</title><link rel="stylesheet" href="notiz.css"><style>:root{--akz:%s;--akz2:%s}</style></head><body><script>window.DATEN=%s</script><script src="notiz.js"></script></body></html>' % (a, a2, json.dumps(D, ensure_ascii=False).replace('</', '<\\/')))
        g = self.b.new_page(); err = []; g.on('pageerror', lambda e: err.append(str(e))); g.goto('file://' + f)
        return g, g.evaluate('LOS()'), err

    def pdf(self, kurs, kap, einzeln, titel, marke):
        from pypdf import PdfReader, PdfWriter
        t, gross, kurz, unter, a, a2 = INFO[kurs]; D = {'titel': t, 'gross': gross, 'kurz': kurz, 'unter': unter, 'zdz': kurs.startswith('ZdZ'), 'kap': kap, 'einzeln': einzeln}
        g, r, err = self.seite(D, a, a2)
        if einzeln and r['leer'][-1] > 205: # 마지막 쪽에 몇 줄만 남았다: 사이를 조금 좁혀 한 쪽을 줄여 본다
            g2, r2, err2 = self.seite({**D, 'eng': True}, a, a2)
            if r2['n'] < r['n']: g.close(); g, r, err = g2, r2, err2
            else: g2.close()
        W = PdfWriter(clone_from=PdfReader(io.BytesIO(g.pdf(prefer_css_page_size=True, print_background=True)))); g.close()
        for q in r['prob'] + err: print('   ! 쪽 모양:', titel, q)
        if len(W.pages) != r['n']: sys.exit('쪽수가 맞지 않습니다: ' + titel)
        for o in [{'t': '본문', 's': 1, 'k': []}] + [{**o, 'k': []} for o in r['out'][0]['k']] if einzeln else [{'t': '차례', 's': 2, 'k': []}] + r['out']:
            m = W.add_outline_item(o['t'], o['s'] - 1, is_open=False)
            for q in o['k']: W.add_outline_item(q['t'], q['s'] - 1, parent=m)
        W.add_metadata({'/Title': titel, '/Author': 'Sophia Deutsch Akademie', '/Subject': unter, '/Keywords': marke})
        W.page_mode = '/UseOutlines'; W.compress_identical_objects(remove_duplicates=True, remove_unreferenced=True); W.pdf_header = '%PDF-1.7'
        out = io.BytesIO(); W.write(out)
        self.leer = r['leer']
        return out.getvalue(), r['n']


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


def lauf(was, Q, out=None):
    """Q = 챕터(Kurs · Zdz) 목록"""
    L = [(q, q.daten()) for q in Q]; n = neu = 0
    for q, D in L:
        if not D: print(q.kurs, q.no, '선생님용 자료가 없습니다.')
    L = [(q, D) for q, D in L if D]
    if out: os.makedirs(out, exist_ok=True)
    if was == 'band':
        with Druck(json.dumps([D for _, D in L], ensure_ascii=False)) as d:
            for kurs in INFO:
                kap = [D for q, D in L if q.kurs == kurs]
                if not kap: continue
                p, s = d.pdf(kurs, kap, False, '수업 노트 ' + INFO[kurs][0], marke(kap)); f = os.path.join(out, name('수업 노트', kurs if kurs.startswith('ZdZ') else 'SODA ' + kurs) + '.pdf')
                open(f, 'wb').write(p); print(os.path.basename(f), s, '쪽', len(p) // 1024, 'KB')
        return
    M = [(q, D, marke(D)) for q, D in L]; M = [(q, D, k) for q, D, k in M if alt(q) != k or was == 'make' and out]
    if was == 'check':
        for q, D, k in M: print(q.kurs, q.no, D['titel'], '노트를 다시 만들어야 합니다.' if os.path.exists(q.path) else '노트가 없습니다.')
        print('챕터', len(L), '· 다시 만들 것', len(M)); return
    if M:
        with Druck(json.dumps([D for _, D, _ in M], ensure_ascii=False)) as d:
            for q, D, k in M:
                t = '수업 노트 %s %s %s' % (INFO[q.kurs][0], q.no, D['titel']); p, s = d.pdf(q.kurs, [D], True, t, k)
                if alt(q) != k: sichern(q, p); neu += 1
                if out: open(os.path.join(out, name('수업 노트', q.kurs if q.kurs.startswith('ZdZ') else 'SODA ' + q.kurs, q.no, D['titel']) + '.pdf'), 'wb').write(p)
                print(q.kurs, q.no, D['titel'], '·', s, '쪽', len(p) // 1024, 'KB', flush=True)
    print('챕터', len(L), '· 새로 잠근 노트', neu, '· 그대로', len(L) - neu)


def main():
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument('was', choices=['make', 'check', 'band']); p.add_argument('repo'); p.add_argument('no', nargs='*'); p.add_argument('--passwords'); p.add_argument('--password'); p.add_argument('--out'); a = p.parse_args()
    if a.was == 'band' and not a.out: sys.exit('band 에는 --out 폴더가 필요합니다.')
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
    lauf(a.was, Q, a.out)


if __name__ == '__main__': main()
