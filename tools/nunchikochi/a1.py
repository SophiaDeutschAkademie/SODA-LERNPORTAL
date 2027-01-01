"""A1 · A2 단어장은 한 벌(a12)이라, A1 자료(읽기 · 듣기 · 대화 · 쓰기 · 문법 1–11과)에 나온 횟수로 A1 낱말을 가립니다.
make(R, LW)는 낱말 하나를 받아 나온 횟수를 돌려주는 함수를 줍니다. 2번 이상이면 A1, 아니면 A2입니다(build.py의 words)."""
import json,re,collections
def toks(s): return re.findall(r"[A-Za-zÄÖÜäöüß]+",s or "")
def make(R,LW):
    T=collections.Counter()
    for r in R["lese"]["A1"]:
        for p in r["paragraphs"]: T.update(toks(p["de"]))
    for it in R["hoer"]:
        if it["id"].startswith("a1-"):
            for l in it["lines"]: T.update(toks(l["text"]))
    for d in R["dialog"]["A1"]:
        for t in d["turns"]: T.update(toks(t["de"]))
    for s in R["schreib"]:
        if s["level"]=="A1":
            for x in s["muster"]["de"]: T.update(toks(x))
            for g in s["redemittel"]:
                for it in g["items"]: T.update(toks(it[0]))
    for i in range(1,12):
        h=json.load(open(f"{LW}grammatik/lessons/L{i:02d}.json",encoding="utf-8"))
        T.update(toks(re.sub(r"<[^>]+>"," ",h)))
    low=collections.Counter()
    for k,v in T.items(): low[k.lower()]+=v
    W={w["i"]:w for w in R["words"]["a12"]}
    def a1(w):
        de=w["de"]; pos=re.search(r"\[([^\]]*)\]",w["ko"]); pos=pos.group(1) if pos else ""
        b=re.sub(r"\(.*?\)","",de); b=re.split(r" / | \+ |,",b)[0].strip()
        b=re.sub(r"^(der|die|das|sich|der/die) ","",b).strip()
        if pos.startswith("동사"):
            v=b.replace("|","").split()[0]; base=b.split("|")[-1].split()[0]
            st=re.sub(r"(en|n)$","",base)
            if low[v.lower()]: return low[v.lower()]
            if "|" in b: return 0 if not low[re.sub(r'\W','',v).lower()] else 1
            return sum(c for k,c in low.items() if k.startswith(st.lower()) and len(k)<=len(st)+3) if len(st)>2 else 0
        ws=b.split()
        if len(ws)>1: return 1 if all(low[x.lower()] for x in ws) else 0
        return T[b] or low[b.lower()] if b else 0
    return a1
