#!/usr/bin/env python3
"""Zwischen den Zeilen 선생님용 자료(ZdZ 저장소의 lehrer/*.bin)를 글 파일로 풀고, 고친 글 파일을 검사해 다시 잠급니다. 형식과 쓰는 규칙은 ZdZ 저장소 README의 「선생님용」.

  python3 tools/zdz-lehrer.py unpack ../ZdZ b2-08 b2-08.txt --passwords 비밀번호.html   # 자료를 글 파일로(자료가 없는 새 텍스트는 독일어 문장만 든 빈 틀)
  python3 tools/zdz-lehrer.py pack   ../ZdZ b2-08 b2-08.txt --passwords 비밀번호.html   # 검사하고 lehrer/<텍스트 이름>.bin 으로 잠금
  python3 tools/zdz-lehrer.py check  ../ZdZ --passwords 비밀번호.html                    # 본문이 바뀌어 다시 써야 할 자료가 있는지
  python3 tools/zdz-lehrer.py key    ../ZdZ --passwords 새비밀번호.html --old 예전비밀번호.html   # A2 · B1 챕터 비밀번호를 바꿨을 때 key.json 을 새 비밀번호로

텍스트는 파일 이름의 번호로 적습니다(A2–B1은 01 ~ 18, B2는 b2-01 ~). 비밀번호 파일은 관리자 화면에 등록하는 챕터 비밀번호 HTML입니다.
글 파일은 잠금을 푼 자료이므로 저장소에 올리지 않습니다. 필요한 것: pip install cryptography
"""
import argparse, base64, glob, gzip, hashlib, html, json, os, re, secrets, sys
from cryptography.hazmat.primitives.ciphers.aead import AESGCM

IT = 600000
SLOTS = [('A2', '%02d' % i, 'B1', '%02d' % i) for i in range(1, 17)]
LET = re.compile(r'[A-Za-zÀ-ÖØ-öø-ÿ0-9]')


# ---------- 열쇠 ----------
def passwords(path):
    """챕터 비밀번호 HTML → {('A2','01'): 비밀번호}"""
    s = open(path, encoding='utf-8').read(); out = {}
    for lv in ('a2', 'b1'):
        sec = re.search(r'<section id="%s".*?</section>' % lv, s, re.S)
        for no, pw in re.findall(r'<span class="no">(\d+)</span>.*?<code>(.*?)</code>', sec.group(0) if sec else '', re.S): out[(lv.upper(), no)] = html.unescape(pw)
    return out


def slot_key(a, b, salt): return AESGCM(hashlib.pbkdf2_hmac('sha256', (a + '\n' + b).encode(), salt, IT, 32))


def open_key(repo, paths):
    for s in json.load(open(os.path.join(repo, 'lehrer/key.json'), encoding='utf-8'))['slots']:
        for p in paths:
            a, b = [p.get(tuple(x.split('-'))) for x in s['p']]
            if not a or not b: continue
            w = base64.b64decode(s['w'])
            try: return slot_key(a, b, base64.b64decode(s['s'])).decrypt(w[:12], w[12:], b'zdz-lehrer-key')
            except Exception: pass
    sys.exit('이 비밀번호로는 lehrer/key.json 을 열 수 없습니다. 챕터 비밀번호를 바꿨으면 --old 에 예전 비밀번호 파일을 주고 key 를 먼저 하십시오.')


def write_key(repo, k, pw):
    out = []
    for la, na, lb, nb in SLOTS:
        if (la, na) not in pw or (lb, nb) not in pw: continue
        salt, iv = secrets.token_bytes(16), secrets.token_bytes(12)
        out.append({'p': [la + '-' + na, lb + '-' + nb], 's': base64.b64encode(salt).decode(), 'w': base64.b64encode(iv + slot_key(pw[(la, na)], pw[(lb, nb)], salt).encrypt(iv, k, b'zdz-lehrer-key')).decode()})
    if not out: sys.exit('비밀번호 파일에 A2와 B1의 같은 번호 챕터가 없습니다.')
    open(os.path.join(repo, 'lehrer/key.json'), 'w', encoding='utf-8').write(json.dumps({'v': 1, 'it': IT, 'slots': out}, indent=1) + '\n')
    return len(out)


# ---------- 텍스트 페이지 읽기 ----------
AB = ['z. B.', 'd. h.', 'u. a.', 'Dr.', 'Prof.', 'bzw.', 'usw.', 'ca.', 'Nr.', 'St.', 'Mio.', 'Mrd.', 'v. Chr.', 'n. Chr.', 'i. A.']
ORD = 'Januar|Februar|März|April|Mai|Juni|Juli|August|September|Oktober|November|Dezember|Jahrhundert|Stock|Klasse|Lebensjahr|Geburtstag|Längengrad'


def plain(h, ans):
    """문단 HTML → (글, 빈칸 [[번호, 시작, 끝]], 문법 표시 [[번호, 시작, 끝]]). 빈칸에는 정답을 넣습니다"""
    out, gaps, marks, st = '', [], [], []
    for t in re.split(r'(<[^>]+>)', h):
        if not t.startswith('<'):
            for ch in html.unescape(t):
                if not ch.isspace() or ch == '\u00a0': out += ch
                elif out and not out.endswith(' '): out += ' '
            continue
        g, k = re.match(r'<span class="gap" data-g="(\d+)">', t), re.match(r'<mark class="c-\w" data-n="(\d+)">', t)
        if g: a = len(out); out += ans[g.group(1)]; gaps.append([int(g.group(1)), a, len(out)]); st.append(None)
        elif k: st.append((int(k.group(1)), len(out)))
        elif t.startswith('</'):
            x = st.pop()
            if x: marks.append([x[0], x[1], len(out)])
        elif not t.startswith('<br'): st.append(None)
    return out.rstrip(), gaps, marks


def cut(t):
    """문장 나누기 → [(시작, 끝)]. 닫는 따옴표는 앞 문장에 붙이고, 줄임말 · 서수 · 이름 첫 글자의 점은 문장 끝으로 보지 않습니다"""
    out, a = [], 0
    for m in re.finditer(r'[.!?…]+[“”"»)]*(?=\s)', t):
        e = m.end(); nxt = t[e:].lstrip(); left = t[:e]
        if not nxt: break
        if re.search(r'\b\d{1,2}\.$', left) and re.match('(' + ORD + r'|\d)', nxt): continue
        if any(left.endswith(x) for x in AB) or left.endswith(' i.') and nxt.startswith('A.') or re.fullmatch(r'– [A-Z]\.', t[a:e]) or re.match(r'[a-zäöü]', nxt): continue
        out.append((a, e)); a = len(t) - len(nxt)
    if t[a:].strip(): out.append((a, len(t)))
    return out


class Text:
    def __init__(self, repo, no):
        f = [x for x in glob.glob(os.path.join(repo, 'texte', no + '-*.html')) if re.match(re.escape(no) + r'-[a-z]', os.path.basename(x))]
        if len(f) != 1: sys.exit('텍스트를 찾지 못했습니다: ' + no)
        self.no, self.name, self.repo = no, os.path.basename(f[0])[:-5], repo
        s = self.src = open(f[0], encoding='utf-8').read()
        i = s.index('<script>var DATA=') + 17; D = json.loads(s[i:s.index('</script>', i)].rstrip().rstrip(';')); ans = {n: g['o'][g['a']] for n, g in D['t1'].items()}
        head = re.sub(r'<[^>]+>', '', re.search(r'<section class="view" id="v2" hidden><h2 lang="de">(.*?)</h2>', s, re.S).group(1))
        self.p, self.s = [], {0: {'d': re.sub(r'\s+', ' ', html.unescape(head)).strip()}}
        body = re.search(r'<div class="body" lang="de">(.*?)</div>\s*<div class="print-only', s, re.S).group(1)
        for m in re.finditer(r'<p([^>]*)>(.*?)</p>', body, re.S):
            c = re.search(r'class="([^"]*)"', m.group(1)); t, gaps, marks = plain(m.group(2), ans); first = len(self.s)
            for a, e in cut(t):
                x = {'d': t[a:e]}; g = [[n, b - a, d - a] for n, b, d in gaps if a <= b and d <= e]; k = sorted({n for n, b, d in marks if b < e and d > a})
                if g: x['g'] = g
                if k: x['m'] = k
                self.s[len(self.s)] = x
            self.p.append([c.group(1) if c else '', first, len(self.s) - 1])
        self.path = os.path.join(repo, 'lehrer', self.name + '.bin'); self.aad = ('zdz-lehrer|' + self.name).encode()

    def boot(self): return 'id="zl-boot"' in self.src and "'soda-lehrer-ans|'" in self.src

    def read(self, k):
        if not os.path.exists(self.path): return None
        d = open(self.path, 'rb').read()
        return json.loads(gzip.decompress(AESGCM(k).decrypt(d[:12], d[12:], self.aad)))

    def write(self, k, data):
        iv = secrets.token_bytes(12); raw = json.dumps(data, ensure_ascii=False, separators=(',', ':')).encode()
        open(self.path, 'wb').write(iv + AESGCM(k).encrypt(iv, gzip.compress(raw, 9, mtime=0), self.aad))
        assert self.read(k) == data


# ---------- 글 파일 ----------
def spots(de, pat):
    """낱말 자리 찾기. lehrer.js 의 spots() 와 같은 방법"""
    out, frm = [], 0
    for p in pat.split(' … '):
        w, _, num = p.partition('#'); k = int(num or 1); at = -1 if num else frm - 1
        if not w: return None
        while k > 0:
            at = de.find(w, at + 1)
            if at < 0: return None
            a, b = de[at - 1:at] if at else '', de[at + len(w):at + len(w) + 1]
            if (a and LET.match(a) and LET.match(w[0])) or (b and LET.match(b) and LET.match(w[-1])): continue
            k -= 1
        out.append((at, at + len(w))); frm = at + len(w)
    return out


def felder(syn, ant, nu):
    """비슷한 말 · 반대말 · 뉘앙스 → ' | …' (빈 칸은 쓰지 않습니다)"""
    pr = lambda L: ' ; '.join('%s = %s' % (a, b) for a, b in L)
    return (' | ' + pr(syn) if syn else '') + (' | ↔ ' + pr(ant) if ant else '') + (' | ! ' + nu if nu else '')


def zeilen(w):
    """설명 하나 → 글 줄. 딸린 낱말은 '+' 줄"""
    x = list(w) + [[], [], '', []][len(w) - 3:]
    return ['%s %s | %s' % (x[0], x[1], x[2]) + felder(x[3], x[4], x[5])] + ['+ %s | %s' % (y[0], y[1]) + felder(y[2], y[3], y[4]) for y in x[6]]


def lesen(f):
    """'|' 로 나눈 칸 → [비슷한 말, 반대말, 뉘앙스]. 읽지 못하면 None"""
    out = [[], [], '']
    for x in f:
        k = 1 if x.startswith('↔ ') else 2 if x.startswith('! ') else 0
        if out[k]: return None
        if k == 2: out[2] = x[2:].strip(); continue
        out[k] = [[y.strip() for y in z.partition(' = ')[::2]] for z in (x[2:] if k else x).split(' ; ')]
        if any(not a or not b for a, b in out[k]): return None
    return out


def kurz(w):
    """뒤쪽의 빈 칸을 뗍니다"""
    while len(w) > 3 and not w[-1]: w.pop()
    return w


def dump(T, old):
    old = (old or {'s': {}})['s']; same = {x['d']: x for x in old.values()}; out = []
    for n, s in T.s.items():
        x = same.get(s['d'], {}); out += ['#%d' % n, 'D ' + s['d'], 'L ' + x.get('l', ''), 'K ' + x.get('k', '')]
        for w in x.get('w', []): out += zeilen(w)
        out.append('')
    return '\n'.join(out)


def parse(T, text):
    S, cur, err = {}, None, []
    for i, line in enumerate(text.splitlines(), 1):
        line = line.strip()
        if not line or line.startswith('D '): continue
        m = re.match(r'^#(\d+)$', line)
        if m:
            cur = int(m.group(1)); S[cur] = {'d': '', 'l': '', 'k': '', 'w': []}
            if cur not in T.s: err.append('본문에 없는 번호: #%d' % cur)
            continue
        t, _, body = line.partition(' ')
        if cur is None or t not in ('L', 'K', 'g', 'n', '+') or t == '+' and not S[cur]['w']: err.append('%d번째 줄을 읽지 못했습니다: %s' % (i, line[:50])); continue
        if t in 'LK': S[cur][t.lower()] = body.strip(); continue
        f = [x.strip() for x in body.split(' | ')]; z = lesen(f[2:])
        if len(f) < 2 or not f[1] or z is None: err.append('#%d 형식: %s' % (cur, body[:60])); continue
        if t == '+': S[cur]['w'][-1][6].append([f[0], f[1]] + z)
        else: S[cur]['w'].append([t, f[0], f[1]] + z + [[]])
    for n, s in T.s.items():
        x = S.get(n)
        if not x or not x['l'] or not x['k']: err.append('#%d 직역이나 번역이 없습니다.' % n); continue
        x.update(s); used = []
        for w in x['w']:
            r = spots(s['d'], w[1])
            if not r: err.append('#%d 문장에 없는 낱말: %s' % (n, w[1])); continue
            for a, b in r:
                if any(a < d and c < b for c, d in used): err.append('#%d 다른 낱말과 겹침: %s' % (n, w[1]))
                used.append((a, b))
    for x in S.values(): x['w'] = [kurz(w) for w in x['w']]
    return {'v': 1, 'p': T.p, 's': {str(n): S[n] for n in sorted(S)}}, err


def main():
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument('was', choices=['unpack', 'pack', 'check', 'key']); p.add_argument('repo'); p.add_argument('no', nargs='?'); p.add_argument('file', nargs='?')
    p.add_argument('--passwords', required=True); p.add_argument('--old'); a = p.parse_args()
    if a.was in ('unpack', 'pack') and not a.file: p.error('텍스트 번호와 글 파일이 필요합니다.')
    pw = passwords(a.passwords); k = open_key(a.repo, [pw] + ([passwords(a.old)] if a.old else []))
    if a.was == 'key': print('key.json 을 새로 썼습니다. 비밀번호 묶음', write_key(a.repo, k, pw), '개'); return
    if a.was == 'check':
        for f in sorted(glob.glob(os.path.join(a.repo, 'texte', '*.html'))):
            m = re.match(r'(b2-\d+|\d+)-', os.path.basename(f))
            if not m or a.no and m.group(1) != a.no: continue
            T = Text(a.repo, m.group(1)); d = T.read(k); S = d and d['s']
            new = d and [n for n, s in T.s.items() if S.get(str(n), {}).get('d') != s['d']]
            same = d and d['p'] == T.p and len(S) == len(T.s) and all(S[str(n)].get(q) == s.get(q) for n, s in T.s.items() if str(n) in S for q in 'gm')
            print(T.no, '자료 없음' if not d else '다시 쓸 문장 %s' % new if new else '맞음' if same else '문장은 맞지만 빈칸이나 문법 번호가 바뀜(unpack 한 뒤 그대로 pack)', '' if T.boot() else '| 페이지에 zl-boot 또는 ZK 줄이 없음')
        return
    T = Text(a.repo, a.no)
    if a.was == 'unpack': open(a.file, 'w', encoding='utf-8').write(dump(T, T.read(k))); print(T.name, '→', a.file); return
    data, err = parse(T, open(a.file, encoding='utf-8').read())
    if err: sys.exit('\n'.join(err))
    T.write(k, data); print('잠갔습니다:', T.path, '' if T.boot() else '\n이 페이지에 zl-boot 또는 ZK 줄이 없습니다. README 「선생님용」의 새 텍스트 부분을 보십시오.')


if __name__ == '__main__': main()
