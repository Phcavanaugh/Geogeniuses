"""Draws the default "classic" art set. Run from the powerchess folder: python3 tools/make_classic_art.py"""
import os
OUT = 'art/classic/'
os.makedirs(OUT, exist_ok=True)
BASE = '<path d="M20 91 Q20 80 31 78 H69 Q80 80 80 91 Z"/>'
GEM = {'P': '#3f8fc0', 'N': '#3d9168', 'B': '#d98a2b', 'R': '#c4483d', 'Q': '#a8a28f', 'K': '#3d9168'}
SHAPE = {
 'P': '<path d="M42 48 C44 62 36 70 32 78 H68 C64 70 56 62 58 48 Z"/><circle cx="50" cy="33" r="14"/><rect x="35" y="45" width="30" height="7" rx="3.5"/>',
 'R': '<path d="M34 78 L38 44 H62 L66 78 Z"/><path d="M27 18 H38 V27 H45 V18 H55 V27 H62 V18 H73 V38 L64 46 H36 L27 38 Z"/>',
 'B': '<path d="M42 56 C44 66 38 72 33 78 H67 C62 72 56 66 58 56 Z"/><path d="M50 17 C67 29 71 43 60 55 H40 C29 43 33 29 50 17 Z"/><circle cx="50" cy="13" r="5"/><rect x="34" y="53" width="32" height="7" rx="3.5"/><path class="l" d="M55 27 L47 42"/>',
 'N': '<path d="M32 78 C33 62 49 58 47 46 C41 49 36 57 29 55 C21 52 21 45 25 40 L36 26 L36 12 L47 21 C67 21 77 42 70 78 Z"/><path class="l" d="M53 28 C62 34 65 48 63 66"/><circle class="d" cx="41" cy="32" r="3"/>',
 'Q': '<path d="M36 60 C40 70 35 74 32 78 H68 C65 74 60 70 64 60 Z"/><path d="M23 29 L36 48 L38 22 L50 44 L62 22 L64 48 L77 29 L67 61 H33 Z"/><circle cx="22" cy="27" r="4.5"/><circle cx="38" cy="19" r="4.5"/><circle cx="62" cy="19" r="4.5"/><circle cx="78" cy="27" r="4.5"/>',
 'K': '<path d="M46 8 H54 V15 H61 V23 H54 V34 H46 V23 H39 V15 H46 Z"/><path d="M50 40 C43 25 22 28 25 45 C27 55 35 58 36 64 C38 71 35 75 32 78 H68 C65 75 62 71 64 64 C65 58 73 55 75 45 C78 28 57 25 50 40 Z"/><path class="l" d="M50 42 V60 M36 61 Q50 56 64 61"/>',
}
for side, (light, dark, line, inner) in {'w': ('#fffdf6', '#d9cfb9', '#1d2b2c', '#1d2b2c'), 'b': ('#44595a', '#182526', '#0c1516', '#dfe6df')}.items():
    for p, shape in SHAPE.items():
        svg = f'''<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><defs><linearGradient id="g" x1="0" x2="1" y1="0" y2=".25"><stop offset=".25" stop-color="{light}"/><stop offset="1" stop-color="{dark}"/></linearGradient></defs>
<style>.l{{fill:none;stroke:{inner};stroke-width:3;stroke-linecap:round}}.d{{fill:{inner};stroke:none}}</style>
<ellipse cx="50" cy="92" rx="34" ry="5" fill="#000" opacity=".22"/>
<g fill="url(#g)" stroke="{line}" stroke-width="3.2" stroke-linejoin="round">{shape}{BASE}</g>
<path d="M27 86 H73" stroke="{GEM[p]}" stroke-width="5" stroke-linecap="round"/></svg>'''
        open(f'{OUT}{side}{p}.svg', 'w').write(svg)
for side, (body, rim, mark) in {'w': ('#fffdf6', '#2f7a5a', '#2f7a5a'), 'b': ('#22302f', '#0c1516', '#ef6a5b')}.items():
    spikes = ''.join(f'<rect x="46" y="17" width="8" height="14" rx="3" transform="rotate({a} 50 52)"/>' for a in range(0, 360, 45))
    open(f'{OUT}mine-{side}.svg', 'w').write(f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><ellipse cx="50" cy="86" rx="28" ry="5" opacity=".2"/><g fill="{rim}">{spikes}</g><circle cx="50" cy="52" r="24" fill="{body}" stroke="{rim}" stroke-width="5"/><circle cx="50" cy="52" r="9" fill="{mark}"/><path d="M37 43 Q42 36 50 35" stroke="#fff" stroke-opacity=".5" stroke-width="4" stroke-linecap="round" fill="none"/></svg>')
open(OUT + 'ice.svg', 'w').write('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><path d="M14 24 L30 8 H74 L88 26 L91 72 L76 94 H25 L9 74 Z" fill="#8fd0f0" fill-opacity=".52" stroke="#2a6a94" stroke-width="3" stroke-linejoin="round"/><path d="M30 8 L36 26 L14 24 M74 8 L68 28 L88 26 M36 26 H68 M91 72 L72 76 L76 94 M9 74 L28 76 L25 94" fill="none" stroke="#fff" stroke-opacity=".85" stroke-width="2.5" stroke-linejoin="round"/><path d="M22 36 V58 M78 40 V52" stroke="#fff" stroke-opacity=".8" stroke-width="5" stroke-linecap="round"/></svg>')
open(OUT + 'rock.svg', 'w').write('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><path d="M22 34 L44 14 L74 20 L88 48 L78 78 L46 88 L16 68 Z" fill="#8d8878" stroke="#1d2b2c" stroke-width="5" stroke-linejoin="round"/><path d="M44 14 L52 42 L22 34 M52 42 L88 48 M52 42 L46 88" fill="none" stroke="#5d594c" stroke-width="4"/><path d="M44 14 L74 20 L88 48 L52 42 Z" fill="#b7b19d"/></svg>')
