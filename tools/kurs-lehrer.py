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
        self.sents = json.loads(re.search(r'<script[^>]*id="sda-data"[^>]*>(.*?)</script>', t, re.S).group(1))['sentences']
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


def dump(kap):
    old = (kap.read() or {'s': {}})['s']; out = []
    for s in kap.sents:
        x = old.get(str(s['n']), {}); out += ['#%d' % s['n'], 'D ' + s['de'], 'L ' + x.get('l', ''), 'K ' + x.get('k', s['ko'])]
        for w in x.get('w', []):
            line = '%s %s | %s' % (w[0], w[1], w[2])
            if len(w) > 3 and w[3]: line += ' | ' + ' ; '.join('%s = %s' % (a, b) for a, b in w[3])
            out.append(line)
        out.append('')
    return '\n'.join(out)


def parse(kap, text):
    by = {s['n']: s['de'] for s in kap.sents}; S = {}; cur = None; err = []
    for i, line in enumerate(text.splitlines(), 1):
        line = line.strip()
        if not line or line.startswith('D '): continue
        m = re.match(r'^#(\d+)$', line)
        if m:
            cur = int(m.group(1)); S[cur] = {'d': by.get(cur, ''), 'l': '', 'k': '', 'w': []}
            if cur not in by: err.append('본문에 없는 번호: #%d' % cur)
            continue
        t, _, body = line.partition(' ')
        if cur is None or t not in ('L', 'K', 'g', 'n'): err.append('%d번째 줄을 읽지 못했습니다: %s' % (i, line[:50])); continue
        if t in 'LK': S[cur][t.lower()] = body.strip(); continue
        f = [x.strip() for x in body.split(' | ')]; w = [t, f[0], f[1] if len(f) > 1 else '']
        if len(f) > 2: w.append([[y.strip() for y in x.partition(' = ')[::2]] for x in f[2].split(' ; ')])
        if len(f) > 3 or not w[2] or any(not y for x in (w[3] if len(w) > 3 else []) for y in x): err.append('#%d 형식: %s' % (cur, body[:60]))
        S[cur]['w'].append(w)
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
            kap.write(data); print(m['no'], '잠갔습니다:', kap.path)
        else:
            d = kap.read()
            bad = [s['n'] for s in kap.sents if d and d['s'].get(str(s['n']), {}).get('d') != s['de']]
            print(m['no'], '자료 없음' if not d else '다시 쓸 문장 %s' % bad if bad else '맞음')


if __name__ == '__main__': main()
