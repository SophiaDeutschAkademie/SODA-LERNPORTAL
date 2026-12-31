"""시험용 학습 포탈 파일 만들기: 관리자 파일 하나(role admin)와 학생 파일 하나. 학습 포탈 tools/hareport.py와 같은 형식입니다.
사용: python3 -I gen-files.py <출력 폴더(data)> <정보 json 경로>
"""
import base64, hashlib, json, os, re, sys, unicodedata
from cryptography.hazmat.primitives.ciphers.aead import AESGCM
from cryptography.hazmat.primitives.kdf.pbkdf2 import PBKDF2HMAC
from cryptography.hazmat.primitives import hashes


def file_id(s):
    n = re.sub(r'\s+', '', unicodedata.normalize('NFKC', s).strip()).lower()
    return hashlib.pbkdf2_hmac('sha256', n.encode('utf-8'), b'ha-report-id-v1', 200000, dklen=10).hex()


def seal(obj, pw, sid):
    salt, iv = os.urandom(16), os.urandom(12)
    key = PBKDF2HMAC(algorithm=hashes.SHA256(), length=32, salt=salt, iterations=600000).derive(unicodedata.normalize('NFKC', pw.strip()).encode())
    return salt + iv + AESGCM(key).encrypt(iv, json.dumps(obj, ensure_ascii=False).encode(), sid.encode()), key


out_dir, info_path = sys.argv[1], sys.argv[2]
os.makedirs(out_dir, exist_ok=True)
stu = [('김하늘', 'B1', 'Test12345Abcdefghjkm'), ('박서준', 'A2', 'Test22345Abcdefghjkm'), ('이도윤', 'B2', 'Test32345Abcdefghjkm'), ('최지우', 'GRAMMATIK', 'Test42345Abcdefghjkm')]
people = [('시험관리자', 'Admin2345Abcdefghjkm', {'role': 'admin', 'name': '시험관리자', 'students': [
    {'id': n, 'fid': file_id(n), 'name': n, 'level': l, 'password': p, 'added': '2026-10-01', **({'hold': '2026-12-20'} if n == '최지우' else {})} for n, l, p in stu], 'decoys': []})]
people += [(n, p, {'name': n, 'level': l, 'exams': [], 'reports': [], 'voka': []}) for n, l, p in stu]
info = {}
for name, pw, obj in people:
    sid = file_id(name)
    blob, key = seal(obj, pw, sid)
    open(os.path.join(out_dir, sid + '.bin'), 'wb').write(blob)
    info[name] = {'pw': pw, 'sid': sid, 'k': base64.b64encode(key).decode()}
json.dump(info, open(info_path, 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
