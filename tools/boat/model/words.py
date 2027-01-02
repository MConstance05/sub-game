# All lettering of a room on one picture (white on clear), and a quad for each word. pip install pillow fonttools brotli; the font is Barlow Condensed (OFL) from node_modules
import io, os, numpy as np
from PIL import Image, ImageDraw, ImageFont
HERE = os.path.dirname(os.path.abspath(__file__)); FONT = os.path.join(HERE, '../../../node_modules/@fontsource/barlow-condensed/files/barlow-condensed-latin-600-normal.woff2')
def font(size, known={}):
    if size in known: return known[size]
    from fontTools.ttLib import TTFont
    f = TTFont(FONT); f.flavor = None; b = io.BytesIO(); f.save(b); b.seek(0); known[size] = ImageFont.truetype(b, size); return known[size]
def sheet(words, width=2048):
    """Returns the picture and for each word its corners (4, 3), mapping (4, 2), ink and back"""
    prints = [w for w in words if 'im' in w]; words = [w for w in words if 'im' not in w]; groups = {}
    for w in words: px = 26 if w['h'] < .012 else 38 if w['h'] < .03 else 60; groups.setdefault((px, w['text']), []).append(w)
    fonts = {}; place = {}; x = y = 2; row = 0
    for (px, text) in sorted(groups, key=lambda k: (-k[0], k[1])):
        f = fonts.setdefault(px, font(px)); wd = int(f.getlength(text)) + 8; hg = int(px * 1.05) + 6
        if x + wd > width - 2: x = 2; y += row + 2; row = 0
        place[(px, text)] = (x, y, wd, hg); x += wd + 2; row = max(row, hg)
    spots, same = [], {}
    for w in sorted(prints, key=lambda w: -w['im'].size[1]): # pictures in one ink, below the lettering; the same one is kept once
        wd, hg = w['im'].size; k = (w['im'].size, w['im'].tobytes())
        if k in same: spots.append((w, *same[k])); continue
        if x + wd > width - 2: x = 2; y += row + 2; row = 0
        same[k] = (x, y, wd, hg); spots.append((w, x, y, wd, hg)); x += wd + 2; row = max(row, hg)
    height = 2 ** int(np.ceil(np.log2(y + row + 2))); im = Image.new('L', (width, height), 0); d = ImageDraw.Draw(im); out = []
    for key, (x, y, wd, hg) in place.items():
        d.text((x + 4, y + hg / 2), key[1], font=fonts[key[0]], fill=255, anchor='lm')
        for w in groups[key]:
            q = w['o']; mid = q.mean(0); a, b = q[1] - q[0], q[3] - q[0]; H = w['h'] * hg / (key[0] * .72); W = H * wd / hg; out.append((np.array([mid - a * W / 2 - b * H / 2, mid + a * W / 2 - b * H / 2, mid + a * W / 2 + b * H / 2, mid - a * W / 2 + b * H / 2]), np.array([[x, y + hg], [x + wd, y + hg], [x + wd, y], [x, y]]) / [width, height], w['ink'], w['back'], w.get('tag', 0)))
    spots = {id(w): q for w, *q in spots}
    for w in prints: x, y, wd, hg = spots[id(w)]; im.paste(w['im'], (x, y)); out.append((w['o'], np.array([[x, y + hg], [x + wd, y + hg], [x + wd, y], [x, y]]) / [width, height], w['ink'], None, w.get('tag', 0)))
    return im, out
