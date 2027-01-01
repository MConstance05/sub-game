# The plan of the boat on a wall: YOU ARE HERE. Drawn from the description, so it is right wherever it hangs: the side of the boat above, this deck from above below it, the bow on the side where it really is
# for whoever stands before it, this compartment in colour, doors, ladders and ways out in green, and a red mark at the very place of the board. It is a print: one picture for each ink, on the sheet with
# the lettering of the room (words.py), all on one quad.
#   youarehere(m, 'silos.1', (x, y, z), facing)      (x, y, z): middle of its back on the wall, 1.55 m over the floor; facing: the turn about y that makes +z look into the room
import numpy as np
from PIL import Image, ImageChops, ImageDraw
from parts import *
import words
W, H = .72, .46; PW, PH = .70, .44 # the board, and the print on it
PX, OVER = 960, 3; S = .655 / 132 # points across the print, drawn so many times larger; metres on the board for a metre of the boat
NAMES = dict(torpedo='TORPEDO', cruise='FWD MISSILES', command='COMMAND', silos='MISSILES', reactor='REACTOR', auxiliary='AUXILIARY', engine='ENGINE')
WHAT = dict(torpedo=['OFFICE, STORES', 'BERTHS', 'TORPEDO ROOM'], cruise=['LADDER', 'FORWARD MISSILES', 'FORWARD MISSILES'], command=['CONTROL', 'MESS, CABINS', 'BERTHS'], silos=['MISSILE ROOM'] * 3, reactor=['PASSAGE', '', ''], auxiliary=['MACHINERY CTRL', 'MACHINERY', 'PUMPS'], engine=['', 'ENGINE ROOM', ''])
LEVELS = [2.9, .35, -2.2]; PAPER, LINE, SOFT, HERE, GREEN, RED = 0xdfe0d6, 0x1f2a30, 0x93a7ab, 0xe3b93a, 0x158046, 0xcc1f16
def outline(b, z): # radius of the outer hull
    h = b['hull']; n, t = h['nose'], h['tail']; r = h['radius']; k = np.clip((n['from'] - z) / n['long'], 0, 1); a = r * np.sqrt(1 - k ** n['bend']); q = np.clip((z - t['from']) / t['long'], 0, 1); return np.minimum(a, r * (1 - t['taper'] * q ** t['bend']))
def youarehere(m, zone, at, facing):
    b = m.boat; no = int(np.argmin(np.abs(np.array(LEVELS) - (at[1] - 1.55)))); room = min(b['rooms'], key=lambda r: abs(np.clip(at[2], r['from'] + .3, r['to'] - .3) - at[2]) + 9 * (zone.split('.')[0] not in (r['id'], {'control': 'command', 'lobby': 'command', 'mess': 'command', 'cabins': 'command', 'bunks': 'command'}.get(r['id']))) * (r['id'] != {'control': 'command', 'lobby': 'command', 'mess': 'command', 'cabins': 'command', 'bunks': 'command'}.get(zone, zone.split('.')[0])))['id']
    way = 1 if -np.sin(facing) > -.01 else -1 # which way the stern lies for whoever looks at it: +1 to the right
    k = PX * OVER / PW; size = (PX * OVER, int(PX * PH / PW) * OVER); ink = {c: Image.new('L', size, 0) for c in ('soft', 'here', 'green', 'line', 'red')}; D = {c: ImageDraw.Draw(i) for c, i in ink.items()}
    X = lambda z: size[0] / 2 + way * z * S * k; Y = lambda y: size[1] / 2 - y * k; poly = lambda c, p, v=255: D[c].polygon([(float(a), float(e)) for a, e in p], fill=v)
    def line(c, a, e, w, v=255): D[c].line([tuple(a), tuple(e)], fill=v, width=int(w * k))
    def text(t, h, x, y, v=255, c='line'): D[c].text((x, y), t, font=words.font(int(h * k / .72)), fill=v, anchor='mm')
    fit = lambda t, h, wide: h * min(1, wide * S * k / words.font(int(h * k / .72)).getlength(t)) # as large as it may be without touching the next one
    # the boat from the side
    y0, R = .060, b['pressure']; zs = np.linspace(-65, 65, 160); r = outline(b, zs); hull = [(X(z), Y(y0 + q * S)) for z, q in zip(zs, r)] + [(X(z), Y(y0 - q * S)) for z, q in zip(zs[::-1], r[::-1])]; s = b['sail']; fin = [(X(s['from']), Y(y0 + 5.9 * S)), (X(s['from'] + 1.6), Y(y0 + s['top'] * S)), (X(s['to'] - .8), Y(y0 + s['top'] * S)), (X(s['to']), Y(y0 + 5.9 * S))]
    poly('soft', fin); poly('soft', hull); D['line'].line(hull + hull[:1], fill=255, width=int(.0009 * k)); D['line'].line(fin, fill=255, width=int(.0009 * k))
    pr = lambda z: max(.01, min(R['radius'] * np.sqrt(1 - (1 - np.clip(min(z - R['from'], R['to'] - z) / R['cap'], 0, 1)) ** 2), float(outline(b, np.array(z))) - b['hull']['gap']))
    for q in b['rooms']:
        zz = np.linspace(q['from'] + (.01 if q['id'] == 'torpedo' else .0), q['to'], 60); p = [(X(z), Y(y0 + pr(z) * S * .97)) for z in zz] + [(X(z), Y(y0 - pr(z) * S * .97)) for z in zz[::-1]]; poly('soft', p, 0); q['id'] == room and poly('here', p); D['line'].line(p + p[:1], fill=255, width=int(.0011 * k))
        mid = (q['from'] + q['to']) / 2; h = fit(NAMES[q['id']], .0115, q['to'] - q['from'] - 1); yy = Y(y0 + 9.3 * S) if not (s['from'] - 2 < mid < s['to'] + 2) else Y(y0 - 8.6 * S); text(NAMES[q['id']], h, X(mid), yy)
    for f in b['floors']: line('line', (X(f['from'] + .2), Y(y0 + f['y'] * S)), (X(f['to'] - .2), Y(y0 + f['y'] * S)), .0009)
    for l in b['ladders']: line('green', (X(l['at'][1]), Y(y0 + min(l['joins']) * S)), (X(l['at'][1]), Y(y0 + (max(l['joins']) + .9) * S)), .0026)
    for t in b['trunks']: t['id'] != 'loading' and line('green', (X(t['at'][1]), Y(y0 + t['from'] * S)), (X(t['at'][1]), Y(y0 + t['to'] * S)), .0036)
    # this deck from above, wider than it is: what lies to either side has to be seen
    y1, e = -.098, 1.9; half = lambda z: float(np.sqrt(max(0, pr(z) ** 2 - LEVELS[no] ** 2))); V = lambda x: Y(y1 + way * x * S * e); full = half(0) # starboard is right of whoever looks to the bow
    for q in b['rooms']:
        zz = np.linspace(q['from'] + .01, q['to'] - .01, 60); p = [(X(z), V(-half(z))) for z in zz] + [(X(z), V(half(z))) for z in zz[::-1]]; q['id'] == room and poly('here', p); D['line'].line(p + p[:1], fill=255, width=int(.0012 * k)); w = WHAT[q['id']][no]
        if w: h = fit(w, .0125, q['to'] - q['from'] - 1); text(w, h, X((q['from'] + q['to']) / 2), Y(y1 - full * S * e - .011))
        else: poly('soft', p)
    for d in b['doors']:
        if abs(d['at'][1] - LEVELS[no]) < .1 and d['kind'] == 'hatch': line('line', (X(d['at'][2]), V(-.9)), (X(d['at'][2]), V(.9)), .003, 0); line('green', (X(d['at'][2]), V(-.9)), (X(d['at'][2]), V(.9)), .0036)
    for l in b['ladders']: u = .0042 * k; x, y = X(l['at'][1]), V(l['at'][0]); LEVELS[no] in l['joins'] and D['green'].rectangle((x - u, y - u, x + u, y + u), fill=255)
    for t in b['trunks']: u = .005 * k; x, y = X(t['at'][1]), V(t['at'][0]); no == 0 and t['id'] != 'loading' and D['green'].ellipse((x - u, y - u, x + u, y + u), fill=255)
    for x, y in ((X(at[2]), Y(y0 + (LEVELS[no] + 1.1) * S)), (X(at[2]), V(np.clip(at[0], .7 - full, full - .7)))): # you
        for c in ('soft', 'here', 'green', 'line'): u = .0078 * k; D[c].ellipse((x - u, y - u, x + u, y + u), fill=0)
        u = .006 * k; D['red'].ellipse((x - u, y - u, x + u, y + u), fill=255)
    D['line'].rectangle((0, 0, size[0], .046 * k), fill=255); text(f'DECK {no + 1}   FRAME {int(round((at[2] - R["from"]) / R["step"]))}   YOU ARE HERE', .024, size[0] / 2, .0235 * k, 0)
    low = Y(-PH / 2 + .017); text('BOW', .015, X(-way * way * 60), low); text('STERN', .015, X(59), low); u = .0048 * k; x = size[0] / 2 - .125 * k; D['red'].ellipse((x - u, low - u, x + u, low + u), fill=255); text('YOU', .0125, x + .022 * k, low); x += .07 * k; D['green'].rectangle((x - u, low - u, x + u, low + u), fill=255); text('DOOR, LADDER, WAY OUT', .0125, x + .083 * k, low); [D['line'].line(((a, .0), (a, size[1])), fill=255, width=int(.0014 * k)) for a in (0, size[0] - 1)]; D['line'].line(((0, size[1] - 1), (size[0], size[1] - 1)), fill=255, width=int(.0014 * k))
    full_ = (PX, size[1] // OVER)
    with m.push(at, ('y', facing)):
        m.box(W, H, .008, 0x4a565b, 'plastic', r=.0035, at=(0, 0, .004)); m.box(PW + .001, PH + .001, .002, PAPER, 'gloss', r=.0008, at=(0, 0, .0084))
        for sx in (-1, 1):
            for sy in (-1, 1):
                with m.push((sx * (W / 2 - .0055), sy * (H / 2 - .0055), .008), ('x', np.pi / 2)): m.rod(.004, .003, K['steel'], 'steel', n=8)
        for c, col, part in (('soft', SOFT, 2), ('here', HERE, 2), ('green', GREEN, 1), ('line', LINE, 1), ('red', RED, 2)): m.print(ink[c].resize((full_[0] // part, full_[1] // part), Image.LANCZOS), PW, PH, at=(0, 0, .0102), ink=col)
