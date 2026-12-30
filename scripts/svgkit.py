#!/usr/bin/env python3
"""svgkit: shared deterministic SVG primitives for Foundry diagrams.

Single visual source for docs/architecture (4A / C4 / DDD) and UML detail-design diagrams.
Visual rules: docs/DIAGRAM_SPEC.md. Do not hand-edit generated SVGs.
"""

from __future__ import annotations

import html
import re
import unicodedata

# ProcessOn Enterprise Blueprint palette (pastel layer fills + restrained saturated accents + white leaf bricks)
P = {
    "canvas": "#f8fafc",
    "surface": "#ffffff",
    "subtle": "#f1f5f9",
    "border": "#e2e8f0",
    "border_strong": "#cbd5e1",
    "ink": "#0f172a",
    "ink2": "#334155",
    "muted": "#64748b",
    "navy": "#1e3a8a",
    "navy_dark": "#0f2557",
    # Layer tints
    "sky": "#1d4ed8", "sky_bg": "#eff6ff", "sky_bd": "#bfdbfe",
    "cyan": "#0e7490", "cyan_bg": "#ecfeff", "cyan_bd": "#a5f3fc",
    "indigo": "#4353ff", "indigo_bg": "#eef2ff", "indigo_bd": "#c7d2fe",
    "amber": "#b45309", "amber_bg": "#fefce8", "amber_bd": "#fde68a",
    "emerald": "#047857", "emerald_bg": "#ecfdf5", "emerald_bd": "#a7f3d0",
    "violet": "#6d28d9", "violet_bg": "#f5f3ff", "violet_bd": "#ddd6fe",
    "rose": "#be123c", "rose_bg": "#fff1f2", "rose_bd": "#fecdd3",
    "slate": "#334155", "slate_bg": "#f8fafc", "slate_bd": "#cbd5e1",
    "orange": "#c2410c", "orange_bg": "#fff7ed", "orange_bd": "#fed7aa",
}

FONT_SANS = '-apple-system, BlinkMacSystemFont, "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", "Segoe UI", sans-serif'
FONT_MONO = 'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace'


def esc(s: str) -> str:
    return html.escape(s.replace("`", "").strip(), quote=True)


def strip_md(s: str) -> str:
    s = s.replace("`", "").replace("**", "").strip()
    s = re.sub(r"\[([^\]]+)\]\([^)]+\)", r"\1", s)
    return re.sub(r"\s+", " ", s)


def vis_width(s: str) -> float:
    w = 0.0
    for ch in s:
        if unicodedata.east_asian_width(ch) in ("W", "F"):
            w += 1.88
        elif ch in "il.,:;!'|()[]{} ":
            w += 0.52
        elif ch.isupper():
            w += 1.16
        else:
            w += 0.92
    return w


def fit(s: str, max_px: float, font_size: float) -> str:
    s = strip_md(s)
    char_unit = font_size * 0.56
    limit = max(4.0, max_px / char_unit)
    if vis_width(s) <= limit:
        return s
    out, cur = [], 0.0
    for ch in s:
        cw = 1.88 if unicodedata.east_asian_width(ch) in ("W", "F") else (0.52 if ch in "il.,:;!'|()[]{} " else (1.16 if ch.isupper() else 0.92))
        if cur + cw + 1.4 > limit:
            break
        out.append(ch)
        cur += cw
    return "".join(out).rstrip(" ，、；：·") + "…"


def wrap_lines(s: str, max_px: float, font_size: float, max_lines: int = 2) -> list[str]:
    s = strip_md(s)
    char_unit = font_size * 0.56
    limit = max(4.0, max_px / char_unit)
    if vis_width(s) <= limit:
        return [s]
    lines: list[str] = []
    cur = ""
    cur_w = 0.0
    for idx, ch in enumerate(s):
        cw = 1.88 if unicodedata.east_asian_width(ch) in ("W", "F") else (0.52 if ch in "il.,:;!'|()[]{} " else (1.16 if ch.isupper() else 0.92))
        if cur and cur_w + cw > limit:
            lines.append(cur.rstrip())
            if len(lines) == max_lines - 1:
                lines.append(fit(s[idx:].lstrip(), max_px, font_size))
                return lines
            cur = ch.lstrip()
            cur_w = 0.0 if cur == "" else cw
        else:
            cur += ch
            cur_w += cw
    if cur:
        lines.append(cur.rstrip())
    return lines[:max_lines]



_UML_INK = P["ink2"]

# UML notation markers (userSpaceOnUse so size is independent of stroke width).
# auto-start-reverse lets one marker serve both ends (diamonds and ER cardinalities sit at the start node).
UML_MARKERS = f"""  <marker id="u-arrow" viewBox="0 0 12 12" refX="11" refY="6" markerWidth="10" markerHeight="10" markerUnits="userSpaceOnUse" orient="auto-start-reverse"><path d="M 0 1 L 11 6 L 0 11 z" fill="{_UML_INK}"/></marker>
  <marker id="u-open" viewBox="0 0 12 12" refX="11" refY="6" markerWidth="11" markerHeight="11" markerUnits="userSpaceOnUse" orient="auto-start-reverse"><path d="M 1 1 L 11 6 L 1 11" fill="none" stroke="{_UML_INK}" stroke-width="1.4"/></marker>
  <marker id="u-tri" viewBox="0 0 16 16" refX="15" refY="8" markerWidth="15" markerHeight="15" markerUnits="userSpaceOnUse" orient="auto-start-reverse"><path d="M 1 1 L 15 8 L 1 15 z" fill="#ffffff" stroke="{_UML_INK}" stroke-width="1.3"/></marker>
  <marker id="u-dia" viewBox="0 0 20 12" refX="19" refY="6" markerWidth="20" markerHeight="12" markerUnits="userSpaceOnUse" orient="auto-start-reverse"><path d="M 1 6 L 10 1 L 19 6 L 10 11 z" fill="{_UML_INK}"/></marker>
  <marker id="u-odia" viewBox="0 0 20 12" refX="19" refY="6" markerWidth="20" markerHeight="12" markerUnits="userSpaceOnUse" orient="auto-start-reverse"><path d="M 1 6 L 10 1 L 19 6 L 10 11 z" fill="#ffffff" stroke="{_UML_INK}" stroke-width="1.2"/></marker>
  <marker id="er-one" viewBox="0 0 24 20" refX="23" refY="10" markerWidth="24" markerHeight="20" markerUnits="userSpaceOnUse" orient="auto-start-reverse"><path d="M 14 3 V 17 M 18 3 V 17" stroke="{_UML_INK}" stroke-width="1.3" fill="none"/></marker>
  <marker id="er-zero-one" viewBox="0 0 24 20" refX="23" refY="10" markerWidth="24" markerHeight="20" markerUnits="userSpaceOnUse" orient="auto-start-reverse"><path d="M 18 3 V 17" stroke="{_UML_INK}" stroke-width="1.3" fill="none"/><circle cx="9" cy="10" r="4" fill="#ffffff" stroke="{_UML_INK}" stroke-width="1.3"/></marker>
  <marker id="er-many" viewBox="0 0 24 20" refX="23" refY="10" markerWidth="24" markerHeight="20" markerUnits="userSpaceOnUse" orient="auto-start-reverse"><path d="M 23 2 L 12 10 L 23 18" stroke="{_UML_INK}" stroke-width="1.3" fill="none"/></marker>
  <marker id="er-one-many" viewBox="0 0 24 20" refX="23" refY="10" markerWidth="24" markerHeight="20" markerUnits="userSpaceOnUse" orient="auto-start-reverse"><path d="M 23 2 L 12 10 L 23 18 M 8 3 V 17" stroke="{_UML_INK}" stroke-width="1.3" fill="none"/></marker>
  <marker id="er-zero-many" viewBox="0 0 24 20" refX="23" refY="10" markerWidth="24" markerHeight="20" markerUnits="userSpaceOnUse" orient="auto-start-reverse"><path d="M 23 2 L 12 10 L 23 18" stroke="{_UML_INK}" stroke-width="1.3" fill="none"/><circle cx="6" cy="10" r="4" fill="#ffffff" stroke="{_UML_INK}" stroke-width="1.3"/></marker>"""

# edge kind -> (dasharray, marker-start, marker-end); single source for svgkit_uml edges and legends.
UML_EDGE_GLYPHS = {
    "transition": ("", "", "u-arrow"),
    "flow": ("", "", "u-arrow"),
    "sync": ("", "", "u-arrow"),
    "async": ("", "", "u-open"),
    "return": ("5,4", "", "u-open"),
    "association": ("", "", ""),
    "directed": ("", "", "u-open"),
    "generalization": ("", "", "u-tri"),
    "realization": ("5,4", "", "u-tri"),
    "dependency": ("5,4", "", "u-open"),
    "composition": ("", "u-dia", ""),
    "aggregation": ("", "u-odia", ""),
    "include": ("5,4", "", "u-open"),
    "extend": ("5,4", "", "u-open"),
    "assembly": ("", "", ""),
    "anchor": ("3,3", "", ""),
    "er-1n": ("", "er-one", "er-zero-many"),
}


class Blueprint:
    """ProcessOn-grade enterprise architecture SVG builder."""

    def __init__(self, width: int, height: int, title: str, subtitle: str, code: str, view_tag: str, method: str = "TOGAF 4A"):
        self.w = width
        self.h = height
        self.els: list[str] = []

        # Outer canvas
        self.rect(0, 0, width, height, fill=P["canvas"], rx=0)
        # Header band
        self.rect(0, 0, width, 78, fill=P["surface"], stroke=P["border"], sw=1, rx=0)
        self.add(f'<rect x="0" y="0" width="{width}" height="4" fill="url(#hdr-grad)" />')

        # Left title & subtitle
        self.text(28, 36, title, size=21.5, weight=700, fill=P["ink"])
        self.text(28, 60, subtitle, size=11.8, fill=P["muted"])

        # Right metadata pills
        meta = [
            (f"视角: {view_tag}", P["indigo_bg"], P["indigo"], P["indigo_bd"]),
            (f"方法: {method}", P["subtle"], P["ink2"], P["border"]),
            (f"编号: {code}", P["navy_dark"], "#ffffff", P["navy_dark"]),
        ]
        mx = width - 28
        for label, bg, fg, bd in reversed(meta):
            pw = max(84, vis_width(label) * 6.4 + 22)
            mx -= pw
            self.pill(mx, 27, pw, 24, label, bg=bg, fg=fg, border=bd, font_size=10, mono=False, weight=600)
            mx -= 8

    def add(self, s: str):
        self.els.append(s)

    def rect(self, x: float, y: float, w: float, h: float, fill=P["surface"], stroke="none", sw: float = 1, rx: float = 6, dash: str = "", shadow: bool = False):
        a = [f'x="{x:.1f}"', f'y="{y:.1f}"', f'width="{w:.1f}"', f'height="{h:.1f}"', f'rx="{rx:.1f}"', f'fill="{fill}"']
        if stroke != "none":
            a.append(f'stroke="{stroke}" stroke-width="{sw}"')
        if dash:
            a.append(f'stroke-dasharray="{dash}"')
        if shadow:
            a.append('filter="url(#card-shadow)"')
        self.add(f'<rect {" ".join(a)} />')

    def text(self, x: float, y: float, s: str, size: float = 12, weight: int = 400, fill=P["ink"], anchor: str = "start", mono: bool = False):
        ff = FONT_MONO if mono else FONT_SANS
        self.add(f'<text x="{x:.1f}" y="{y:.1f}" font-family=\'{ff}\' font-size="{size}" font-weight="{weight}" fill="{fill}" text-anchor="{anchor}">{esc(s)}</text>')

    def lines(self, x: float, y: float, lines: list[str], size: float = 10.5, lh: float = 14.5, weight: int = 400, fill=P["ink2"], anchor: str = "start"):
        for i, line in enumerate(lines):
            self.text(x, y + i * lh, line, size=size, weight=weight, fill=fill, anchor=anchor)

    def badge_w(self, label: str, font_size: float = 9.5) -> float:
        return max(36.0, vis_width(label) * font_size * 0.60 + 12.0)

    def pill(self, x: float, y: float, w: float, h: float, label: str, bg=P["indigo_bg"], fg=P["indigo"], border="none", font_size: float = 9.5, mono: bool = True, weight: int = 600, rx: float | None = None):
        r = (h / 2) if rx is None else rx
        self.rect(x, y, w, h, fill=bg, stroke=border, sw=1, rx=r)
        self.text(x + w / 2, y + h / 2 + font_size * 0.35, label, size=font_size, weight=weight, fill=fg, anchor="middle", mono=mono)

    def pill_auto(self, x: float, y: float, label: str, bg=P["indigo_bg"], fg=P["indigo"], border="none", h: float = 18, font_size: float = 9.2, mono: bool = True, rx: float | None = None, weight: int = 600) -> float:
        w = self.badge_w(label, font_size)
        self.pill(x, y, w, h, label, bg=bg, fg=fg, border=border, font_size=font_size, mono=mono, rx=rx, weight=weight)
        return w

    def line(self, x1: float, y1: float, x2: float, y2: float, stroke=P["border_strong"], sw: float = 1.6, dash: str = "", marker: str = "arrow"):
        a = [f'x1="{x1:.1f}"', f'y1="{y1:.1f}"', f'x2="{x2:.1f}"', f'y2="{y2:.1f}"', f'stroke="{stroke}" stroke-width="{sw}" fill="none"']
        if dash:
            a.append(f'stroke-dasharray="{dash}"')
        if marker:
            a.append(f'marker-end="url(#{marker})"')
        self.add(f'<line {" ".join(a)} />')

    def manhattan(self, pts: list[tuple[float, float]], stroke=P["sky"], sw: float = 1.6, dash: str = "", marker: str = "arrow-sky", label: str = "", lx: float = 0, ly: float = 0):
        d = "M " + " L ".join(f"{x:.1f} {y:.1f}" for x, y in pts)
        a = [f'd="{d}"', f'stroke="{stroke}" stroke-width="{sw}" fill="none" stroke-linejoin="round"']
        if dash:
            a.append(f'stroke-dasharray="{dash}"')
        if marker:
            a.append(f'marker-end="url(#{marker})"')
        self.add(f'<path {" ".join(a)} />')
        if label:
            lw = max(44.0, vis_width(label) * 5.6 + 12)
            self.pill(lx - lw / 2, ly - 8.5, lw, 17, label, bg="#ffffff", fg=stroke, border=stroke, font_size=8.6, mono=False, rx=4)

    def chevron(self, x: float, y: float, w: float, h: float, fill: str, tip: float = 14, first: bool = False):
        if first:
            pts = f"{x:.1f},{y:.1f} {x+w-tip:.1f},{y:.1f} {x+w:.1f},{y+h/2:.1f} {x+w-tip:.1f},{y+h:.1f} {x:.1f},{y+h:.1f}"
        else:
            pts = f"{x:.1f},{y:.1f} {x+w-tip:.1f},{y:.1f} {x+w:.1f},{y+h/2:.1f} {x+w-tip:.1f},{y+h:.1f} {x:.1f},{y+h:.1f} {x+tip:.1f},{y+h/2:.1f}"
        self.add(f'<polygon points="{pts}" fill="{fill}" />')

    def layer_band(self, x: float, y: float, w: float, h: float, num: str, title: str, goals: list[str], tint: str, bd: str, accent: str, rail_w: float = 146) -> tuple[float, float, float, float]:
        """ProcessOn horizontal layer band with left numbered index rail."""
        self.rect(x, y, w, h, fill=tint, stroke=bd, sw=1.3, rx=8, shadow=True)
        # Left index rail divider
        self.add(f'<line x1="{x + rail_w:.1f}" y1="{y + 10:.1f}" x2="{x + rail_w:.1f}" y2="{y + h - 10:.1f}" stroke="{bd}" stroke-width="1.2" />')
        # Numbered badge
        self.pill(x + 14, y + 14, 28, 22, num, bg=accent, fg="#ffffff", font_size=10.5, mono=True, weight=700, rx=5)
        self.text(x + 14, y + 54, title, size=13, weight=700, fill=P["ink"])
        gy = y + 72
        for g in goals:
            self.text(x + 14, gy, "· " + g, size=9.6, fill=P["muted"])
            gy += 14.5
        return (x + rail_w + 14, y + 10, w - rail_w - 28, h - 20)

    def group_box(self, x: float, y: float, w: float, h: float, title: str, accent: str, dashed: bool = False, bg: str = "#ffffff", bd: str = "", tag: str = "") -> tuple[float, float, float, float]:
        """ProcessOn sub-domain container with ▎ vertical bar marker."""
        stroke = bd or (accent + "88" if dashed else P["border_strong"])
        dash = "5,3.5" if dashed else ""
        self.rect(x, y, w, h, fill=bg, stroke=stroke, sw=1.1, rx=7, dash=dash)
        self.rect(x + 10, y + 10, 3.5, 13, fill=accent, rx=1.5)
        self.text(x + 19, y + 21, title, size=11.4, weight=700, fill=P["ink"])
        if tag:
            tw = self.badge_w(tag, 8.6)
            self.pill(x + w - tw - 10, y + 8, tw, 17, tag, bg=P["subtle"], fg=accent, font_size=8.6, mono=False, rx=4)
        return (x + 10, y + 31, w - 20, h - 39)

    def leaf_brick(self, x: float, y: float, w: float, h: float, title: str, tag: str = "", sub: str = "", accent: str = P["sky"], bd: str = "", dashed: bool = False, bg: str = "#ffffff"):
        """Crisp white component/capability brick."""
        stroke = bd or (accent + "66" if dashed else P["border"])
        self.rect(x, y, w, h, fill=bg, stroke=stroke, sw=1.0, rx=5, dash="4,3" if dashed else "")
        if tag and sub:
            tw = self.pill_auto(x + 7, y + 5, tag, bg=P["subtle"], fg=accent, h=15, font_size=8.0, rx=3)
            self.text(x + 12 + tw, y + 16, fit(title, w - 18 - tw, 10.3), size=10.3, weight=600, fill=P["ink"])
            self.text(x + 7, y + h - 6, fit(sub, w - 14, 8.6), size=8.6, fill=P["muted"])
        elif tag:
            tw = self.pill_auto(x + 7, y + (h - 15) / 2, tag, bg=P["subtle"], fg=accent, h=15, font_size=8.2, rx=3)
            self.text(x + 12 + tw, y + h / 2 + 3.8, fit(title, w - 18 - tw, 10.4), size=10.4, weight=600, fill=P["ink"])
        elif sub:
            self.text(x + w / 2, y + h / 2 - 2.5, fit(title, w - 12, 10.6), size=10.6, weight=600, fill=P["ink"], anchor="middle")
            self.text(x + w / 2, y + h / 2 + 11.5, fit(sub, w - 12, 8.9), size=8.9, fill=P["muted"], anchor="middle")
        else:
            self.text(x + w / 2, y + h / 2 + 3.8, fit(title, w - 12, 10.5), size=10.5, weight=600, fill=P["ink"], anchor="middle")

    def cross_rail(self, x: float, y: float, w: float, h: float, num: str, title: str, scope: str, tint: str, bd: str, accent: str) -> tuple[float, float, float, float]:
        """Full-height vertical cross-cutting sidebar (横切 XX-YY)."""
        self.rect(x, y, w, h, fill=tint, stroke=bd, sw=1.3, rx=8, shadow=True)
        self.rect(x, y, w, 5, fill=accent, rx=2.5)
        self.pill(x + 12, y + 14, 28, 20, num, bg=accent, fg="#ffffff", font_size=9.8, mono=True, weight=700, rx=5)
        self.pill_auto(x + w - 74, y + 14, scope, bg="#ffffff", fg=accent, border=bd, h=20, font_size=8.6, mono=False, rx=4)
        self.text(x + 12, y + 54, title, size=13, weight=700, fill=P["ink"])
        return (x + 10, y + 66, w - 20, h - 76)

    def icon(self, kind: str, x: float, y: float, size: float = 18, color: str = P["sky"]):
        """Minimal vector icon drawn in [x, y, size, size]."""
        s = size / 24.0
        g = f'<g transform="translate({x:.1f},{y:.1f}) scale({s:.3f})" fill="none" stroke="{color}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">'
        if kind == "db":
            g += '<ellipse cx="12" cy="5" rx="8" ry="3"/><path d="M4 5v14c0 1.66 3.58 3 8 3s8-1.34 8-3V5"/><path d="M4 12c0 1.66 3.58 3 8 3s8-1.34 8-3"/>'
        elif kind == "shield":
            g += '<path d="M12 2l8 3.5v6.2c0 5-3.4 9.5-8 10.8-4.6-1.3-8-5.8-8-10.8V5.5L12 2z"/><path d="M9 12l2 2 4-4"/>'
        elif kind == "server":
            g += '<rect x="3" y="4" width="18" height="6" rx="2"/><rect x="3" y="14" width="18" height="6" rx="2"/><circle cx="7" cy="7" r="1"/><circle cx="7" cy="17" r="1"/>'
        elif kind == "globe":
            g += '<circle cx="12" cy="12" r="9"/><path d="M3 12h18"/><path d="M12 3a14 14 0 0 1 0 18 14 14 0 0 1 0-18"/>'
        elif kind == "layers":
            g += '<path d="M12 3l9 5-9 5-9-5 9-5z"/><path d="M3 13l9 5 9-5"/><path d="M3 17l9 5 9-5"/>'
        elif kind == "bolt":
            g += '<polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/>'
        g += "</g>"
        self.add(g)

    def legend_items(self, items: list[tuple[str, str]], note: str):
        """Footer legend with UML glyphs. items: (glyph, label); glyph is an edge kind
        from UML_EDGE_GLYPHS, or 'box:<tone>' / 'dash:<tone>' / 'note' / 'bar' / 'initial' / 'final'."""
        fy = self.h - 42
        self.rect(0, fy, self.w, 42, fill=P["surface"], stroke=P["border"], sw=1, rx=0)
        self.text(28, fy + 25, "图例：", size=10, weight=700, fill=P["ink2"])
        lx = 66.0
        cy = fy + 21
        for glyph, label in items:
            if glyph.startswith("box:") or glyph.startswith("dash:"):
                kind, t = glyph.split(":", 1)
                self.rect(lx, cy - 6, 18, 12, fill=P[t + "_bg"], stroke=P[t], sw=1.2, rx=2, dash="3,2" if kind == "dash" else "")
                gw = 18
            elif glyph == "note":
                self.add(f'<path d="M {lx:.1f} {cy - 6:.1f} h 13 l 5 5 v 7 h -18 z" fill="{P["amber_bg"]}" stroke="{P["amber"]}" stroke-width="1"/>')
                gw = 18
            elif glyph == "bar":
                self.rect(lx, cy - 2.5, 22, 5, fill=P["ink"], rx=1.5)
                gw = 22
            elif glyph == "initial":
                self.add(f'<circle cx="{lx + 6:.1f}" cy="{cy:.1f}" r="6" fill="{P["ink"]}"/>')
                gw = 12
            elif glyph == "final":
                self.add(f'<circle cx="{lx + 7:.1f}" cy="{cy:.1f}" r="7" fill="#fff" stroke="{P["ink"]}" stroke-width="1.3"/><circle cx="{lx + 7:.1f}" cy="{cy:.1f}" r="3.8" fill="{P["ink"]}"/>')
                gw = 14
            else:
                dash, start, end = UML_EDGE_GLYPHS[glyph]
                a = [f'd="M {lx + 2:.1f} {cy:.1f} H {lx + 34:.1f}"', f'stroke="{P["ink2"]}" stroke-width="1.3" fill="none"']
                if dash:
                    a.append(f'stroke-dasharray="{dash}"')
                if start:
                    a.append(f'marker-start="url(#{start})"')
                if end:
                    a.append(f'marker-end="url(#{end})"')
                self.add(f'<path {" ".join(a)} />')
                gw = 36
            self.text(lx + gw + 5, fy + 25, label, size=9.6, fill=P["ink2"])
            lx += gw + 5 + vis_width(label) * 9.6 * 0.56 + 18
        self.text(self.w - 28, fy + 25, note, size=9.8, fill=P["muted"], anchor="end", mono=True)

    def legend_footer(self, note: str, extra: str = ""):
        fy = self.h - 42
        self.rect(0, fy, self.w, 42, fill=P["surface"], stroke=P["border"], sw=1, rx=0)
        # Left legend chips
        lx = 28
        self.text(lx, fy + 25, "图例：", size=10, weight=700, fill=P["ink2"])
        lx += 36
        self.rect(lx, fy + 15, 18, 12, fill="#ffffff", stroke=P["sky"], sw=1.2, rx=2)
        self.text(lx + 23, fy + 25, "基线组件", size=9.8, fill=P["ink2"])
        lx += 78
        self.rect(lx, fy + 15, 18, 12, fill="#ffffff", stroke=P["amber"], sw=1.2, rx=2, dash="3,2")
        self.text(lx + 23, fy + 25, "外部边界 / 可选分区", size=9.8, fill=P["ink2"])
        lx += 132
        self.rect(lx, fy + 15, 18, 12, fill=P["amber_bg"], stroke=P["amber_bd"], sw=1.2, rx=2)
        self.text(lx + 23, fy + 25, "待决 / 未知项", size=9.8, fill=P["ink2"])
        lx += 108
        if extra:
            self.text(lx, fy + 25, "｜  " + extra, size=9.8, fill=P["muted"])
        self.text(self.w - 28, fy + 25, note, size=9.8, fill=P["muted"], anchor="end", mono=True)

    def render(self) -> str:
        defs = f"""<defs>
  <linearGradient id="hdr-grad" x1="0" y1="0" x2="1" y2="0">
    <stop offset="0%" stop-color="#1e3a8a"/>
    <stop offset="50%" stop-color="#4353ff"/>
    <stop offset="100%" stop-color="#0e7490"/>
  </linearGradient>
  <linearGradient id="brick-navy" x1="0" y1="0" x2="0" y2="1">
    <stop offset="0%" stop-color="#1e40af"/>
    <stop offset="100%" stop-color="#1e3a8a"/>
  </linearGradient>
  <filter id="card-shadow" x="-3%" y="-4%" width="106%" height="110%">
    <feDropShadow dx="0" dy="1.5" stdDeviation="2.5" flood-color="#0f172a" flood-opacity="0.05"/>
  </filter>
  <marker id="arrow" viewBox="0 0 10 10" refX="8.5" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse"><path d="M 0 1.5 L 8.5 5 L 0 8.5 z" fill="{P['border_strong']}"/></marker>
  <marker id="arrow-sky" viewBox="0 0 10 10" refX="8.5" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse"><path d="M 0 1.5 L 8.5 5 L 0 8.5 z" fill="{P['sky']}"/></marker>
  <marker id="arrow-indigo" viewBox="0 0 10 10" refX="8.5" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse"><path d="M 0 1.5 L 8.5 5 L 0 8.5 z" fill="{P['indigo']}"/></marker>
  <marker id="arrow-cyan" viewBox="0 0 10 10" refX="8.5" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse"><path d="M 0 1.5 L 8.5 5 L 0 8.5 z" fill="{P['cyan']}"/></marker>
  <marker id="arrow-emerald" viewBox="0 0 10 10" refX="8.5" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse"><path d="M 0 1.5 L 8.5 5 L 0 8.5 z" fill="{P['emerald']}"/></marker>
  <marker id="arrow-amber" viewBox="0 0 10 10" refX="8.5" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse"><path d="M 0 1.5 L 8.5 5 L 0 8.5 z" fill="{P['amber']}"/></marker>
  <marker id="arrow-violet" viewBox="0 0 10 10" refX="8.5" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse"><path d="M 0 1.5 L 8.5 5 L 0 8.5 z" fill="{P['violet']}"/></marker>
{UML_MARKERS}
</defs>"""
        return (
            f'<?xml version="1.0" encoding="UTF-8"?>\n'
            f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {self.w} {self.h}" width="{self.w}" height="{self.h}">\n'
            f'{defs}\n' + "\n".join(self.els) + '\n</svg>\n'
        )
