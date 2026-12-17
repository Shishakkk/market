"""Generate crisp local SVG artwork for the VOLT store.

All product art is vector and self-contained, so the storefront works offline.
Run: python tools/generate_media.py
"""

from __future__ import annotations

import math
import pathlib

ROOT = pathlib.Path(__file__).resolve().parent.parent
OUT = ROOT / "web" / "public" / "media"
PRODUCTS = OUT / "products"

INK = "#1b1e1b"
INK_2 = "#2a2e2a"
PAPER = "#f7f3e9"
SILVER = "#d8d3c6"
STEEL = "#9ba19a"


def defs(uid: str, accent: str) -> str:
    return f"""
<defs>
  <linearGradient id="screen-{uid}" x1="0" y1="0" x2="1" y2="1">
    <stop offset="0" stop-color="{accent}"/>
    <stop offset="0.55" stop-color="#2c3133"/>
    <stop offset="1" stop-color="#101311"/>
  </linearGradient>
  <linearGradient id="metal-{uid}" x1="0" y1="0" x2="1" y2="1">
    <stop offset="0" stop-color="#f4f0e7"/>
    <stop offset="0.45" stop-color="#c9c4b8"/>
    <stop offset="1" stop-color="#8f8b82"/>
  </linearGradient>
  <linearGradient id="dark-{uid}" x1="0" y1="0" x2="1" y2="1">
    <stop offset="0" stop-color="#3d423d"/>
    <stop offset="0.5" stop-color="#222622"/>
    <stop offset="1" stop-color="#111411"/>
  </linearGradient>
  <linearGradient id="glare-{uid}" x1="0" y1="0" x2="1" y2="1">
    <stop offset="0" stop-color="#ffffff" stop-opacity="0.38"/>
    <stop offset="0.5" stop-color="#ffffff" stop-opacity="0.04"/>
    <stop offset="1" stop-color="#ffffff" stop-opacity="0"/>
  </linearGradient>
  <radialGradient id="glow-{uid}" cx="50%" cy="50%" r="50%">
    <stop offset="0" stop-color="{accent}" stop-opacity="0.5"/>
    <stop offset="1" stop-color="{accent}" stop-opacity="0"/>
  </radialGradient>
  <filter id="shadow-{uid}" x="-40%" y="-40%" width="180%" height="200%">
    <feDropShadow dx="0" dy="26" stdDeviation="22" flood-color="#171a17" flood-opacity="0.2"/>
  </filter>
  <filter id="soft-{uid}" x="-40%" y="-40%" width="180%" height="200%">
    <feDropShadow dx="0" dy="10" stdDeviation="10" flood-color="#171a17" flood-opacity="0.16"/>
  </filter>
</defs>"""


def shadow(uid: str, cx: int = 320, cy: int = 592, rx: int = 170, opacity: str = "0.18") -> str:
    return (
        f'<ellipse cx="{cx}" cy="{cy}" rx="{rx}" ry="22" fill="#171a17" '
        f'opacity="{opacity}" filter="url(#soft-{uid})"/>'
    )


def phone(uid: str, accent: str, light: bool = False) -> str:
    body = "#ece8dd" if light else "#1e211f"
    edge = "#cfc9bc" if light else "#414640"
    screen = f"url(#screen-{uid})"
    return f"""
{shadow(uid, 320, 588, 130)}
<g filter="url(#shadow-{uid})" transform="rotate(-3 320 320)">
  <rect x="206" y="58" width="228" height="514" rx="52" fill="{body}"/>
  <rect x="206" y="58" width="228" height="514" rx="52" fill="none" stroke="{edge}" stroke-width="3"/>
  <rect x="216" y="68" width="208" height="494" rx="43" fill="{screen}"/>
  <rect x="216" y="68" width="208" height="494" rx="43" fill="url(#glare-{uid})" opacity="0.38"/>
  <circle cx="320" cy="88" r="6" fill="#0d100d"/>
  <circle cx="320" cy="88" r="2.4" fill="#31505d"/>
  <g opacity="0.92">
    <circle cx="374" cy="206" r="88" fill="{accent}" opacity="0.32"/>
    <circle cx="246" cy="442" r="112" fill="#ffffff" opacity="0.06"/>
    <path d="M242 330 C292 276 370 262 424 312" fill="none" stroke="#ffffff" stroke-opacity="0.28" stroke-width="2"/>
    <path d="M236 350 C294 292 378 278 436 332" fill="none" stroke="#ffffff" stroke-opacity="0.14" stroke-width="2"/>
  </g>
  <text x="250" y="162" fill="#ffffff" opacity="0.86" font-family="Arial, sans-serif" font-size="11" letter-spacing="2">AURORA</text>
  <text x="250" y="505" fill="#ffffff" opacity="0.92" font-family="Arial, sans-serif" font-size="38" font-weight="bold">09:41</text>
  <text x="250" y="530" fill="#ffffff" opacity="0.5" font-family="Arial, sans-serif" font-size="10" letter-spacing="1">THURSDAY · 12 NOV</text>
  <rect x="426" y="66" width="5" height="58" rx="2.5" fill="{edge}"/>
  <rect x="426" y="136" width="5" height="36" rx="2.5" fill="{edge}"/>
  <rect x="209" y="142" width="5" height="74" rx="2.5" fill="{accent}"/>
</g>"""


def laptop(uid: str, accent: str, pro: bool = False) -> str:
    scale = 1.0 if pro else 0.96
    return f"""
{shadow(uid, 320, 566, 224)}
<g filter="url(#shadow-{uid})" transform="translate(320 320) scale({scale}) translate(-320 -320)">
  <rect x="108" y="118" width="424" height="298" rx="20" fill="#232723"/>
  <rect x="108" y="118" width="424" height="298" rx="20" fill="none" stroke="#3f443e" stroke-width="2"/>
  <rect x="123" y="133" width="394" height="260" rx="10" fill="url(#screen-{uid})"/>
  <rect x="123" y="133" width="394" height="260" rx="10" fill="url(#glare-{uid})" opacity="0.25"/>
  <g opacity="0.9">
    <rect x="150" y="160" width="76" height="7" rx="3.5" fill="#ffffff" opacity="0.7"/>
    <rect x="150" y="177" width="42" height="5" rx="2.5" fill="#ffffff" opacity="0.28"/>
    <circle cx="460" cy="170" r="13" fill="{accent}" opacity="0.85"/>
    <path d="M150 318 L208 272 L258 296 L318 228 L382 252 L492 196" fill="none" stroke="{accent}" stroke-width="3"/>
    <path d="M150 318 L208 272 L258 296 L318 228 L382 252 L492 196 L492 360 L150 360 Z" fill="{accent}" opacity="0.1"/>
    <rect x="150" y="218" width="146" height="84" rx="8" fill="#ffffff" opacity="0.07"/>
    <rect x="312" y="218" width="166" height="38" rx="8" fill="#ffffff" opacity="0.07"/>
    <rect x="328" y="226" width="52" height="5" rx="2.5" fill="#ffffff" opacity="0.35"/>
    <rect x="328" y="240" width="92" height="5" rx="2.5" fill="{accent}" opacity="0.8"/>
  </g>
  <path d="M79 416 H561 L599 462 Q604 474 590 474 H50 Q36 474 41 462 Z" fill="url(#metal-{uid})"/>
  <path d="M79 416 H561 L574 435 H66 Z" fill="#ffffff" opacity="0.28"/>
  <rect x="212" y="444" width="216" height="9" rx="4.5" fill="#8f8b82" opacity="0.5"/>
  <rect x="250" y="458" width="140" height="5" rx="2.5" fill="#8f8b82" opacity="0.35"/>
  <circle cx="320" cy="108" r="2.4" fill="#0f120f"/>
</g>"""


def headphones(uid: str, accent: str, cream: bool = True) -> str:
    shell = "#eee9dd" if cream else "#242824"
    cushion = "#171b17" if cream else "#111411"
    edge = "#cfc8b9" if cream else "#3c423c"
    return f"""
{shadow(uid, 320, 570, 190)}
<g filter="url(#shadow-{uid})" transform="rotate(-4 320 320)">
  <path d="M178 330 C178 142 462 142 462 330" fill="none" stroke="{edge}" stroke-width="44" stroke-linecap="round"/>
  <path d="M178 330 C178 142 462 142 462 330" fill="none" stroke="{shell}" stroke-width="36" stroke-linecap="round"/>
  <path d="M194 310 C194 162 446 162 446 310" fill="none" stroke="{accent}" stroke-width="5" stroke-linecap="round" opacity="0.7"/>
  <rect x="136" y="286" width="94" height="200" rx="47" fill="{shell}" transform="rotate(-5 183 386)"/>
  <rect x="410" y="286" width="94" height="200" rx="47" fill="{shell}" transform="rotate(5 457 386)"/>
  <rect x="150" y="302" width="66" height="166" rx="33" fill="{cushion}" transform="rotate(-5 183 385)"/>
  <rect x="424" y="302" width="66" height="166" rx="33" fill="{cushion}" transform="rotate(5 457 385)"/>
  <rect x="156" y="316" width="20" height="138" rx="10" fill="#ffffff" opacity="0.08" transform="rotate(-5 183 385)"/>
  <rect x="470" y="330" width="11" height="72" rx="5.5" fill="{accent}" transform="rotate(5 476 366)"/>
  <circle cx="466" cy="410" r="5" fill="{accent}"/>
  <path d="M148 440 Q183 468 218 440" fill="none" stroke="{edge}" stroke-width="2" opacity="0.5"/>
</g>"""


def speaker(uid: str, accent: str) -> str:
    dots = []
    for row in range(7):
        for col in range(6):
            x = 247 + col * 26 + (13 if row % 2 else 0)
            y = 244 + row * 30
            dots.append(f'<circle cx="{x}" cy="{y}" r="3" fill="#0c0f0c" opacity="0.62"/>')
    dot_string = "".join(dots)
    return f"""
{shadow(uid, 320, 570, 150)}
<g filter="url(#shadow-{uid})">
  <rect x="210" y="156" width="220" height="380" rx="88" fill="url(#dark-{uid})"/>
  <rect x="210" y="156" width="220" height="380" rx="88" fill="none" stroke="#454b44" stroke-width="2"/>
  <rect x="232" y="188" width="176" height="256" rx="60" fill="#333a33"/>
  {dot_string}
  <ellipse cx="320" cy="500" rx="54" ry="10" fill="{accent}" opacity="0.35"/>
  <circle cx="320" cy="505" r="5" fill="{accent}"/>
  <path d="M410 198 C454 222 448 292 418 318" fill="none" stroke="{accent}" stroke-width="4" stroke-linecap="round" opacity="0.7"/>
  <path d="M240 188 C212 214 208 252 216 278" fill="none" stroke="#ffffff" stroke-width="4" stroke-linecap="round" opacity="0.16"/>
  <path d="M286 156 C286 122 354 122 354 156" fill="none" stroke="{accent}" stroke-width="11" stroke-linecap="round"/>
</g>"""


def earbuds(uid: str, accent: str) -> str:
    return f"""
{shadow(uid, 320, 566, 158)}
<g filter="url(#shadow-{uid})">
  <g transform="rotate(-9 252 250)">
    <ellipse cx="252" cy="250" rx="34" ry="30" fill="#f1ede3"/>
    <path d="M276 266 Q294 316 268 354" fill="none" stroke="#f1ede3" stroke-width="19" stroke-linecap="round"/>
    <ellipse cx="252" cy="250" rx="32" ry="27" fill="#1a1d1a"/>
    <circle cx="252" cy="250" r="12" fill="{accent}"/>
  </g>
  <g transform="rotate(9 392 250)">
    <ellipse cx="392" cy="250" rx="34" ry="30" fill="#f1ede3"/>
    <path d="M368 266 Q350 316 376 354" fill="none" stroke="#f1ede3" stroke-width="19" stroke-linecap="round"/>
    <ellipse cx="392" cy="250" rx="32" ry="27" fill="#1a1d1a"/>
    <circle cx="392" cy="250" r="12" fill="{accent}"/>
  </g>
  <rect x="195" y="330" width="250" height="180" rx="58" fill="#efeae0"/>
  <rect x="195" y="330" width="250" height="180" rx="58" fill="none" stroke="#cfc8ba" stroke-width="2"/>
  <path d="M195 402 H445" stroke="#d2ccbf" stroke-width="2"/>
  <circle cx="320" cy="438" r="4" fill="{accent}"/>
  <path d="M226 350 C244 338 268 338 286 346" stroke="#ffffff" stroke-width="5" stroke-linecap="round" opacity="0.7"/>
</g>"""


def watch(uid: str, accent: str, band: bool = False) -> str:
    if band:
        return f"""
{shadow(uid, 320, 568, 96)}
<g filter="url(#shadow-{uid})" transform="rotate(-7 320 320)">
  <rect x="268" y="96" width="104" height="194" rx="46" fill="#2a2e2a"/>
  <rect x="268" y="414" width="104" height="150" rx="46" fill="#2a2e2a"/>
  <rect x="259" y="252" width="122" height="164" rx="42" fill="#e9e4d8"/>
  <rect x="268" y="261" width="104" height="146" rx="35" fill="url(#screen-{uid})"/>
  <path d="M294 318 H342 M294 336 H326" stroke="#ffffff" stroke-opacity="0.75" stroke-width="4" stroke-linecap="round"/>
  <circle cx="381" cy="294" r="5" fill="{accent}"/>
  <circle cx="345" cy="282" r="20" fill="none" stroke="{accent}" stroke-width="3" opacity="0.65"/>
  <rect x="378" y="300" width="7" height="30" rx="3.5" fill="#c8c2b5"/>
</g>"""
    return f"""
{shadow(uid, 320, 568, 128)}
<g filter="url(#shadow-{uid})" transform="rotate(-5 320 320)">
  <rect x="238" y="80" width="164" height="210" rx="58" fill="#2b2f2b"/>
  <rect x="238" y="366" width="164" height="174" rx="58" fill="#2b2f2b"/>
  <rect x="220" y="234" width="200" height="224" rx="62" fill="{SILVER}"/>
  <rect x="232" y="246" width="176" height="200" rx="52" fill="url(#screen-{uid})"/>
  <circle cx="320" cy="346" r="52" fill="none" stroke="{accent}" stroke-width="7" opacity="0.9"/>
  <path d="M320 312 V348 L344 362" fill="none" stroke="#ffffff" stroke-width="5" stroke-linecap="round" opacity="0.85"/>
  <text x="320" y="402" fill="#ffffff" opacity="0.55" text-anchor="middle" font-family="Arial, sans-serif" font-size="10" letter-spacing="2">PULSE</text>
  <rect x="410" y="294" width="10" height="46" rx="5" fill="{accent}"/>
  <rect x="414" y="354" width="8" height="26" rx="4" fill="#bfb9ad"/>
</g>"""


def tablet(uid: str, accent: str) -> str:
    return f"""
{shadow(uid, 310, 570, 190)}
<g filter="url(#shadow-{uid})" transform="rotate(-4 310 320)">
  <rect x="146" y="94" width="330" height="448" rx="30" fill="#252925"/>
  <rect x="158" y="106" width="306" height="424" rx="19" fill="url(#screen-{uid})"/>
  <rect x="158" y="106" width="306" height="424" rx="19" fill="url(#glare-{uid})" opacity="0.25"/>
  <g opacity="0.9">
    <rect x="186" y="140" width="120" height="10" rx="5" fill="#ffffff" opacity="0.7"/>
    <rect x="186" y="160" width="72" height="6" rx="3" fill="#ffffff" opacity="0.3"/>
    <rect x="186" y="204" width="112" height="148" rx="12" fill="{accent}" opacity="0.4"/>
    <rect x="310" y="204" width="124" height="68" rx="12" fill="#ffffff" opacity="0.09"/>
    <path d="M186 410 Q230 370 268 392 T344 366 T420 388" fill="none" stroke="{accent}" stroke-width="4"/>
    <circle cx="418" cy="458" r="17" fill="#ffffff" opacity="0.14"/>
  </g>
  <circle cx="311" cy="118" r="3" fill="#0e110e"/>
</g>
<g filter="url(#soft-{uid})" transform="rotate(28 482 320)">
  <rect x="470" y="126" width="24" height="342" rx="12" fill="#e7e2d6"/>
  <path d="M470 458 L494 458 L482 486 Z" fill="#1a1d1a"/>
  <rect x="474" y="140" width="5" height="280" rx="2.5" fill="#ffffff" opacity="0.6"/>
</g>"""


def console(uid: str, accent: str) -> str:
    return f"""
{shadow(uid, 320, 572, 180)}
<g filter="url(#shadow-{uid})">
  <rect x="236" y="72" width="168" height="400" rx="24" fill="#202420"/>
  <rect x="236" y="72" width="168" height="400" rx="24" fill="none" stroke="#414741" stroke-width="2"/>
  <rect x="252" y="92" width="136" height="360" rx="15" fill="#151815"/>
  <rect x="266" y="112" width="108" height="6" rx="3" fill="{accent}" opacity="0.9"/>
  <rect x="266" y="132" width="72" height="4" rx="2" fill="#ffffff" opacity="0.18"/>
  <circle cx="320" cy="382" r="36" fill="none" stroke="{accent}" stroke-width="3" opacity="0.75"/>
  <circle cx="320" cy="382" r="5" fill="{accent}"/>
  <path d="M292 382 H348 M320 354 V410" stroke="{accent}" stroke-width="2" opacity="0.35"/>
  <path d="M258 448 H382" stroke="#ffffff" stroke-width="2" opacity="0.12"/>
</g>
<g filter="url(#soft-{uid})" transform="rotate(8 432 472)">
  <path d="M362 428 Q390 404 436 404 H468 Q512 404 524 444 L536 500 Q542 530 514 532 Q494 534 484 512 L470 482 H402 L388 512 Q378 534 358 532 Q330 530 336 500 Z" fill="#252a25"/>
  <circle cx="400" cy="458" r="23" fill="#151815" stroke="{accent}" stroke-width="3"/>
  <circle cx="475" cy="466" r="18" fill="#151815"/>
  <circle cx="502" cy="444" r="11" fill="#151815"/>
  <circle cx="453" cy="440" r="9" fill="{accent}"/>
</g>"""


def controller(uid: str, accent: str) -> str:
    return f"""
{shadow(uid, 320, 562, 190)}
<g filter="url(#shadow-{uid})" transform="rotate(-6 320 320)">
  <path d="M176 232 Q198 186 252 186 H388 Q442 186 464 232 L502 388 Q516 456 466 470 Q430 480 406 446 L382 406 H258 L234 446 Q210 480 174 470 Q124 456 138 388 Z" fill="url(#dark-{uid})"/>
  <path d="M176 232 Q198 186 252 186 H388 Q442 186 464 232 L470 256 H170 Z" fill="#ffffff" opacity="0.06"/>
  <circle cx="242" cy="330" r="42" fill="#111411" stroke="#454b44" stroke-width="2"/>
  <circle cx="242" cy="330" r="26" fill="{accent}" opacity="0.85"/>
  <circle cx="398" cy="300" r="30" fill="#111411"/>
  <circle cx="398" cy="300" r="18" fill="{accent}" opacity="0.7"/>
  <circle cx="462" cy="338" r="21" fill="#111411"/>
  <circle cx="184" cy="286" r="13" fill="#111411"/>
  <circle cx="216" cy="268" r="13" fill="#111411"/>
  <path d="M300 318 H340 M320 298 V338" stroke="#ffffff" stroke-width="10" stroke-linecap="round" opacity="0.8"/>
  <circle cx="320" cy="228" r="5" fill="{accent}"/>
</g>"""


def keyboard(uid: str, accent: str) -> str:
    keys = []
    for row in range(4):
        count = 12 if row < 3 else 8
        for col in range(count):
            x = 146 + col * 30
            y = 256 + row * 50
            w = 24 if not (row == 3 and col == 3) else 116
            keys.append(f'<rect x="{x}" y="{y}" width="{w}" height="38" rx="7" fill="#343a34"/>')
            if row == 0 and col == 0:
                keys.append(f'<rect x="{x}" y="{y}" width="{w}" height="38" rx="7" fill="{accent}"/>')
    return f"""
{shadow(uid, 320, 560, 210)}
<g filter="url(#shadow-{uid})" transform="rotate(-3 320 320)">
  <rect x="112" y="222" width="416" height="252" rx="26" fill="url(#metal-{uid})"/>
  <rect x="124" y="234" width="392" height="228" rx="18" fill="#242924"/>
  {''.join(keys)}
  <rect x="220" y="414" width="206" height="30" rx="7" fill="#3d443d"/>
  <circle cx="480" cy="428" r="7" fill="{accent}"/>
  <path d="M124 234 H516" stroke="#ffffff" stroke-opacity="0.18" stroke-width="2"/>
</g>"""


def mouse(uid: str, accent: str) -> str:
    return f"""
{shadow(uid, 320, 562, 126)}
<g filter="url(#shadow-{uid})" transform="rotate(-8 320 320)">
  <path d="M320 120 C408 120 444 196 444 302 C444 438 402 512 320 512 C238 512 196 438 196 302 C196 196 232 120 320 120 Z" fill="#ece7dc"/>
  <path d="M320 120 C408 120 444 196 444 302 C444 438 402 512 320 512 C238 512 196 438 196 302 C196 196 232 120 320 120 Z" fill="none" stroke="#c8c2b5" stroke-width="2"/>
  <path d="M320 124 V270" stroke="#c8c2b5" stroke-width="2"/>
  <rect x="306" y="170" width="28" height="56" rx="14" fill="#242924"/>
  <rect x="312" y="180" width="16" height="34" rx="8" fill="{accent}"/>
  <ellipse cx="320" cy="460" rx="30" ry="10" fill="{accent}" opacity="0.28"/>
  <path d="M242 256 C252 190 280 158 314 150" fill="none" stroke="#ffffff" stroke-width="12" stroke-linecap="round" opacity="0.55"/>
</g>"""


def monitor(uid: str, accent: str) -> str:
    return f"""
{shadow(uid, 320, 566, 210)}
<g filter="url(#shadow-{uid})">
  <rect x="82" y="110" width="476" height="310" rx="20" fill="#252925"/>
  <rect x="96" y="124" width="448" height="272" rx="10" fill="url(#screen-{uid})"/>
  <rect x="96" y="124" width="448" height="272" rx="10" fill="url(#glare-{uid})" opacity="0.22"/>
  <g opacity="0.92">
    <circle cx="214" cy="250" r="74" fill="{accent}" opacity="0.55"/>
    <circle cx="214" cy="250" r="46" fill="#111411" opacity="0.45"/>
    <path d="M310 186 H470 M310 210 H432 M310 234 H456" stroke="#ffffff" stroke-opacity="0.48" stroke-width="7" stroke-linecap="round"/>
    <rect x="310" y="264" width="160" height="78" rx="10" fill="#ffffff" opacity="0.08"/>
    <path d="M326 318 L362 294 L398 308 L440 278" fill="none" stroke="{accent}" stroke-width="3"/>
  </g>
  <rect x="292" y="420" width="56" height="82" fill="#3d433d"/>
  <path d="M256 520 H384 Q402 520 396 504 H244 Q238 520 256 520 Z" fill="url(#metal-{uid})"/>
  <circle cx="320" cy="512" r="3" fill="{accent}"/>
</g>"""


ART = {
    "aurora-x5": ("phone", "#f26a3d", False),
    "aurora-lite": ("phone", "#9b7cff", True),
    "orbit-max": ("phone", "#d8ff4f", False),
    "nordbook-air-14": ("laptop", "#f0a24a", False),
    "nordbook-pro-16": ("laptop", "#d8ff4f", True),
    "halo-studio": ("headphones", "#f0a24a", True),
    "echo-mini": ("speaker", "#9db58e", False),
    "airdots-pulse": ("earbuds", "#b58cff", False),
    "pulse-s2": ("watch", "#4fb7a9", False),
    "pulse-fit": ("band", "#f26a3d", False),
    "slate-11": ("tablet", "#d8ff4f", False),
    "nova-console": ("console", "#8b8cff", False),
    "arcade-pad": ("controller", "#ff7a52", False),
    "type-01": ("keyboard", "#d8ff4f", False),
    "glide-pro": ("mouse", "#7f93a8", False),
    "vision-27": ("monitor", "#f0a24a", False),
}


def build_product(product_id: str) -> str:
    kind, accent, flag = ART[product_id]
    if kind == "phone":
        inner = phone(product_id, accent, flag)
    elif kind == "laptop":
        inner = laptop(product_id, accent, flag)
    elif kind == "headphones":
        inner = headphones(product_id, accent, flag)
    elif kind == "speaker":
        inner = speaker(product_id, accent)
    elif kind == "earbuds":
        inner = earbuds(product_id, accent)
    elif kind == "watch":
        inner = watch(product_id, accent)
    elif kind == "band":
        inner = watch(product_id, accent, True)
    elif kind == "tablet":
        inner = tablet(product_id, accent)
    elif kind == "console":
        inner = console(product_id, accent)
    elif kind == "controller":
        inner = controller(product_id, accent)
    elif kind == "keyboard":
        inner = keyboard(product_id, accent)
    elif kind == "mouse":
        inner = mouse(product_id, accent)
    elif kind == "monitor":
        inner = monitor(product_id, accent)
    else:
        raise ValueError(kind)

    return f"""<svg xmlns="http://www.w3.org/2000/svg" width="640" height="640" viewBox="0 0 640 640" fill="none" role="img">
{defs(product_id, accent)}
<circle cx="320" cy="300" r="230" fill="url(#glow-{product_id})" opacity="0.28"/>
{inner}
</svg>
"""


def build_hero() -> str:
    return f"""<svg xmlns="http://www.w3.org/2000/svg" width="900" height="900" viewBox="0 0 900 900" fill="none" role="img">
{defs('hero', '#ff5b2c')}
<circle cx="450" cy="450" r="330" fill="url(#glow-hero)" opacity="0.42"/>
<ellipse cx="450" cy="790" rx="260" ry="30" fill="#171a17" opacity="0.16" filter="url(#soft-hero)"/>
<g filter="url(#shadow-hero)" transform="rotate(-8 450 450)">
  <path d="M226 500 C226 208 674 208 674 500" fill="none" stroke="#bdb6a6" stroke-width="70" stroke-linecap="round"/>
  <path d="M226 500 C226 208 674 208 674 500" fill="none" stroke="#f4efe3" stroke-width="58" stroke-linecap="round"/>
  <path d="M250 486 C250 244 650 244 650 486" fill="none" stroke="#ff5b2c" stroke-width="7" stroke-linecap="round" opacity="0.5"/>
  <rect x="164" y="432" width="146" height="302" rx="70" fill="#f4efe3" transform="rotate(-6 237 583)"/>
  <rect x="590" y="432" width="146" height="302" rx="70" fill="#f4efe3" transform="rotate(6 663 583)"/>
  <rect x="184" y="456" width="104" height="252" rx="52" fill="#1b1e1b" transform="rotate(-6 236 582)"/>
  <rect x="612" y="456" width="104" height="252" rx="52" fill="#1b1e1b" transform="rotate(6 664 582)"/>
  <rect x="206" y="472" width="26" height="210" rx="13" fill="#ffffff" opacity="0.1" transform="rotate(-6 236 582)"/>
  <rect x="664" y="478" width="16" height="104" rx="8" fill="#d8ff4f" transform="rotate(6 672 530)"/>
  <circle cx="672" cy="604" r="8" fill="#ff5b2c"/>
  <path d="M200 622 Q237 662 280 622" fill="none" stroke="#bdb6a6" stroke-width="3" opacity="0.6"/>
</g>
<g transform="rotate(10 746 252)">
  <rect x="690" y="206" width="112" height="112" rx="30" fill="#d8ff4f"/>
  <text x="746" y="252" text-anchor="middle" fill="#171a17" font-family="Arial, sans-serif" font-size="13" font-weight="bold" letter-spacing="1">40 H</text>
  <text x="746" y="274" text-anchor="middle" fill="#171a17" font-family="Arial, sans-serif" font-size="8" letter-spacing="1.5">PLAYTIME</text>
</g>
<text x="112" y="162" fill="#ffffff" opacity="0.55" font-family="Arial, sans-serif" font-size="11" letter-spacing="4">HALO STUDIO</text>
<path d="M112 182 H222" stroke="#ffffff" stroke-opacity="0.35" stroke-width="1"/>
</svg>
"""


def build_promo() -> str:
    return f"""<svg xmlns="http://www.w3.org/2000/svg" width="900" height="620" viewBox="0 0 900 620" fill="none" role="img">
{defs('promo', '#d8ff4f')}
<ellipse cx="450" cy="572" rx="330" ry="26" fill="#000000" opacity="0.35"/>
<g filter="url(#shadow-promo)">
  <rect x="88" y="74" width="442" height="286" rx="18" fill="#2b302a"/>
  <rect x="102" y="88" width="414" height="248" rx="9" fill="url(#screen-promo)"/>
  <rect x="102" y="88" width="414" height="248" rx="9" fill="url(#glare-promo)" opacity="0.2"/>
  <rect x="130" y="118" width="138" height="10" rx="5" fill="#ffffff" opacity="0.7"/>
  <rect x="130" y="140" width="82" height="6" rx="3" fill="#ffffff" opacity="0.28"/>
  <path d="M130 284 L194 236 L252 258 L316 194 L382 218 L488 164" fill="none" stroke="#d8ff4f" stroke-width="4"/>
  <path d="M130 284 L194 236 L252 258 L316 194 L382 218 L488 164 L488 312 L130 312 Z" fill="#d8ff4f" opacity="0.09"/>
  <rect x="130" y="190" width="140" height="52" rx="8" fill="#ffffff" opacity="0.07"/>
  <rect x="128" y="344" width="474" height="18" rx="9" fill="#c8c2b5"/>
  <rect x="147" y="362" width="430" height="7" rx="3.5" fill="#908c82"/>
</g>
<g filter="url(#shadow-promo)" transform="translate(560 146)">
  <rect x="0" y="0" width="264" height="230" rx="14" fill="#252a25"/>
  <rect x="12" y="12" width="240" height="196" rx="7" fill="#151815"/>
  <circle cx="132" cy="110" r="56" fill="#d8ff4f" opacity="0.22"/>
  <circle cx="132" cy="110" r="32" fill="#d8ff4f" opacity="0.7"/>
  <path d="M52 190 H212" stroke="#ffffff" stroke-opacity="0.15" stroke-width="2"/>
  <rect x="108" y="230" width="48" height="40" fill="#3f453e"/>
  <path d="M64 300 H200 Q218 300 212 286 H52 Q46 300 64 300 Z" fill="#c8c2b5"/>
</g>
<g filter="url(#shadow-promo)" transform="translate(140 388)">
  <rect x="0" y="0" width="420" height="164" rx="22" fill="#e9e4d8"/>
  <rect x="14" y="14" width="392" height="136" rx="13" fill="#222722"/>
  <g fill="#3b423b">
    <rect x="30" y="30" width="34" height="26" rx="5"/><rect x="70" y="30" width="34" height="26" rx="5"/>
    <rect x="110" y="30" width="34" height="26" rx="5"/><rect x="150" y="30" width="34" height="26" rx="5"/>
    <rect x="190" y="30" width="34" height="26" rx="5"/><rect x="230" y="30" width="34" height="26" rx="5"/>
    <rect x="270" y="30" width="34" height="26" rx="5"/><rect x="310" y="30" width="34" height="26" rx="5"/>
    <rect x="350" y="30" width="34" height="26" rx="5"/>
    <rect x="30" y="64" width="34" height="26" rx="5"/><rect x="70" y="64" width="34" height="26" rx="5"/>
    <rect x="110" y="64" width="34" height="26" rx="5"/><rect x="150" y="64" width="34" height="26" rx="5"/>
    <rect x="190" y="64" width="34" height="26" rx="5"/><rect x="230" y="64" width="34" height="26" rx="5"/>
    <rect x="270" y="64" width="34" height="26" rx="5"/><rect x="310" y="64" width="34" height="26" rx="5"/>
    <rect x="350" y="64" width="34" height="26" rx="5"/>
    <rect x="30" y="98" width="34" height="26" rx="5"/><rect x="70" y="98" width="34" height="26" rx="5"/>
    <rect x="110" y="98" width="34" height="26" rx="5"/><rect x="150" y="98" width="34" height="26" rx="5"/>
    <rect x="190" y="98" width="34" height="26" rx="5"/><rect x="230" y="98" width="34" height="26" rx="5"/>
    <rect x="270" y="98" width="34" height="26" rx="5"/><rect x="310" y="98" width="34" height="26" rx="5"/>
    <rect x="350" y="98" width="34" height="26" rx="5"/>
  </g>
  <rect x="30" y="30" width="34" height="26" rx="5" fill="#d8ff4f"/>
  <rect x="150" y="132" width="140" height="18" rx="5" fill="#3b423b"/>
</g>
<g filter="url(#soft-promo)" transform="translate(648 438) rotate(-12)">
  <path d="M60 0 C118 0 142 48 142 106 C142 192 116 236 60 236 C4 236 -22 192 -22 106 C-22 48 2 0 60 0 Z" fill="#ece7dc"/>
  <path d="M60 0 C118 0 142 48 142 106 C142 192 116 236 60 236 C4 236 -22 192 -22 106 C-22 48 2 0 60 0 Z" fill="none" stroke="#c8c2b5" stroke-width="2"/>
  <path d="M60 4 V102" stroke="#c8c2b5" stroke-width="2"/>
  <rect x="48" y="36" width="24" height="40" rx="12" fill="#242924"/>
  <rect x="53" y="44" width="14" height="24" rx="7" fill="#d8ff4f"/>
</g>
<g transform="translate(456 330)">
  <rect x="0" y="0" width="150" height="54" rx="27" fill="#d8ff4f"/>
  <text x="75" y="24" text-anchor="middle" fill="#171a17" font-family="Arial, sans-serif" font-size="9" font-weight="bold" letter-spacing="1.5">WORK SETUP</text>
  <text x="75" y="39" text-anchor="middle" fill="#171a17" font-family="Arial, sans-serif" font-size="9" font-weight="bold" letter-spacing="1.5">−10%</text>
</g>
</svg>
"""


FAVICON = """<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64" viewBox="0 0 64 64">
<rect width="64" height="64" rx="16" fill="#ff5b2c"/>
<path d="M36 9 17 36h12l-2 19 20-28H34l2-18Z" fill="#171a17"/>
</svg>
"""

PLACEHOLDER = f"""<svg xmlns="http://www.w3.org/2000/svg" width="640" height="640" viewBox="0 0 640 640">
{defs('placeholder', '#ff5b2c')}
<circle cx="320" cy="300" r="220" fill="url(#glow-placeholder)" opacity="0.35"/>
<rect x="216" y="190" width="208" height="260" rx="46" fill="#e8e3d7"/>
<rect x="232" y="206" width="176" height="228" rx="32" fill="#f4f1e8"/>
<path d="M244 392 282 310l24 45 22-38 44 75H244Z" fill="#ff5b2c"/>
<circle cx="372" cy="274" r="12" fill="#ff5b2c"/>
<circle cx="320" cy="504" r="5" fill="#ff5b2c"/>
<text x="320" y="542" text-anchor="middle" fill="#72756c" font-family="Arial, sans-serif" font-size="9" letter-spacing="2.2">КРАСНОЯРСК ТЕХНИКА</text>
</svg>
"""


def main() -> None:
    # Фотографии товаров теперь реальные (PNG) и лежат в web/public/media/products.
    # Этот скрипт оставлен для генерации служебной графики: promo, favicon, placeholder.
    PRODUCTS.mkdir(parents=True, exist_ok=True)
    (OUT / "promo.svg").write_text(build_promo(), encoding="utf-8")
    (OUT / "favicon.svg").write_text(FAVICON, encoding="utf-8")
    (PRODUCTS / "placeholder.svg").write_text(PLACEHOLDER, encoding="utf-8")
    print("Generated promo, favicon, placeholder in", OUT)


if __name__ == "__main__":
    main()
