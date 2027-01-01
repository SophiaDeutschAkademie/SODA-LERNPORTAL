#!/usr/bin/env python3
"""개인 수업 자료를 명령으로 올리는 도구. 관리자 화면의 「관리 → 개인 수업 자료」와 같은 일을 두 단계로 합니다(방식은 README의 「개인 수업」).
학생 비밀번호와 관리 비밀번호를 쓰지 않습니다.

사용법 (저장소 루트에서 실행)
  python3 tools/einzel.py sperren --html "개인 수업 2027년 1월.html" [--desc "버튼 아래에 나올 설명"]
      자료를 무작위 열쇠로 잠가 einzel/{id}.bin을 만들고, 학생 기록에 넣을 한 줄(JSON: 자료 id, 열쇠, 설명, 날짜, 이름)을 출력합니다.
      설명을 생략하면 파일의 <meta name="description">을 씁니다. 이름이나 제목에 「선생님용」이 있는 파일은 받지 않습니다.
      만들어진 .bin만 커밋합니다. 출력된 줄에는 열쇠가 있으므로 저장소에 넣지 않습니다.
  python3 tools/einzel.py sperren --html "개인 수업 2027년 1월.html" --eintrag '그 자료의 JSON 한 줄'
      이미 올린 자료를 고칩니다. 같은 id와 열쇠로 다시 잠가 einzel/{id}.bin을 바꾸므로, 커밋만 하면 되고 학생 기록은 그대로 둡니다(설명을 바꿨을 때만 sql도 실행).
      그 자료의 한 줄은 학생 기록 soda-einzel의 l에 있습니다.
  python3 tools/einzel.py sql --id 학생아이디 --eintrag '출력된 JSON 한 줄'
      그 줄을 학생의 학습 저장 기록(soda-einzel)에 더하는 SQL을 출력합니다. Cloudflare의 D1 데이터베이스 soda-sync에서 실행합니다.
      저장 서버(sync-server/soda-sync.js의 kv)가 쓰는 방법과 같습니다: 학생별 번호(kvrev)를 올리고 그 번호로 한 줄을 씁니다. 같은 이름의 자료가 있으면 그 줄을 바꿉니다.
"""
import argparse, base64, hashlib, html, json, os, re, secrets, sys, time, unicodedata
from datetime import datetime, timedelta, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent


def sid_of(s):  # hareport.py의 file_id와 같음
    return hashlib.pbkdf2_hmac('sha256', re.sub(r'\s+', '', unicodedata.normalize('NFKC', s).strip()).lower().encode('utf-8'), b'ha-report-id-v1', 200000, dklen=10).hex()


def eintrag(t):  # 자료의 한 줄을 읽고 꼴을 확인
    e = json.loads(t)
    if not re.fullmatch(r'[0-9a-f]{20}', e.get('i', '')) or not re.fullmatch(r'[A-Za-z0-9_-]{43}', e.get('k', '')):
        sys.exit('sperren이 출력한 줄을 그대로 주십시오.')
    return e


def cmd_lock(a):
    from cryptography.hazmat.primitives.ciphers.aead import AESGCM
    t = Path(a.html).read_text(encoding='utf-8-sig')
    name = re.sub(r'\s*\(\d+\)$', '', unicodedata.normalize('NFC', Path(a.html).stem)).strip()
    title = re.search(r'<title>(.*?)</title>', t, re.S)
    desc = a.desc or (lambda m: html.unescape(m.group(1)) if m else name)(re.search(r'<meta name="description" content="([^"]*)"', t))
    if not re.search(r'<(!doctype html|html|head|body)[\s>]', t, re.I):
        sys.exit('HTML 파일이 아닙니다.')
    if '선생님용' in name + (title.group(1) if title else ''):
        sys.exit('선생님용 파일입니다. 정답이 들어 있으므로 학생에게 올리지 않습니다.')
    alt = eintrag(a.eintrag) if a.eintrag else {}
    i, key, iv = alt.get('i') or secrets.token_hex(10), base64.urlsafe_b64decode(alt['k'] + '=') if alt else secrets.token_bytes(32), os.urandom(12)
    ziel = ROOT / 'einzel' / (i + '.bin')
    if alt and not ziel.exists():
        sys.exit('einzel/ 폴더에 그 자료가 없습니다.')
    ziel.write_bytes(iv + AESGCM(key).encrypt(iv, t.encode('utf-8'), i.encode()))
    e = {'i': i, 'k': base64.urlsafe_b64encode(key).decode().rstrip('='), 'd': desc.strip()[:80], 't': alt.get('t') or datetime.now(timezone(timedelta(hours=9))).strftime('%Y-%m-%d'), 'n': alt.get('n') or name}
    print(json.dumps(e, ensure_ascii=False))
    if alt and e['d'] != alt.get('d'):
        print('버튼 아래의 설명이 바뀌었습니다. 이 줄로 sql도 실행하십시오.', file=sys.stderr)


def cmd_sql(a):
    e = eintrag(a.eintrag)
    q = lambda s: "'" + s.replace("'", "''") + "'"
    sid, now, j = q(sid_of(a.id)), int(time.time() * 1000), q(json.dumps(e, ensure_ascii=False, separators=(',', ':')))
    alt = "CASE WHEN json_valid(kv.v) AND json_type(kv.v, '$.l') = 'array' THEN kv.v ELSE '{\"v\":1,\"l\":[]}' END"
    rest = "(SELECT json_group_array(json(x.value)) FROM json_each(%s, '$.l') AS x WHERE json_extract(x.value, '$.n') IS NOT %s)" % (alt, q(e.get('n', '')))
    print("INSERT INTO kvrev (sid, rev, up) VALUES (%s, 1, %d) ON CONFLICT (sid) DO UPDATE SET rev = kvrev.rev + 1, up = excluded.up;" % (sid, now))
    print("INSERT INTO kv (sid, k, v, t, rev, sz) SELECT %s, 'soda-einzel', json_object('v', 1, 'l', json_array(json(%s))), %d, (SELECT rev FROM kvrev WHERE sid = %s), 0 WHERE true "
          "ON CONFLICT (sid, k) DO UPDATE SET v = json_object('v', 1, 'l', json_insert(%s, '$[#]', json(%s))), t = excluded.t, rev = excluded.rev;" % (sid, j, now, sid, rest, j))
    print("UPDATE kv SET sz = length(CAST(v AS BLOB)) WHERE sid = %s AND k = 'soda-einzel';" % sid)


def main():
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    sub = p.add_subparsers(required=True)
    c = sub.add_parser('sperren'); c.add_argument('--html', required=True); c.add_argument('--desc'); c.add_argument('--eintrag'); c.set_defaults(f=cmd_lock)
    c = sub.add_parser('sql'); c.add_argument('--id', required=True); c.add_argument('--eintrag', required=True); c.set_defaults(f=cmd_sql)
    a = p.parse_args(); a.f(a)


if __name__ == '__main__':
    main()
