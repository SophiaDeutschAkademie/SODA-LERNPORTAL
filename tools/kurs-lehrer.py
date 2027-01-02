#!/usr/bin/env python3
"""선생님용 Explikation 자료('NN lehrer.bin')를 글 파일로 풀고, 고친 글 파일을 검사해 다시 잠급니다. 형식과 쓰는 규칙은 kurs/README.md 「선생님용 Explikation」.

  python3 tools/kurs-lehrer.py unpack ../SODA-B1 03 b1-03.txt --passwords 비밀번호.html   # 자료를 글 파일로(자료가 없는 챕터는 독일어 문장만 든 빈 틀)
  python3 tools/kurs-lehrer.py pack   ../SODA-B1 03 b1-03.txt --passwords 비밀번호.html   # 검사하고 'NN lehrer.bin' 으로 잠금
  python3 tools/kurs-lehrer.py check  ../SODA-B1 --passwords 비밀번호.html                # 본문 문장이 바뀌어 다시 써야 할 자료가 있는지

비밀번호는 --passwords(관리자 화면에 등록하는 챕터 비밀번호 HTML) 또는 --password 로 줍니다. 글 파일에는 잠금을 푼 본문이 들어 있으므로 저장소에 올리지 않습니다.
필요한 것: pip install cryptography
"""
import argparse, gzip, hashlib, html, json, os, re, secrets, sys
from cryptography.hazmat.primitives.ciphers.aead import AESGCM

LET = re.compile(r'[A-Za-zÀ-ÖØ-öø-ÿ0-9]')


def meta(repo):
    s = open(os.path.join(repo, 'index.html'), encoding='utf-8').read()
    return json.loads(re.search(r'<script id="meta" type="application/json">(.*?)</script>', s, re.S).group(1))


def password(a, m):
    if a.password: return a.password
    if not a.passwords: sys.exit('--passwords 또는 --password 가 필요합니다.')
    lv = re.search(r'(A2|B1|B2|C1)', m['aad']).group(1).lower()
    sec = re.search(r'<section id="%s".*?</section>' % lv, open(a.passwords, encoding='utf-8').read(), re.S)
    hit = sec and re.search(r'<span class="no">%s</span>.*?<code>(.*?)</code>' % m['no'], sec.group(0), re.S)
    return html.unescape(hit.group(1)) if hit else None


class Kapitel:
    def __init__(self, repo, m, pw):
        d = open(os.path.join(repo, m['text']), 'rb').read()
        self.k = AESGCM(hashlib.scrypt(pw.encode(), salt=d[:16], n=65536, r=8, p=1, dklen=32, maxmem=256 * 1024 * 1024))
        t = gzip.decompress(self.k.decrypt(d[16:28], d[28:], m['aad'].encode())).decode('utf-8')
        self.data = json.loads(re.search(r'<script[^>]*id="sda-data"[^>]*>(.*?)</script>', t, re.S).group(1)); self.sents = self.data['sentences']
        self.path = os.path.join(repo, re.sub(r'text\.bin$', 'lehrer.bin', m['text'])); self.aad = (m['aad'] + '-lehrer').encode()

    def read(self):
        if not os.path.exists(self.path): return None
        d = open(self.path, 'rb').read()
        return json.loads(gzip.decompress(self.k.decrypt(d[:12], d[12:], self.aad)))

    def write(self, data):
        iv = secrets.token_bytes(12); raw = json.dumps(data, ensure_ascii=False, separators=(',', ':')).encode()
        open(self.path, 'wb').write(iv + self.k.encrypt(iv, gzip.compress(raw, 9, mtime=0), self.aad))
        assert self.read() == data


def spots(de, pat):
    """낱말 자리 찾기. kapitel.js 의 spots() 와 같은 방법"""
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


# 설명 하나 = [종류, 낱말, 설명, 동의어, 반의어, 뉘앙스 차이, 딸린 핵심 낱말, 틀리기 쉬운 문장, 기본형, 낱말 예문, 품사, 전철]
# 동의어 = [[말, 뜻, 예문들], …], 반의어 = [[말, 뜻], …], 딸린 핵심 낱말 = [[낱말, 뜻, 동의어, 반의어, 뉘앙스 차이, 틀리기 쉬운 문장, 낱말 예문, 품사], …], 예문 = [독일어, 한국어], 틀리기 쉬운 문장 = [틀린 문장, 맞는 문장, 1]
# 전철 = [[전철, 느낌, 전철의 뜻, 바탕, 바탕의 뜻, 동사, 뜻, 덧붙임, 분리하지 않으면 1, [[전철, 느낌, 동사, 뜻, 분리하지 않으면 1], …], [문장에서 전철이 있는 자리 시작, 끝]], …]
# 결합(문장마다 x['c']) = [['p', 표현, 종류, 전치사, 격, 느낌, 전치사의 뜻, 뜻, 예, [[견줄 표현, 전치사, 격, 느낌, 뜻, 예, 본문 말의 대비어, 견줄 말의 대비어]], 뉘앙스, 본문, 자리], …]
#   명사 + 동사(NVV)는 ['n', 표현, 뜻, 한 낱말, 설명, [[견줄 표현, 뜻, 본문 말의 대비어, 견줄 말의 대비어]], 뉘앙스, 본문, 자리]. 자리는 낱말과 같은 꼴('warte … auf'). 견줄 표현은 하나만 둔다
WA = ('동사', '명사', '형용사', '부사', '접속사', '전치사', '대명사')
VS = re.compile(r'(\*?)([a-zäöüß]+)/([^@|]+?)(?:@(\d+)-(\d+))?$')


def voll(w): return list(w) + [[], [], '', [], [], '', [], '', []][len(w) - 3:]


def teile(w):
    """설명과 딸린 핵심 낱말 → [(낱말, 동의어, 반의어, 뉘앙스 차이, 틀리기 쉬운 문장, 품사)]"""
    return [(w[1], w[3], w[4], w[5], w[7], w[10])] + [(y[0], y[2], y[3], y[4], y[5], y[7]) for y in w[6]]


def bsp(L):
    """예문 → '>' 줄(독일어 = 한국어), 'x' 줄(틀린 문장 -> 맞는 문장)"""
    return ['x %s -> %s' % (y[0], y[1]) if len(y) > 2 else '> %s = %s' % (y[0], y[1]) for y in L]


def stelle(de, pat, v):
    """문장에서 전철이 있는 자리: 낱말의 마지막 조각부터 앞으로 가며, 전철로 시작하는 낱말을 찾습니다"""
    for a, b in reversed(spots(de, pat) or []):
        for m in reversed(list(re.finditer(r'[^\W\d_]+', de[a:b]))):
            if m.group(0).lower().startswith(v): return [a + m.start(), a + m.start() + len(v)]


def vorsilbe(v, de, pat):
    """전철 설명 → 'v' 줄과 다른 전철의 'v-' 줄. 분리하지 않는 동사는 전철 앞에 * 를 붙이고, 자리는 저절로 찾을 수 없을 때만 적습니다"""
    ort = '' if stelle(de, pat, v[0]) == v[10] else '@%d-%d' % tuple(v[10])
    return ['v ' + ' | '.join(['*' * v[8] + v[0] + '/' + v[1] + ort, v[2], v[3] + (' = ' + v[4] if v[4] else ''), v[5] + ' = ' + v[6]] + ([v[7]] if v[7] else []))] + ['v- %s%s/%s | %s = %s' % ('*' * y[4], y[0], y[1], y[2], y[3]) for y in v[9]]


def verbund(y):
    """결합 하나 → 글 줄. 빈 칸은 - 로 적습니다"""
    n = lambda *t: ' | '.join(x or '-' for x in t); pr = lambda t: ' / '.join(x or '-' for x in t)
    if y[0] == 'p': out = ['p ' + n(y[12], y[1], y[2], pr(y[3:6]), y[6], y[7], y[8])] + ['p- ' + n(z[0], pr(z[1:4]), z[4], z[5]) for z in y[9]]
    else: out = ['N ' + n(y[8], y[1], y[2], y[3], y[4])] + ['N- ' + n(*z[:2]) for z in y[5]]
    R, k = (y[9], 6) if y[0] == 'p' else (y[5], 2)
    return out + ['p= ' + n(*z[k:]) for z in R[:1] if len(z) > k] + (['p! ' + y[-3]] if y[-3] else []) + (['p@ ' + y[-2]] if y[-2] else [])


def zeilen(w, de):
    """설명 하나 → 글 줄"""
    x = voll(w); out = ['%s %s' % (x[0], x[1]) + (' | ' + x[2] if x[2] else '')] + (['= ' + x[8]] if x[8] else []) + ([': ' + x[10]] if x[10] else []) + bsp(x[9])
    for i, (_, syn, ant, nu, ex, wa) in enumerate(teile(x)):
        if i: out += ['+ %s | %s' % (x[6][i - 1][0], x[6][i - 1][1])] + ([': ' + wa] if wa else []) + bsp(x[6][i - 1][6])
        for z, L in (('~', syn), ('↔', ant)):
            for y in L: out += ['%s %s | %s' % (z, y[0], y[1])] + bsp(y[2] if len(y) > 2 else [])
        out += (['! ' + nu] if nu else []) + bsp(ex)
    for v in x[11]: out += vorsilbe(v, de, x[1])
    return out


class Leser:
    """설명의 글 줄을 차례로 읽습니다. '>' 는 바로 앞 줄(낱말, 동의어)의 예문, 'x' 는 뉘앙스 차이 아래의 틀리기 쉬운 문장, 'v-' 는 바로 앞 'v' 줄의 다른 전철입니다"""
    def __init__(self, W, C): self.W, self.C, self.w, self.t, self.ex, self.v = W, C, None, None, None, None

    def zeile(self, z, body):
        """읽지 못하면 까닭을 돌려줍니다"""
        f = [x.strip() for x in body.split(' | ')]
        if z[0] in 'pN': return self.verbund(z, body, [x if x != '-' else '' for x in f])
        if z in 'gn' and len(f) == 1 and f[0]: f.append('')   # 전철 설명만 있는 낱말
        elif z in 'gn+~↔' and (len(f) != 2 or not all(f)):
            return '동의어 · 반의어 · 뉘앙스 차이는 핵심 낱말에만, 따로 줄로 적습니다' if len(f) > 2 else '낱말 | 설명 꼴이 아닙니다'
        if z in 'gn': self.w = [z, f[0], f[1], [], [], '', [], [], '', [], '', []]; self.W.append(self.w); self.t = (self.w, 3, 7, 10); self.ex = self.w[9]; self.v = None; return
        if self.w is None: return '앞에 g · n 줄이 없습니다'
        if z in ('v', 'v-'):
            m = VS.match(f[0]); q = [x.partition(' = ')[::2] for x in f[2 if z == 'v' else 1:4 if z == 'v' else 2]]; ins = 1 if m and m.group(1) else 0
            if not m or not all(f) or not q or not all(q[-1]) or (len(f) != 2 or not self.v if z == 'v-' else len(f) not in (4, 5)):
                return '전철은 「v 전철/느낌 | 전철의 뜻 | 바탕 = 뜻 | 동사 = 뜻 | 덧붙임(없어도 됨)」, 그 아래 다른 전철은 「v- 전철/느낌 | 동사 = 뜻」으로 적습니다'
            if z == 'v-': self.v[9].append([m.group(2), m.group(3), q[0][0], q[0][1], ins]); return
            self.v = [m.group(2), m.group(3), f[1], *q[0], *q[1], f[4] if len(f) > 4 else '', ins, [], [int(m.group(4)), int(m.group(5))] if m.group(4) else None]; self.w[11].append(self.v); return
        if z == '=': self.w[8] = body.strip(); return
        if z == '+': y = [f[0], f[1], [], [], '', [], [], '']; self.w[6].append(y); self.t = (y, 2, 5, 7); self.ex = y[6]; return
        o, i, k, q = self.t
        if z == ':': o[q] = body.strip(); return
        if z == '~': y = [f[0], f[1], []]; o[i].append(y); self.ex = y[2]; return
        if z == '↔': o[i + 1].append([f[0], f[1]]); self.ex = None; return
        if z == '!': o[i + 2] = body.strip(); self.ex = o[k]; return
        a, b = body.split(' -> ', 1) if z == 'x' and ' -> ' in body else (body.rpartition(' = ')[::2] if z == '>' else ('', ''))
        if not a.strip() or not b.strip(): return '예문은 「> 독일어 = 한국어」, 「x 틀린 문장 -> 맞는 문장」으로 적습니다'
        if self.ex is None: return '반의어에는 예문을 적지 않습니다'
        self.ex.append([a.strip(), b.strip()] + ([1] if z == 'x' else []))

    def verbund(self, z, body, f):
        """결합: 'p'(전치사) · 'N'(NVV) 줄로 시작하고, 견줄 표현 하나 'p-' · 'N-', 대비어 'p=', 뉘앙스 한 줄 'p!', 본문과 다른 점 'p@' 가 뒤따릅니다"""
        teil = lambda t: [x if x != '-' else '' for x in (t.split(' / ') + ['', ''])[:3]]
        if z == 'p' and len(f) == 7 and all(f[:3] + f[4:6]): self.C.append(['p', f[1], f[2], *teil(f[3]), f[4], f[5], f[6], [], '', '', f[0]]); return
        if z == 'N' and len(f) == 5 and all(f[:3] + f[4:]): self.C.append(['n', f[1], f[2], f[3], f[4], [], '', '', f[0]]); return
        if z in ('p', 'N'): return '결합은 「p 자리 | 표현 | 종류 | 전치사 / 격 / 느낌 | 전치사의 뜻 | 뜻 | 예」, 「N 자리 | 표현 | 뜻 | 한 낱말 | 설명」으로 적고, 빈 칸은 - 로 둡니다'
        if not self.C: return '앞에 p · N 줄이 없습니다'
        y = self.C[-1]
        if z == 'p!': y[-3] = body.strip(); return
        if z == 'p=':
            R, k = (y[9], 6) if y[0] == 'p' else (y[5], 2)
            if len(f) != 2 or not all(f) or not R: return '대비어는 견줄 표현(p- · N-) 아래에 「p= 본문 말의 대비어 | 견줄 말의 대비어」로 적습니다'
            R[-1][k:] = f; return
        if z == 'p@': y[-2] = body.strip(); return
        if z == 'p-' and y[0] == 'p' and len(f) == 4 and f[0] and f[2]: y[9].append([f[0], *teil(f[1]), f[2], f[3]]); return
        if z == 'N-' and y[0] == 'n' and len(f) == 2 and all(f): y[5].append(f); return
        return '견줄 표현은 「p- 표현 | 전치사 / 격 / 느낌 | 뜻 | 예」, 「N- 표현 | 뜻」으로 적습니다'


def regeln(S):
    """핵심 낱말의 규칙(kurs/README.md 「선생님용 Explikation」)에 맞는지"""
    err, zahl, arten = [], 0, set()
    for n, x in S.items():
        for y in x['c']:
            if not spots(x['d'], y[-1]): err.append('#%s %s: 문장에 없는 자리입니다: %s' % (n, y[1], y[-1]))
            R, k = (y[9], 6) if y[0] == 'p' else (y[5], 2)
            if len(R) != 1 or len(R[0]) != k + 2 or not y[-3]: err.append('#%s %s: 견줄 표현 하나와 대비어(p=), 뉘앙스 한 줄(p!)을 적습니다.' % (n, y[1]))
            elif max(map(len, R[0][k:])) > 14 or len(y[-3]) > 65: err.append('#%s %s: 대비어는 14자, 뉘앙스는 65자까지로 짧게 적습니다.' % (n, y[1]))
        for w in x['w']:
            if not w[2] and not w[11]: err.append('#%s %s: 설명이 없습니다.' % (n, w[1]))
            for v in w[11]:
                v[10] = v[10] or stelle(x['d'], w[1], v[0])
                if not v[10] or x['d'][v[10][0]:v[10][1]].lower() != v[0]: err.append('#%s %s: 문장에서 전철 %s 의 자리를 찾지 못했습니다. 「v %s/%s@시작-끝」처럼 글자 번호를 적습니다.' % (n, w[1], v[0], v[0], v[1]))
                if len(v[9]) > 4: err.append('#%s %s: 다른 전철은 네 개까지 적습니다.' % (n, w[1]))
            for wort, syn, ant, nu, ex, wa in teile(voll(w)):
                if not (syn or ant or nu): continue
                zahl += 1; arten.add(wa)
                if wa not in WA: err.append('#%s %s: 품사 줄(: %s)이 필요합니다.' % (n, wort, ' · '.join(WA)))
                if not 1 <= len(syn) <= 3 or len(ant) > 2: err.append('#%s %s: 동의어는 한 개에서 세 개, 반의어는 두 개까지입니다.' % (n, wort))
                if any(len(y) < 3 or not y[2] for y in syn): err.append('#%s %s: 동의어마다 예문을 적습니다.' % (n, wort))
                if not 25 <= len(nu) <= 150: err.append('#%s %s: 뉘앙스 차이는 한두 문장(25~150자)으로 짧고 분명하게 적습니다. 지금 %d자입니다.' % (n, wort, len(nu)))
    if not 26 <= zahl <= 34: err.append('핵심 낱말이 %d개입니다. 30개쯤 고릅니다(26~34개).' % zahl)
    if len(arten) < 4: err.append('핵심 낱말의 품사를 네 가지 넘게 섞습니다. 지금은 %s뿐입니다.' % ' · '.join(sorted(arten)))
    return err


def kurz(w):
    """뒤쪽의 빈 칸을 뗍니다"""
    while len(w) > 3 and not w[-1]: w.pop()
    return w


def dump(kap):
    old = (kap.read() or {'s': {}})['s']; out = []
    for s in kap.sents:
        x = old.get(str(s['n']), {}); out += ['#%d' % s['n'], 'D ' + s['de'], 'L ' + x.get('l', ''), 'K ' + x.get('k', s['ko'])]
        for w in x.get('w', []): out += zeilen(w, x['d'])
        for y in x.get('c', []): out += verbund(y)
        out.append('')
    return '\n'.join(out)


def parse(kap, text):
    by = {s['n']: s['de'] for s in kap.sents}; S = {}; cur = None; err = []
    for i, line in enumerate(text.splitlines(), 1):
        line = line.strip()
        if not line or line.startswith('D '): continue
        m = re.match(r'^#(\d+)$', line)
        if m:
            cur = int(m.group(1)); S[cur] = {'d': by.get(cur, ''), 'l': '', 'k': '', 'w': [], 'c': []}; lese = Leser(S[cur]['w'], S[cur]['c'])
            if cur not in by: err.append('본문에 없는 번호: #%d' % cur)
            continue
        t, _, body = line.partition(' ')
        if cur is None or t not in ('L', 'K', 'g', 'n', '=', ':', '+', '~', '↔', '!', '>', 'x', 'v', 'v-', 'p', 'N', 'p-', 'N-', 'p=', 'p!', 'p@'): err.append('%d번째 줄을 읽지 못했습니다: %s' % (i, line[:50])); continue
        if t in ('L', 'K'): S[cur][t.lower()] = body.strip(); continue
        z = lese.zeile(t, body)
        if z: err.append('#%d %s: %s' % (cur, z, line[:60]))
    for n, de in by.items():
        x = S.get(n)
        if not x or not x['l'] or not x['k']: err.append('#%d 직역이나 번역이 없습니다.' % n); continue
        used = []
        for w in x['w']:
            r = spots(de, w[1])
            if not r: err.append('#%d 문장에 없는 낱말: %s' % (n, w[1])); continue
            for a, b in r:
                if any(a < d and c < b for c, d in used): err.append('#%d 다른 낱말과 겹침: %s' % (n, w[1]))
                used.append((a, b))
    err += regeln(S)
    for x in S.values():
        x['w'] = [kurz(w) for w in x['w']]
        if not x['c']: del x['c']
    return {'v': 1, 's': {str(n): S[n] for n in sorted(S)}}, err


def main():
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument('was', choices=['unpack', 'pack', 'check']); p.add_argument('repo'); p.add_argument('no', nargs='?'); p.add_argument('file', nargs='?')
    p.add_argument('--passwords'); p.add_argument('--password'); a = p.parse_args()
    ms = [m for m in meta(a.repo) if not a.no or m['no'] == a.no]
    if a.was != 'check' and (len(ms) != 1 or not a.file): p.error('챕터 번호와 글 파일이 필요합니다.')
    for m in ms:
        pw = password(a, m)
        if not pw: print(m['no'], '비밀번호가 목록에 없습니다.'); continue
        kap = Kapitel(a.repo, m, pw)
        if a.was == 'unpack': open(a.file, 'w', encoding='utf-8').write(dump(kap)); print(m['no'], a.file)
        elif a.was == 'pack':
            data, err = parse(kap, open(a.file, encoding='utf-8').read())
            if err: sys.exit('\n'.join(err))
            kap.write({**(kap.read() or {}), **data}); print(m['no'], '잠갔습니다:', kap.path, '\n수업 노트 PDF도 다시 만드십시오: python3 tools/notiz/notiz.py make', a.repo, m['no'], '--passwords …')
        else:
            d = kap.read()
            bad = [s['n'] for s in kap.sents if d and d['s'].get(str(s['n']), {}).get('d') != s['de']]
            print(m['no'], '자료 없음' if not d else '다시 쓸 문장 %s' % bad if bad else '맞음')


if __name__ == '__main__': main()
