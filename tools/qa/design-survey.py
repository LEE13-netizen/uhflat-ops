#!/usr/bin/env python3
"""디자인 기준 조사: 지금 화면 CSS에서 실제로 쓰는 색·글자 크기·간격·모서리·단추 높이를 세고, 주요 색 조합의 대비(WCAG)를 잰다.
사용: python3 tools/qa/design-survey.py [--json 결과.json]
- 읽기만 한다. 화면 파일은 바꾸지 않는다. run-all 목록에는 넣지 않았다(Ops가 정함).
- 묶음: OPS = index.html <style> + web/web.css + js/*.js·web/*.js 안의 style="..."·cssText / 야간 검수 = na/index.html 전체(<style>와 JS 안 CSS 문자열).
- 정규식으로 세는 근사치다. CSS 변수 정의(--x: ...)의 값도 센다. light-dark(a,b)는 a를 밝은 화면, b를 어두운 화면 값으로 센다.
"""
import re, sys, json, os, collections

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
rd = lambda p: open(os.path.join(ROOT, p), encoding='utf-8').read()

def ops_text():
    idx = rd('index.html'); i = idx.index('<style>'); j = idx.index('</style>', i)
    parts = [idx[i + 7:j], rd('web/web.css')]
    for d in ('js', 'web'):
        for f in sorted(os.listdir(os.path.join(ROOT, d))):
            if f.endswith('.js'):
                s = rd(f'{d}/{f}')
                parts += re.findall(r'style=\\?"([^"\\]*)', s) + re.findall(r'cssText\s*=\s*["\']([^"\']*)', s)
    return '\n'.join(parts)

def na_text():
    return rd('na/index.html')

PROPS = r'(font-size|font|padding(?:-[a-z]+)?|margin(?:-[a-z]+)?|gap|row-gap|column-gap|border-radius|min-height|height|color|background(?:-color)?|border(?:-[a-z]+)?(?:-color)?|--[a-zA-Z0-9-]+)'
DECL = re.compile(PROPS + r'\s*:\s*([^;{}`"\n]{1,220})')
COLOR = re.compile(r'#[0-9a-fA-F]{3,8}\b|rgba?\([^)]*\)|hsla?\([^)]*\)')
PX = re.compile(r'(-?\d*\.?\d+)(px|rem|em)\b')

def survey(text):
    c = collections.defaultdict(collections.Counter)
    for prop, val in DECL.findall(text):
        val = val.strip()
        for col in COLOR.findall(val):
            c['color'][re.sub(r'\s+', ' ', col.lower())] += 1
        if prop == 'font-size':
            m = PX.search(val)
            if m: c['font-size'][m.group(1) + m.group(2)] += 1
        elif prop == 'font':
            m = re.search(r'(\d*\.?\d+)(px|rem|em)(?:/|\s)', val)
            if m: c['font-size'][m.group(1) + m.group(2)] += 1
        elif prop.startswith(('padding', 'margin', 'gap', 'row-gap', 'column-gap')):
            for n, u in PX.findall(val):
                if u == 'px' and float(n) != 0: c['space'][str(abs(float(n))).rstrip('0').rstrip('.') + 'px'] += 1
        elif prop == 'border-radius':
            m = PX.search(val)
            if m: c['radius'][m.group(1) + m.group(2)] += 1
            elif '999' in val or '50%' in val: c['radius'][val.split()[0]] += 1
        elif prop in ('min-height', 'height'):
            m = PX.search(val)
            if m and m.group(2) == 'px' and 28 <= float(m.group(1)) <= 64: c['ctl-height'][m.group(1) + 'px'] += 1
    c['var-use'] = collections.Counter(re.findall(r'var\((--[a-zA-Z0-9-]+)', text))
    return c

# ---- 대비(WCAG 2.x 상대 휘도) ----
def _hex(h):
    h = h.lstrip('#'); h = ''.join(x * 2 for x in h) if len(h) == 3 else h[:6]
    return tuple(int(h[i:i + 2], 16) / 255 for i in (0, 2, 4))
def _hsl(h, s, l):
    import colorsys; return colorsys.hls_to_rgb(h / 360, l / 100, s / 100)
def rgb(v):
    v = v.strip()
    if v.startswith('#'): return _hex(v)
    m = re.match(r'hsl\(\s*([\d.]+)\s+([\d.]+)%\s+([\d.]+)%', v)
    if m: return _hsl(*map(float, m.groups()))
    raise ValueError(v)
def lum(c):
    f = lambda x: x / 12.92 if x <= 0.03928 else ((x + 0.055) / 1.055) ** 2.4
    r, g, b = map(f, rgb(c)); return 0.2126 * r + 0.7152 * g + 0.0722 * b
def ratio(a, b):
    la, lb = sorted((lum(a), lum(b)), reverse=True); return round((la + 0.05) / (lb + 0.05), 2)

def root_tokens():
    idx = rd('index.html'); m = re.search(r':root\{color-scheme:light dark;(.*?)\n\}', idx, re.S)
    out = {}
    for k, a, b in re.findall(r'(--[a-z-]+):light-dark\(([^,]+),(hsl\([^)]*\)|#[0-9A-Fa-f]+)\)', m.group(1)):
        out[k] = (a.strip(), b.strip())
    return out

PAIRS = [  # (글자, 바탕, 뜻)
    ('--ink', '--bg', '본문/바탕'), ('--ink', '--card', '본문/카드'), ('--muted', '--card', '보조 글자/카드'), ('--muted', '--bg', '보조 글자/바탕'),
    ('--accent', '--card', '주색 글자/카드'), ('--on-accent', '--accent', '주 단추 글자'), ('--accent', '--accent-bg', '주색 글자/주색 연바탕'),
    ('--hot', '--card', '위험 글자/카드'), ('--hot', '--hot-bg', '위험 글자/위험 연바탕'), ('--warn', '--card', '주의 글자/카드'), ('--warn', '--warn-bg', '주의 글자/주의 연바탕'),
    ('--ok', '--card', '정상 글자/카드'), ('--ok', '--ok-bg', '정상 글자/정상 연바탕'), ('--outc', '--card', '파랑 글자/카드'), ('--outc', '--out-bg', '파랑 글자/파랑 연바탕'),
    ('--line', '--card', '선/카드(비글자 3:1)'),
]

def main():
    res = {}
    for name, txt in (('OPS', ops_text()), ('야간검수', na_text())):
        c = survey(txt); res[name] = {k: dict(v.most_common()) for k, v in c.items()}
    tok = root_tokens(); con = []
    for fg, bg, what in PAIRS:
        if fg in tok and bg in tok:
            con.append({'pair': what, 'fg': fg, 'bg': bg, 'light': ratio(tok[fg][0], tok[bg][0]), 'dark': ratio(tok[fg][1], tok[bg][1])})
    con.append({'pair': '흰 글자/위험 바탕(시험 띠·배지)', 'fg': '#fff', 'bg': '--hot', 'light': ratio('#FFFFFF', tok['--hot'][0]), 'dark': ratio('#FFFFFF', tok['--hot'][1])})
    for k, bg in (('객실청소', '#CFE2F3'), ('전체재실', '#00FFFF'), ('재실청소', '#F7CAAC')):
        con.append({'pair': f'검정 글자/청소 유형 {k}', 'fg': '#000', 'bg': bg, 'light': ratio('#000000', bg), 'dark': ratio('#000000', bg)})
    res['tokens'] = tok; res['contrast'] = con
    if '--json' in sys.argv: json.dump(res, open(sys.argv[sys.argv.index('--json') + 1], 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
    for name in ('OPS', '야간검수'):
        r = res[name]; print(f'\n### {name}')
        for k in ('color', 'font-size', 'space', 'radius', 'ctl-height'):
            d = r.get(k, {}); tot = sum(d.values())
            print(f'- {k}: 종류 {len(d)} · 사용 {tot} · 상위 ' + ', '.join(f'{a}×{b}' for a, b in list(d.items())[:14]))
        vu = r.get('var-use', {}); print(f'- var() 사용 {sum(vu.values())} · 상위 ' + ', '.join(f'{a}×{b}' for a, b in list(vu.items())[:12]))
    print('\n### 대비(WCAG, 밝은 화면 / 어두운 화면) — 글자 AA 4.5, 큰 글자·선 3.0')
    for x in con:
        flag = lambda v: '' if v >= 4.5 else (' (큰 글자만)' if v >= 3 else ' (미달)')
        print(f"- {x['pair']}: {x['light']}{flag(x['light'])} / {x['dark']}{flag(x['dark'])}")

if __name__ == '__main__':
    main()
