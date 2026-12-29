#!/usr/bin/env python3
"""수업 노트에 쓰는 글꼴 묶음(schrift/*.woff2)을 만듭니다. 이미 만들어 두었으므로 글꼴을 바꾸거나 글자를 더할 때만 씁니다.

  python3 tools/notiz/schrift.py ../SODA-Lehrwerk

한글은 SODA-Lehrwerk의 assets/pretendard.css가 가리키는 Pretendard 조각에서 KS X 1001의 글자(와 ‘설렜다’의 렜)만 모으고, 로마자는 시스템 글꼴 Inter(apt install fonts-inter)와 Lora(Google Fonts)를 씁니다.
모두 굵기가 고정된 TrueType입니다. 가변 글꼴이나 CFF를 그대로 쓰면 Chrome이 PDF에 Type 3로 넣어 글자가 거칠어지고 파일이 커집니다. 셋 다 SIL Open Font License 1.1입니다(schrift/OFL.txt).
필요한 것: pip install fonttools (brotli 모듈이 없으면 node로 대신합니다)
"""
import glob, io, os, re, subprocess, sys, types

HIER = os.path.dirname(os.path.abspath(__file__)); Z = os.path.join(HIER, 'schrift')
LATEIN = ''.join(map(chr, [*range(0x20, 0x7f), *range(0xa0, 0x180), *range(0x2010, 0x2028), 0x202f, 0x2030, 0x2032, 0x2033, 0x2039, 0x203a, 0x2044, 0x20ac, 0x2190, 0x2191, 0x2192, 0x2193, 0x2212, 0x2248, 0x2260, 0x2264, 0x2265]))
KOREAN = ''.join(c for c in map(chr, range(0xac00, 0xd7a4)) if len(c.encode('euc_kr', 'ignore')) == 2) + '렜' + '、。〈〉《》「」『』【】〔〕～' + ''.join(map(chr, range(0x3131, 0x3164)))


def brotli():
    try: import brotli as b; return b  # noqa
    except ImportError: pass
    m = types.ModuleType('brotli'); m.error = type('error', (Exception,), {}); m.MODE_FONT = 2; m.MODE_GENERIC = 0; m.MODE_TEXT = 1
    def node(f, d): return subprocess.run(['node', '-e', 'const z=require("zlib"),c=[];process.stdin.on("data",d=>c.push(d));process.stdin.on("end",()=>process.stdout.write(z.%s(Buffer.concat(c))))' % f], input=bytes(d), capture_output=True, check=True).stdout
    m.decompress = lambda d: node('brotliDecompressSync', d); m.compress = lambda d, **k: node('brotliCompressSync', d); sys.modules['brotli'] = m; return m


def main(lehrwerk):
    brotli()
    from fontTools import subset
    from fontTools.merge import Merger
    from fontTools.pens.cu2quPen import Cu2QuPen
    from fontTools.pens.ttGlyphPen import TTGlyphPen
    from fontTools.ttLib import TTFont, newTable
    from fontTools.varLib import instancer
    os.makedirs(Z, exist_ok=True)

    def teil(f, z, feat):
        o = subset.Options(); o.layout_features = feat; o.notdef_outline = o.glyph_names = True; o.hinting = False; o.drop_tables += ['vhea', 'vmtx', 'VORG', 'BASE', 'DSIG', 'STAT', 'MVAR']
        s = subset.Subsetter(o); s.populate(unicodes=[ord(c) for c in z]); s.subset(f)

    def truetype(f):
        gs, order, gl = f.getGlyphSet(), f.getGlyphOrder(), {}
        for n in order: p = TTGlyphPen(gs); gs[n].draw(Cu2QuPen(p, .6, reverse_direction=True)); gl[n] = p.glyph()
        f['loca'] = newTable('loca'); g = f['glyf'] = newTable('glyf'); g.glyphOrder, g.glyphs = order, gl
        m = f['maxp']; m.tableVersion = 0x00010000
        for k in 'maxTwilightPoints maxStorage maxFunctionDefs maxInstructionDefs maxStackElements maxSizeOfInstructions maxComponentElements maxPoints maxContours maxCompositePoints maxCompositeContours maxComponentDepth'.split(): setattr(m, k, 0)
        m.maxZones = 1; p = f['post']; p.formatType, p.extraNames, p.mapping, p.glyphOrder = 2.0, [], {}, order
        for t in ('CFF ', 'CFF2', 'VORG'):
            if t in f: del f[t]
        f.sfntVersion = '\000\001\000\000'
        for n in order:
            if hasattr(gl[n], 'recalcBounds'): gl[n].recalcBounds(g)

    def sichern(f, fam, w, datei):
        for r in f['name'].names:
            if r.nameID in (1, 16): r.string = fam
            if r.nameID == 4: r.string = '%s %d' % (fam, w)
            if r.nameID == 6: r.string = '%s-%d' % (fam.replace(' ', ''), w)
            if r.nameID in (2, 17): r.string = 'Regular'
        f.flavor = 'woff2'; f.save(os.path.join(Z, datei)); print(datei, os.path.getsize(os.path.join(Z, datei)) // 1024, 'KB', len(f.getBestCmap()))

    for w, n in ((400, 'Regular'), (500, 'Medium'), (600, 'SemiBold'), (700, 'Bold'), (800, 'ExtraBold')):
        f = TTFont('/usr/share/fonts/opentype/inter/Inter-%s.otf' % n); teil(f, LATEIN, ['kern', 'locl', 'ccmp']); truetype(f); sichern(f, 'SODA Sans', w, 'inter-%d.woff2' % w)
    for w in (400, 500, 600, 700):
        f = instancer.instantiateVariableFont(TTFont(glob.glob('/usr/share/fonts/**/Lora-Variable.ttf', recursive=True)[0]), {'wght': w}); teil(f, LATEIN, ['kern', 'locl', 'ccmp']); sichern(f, 'SODA Serif', w, 'lora-%d.woff2' % w)

    A = os.path.join(lehrwerk, 'assets')
    def lesen(p): # 체크아웃하지 않은 복사본이면 git에서 읽는다
        q = os.path.join(A, p)
        return open(q, 'rb').read() if os.path.exists(q) else subprocess.run(['git', '-C', lehrwerk, 'show', 'HEAD:assets/' + p], capture_output=True, check=True).stdout
    css = lesen('pretendard.css').decode(); P = []
    for m in re.finditer(r'src:url\("(fonts/[^"]+)"\)[^;]*;unicode-range:([^}]+)\}', css):
        r = [(int(a, 16), int(b or a, 16)) for a, _, b in (t.strip()[2:].partition('-') for t in m.group(2).split(','))]
        z = ''.join(c for c in KOREAN if any(a <= ord(c) <= b for a, b in r))
        if z: P.append((lesen(m.group(1)), z))
    import tempfile
    for w in (400, 500, 600, 700):
        with tempfile.TemporaryDirectory() as t:
            L = []
            for i, (roh, z) in enumerate(P):
                f = TTFont(io.BytesIO(roh)); f.flavor = None; teil(f, z, []); f = instancer.instantiateVariableFont(f, {'wght': w})
                for q in ('GSUB', 'GPOS', 'GDEF', 'HVAR', 'avar'):
                    if q in f: del f[q]
                L.append(os.path.join(t, '%d.ttf' % i)); f.save(L[-1])
            f = Merger().merge(L); sichern(f, 'SODA Hangul', w, 'pretendard-%d.woff2' % w)


if __name__ == '__main__':
    if len(sys.argv) != 2: sys.exit(__doc__)
    main(sys.argv[1])
