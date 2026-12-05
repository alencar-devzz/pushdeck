# Desenha a logo do Pushdeck e gera TODOS os icones (web/PWA + Android).
# Uso local:  python3 scripts/make-icons.py      (precisa de: pip install pillow)
# No CI roda depois de "cap add android" e tambem monta o icone adaptativo.
import os, glob
from PIL import Image, ImageDraw, ImageFilter

C1, C2, C3 = (10, 132, 255), (110, 80, 255), (191, 90, 242)   # azul -> indigo -> roxo
BIG = 2048                                                       # area de desenho (supersampling)


def lerp(a, b, t):
    return tuple(int(a[i] + (b[i] - a[i]) * t) for i in range(3))


def gradient(n):
    """Fundo em diagonal azul -> indigo -> roxo."""
    im = Image.new('RGB', (n, n))
    out = im.load()
    for y in range(n):
        for x in range(n):
            t = (x + y) / (2 * n - 2)
            out[x, y] = lerp(C1, C2, t / .6) if t < .6 else lerp(C2, C3, (t - .6) / .4)
    return im


def stroke(d, pts, w, fill):
    """Polilinha grossa com pontas e juncoes redondas."""
    for a, b in zip(pts, pts[1:]):
        d.line([a, b], fill=fill, width=w)
    r = w / 2
    for x, y in pts:
        d.ellipse([x - r, y - r, x + r, y + r], fill=fill)


def glyph(n, scale=1.0):
    """Mascara L (n x n) com a seta + deck. scale reduz o desenho (zona segura)."""
    S = BIG
    m = Image.new('L', (S, S), 0)
    d = ImageDraw.Draw(m)
    k = S / 1024 * scale
    o = S * (1 - scale) / 2

    def P(x, y):
        return (o + x * k, o + y * k)

    w = int(58 * k)
    stroke(d, [P(512, 640), P(512, 232)], w, 255)                      # haste da seta
    stroke(d, [P(352, 392), P(512, 232), P(672, 392)], w, 255)         # ponta da seta
    stroke(d, [P(300, 730), P(724, 730)], w, 255)                      # deck: carta da frente
    stroke(d, [P(372, 836), P(652, 836)], w, 150)                      # deck: carta de tras
    return m.resize((n, n), Image.LANCZOS)


def shape_mask(n, kind, radius=.2237):
    S = BIG
    m = Image.new('L', (S, S), 0)
    dr = ImageDraw.Draw(m)
    if kind == 'circle':
        dr.ellipse([0, 0, S - 1, S - 1], fill=255)
    else:
        dr.rounded_rectangle([0, 0, S - 1, S - 1], radius=int(S * radius), fill=255)
    return m.resize((n, n), Image.LANCZOS)


def sombra(n, scale):
    gm = glyph(n, scale)
    sh = Image.new('L', (n, n), 0)
    sh.paste(gm, (0, max(1, int(n * .012))))
    sh = sh.filter(ImageFilter.GaussianBlur(n * .012)).point(lambda v: int(v * .35))
    return gm, sh


def compose(n, scale=1.0, shape='square'):
    """Icone n x n. shape: square (sem recorte), round (cantos), circle."""
    bg = gradient(n)
    hl = Image.new('L', (n, n), 0)
    ImageDraw.Draw(hl).ellipse([-n * .2, -n * .75, n * 1.2, n * .45], fill=40)
    bg.paste((255, 255, 255), mask=hl.filter(ImageFilter.GaussianBlur(n * .08)))
    gm, sh = sombra(n, scale)
    bg.paste((8, 20, 70), mask=sh)
    bg.paste((255, 255, 255), mask=gm)
    im = bg.convert('RGBA')
    if shape in ('round', 'circle'):
        im.putalpha(shape_mask(n, shape))
    return im


def fundo(n):
    return gradient(n)


def foreground(n):
    """Camada de frente do icone adaptativo (transparente; glifo na zona segura)."""
    gm, sh = sombra(n, .61)
    im = Image.new('RGBA', (n, n), (0, 0, 0, 0))
    s = Image.new('RGBA', (n, n), (8, 20, 70, 255)); s.putalpha(sh); im.alpha_composite(s)
    w = Image.new('RGBA', (n, n), (255, 255, 255, 255)); w.putalpha(gm); im.alpha_composite(w)
    return im


# ---------------- web / PWA ----------------
os.makedirs('icons', exist_ok=True)
compose(512, .78, 'round').save('icons/icon-512.png')
compose(192, .78, 'round').save('icons/icon-192.png')
compose(512, .62, 'square').convert('RGB').save('icons/maskable-512.png')       # zona segura
compose(180, .74, 'square').convert('RGB').save('icons/apple-touch-icon.png')   # iOS arredonda sozinho
compose(1024, .78, 'round').save('icons/logo-1024.png')
print('icones web ok')

# ---------------- Android (so se a pasta android existir) ----------------
res = 'android/app/src/main/res'
if os.path.isdir(res):
    for d in glob.glob(res + '/mipmap-anydpi*'):            # remove icone adaptativo padrao do Capacitor
        for f in glob.glob(d + '/*'):
            os.remove(f)
        os.rmdir(d)
    legacy = {'mdpi': 48, 'hdpi': 72, 'xhdpi': 96, 'xxhdpi': 144, 'xxxhdpi': 192}
    adapt = {'mdpi': 108, 'hdpi': 162, 'xhdpi': 216, 'xxhdpi': 324, 'xxxhdpi': 432}
    for dens in legacy:
        d = f'{res}/mipmap-{dens}'
        os.makedirs(d, exist_ok=True)
        compose(legacy[dens], .78, 'round').save(f'{d}/ic_launcher.png')
        compose(legacy[dens], .70, 'circle').save(f'{d}/ic_launcher_round.png')
        foreground(adapt[dens]).save(f'{d}/ic_launcher_foreground.png')
        fundo(adapt[dens]).save(f'{d}/pd_launcher_bg.png')
    v26 = f'{res}/mipmap-anydpi-v26'
    os.makedirs(v26, exist_ok=True)
    xml = ('<?xml version="1.0" encoding="utf-8"?>\n'
           '<adaptive-icon xmlns:android="http://schemas.android.com/apk/res/android">\n'
           '    <background android:drawable="@mipmap/pd_launcher_bg"/>\n'
           '    <foreground android:drawable="@mipmap/ic_launcher_foreground"/>\n'
           '</adaptive-icon>\n')
    for n in ('ic_launcher.xml', 'ic_launcher_round.xml'):
        open(f'{v26}/{n}', 'w').write(xml)
    print('icones android ok (adaptativo + legado)')
