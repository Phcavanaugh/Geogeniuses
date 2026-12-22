"""Carved stone panels, board frame and backdrop. Run from the powerchess folder: python3 tools/make_ui_art.py"""
from playwright.sync_api import sync_playwright
from PIL import Image, ImageFilter, ImageEnhance, ImageDraw
import io, numpy as np
OUT = 'art/ui/'
def poly(i, c, w=240, h=160): return f'{i+c},{i} {w-i-c},{i} {w-i},{i+c} {w-i},{h-i-c} {w-i-c},{h-i} {i+c},{h-i} {i},{h-i-c} {i},{i+c}'
def slab(face1, face2, trim, line, glow='#fff', hole=False):
    gem = ''.join(f'<path d="M{x} {y-7} L{x+7} {y} L{x} {y+7} L{x-7} {y} Z" fill="url(#t)" stroke="{line}" stroke-width="1.5"/><path d="M{x} {y-7} L{x} {y+7} L{x-7} {y} Z" fill="#fff" opacity=".35"/>' for x in (17, 223) for y in (17, 143)) if hole else ''
    mask = '<mask id="m"><rect width="240" height="160" fill="#fff"/><rect x="29" y="29" width="182" height="102" fill="#000"/></mask>' if hole else ''
    return f'''<svg xmlns="http://www.w3.org/2000/svg" width="240" height="160"><defs>{mask}
<linearGradient id="f" x2="0" y2="1"><stop stop-color="{face1}"/><stop offset="1" stop-color="{face2}"/></linearGradient>
<linearGradient id="t" x2=".6" y2="1"><stop stop-color="{trim[0]}"/><stop offset=".45" stop-color="{trim[1]}"/><stop offset=".55" stop-color="{trim[2]}"/><stop offset="1" stop-color="{trim[1]}"/></linearGradient>
<filter id="s" x="0" y="0" width="1" height="1"><feTurbulence type="fractalNoise" baseFrequency=".03 .045" numOctaves="5" seed="4" result="n"/><feDiffuseLighting in="n" surfaceScale="2.6" diffuseConstant="1.12" lighting-color="#fff" result="l"><feDistantLight azimuth="235" elevation="58"/></feDiffuseLighting><feComposite in="SourceGraphic" in2="l" operator="arithmetic" k1="1" k2=".06" result="c"/><feComposite in="c" in2="SourceAlpha" operator="in"/></filter></defs>
<g {'mask="url(#m)"' if hole else ''}><polygon points="{poly(1,13)}" fill="{line}"/><polygon points="{poly(3,12.5)}" fill="url(#t)"/><polygon points="{poly(8,11)}" fill="{line}"/>
<polygon points="{poly(10,10.5)}" fill="url(#f)" filter="url(#s)"/>
<polyline points="11,{160-21} 11,21 21,11 {240-21},11" fill="none" stroke="{glow}" stroke-opacity=".5" stroke-width="2"/><polyline points="229,21 229,139 219,149 21,149" fill="none" stroke="#000" stroke-opacity=".35" stroke-width="2.5"/></g>
{'<rect x="28" y="28" width="184" height="104" fill="none" stroke="'+line+'" stroke-width="3"/><rect x="26" y="26" width="188" height="108" fill="none" stroke="url(#t)" stroke-width="2"/>' if hole else ''}{gem}</svg>'''
GOLD, BRONZE = ('#ffe6a1', '#d49a35', '#8f5a17'), ('#e6a56b', '#a9622f', '#5d3015')
SLABS = {'light': slab('#efe3c8', '#cdbb96', GOLD, '#3b2a14'), 'dark': slab('#40524f', '#22302f', BRONZE, '#0b1213', '#a9c4bd'),
         'ember': slab('#d2502a', '#8c2417', GOLD, '#2b0d08', '#ffcf9a'), 'frame': slab('#40524f', '#22302f', BRONZE, '#0b1213', '#a9c4bd', True)}
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox']); g = b.new_page(viewport={'width': 240, 'height': 160}, device_scale_factor=2)
    for n, svg in SLABS.items():
        g.set_content(f'<body style="margin:0">{svg}'); im = Image.open(io.BytesIO(g.screenshot(omit_background=True))); im.save(OUT + n + '.webp', quality=92)
    b.close()
# backdrop for the game screen: the battle scene, far out of focus at dusk
c = Image.open('art/battle/cover.webp').convert('RGB').crop((230, 60, 970, 1200)).resize((420, 760)).filter(ImageFilter.GaussianBlur(22))
a = np.array(c).astype(np.float32); y = np.linspace(0, 1, 760)[:, None, None]; tint = np.array([44, 54, 84]) * (1 - y) + np.array([24, 22, 26]) * y
Image.fromarray((a * .5 + tint * .55).clip(0, 255).astype('uint8')).save(OUT + 'backdrop.webp', quality=80)
Image.open('art/battle/spit-hit.webp').crop((768, 0, 1024, 256)).resize((160, 160)).save(OUT + 'spit.webp', quality=88)
