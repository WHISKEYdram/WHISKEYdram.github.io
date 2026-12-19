#!/usr/bin/env python3
"""notes.json → 위스키별 페이지(w/<slug>/index.html)와 sitemap.xml 생성.
사용: 저장소 맨 위 폴더에서  python3 tools/build.py
"""
import json, math, os, re, shutil, html, datetime
from urllib.parse import quote_plus

SITE = 'https://whiskeydram.github.io'
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
AX = [('fruit', '과일'), ('floral', '꽃·풀'), ('sweet', '단맛'), ('spice', '스파이스'), ('oak', '오크'), ('peat', '피트')]
TIERS = [(10, '인생 위스키'), (9, '탁월'), (8, '매우 좋음'), (7, '좋음'), (6, '무난, 아쉬움'), (5, '실망'), (4, '한 모금이 한계'), (3, '삼키기 힘듦'), (2, '코에서 거부'), (1, '마실 수 없음')]

e = lambda s: html.escape(str(s if s is not None else ''), quote=True)


def tier(v):
    try:
        v = float(v)
    except (TypeError, ValueError):
        return ''
    for t, name in TIERS:
        if v >= t:
            return name
    return TIERS[-1][1]


def age_txt(a):
    a = str(a or '')
    return a + '년' if a.isdigit() else a


def fmt_date(s):
    return s.replace('-', '.') if s else ''


def radar(v, size=240):
    n, c, r = len(AX), size / 2, size / 2 - 30
    def pt(i, k):
        a = -math.pi / 2 + i * 2 * math.pi / n
        return f'{c + r * k * math.cos(a):.1f},{c + r * k * math.sin(a):.1f}'
    s = [f'<svg width="{size}" height="{size}" viewBox="0 0 {size} {size}" role="img" aria-label="플레이버 그래프">']
    for g in range(1, 6):
        s.append(f'<polygon points="{" ".join(pt(i, g / 5) for i in range(n))}" fill="none" stroke="var(--line)"/>')
    for i in range(n):
        x, y = pt(i, 1).split(',')
        s.append(f'<line x1="{c}" y1="{c}" x2="{x}" y2="{y}" stroke="var(--line)"/>')
    vals = [max(0, min(5, float((v or {}).get(k, 0) or 0))) / 5 for k, _ in AX]
    s.append(f'<polygon points="{" ".join(pt(i, k) for i, k in enumerate(vals))}" fill="var(--amb)" fill-opacity=".45" stroke="var(--amb)" stroke-width="2" stroke-linejoin="round"/>')
    for i, (_, l) in enumerate(AX):
        x, y = pt(i, 1.2).split(',')
        s.append(f'<text x="{x}" y="{float(y) + 4:.1f}" text-anchor="middle" font-size="12" fill="var(--mut)">{l}</text>')
    s.append('</svg>')
    return ''.join(s)


def wb_link(n):
    wb = str(n.get('wb') or '').strip()
    if wb:
        if wb.isdigit():
            return f'https://www.whiskybase.com/whiskies/whisky/{wb}', 'Whiskybase에서 보기'
        if wb.startswith('https://www.whiskybase.com/'):
            return wb, 'Whiskybase에서 보기'
    q = n.get('en') or n.get('name') or ''
    return f'https://www.whiskybase.com/search?q={quote_plus(q)}', 'Whiskybase에서 찾기'


CSS = '''
:root{color-scheme:light dark;--bg:light-dark(#ffffff,#16100b);--ink:light-dark(#24160c,#f3e7d8);--mut:light-dark(#6e5a48,#b9a58f);--card:light-dark(#fbf5ec,#221911);--line:light-dark(#eadfcf,#3a2b1e);--amb:light-dark(#c46a17,#9c520f);--acc:light-dark(#9e1b32,#ff8090);--on:#fff8ee}
*{box-sizing:border-box;min-width:0}
html,body{margin:0}
body{background:var(--bg);color:var(--ink);font:16px/1.6 "IBM Plex Sans KR",system-ui,sans-serif;overflow-x:clip}
h1,h2{font-family:"Nanum Myeongjo",serif;font-weight:800;line-height:1.15;margin:0}
a{color:inherit}
.wrap{max-width:900px;margin:0 auto;padding-inline:max(16px,4vw)}
header{background:var(--amb);color:var(--on);padding-block:14px}
header a{text-decoration:none;font-weight:600}
.hero{padding-block:28px 8px;display:grid;grid-template-columns:minmax(0,1fr) auto;gap:16px;align-items:start}
.hero h1{font-size:clamp(28px,6vw,42px)}
.en{color:var(--mut);margin:6px 0 0}
.sc{font-family:"Nanum Myeongjo",serif;font-weight:800;font-size:clamp(44px,10vw,60px);color:var(--acc);line-height:1;text-align:end}
.sc small{display:block;font:14px "IBM Plex Sans KR",sans-serif;color:var(--mut);margin-top:6px}
.facts{display:flex;flex-wrap:wrap;gap:6px;margin:14px 0}
.pill{border:1px solid var(--line);border-radius:999px;padding:2px 10px;font-size:14px}
.by{color:var(--amb);font-weight:600}
.body{display:grid;grid-template-columns:minmax(0,1fr) 260px;gap:24px;padding-block:12px 24px}
@media(max-width:640px){.body{grid-template-columns:minmax(0,1fr)}.body svg{justify-self:center}.hero{grid-template-columns:minmax(0,1fr)}.sc{text-align:start}}
h2{font-size:15px;font-family:"IBM Plex Sans KR",sans-serif;font-weight:600;color:var(--mut);margin:0 0 4px}
.body p{margin:0 0 18px;white-space:pre-wrap}
.wb{display:inline-flex;align-items:center;gap:8px;min-height:44px;padding:0 18px;border-radius:10px;background:var(--ink);color:var(--bg);text-decoration:none;font-weight:600}
.links{display:flex;flex-wrap:wrap;gap:10px;align-items:center;margin-bottom:28px}
.links a.back{min-height:44px;display:inline-flex;align-items:center;padding:0 16px;border:1px solid var(--line);border-radius:10px;text-decoration:none}
nav.pn{display:grid;grid-template-columns:1fr 1fr;gap:10px;border-top:1px solid var(--line);padding-block:20px 48px}
nav.pn a{display:block;padding:12px 14px;border:1px solid var(--line);border-radius:12px;text-decoration:none;background:var(--card)}
nav.pn span{display:block;font-size:13px;color:var(--mut)}
nav.pn .next{text-align:end}
'''


def page(n, prev, nxt):
    url = f'{SITE}/w/{n["slug"]}/'
    score = n.get('score')
    t = tier(score)
    facts = [n.get('cat'), n.get('dist'), n.get('region'), n.get('bottler'), age_txt(n.get('age')), (n.get('abv') + '%') if n.get('abv') else '', n.get('cask'), fmt_date(n.get('date'))]
    facts = [f for f in facts if f]
    secs = [('향 (Nose)', n.get('nose')), ('맛 (Palate)', n.get('palate')), ('피니시 (Finish)', n.get('finish')), ('한줄평·코멘트', n.get('comment'))]
    secs = [s for s in secs if s[1]]
    wb_url, wb_txt = wb_link(n)
    desc_src = (n.get('comment') or n.get('palate') or n.get('nose') or '').replace('\n', ' ')
    desc = f'{n["name"]} 시음 노트 · {score}/10 ({t}). ' + desc_src
    desc = desc[:150] + ('…' if len(desc) > 150 else '')
    title = f'{n["name"]} 시음 노트 {score}/10 | 위스키 시음 노트'
    ld = {
        '@context': 'https://schema.org', '@type': 'Review',
        'itemReviewed': {'@type': 'Product', 'name': n['name'] + (f' ({n["en"]})' if n.get('en') else ''), 'category': 'Whisky'},
        'reviewRating': {'@type': 'Rating', 'ratingValue': score, 'bestRating': 10, 'worstRating': 1},
        'author': {'@type': 'Person', 'name': 'whiskeydram'},
        'reviewBody': desc_src[:500], 'url': url, 'inLanguage': 'ko'
    }
    ld_json = json.dumps(ld, ensure_ascii=False).replace('<', '\\u003c')
    pn = ['<nav class="pn" aria-label="다른 노트">']
    pn.append(f'<a href="../{e(prev["slug"])}/"><span>← 이전 노트</span>{e(prev["name"])}</a>' if prev else '<span></span>')
    pn.append(f'<a class="next" href="../{e(nxt["slug"])}/"><span>다음 노트 →</span>{e(nxt["name"])}</a>' if nxt else '<span></span>')
    pn.append('</nav>')
    return f'''<!DOCTYPE html>
<html lang="ko">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>{e(title)}</title>
<meta name="description" content="{e(desc)}">
<link rel="canonical" href="{url}">
<meta property="og:type" content="article">
<meta property="og:title" content="{e(title)}">
<meta property="og:description" content="{e(desc)}">
<meta property="og:url" content="{url}">
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Nanum+Myeongjo:wght@800&family=IBM+Plex+Sans+KR:wght@400;600&display=swap">
<script type="application/ld+json">{ld_json}</script>
<style>{CSS}</style>
</head>
<body>
<header><div class="wrap"><a href="../../">← 위스키 시음 노트</a></div></header>
<main class="wrap">
  <div class="hero">
    <div>
      <h1>{e(n["name"])}</h1>
      {f'<p class="en">{e(n["en"])}</p>' if n.get("en") else ''}
    </div>
    <div class="sc">{e(f"{float(score):.2f}" if score not in (None, "") else "–")}<small>/10 · {e(t)}</small></div>
  </div>
  <div class="facts"><span class="pill by">주인장</span>{"".join(f'<span class="pill">{e(f)}</span>' for f in facts)}</div>
  <div class="links">
    <a class="wb" href="{e(wb_url)}" target="_blank" rel="noopener">{e(wb_txt)} ↗</a>
    <a class="back" href="../../#rubric">점수 기준 보기</a>
  </div>
  <div class="body">
    <div>{"".join(f"<h2>{h}</h2><p>{e(tx)}</p>" for h, tx in secs) or '<p>아직 적은 메모가 없어요.</p>'}</div>
    <div>{radar(n.get("flavor"))}</div>
  </div>
  {"".join(pn)}
</main>
</body>
</html>
'''


def main():
    notes = json.load(open(os.path.join(ROOT, 'notes.json'), encoding='utf-8'))
    out = os.path.join(ROOT, 'w')
    if os.path.isdir(out):
        shutil.rmtree(out)
    used = set()
    for n in notes:
        if not n.get('slug'):
            base = re.sub(r'[^a-z0-9]+', '-', str(n.get('en') or '').lower()).strip('-') or str(n.get('id'))
            s, i = base, 2
            while s in used or any(m.get('slug') == s for m in notes if m is not n):
                s, i = f'{base}-{i}', i + 1
            n['slug'] = s
        used.add(n['slug'])
    order = sorted(notes, key=lambda n: (str(n.get('date') or ''), n.get('created') or 0), reverse=True)
    for i, n in enumerate(order):
        d = os.path.join(out, n['slug'])
        os.makedirs(d, exist_ok=True)
        prev = order[i - 1] if i > 0 else None
        nxt = order[i + 1] if i + 1 < len(order) else None
        with open(os.path.join(d, 'index.html'), 'w', encoding='utf-8') as f:
            f.write(page(n, prev, nxt))
    today = datetime.date.today().isoformat()
    urls = [f'{SITE}/'] + [f'{SITE}/w/{n["slug"]}/' for n in order]
    sm = ['<?xml version="1.0" encoding="UTF-8"?>', '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">']
    sm += [f'  <url><loc>{u}</loc><lastmod>{today}</lastmod></url>' for u in urls]
    sm.append('</urlset>')
    open(os.path.join(ROOT, 'sitemap.xml'), 'w', encoding='utf-8').write('\n'.join(sm) + '\n')
    print(f'{len(order)} pages, sitemap {len(urls)} urls')


if __name__ == '__main__':
    main()
