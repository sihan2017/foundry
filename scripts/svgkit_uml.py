#!/usr/bin/env python3
"""svgkit_uml: declarative UML 2.5 renderers on top of svgkit.Blueprint.

One JSON spec -> one 1440px-wide SVG that follows docs/DIAGRAM_SPEC.md.
Supported `type`: sequence | state | activity | class | er | usecase | component | deployment | package.
Spec schema and examples: .agents/skills/svg-diagrams/references/spec-schema.md
"""

from __future__ import annotations

from dataclasses import dataclass, field

from svgkit import P, UML_EDGE_GLYPHS, Blueprint, fit, vis_width, wrap_lines

W = 1440
MARGIN = 40
FOOTER = 42
INK = P["ink2"]
TONES = ("sky", "cyan", "indigo", "amber", "emerald", "violet", "rose", "slate")
NOTE = "make gen-uml-svgs · make check-uml-svgs"

VIEW = {
    "sequence": "时序图", "state": "状态机图", "activity": "活动图", "class": "类图", "er": "ER 图",
    "usecase": "用例图", "component": "组件图", "deployment": "部署图", "package": "包图",
}
GRAPH_TYPES = set(VIEW) - {"sequence"}

LEGENDS = {
    "sequence": [("sync", "同步调用"), ("async", "异步消息"), ("return", "返回"), ("box:sky", "激活条"), ("dash:indigo", "组合片段 alt/opt/loop"), ("note", "注释")],
    "state": [("initial", "初始"), ("final", "终止"), ("transition", "迁移 事件 [守卫] / 动作"), ("box:amber", "状态"), ("note", "注释")],
    "activity": [("initial", "开始"), ("final", "结束"), ("flow", "控制流"), ("box:sky", "动作"), ("bar", "分叉/汇合"), ("dash:slate", "泳道")],
    "class": [("generalization", "泛化"), ("realization", "实现"), ("composition", "组合"), ("aggregation", "聚合"), ("directed", "关联"), ("dependency", "依赖")],
    "er": [("er-1n", "一对多（1 ‖ — 0..*）"), ("box:emerald", "实体"), ("note", "注释")],
    "usecase": [("association", "参与"), ("include", "«include»"), ("extend", "«extend»"), ("generalization", "泛化"), ("box:sky", "系统边界")],
    "component": [("assembly", "装配"), ("dependency", "依赖"), ("box:indigo", "组件"), ("dash:amber", "外部/可选")],
    "deployment": [("directed", "通信路径"), ("dependency", "部署依赖"), ("box:slate", "节点"), ("dash:amber", "可选/外部")],
    "package": [("dependency", "导入/依赖"), ("box:violet", "包"), ("note", "注释")],
}

DEFAULT_EDGE = {
    "state": "transition", "activity": "flow", "class": "directed", "er": "er-1n", "usecase": "association",
    "component": "dependency", "deployment": "directed", "package": "dependency",
}

ER_CARD = {"one": "er-one", "zero_one": "er-zero-one", "many": "er-many", "one_many": "er-one-many", "zero_many": "er-zero-many"}

NODE_SIZE = {
    "state": (190, 62), "initial": (20, 20), "final": (24, 24), "choice": (34, 34), "fork": (150, 7), "join": (150, 7),
    "action": (190, 54), "decision": (40, 40), "merge": (40, 40),
    "class": (240, 0), "interface": (240, 0), "abstract": (240, 0), "enum": (200, 0),
    "entity": (250, 0), "actor": (70, 92), "usecase": (210, 56),
    "component": (230, 74), "port_provided": (18, 18), "port_required": (20, 20), "database": (170, 82),
    "artifact": (200, 52), "device": (220, 80), "note": (220, 0), "box": (200, 56),
}
RECT_LIKE = {"state", "action", "class", "interface", "abstract", "enum", "entity", "component", "database", "artifact", "device", "note", "box", "fork", "join", "usecase"}


def tone(name: str | None) -> tuple[str, str, str]:
    t = name or "sky"
    return P[t], P[t + "_bg"], P[t + "_bd"]


def tw(s: str, size: float) -> float:
    return vis_width(s) * size * 0.56


# --------------------------------------------------------------------------------------------
# Validation
# --------------------------------------------------------------------------------------------

def validate(spec: dict) -> list[str]:
    errs: list[str] = []
    t = spec.get("type")
    if t not in VIEW:
        return [f"unknown type {t!r}; expected one of {sorted(VIEW)}"]
    for k in ("code", "title"):
        if not spec.get(k):
            errs.append(f"missing required field '{k}'")
    if not str(spec.get("code", "")).startswith("UML-"):
        errs.append("code must start with 'UML-' (e.g. UML-SEQ-01)")
    for tn in _tones_used(spec):
        if tn not in TONES:
            errs.append(f"unknown tone {tn!r}; expected one of {TONES}")
    if t == "sequence":
        ids = [p.get("id") for p in spec.get("participants", [])]
        if len(ids) < 2:
            errs.append("sequence needs >= 2 participants")
        if len(set(ids)) != len(ids):
            errs.append("duplicate participant id")
        _validate_steps(spec.get("steps", []), set(ids), errs)
        return errs
    nodes = spec.get("nodes", [])
    ids = [n.get("id") for n in nodes]
    if len(set(ids)) != len(ids):
        errs.append("duplicate node id")
    for n in nodes:
        if n.get("kind") not in NODE_SIZE:
            errs.append(f"node {n.get('id')!r}: unknown kind {n.get('kind')!r}")
        if "at" not in n:
            errs.append(f"node {n.get('id')!r}: missing 'at' [col, row]")
    idset = set(ids)
    for i, e in enumerate(spec.get("edges", [])):
        for end in ("from", "to"):
            if e.get(end) not in idset:
                errs.append(f"edge #{i}: unknown {end} node {e.get(end)!r}")
        k = e.get("kind", DEFAULT_EDGE[t])
        if k not in UML_EDGE_GLYPHS and k != "relation":
            errs.append(f"edge #{i}: unknown kind {k!r}")
        for ck in ("from_card", "to_card"):
            if ck in e and e[ck] not in ER_CARD:
                errs.append(f"edge #{i}: {ck} must be one of {sorted(ER_CARD)}")
    return errs


def _tones_used(spec: dict) -> list[str]:
    out = []
    for coll in ("participants", "nodes", "containers", "lanes"):
        for item in spec.get(coll, []):
            if "tone" in item:
                out.append(item["tone"])
    return out


def _validate_steps(steps: list, ids: set, errs: list[str]):
    for s in steps:
        if "msg" in s:
            for pid in s["msg"]:
                if pid not in ids:
                    errs.append(f"message references unknown participant {pid!r}")
            if s.get("kind", "sync") not in ("sync", "async", "return", "create"):
                errs.append(f"message kind {s.get('kind')!r} invalid")
        elif "frag" in s:
            _validate_steps(s.get("steps", []), ids, errs)
            for br in s.get("else", []):
                _validate_steps(br.get("steps", []), ids, errs)
        elif "note" in s:
            for pid in s.get("over", []):
                if pid not in ids:
                    errs.append(f"note references unknown participant {pid!r}")
        elif "activate" in s or "deactivate" in s:
            pid = s.get("activate") or s.get("deactivate")
            if pid not in ids:
                errs.append(f"activation references unknown participant {pid!r}")
        elif "divider" not in s:
            errs.append(f"unknown step {s!r}")


# --------------------------------------------------------------------------------------------
# Shared header helpers
# --------------------------------------------------------------------------------------------

def _content_top(spec: dict) -> float:
    return 118.0 if spec.get("refs") else 98.0


def _new_doc(spec: dict, height: float) -> Blueprint:
    b = Blueprint(W, int(round(height)), spec["title"], spec.get("subtitle", ""), spec["code"], spec.get("view", VIEW[spec["type"]]), method="UML 2.5")
    refs = spec.get("refs") or []
    if refs:
        b.text(MARGIN, 101, "挂接", size=9.6, weight=700, fill=P["muted"])
        x = MARGIN + 28
        for r in refs:
            x += b.pill_auto(x, 89, r, bg=P["indigo_bg"], fg=P["indigo"], border=P["indigo_bd"], h=17, font_size=8.4, rx=3) + 6
    return b


# --------------------------------------------------------------------------------------------
# Sequence diagrams
# --------------------------------------------------------------------------------------------

@dataclass
class _SeqLayout:
    cx: dict
    y: float
    ops: list = field(default_factory=list)
    active: dict = field(default_factory=dict)  # pid -> list of start ys
    n: int = 0


def render_sequence(spec: dict) -> str:
    parts = spec["participants"]
    n = len(parts)
    col = (W - 2 * MARGIN) / n
    cx = {p["id"]: MARGIN + (i + 0.5) * col for i, p in enumerate(parts)}
    order = {p["id"]: i for i, p in enumerate(parts)}
    top = _content_top(spec) + 6
    head_h = 74 if any(p.get("kind") == "actor" for p in parts) else 56
    L = _SeqLayout(cx=cx, y=top + head_h + 26)
    auto = spec.get("autonumber", True)

    def off(pid: str, toward: float) -> float:
        depth = len(L.active.get(pid, []))
        return cx[pid] + (5 * depth if depth else 0) * (1 if toward > cx[pid] else -1)

    def layout(steps: list, depth: int) -> set:
        touched: set = set()
        for s in steps:
            if "msg" in s:
                a, z = s["msg"]
                touched |= {order[a], order[z]}
                kind = s.get("kind", "sync")
                if a == z:
                    y = L.y + 14
                    x = off(a, cx[a] + 1)
                    L.n += 1
                    L.ops.append(("self", x, y, s.get("text", ""), kind, L.n if auto else 0))
                    L.y += 54
                else:
                    y = L.y + 24
                    if s.get("activate") and kind != "return":
                        pass
                    x1 = off(a, cx[z])
                    x2 = off(z, cx[a])
                    L.n += 1
                    L.ops.append(("msg", x1, x2, y, s.get("text", ""), kind, L.n if auto else 0))
                    if s.get("deactivate") and L.active.get(a):
                        L.ops.append(("act", a, L.active[a].pop(), y, len(L.active[a])))
                    if s.get("activate"):
                        L.active.setdefault(z, []).append(y)
                    L.y += 40
            elif "activate" in s:
                L.active.setdefault(s["activate"], []).append(L.y + 6)
            elif "deactivate" in s:
                pid = s["deactivate"]
                if L.active.get(pid):
                    L.ops.append(("act", pid, L.active[pid].pop(), L.y + 4, len(L.active[pid])))
            elif "note" in s:
                over = s.get("over") or [parts[0]["id"]]
                xs = [cx[p] for p in over]
                x0, x1 = min(xs) - 70, max(xs) + 70
                lines = wrap_lines(s["note"], x1 - x0 - 20, 9.4, max_lines=4)
                h = 14 + 14 * len(lines)
                L.ops.append(("note", x0, L.y + 8, x1 - x0, h, lines))
                touched |= {order[p] for p in over}
                L.y += h + 18
            elif "divider" in s:
                L.ops.append(("divider", L.y + 16, s["divider"]))
                L.y += 34
            elif "frag" in s:
                y0 = L.y + 4
                L.y += 34
                inner = layout(s.get("steps", []), depth + 1)
                seps = []
                for br in s.get("else", []):
                    seps.append((L.y + 4, br.get("cond", "")))
                    L.y += 30
                    inner |= layout(br.get("steps", []), depth + 1)
                y1 = L.y + 6
                L.y += 18
                touched |= inner
                lo, hi = (min(inner), max(inner)) if inner else (0, 0)
                x0 = max(24.0, cx[parts[lo]["id"]] - 82 + depth * 10)
                x1 = min(W - 24.0, cx[parts[hi]["id"]] + 82 - depth * 10)
                need = tw(s.get("cond", ""), 9.4) + 92
                x1 = min(W - 24.0, max(x1, x0 + need))
                L.ops.insert(0, ("frag", x0, y0, x1, y1, s["frag"], s.get("cond", ""), seps))
        return touched

    layout(spec.get("steps", []), 0)
    end_y = L.y + 10
    for pid, ys in L.active.items():
        for y0 in ys:
            L.ops.append(("act", pid, y0, end_y - 6, 0))
    height = end_y + 28 + FOOTER
    b = _new_doc(spec, height)

    # fragments behind everything
    for op in [o for o in L.ops if o[0] == "frag"]:
        _, x0, y0, x1, y1, kind, cond, seps = op
        b.rect(x0, y0, x1 - x0, y1 - y0, fill="#ffffff", stroke=P["indigo"], sw=1.1, rx=4, dash="5,3")
        lw = tw(kind, 9.6) + 22
        b.add(f'<path d="M {x0:.1f} {y0:.1f} h {lw:.1f} v 13 l -7 7 h {-(lw - 7):.1f} z" fill="{P["indigo"]}"/>')
        b.text(x0 + 8, y0 + 14.5, kind, size=9.6, weight=700, fill="#ffffff", mono=True)
        if cond:
            b.text(x0 + lw + 10, y0 + 15, f"[{cond}]", size=9.4, weight=600, fill=P["indigo"], mono=True)
        for sy, sc in seps:
            b.add(f'<line x1="{x0:.1f}" y1="{sy:.1f}" x2="{x1:.1f}" y2="{sy:.1f}" stroke="{P["indigo"]}" stroke-width="1" stroke-dasharray="5,3"/>')
            b.text(x0 + 10, sy + 16, f"[{sc}]", size=9.4, weight=600, fill=P["indigo"], mono=True)

    # lifelines + heads
    head_top = top
    for p in parts:
        x = cx[p["id"]]
        b.add(f'<line x1="{x:.1f}" y1="{head_top + head_h:.1f}" x2="{x:.1f}" y2="{end_y:.1f}" stroke="{P["border_strong"]}" stroke-width="1.2" stroke-dasharray="5,4"/>')
    for p in parts:
        _seq_head(b, p, cx[p["id"]], head_top, min(col - 24, 196), head_h)

    for op in L.ops:
        if op[0] == "act":
            _, pid, y0, y1, depth = op
            t, bg, bd = tone(_ptone(parts, pid))
            b.rect(cx[pid] - 5 + depth * 5, y0, 10, max(8.0, y1 - y0), fill=bg, stroke=t, sw=1.1, rx=1.5)
    for op in L.ops:
        if op[0] == "msg":
            _, x1, x2, y, text, kind, num = op
            dash, _, end = UML_EDGE_GLYPHS[kind if kind != "create" else "return"]
            color = P["muted"] if kind == "return" else INK
            b.add(f'<path d="M {x1:.1f} {y:.1f} H {x2:.1f}" stroke="{color}" stroke-width="1.3" fill="none"' + (f' stroke-dasharray="{dash}"' if dash else "") + f' marker-end="url(#{end})"/>')
            _msg_label(b, (x1 + x2) / 2, y - 7, abs(x2 - x1) - 16, ("«create» " if kind == "create" else "") + text, num, kind == "return")
        elif op[0] == "self":
            _, x, y, text, kind, num = op
            b.add(f'<path d="M {x:.1f} {y:.1f} H {x + 36:.1f} V {y + 22:.1f} H {x + 2:.1f}" stroke="{INK}" stroke-width="1.3" fill="none" marker-end="url(#u-arrow)"/>')
            lab = f"{num}" if num else ""
            lx = x + 44
            if lab:
                lx += b.pill_auto(lx, y + 2, lab, bg=P["navy_dark"], fg="#ffffff", h=15, font_size=8.2, rx=7.5) + 5
            b.text(lx, y + 14, fit(text, W - lx - 30, 9.8), size=9.8, fill=P["ink"])
        elif op[0] == "note":
            _, x0, y0, w, h, lines = op
            _note_shape(b, x0, y0, w, h)
            b.lines(x0 + 10, y0 + 17, lines, size=9.4, lh=14, fill=P["ink2"])
        elif op[0] == "divider":
            _, y, text = op
            b.add(f'<line x1="{MARGIN:.1f}" y1="{y:.1f}" x2="{W - MARGIN:.1f}" y2="{y:.1f}" stroke="{P["border_strong"]}" stroke-width="1.2" stroke-dasharray="2,3"/>')
            lw = tw(text, 9.6) + 24
            b.pill(W / 2 - lw / 2, y - 9, lw, 18, text, bg=P["subtle"], fg=P["ink2"], border=P["border_strong"], font_size=9.6, mono=False, rx=4)

    b.legend_items(LEGENDS["sequence"], NOTE)
    return b.render()


def _ptone(parts: list, pid: str) -> str:
    for p in parts:
        if p["id"] == pid:
            return p.get("tone", "sky")
    return "sky"


def _seq_head(b: Blueprint, p: dict, x: float, y: float, w: float, h: float):
    t, bg, bd = tone(p.get("tone"))
    kind = p.get("kind", "participant")
    label = p.get("label", p["id"])
    sub = p.get("sub", "")
    if kind == "actor":
        _stick(b, x, y + 4, t)
        b.text(x, y + h - 14, fit(label, w, 10.6), size=10.6, weight=700, fill=P["ink"], anchor="middle")
        if sub:
            b.text(x, y + h - 1, fit(sub, w, 8.6), size=8.6, fill=P["muted"], anchor="middle", mono=True)
        return
    by = y + h - 52
    if kind == "database":
        _cylinder(b, x - w / 2, by, w, 52, t, bg)
        b.text(x, by + 32, fit(label, w - 12, 10.4), size=10.4, weight=700, fill=P["ink"], anchor="middle")
        if sub:
            b.text(x, by + 46, fit(sub, w - 12, 8.4), size=8.4, fill=P["muted"], anchor="middle", mono=True)
        return
    b.rect(x - w / 2, by, w, 52, fill="#ffffff", stroke=t, sw=1.4, rx=6, shadow=True)
    b.rect(x - w / 2, by, w, 4, fill=t, rx=2)
    stereo = {"boundary": "«boundary»", "control": "«control»", "entity": "«entity»"}.get(kind, "")
    ty = by + 22
    if stereo:
        b.text(x, by + 17, stereo, size=8.2, fill=t, anchor="middle", mono=True)
        ty = by + 31
    b.text(x, ty, fit(label, w - 12, 10.6), size=10.6, weight=700, fill=P["ink"], anchor="middle")
    if sub:
        b.text(x, ty + 14, fit(sub, w - 12, 8.4), size=8.4, fill=P["muted"], anchor="middle", mono=True)


def _msg_label(b: Blueprint, x: float, y: float, maxw: float, text: str, num: int, muted: bool):
    size = 9.6
    text = fit(text, max(40.0, maxw - (22 if num else 0)), size)
    total = tw(text, size) + (22 if num else 0)
    sx = x - total / 2
    if num:
        b.pill(sx, y - 10.5, 17, 15, str(num), bg=P["navy_dark"], fg="#ffffff", font_size=8.0, rx=7.5)
        sx += 22
    b.text(sx, y, text, size=size, fill=P["muted"] if muted else P["ink"], weight=400 if muted else 600)


def _stick(b: Blueprint, x: float, y: float, color: str):
    b.add(
        f'<g fill="none" stroke="{color}" stroke-width="1.8" stroke-linecap="round">'
        f'<circle cx="{x:.1f}" cy="{y + 8:.1f}" r="7" fill="#ffffff"/>'
        f'<path d="M {x:.1f} {y + 15:.1f} V {y + 34:.1f} M {x - 12:.1f} {y + 22:.1f} H {x + 12:.1f} '
        f'M {x:.1f} {y + 34:.1f} L {x - 10:.1f} {y + 48:.1f} M {x:.1f} {y + 34:.1f} L {x + 10:.1f} {y + 48:.1f}"/></g>'
    )


def _cylinder(b: Blueprint, x: float, y: float, w: float, h: float, color: str, bg: str):
    ry = 7
    b.add(
        f'<path d="M {x:.1f} {y + ry:.1f} A {w / 2:.1f} {ry} 0 0 1 {x + w:.1f} {y + ry:.1f} V {y + h - ry:.1f} '
        f'A {w / 2:.1f} {ry} 0 0 1 {x:.1f} {y + h - ry:.1f} Z" fill="{bg}" stroke="{color}" stroke-width="1.4"/>'
        f'<path d="M {x:.1f} {y + ry:.1f} A {w / 2:.1f} {ry} 0 0 0 {x + w:.1f} {y + ry:.1f}" fill="none" stroke="{color}" stroke-width="1.4"/>'
    )


def _note_shape(b: Blueprint, x: float, y: float, w: float, h: float):
    c = 10
    b.add(
        f'<path d="M {x:.1f} {y:.1f} H {x + w - c:.1f} L {x + w:.1f} {y + c:.1f} V {y + h:.1f} H {x:.1f} Z" '
        f'fill="{P["amber_bg"]}" stroke="{P["amber"]}" stroke-width="1.1"/>'
        f'<path d="M {x + w - c:.1f} {y:.1f} V {y + c:.1f} H {x + w:.1f}" fill="none" stroke="{P["amber"]}" stroke-width="1.1"/>'
    )


# --------------------------------------------------------------------------------------------
# Graph diagrams (state / activity / class / er / usecase / component / deployment / package)
# --------------------------------------------------------------------------------------------

@dataclass
class _Node:
    spec: dict
    x: float
    y: float
    w: float
    h: float

    @property
    def cx(self) -> float:
        return self.x + self.w / 2

    @property
    def cy(self) -> float:
        return self.y + self.h / 2

    def side(self, s: str, off: float = 0.0) -> tuple[float, float]:
        if self.spec["kind"] not in RECT_LIKE:
            off = 0.0
        if s == "top":
            return (self.cx + off, self.y)
        if s == "bottom":
            return (self.cx + off, self.y + self.h)
        if s == "left":
            return (self.x, self.cy + off)
        return (self.x + self.w, self.cy + off)


class _Grid:
    def __init__(self, spec: dict, top: float):
        g = spec.get("grid", {})
        lanes = spec.get("lanes") or []
        self.cols = len(lanes) if lanes else g.get("cols", 4)
        self.x0 = g.get("x0", MARGIN)
        self.col_w = g.get("col_w", (W - 2 * self.x0) / self.cols)
        rows = g.get("rows", 3)
        self.row_h = g.get("row_heights") or [g.get("row_h", 130)] * rows
        self.lane_head = 36 if lanes else 0
        self.top = top
        self.y0 = top + 8 + self.lane_head

    def center(self, at: list) -> tuple[float, float]:
        c, r = float(at[0]), float(at[1])
        x = self.x0 + (c + 0.5) * self.col_w
        ri = min(int(r), len(self.row_h) - 1)
        y = self.y0 + sum(self.row_h[:ri]) + (r - ri) * self.row_h[ri] + self.row_h[ri] / 2
        return x, y

    def cell_box(self, cells: list) -> tuple[float, float, float, float]:
        c0, r0, c1, r1 = cells
        x0 = self.x0 + c0 * self.col_w
        x1 = self.x0 + (c1 + 1) * self.col_w
        y0 = self.y0 + sum(self.row_h[: int(r0)])
        y1 = self.y0 + sum(self.row_h[: int(r1) + 1])
        return x0, y0, x1 - x0, y1 - y0

    @property
    def bottom(self) -> float:
        return self.y0 + sum(self.row_h)


def _node_size(n: dict) -> tuple[float, float]:
    k = n["kind"]
    w, h = NODE_SIZE[k]
    w = n.get("w", w)
    if k in ("class", "interface", "abstract", "enum"):
        attrs, ops = n.get("attrs", []), n.get("ops", [])
        stereo = _class_stereo(n)
        h = 32 + (12 if stereo else 0) + max(1, len(attrs)) * 16 + 10 + (len(ops) * 16 + 10 if ops or k != "enum" else 0)
        if not ops and k != "enum":
            h = 32 + (12 if stereo else 0) + max(1, len(attrs)) * 16 + 10 + 18
    elif k == "entity":
        h = 34 + len(n.get("rows", [])) * 18 + 8
    elif k == "note":
        h = 16 + 14 * len(wrap_lines(n.get("label", ""), w - 20, 9.4, max_lines=6))
    elif k == "state" and n.get("body"):
        h = 40 + 15 * len(n["body"]) + 8
    if k in ("fork", "join") and n.get("orient") == "v":
        w, h = h, w
    return w, n.get("h", h)


def _class_stereo(n: dict) -> str:
    if n.get("stereotype"):
        return f"«{n['stereotype']}»"
    return {"interface": "«interface»", "enum": "«enumeration»", "abstract": ""}.get(n["kind"], "")


def render_graph(spec: dict) -> str:
    t = spec["type"]
    top = _content_top(spec)
    grid = _Grid(spec, top)
    height = grid.bottom + 22 + FOOTER
    b = _new_doc(spec, height)

    nodes: dict[str, _Node] = {}
    for n in spec.get("nodes", []):
        w, h = _node_size(n)
        x, y = grid.center(n["at"])
        x += n.get("dx", 0)
        y += n.get("dy", 0)
        nodes[n["id"]] = _Node(n, x - w / 2, y - h / 2, w, h)

    # lanes (activity swimlanes)
    lanes = spec.get("lanes") or []
    for i, lane in enumerate(lanes):
        lt, lbg, lbd = tone(lane.get("tone", "slate"))
        x = grid.x0 + i * grid.col_w
        b.rect(x + 3, grid.top, grid.col_w - 6, grid.bottom - grid.top + 10, fill=lbg if i % 2 == 0 else "#ffffff", stroke=lbd, sw=1.1, rx=6)
        b.rect(x + 3, grid.top, grid.col_w - 6, grid.lane_head, fill=lbg, stroke=lbd, sw=1.1, rx=6)
        b.rect(x + 3, grid.top + grid.lane_head - 4, grid.col_w - 6, 4, fill=lt, rx=0)
        b.text(x + grid.col_w / 2, grid.top + 22, fit(lane["label"], grid.col_w - 20, 11.4), size=11.4, weight=700, fill=P["ink"], anchor="middle")

    for c in spec.get("containers", []):
        _container(b, grid, c)

    edges = spec.get("edges", [])
    pair_count: dict = {}
    for e in edges:
        key = frozenset((e["from"], e["to"]))
        pair_count[key] = pair_count.get(key, 0) + 1
    pair_seen: dict = {}
    routed = []
    for e in edges:
        key = frozenset((e["from"], e["to"]))
        idx = pair_seen.get(key, 0)
        pair_seen[key] = idx + 1
        auto_off = (idx - (pair_count[key] - 1) / 2) * 18 if pair_count[key] > 1 else 0.0
        pts, sides = _route(nodes[e["from"]], nodes[e["to"]], e, auto_off)
        routed.append((e, pts, sides))
        _draw_edge_line(b, t, e, pts)

    for nid, nd in nodes.items():
        _draw_node(b, nd)

    for e, pts, sides in routed:
        _draw_edge_labels(b, t, e, pts, sides)

    b.legend_items(spec.get("legend") and [tuple(x) for x in spec["legend"]] or LEGENDS[t], NOTE)
    return b.render()


def _container(b: Blueprint, grid: _Grid, c: dict):
    x, y, w, h = grid.cell_box(c["cells"])
    pad = c.get("pad", 10)
    x, y, w, h = x + pad, y + pad - 4, w - 2 * pad, h - 2 * pad + 8
    t, bg, bd = tone(c.get("tone", "slate"))
    style = c.get("style", "zone")
    label = c.get("label", "")
    dashed = c.get("dashed", style == "zone")
    if style == "package":
        tabw = vis_width(label) * 10.6 * 0.64 + 32
        b.add(f'<path d="M {x:.1f} {y:.1f} h {tabw:.1f} v 22 h {-tabw:.1f} z" fill="{bg}" stroke="{t}" stroke-width="1.3"/>')
        b.rect(x, y + 22, w, h - 22, fill=bg, stroke=t, sw=1.3, rx=2, dash="5,3.5" if dashed else "")
        b.text(x + 12, y + 16, label, size=10.6, weight=700, fill=P["ink"])
        if c.get("sub"):
            b.text(x + tabw + 10, y + 16, c["sub"], size=8.8, fill=P["muted"], mono=True)
        return
    if style == "node3d":
        d = 12
        b.add(
            f'<path d="M {x:.1f} {y + d:.1f} l {d} {-d} h {w - d:.1f} v {h - d:.1f} l {-d} {d} Z" fill="{bd}" stroke="{t}" stroke-width="1.2"/>'
        )
        b.rect(x, y + d, w - d, h - d, fill=bg, stroke=t, sw=1.4, rx=0, dash="5,3.5" if dashed else "")
        stereo = c.get("stereotype", "node")
        st_txt = f"«{stereo}»"
        st_w = vis_width(st_txt) * 8.6 * 0.66
        b.text(x + 12, y + d + 18, st_txt, size=8.6, fill=t, mono=True)
        b.text(x + 12 + st_w + 10, y + d + 18, label, size=11.2, weight=700, fill=P["ink"])
        if c.get("sub"):
            b.text(x + w - d - 12, y + d + 18, c["sub"], size=8.6, fill=P["muted"], anchor="end", mono=True)
        return
    rx = 14 if style == "composite" else 8
    b.rect(x, y, w, h, fill=bg, stroke=t, sw=1.5 if style == "system" else 1.2, rx=rx, dash="6,4" if dashed else "")
    b.rect(x + 12, y + 11, 3.5, 13, fill=t, rx=1.5)
    b.text(x + 21, y + 22, label, size=11.4, weight=700, fill=P["ink"])
    if c.get("sub"):
        b.text(x + w - 12, y + 22, c["sub"], size=8.8, fill=P["muted"], anchor="end", mono=True)


def _route(a: _Node, z: _Node, e: dict, auto_off: float) -> tuple[list, tuple]:
    if a is z:
        x, y = a.x + a.w, a.cy
        return [(x, y - 12), (x + 30, y - 12), (x + 30, y + 12), (x, y + 12)], ("right", "right")
    dx, dy = z.cx - a.cx, z.cy - a.cy
    hz = ("right" if dx > 0 else "left", "left" if dx > 0 else "right")
    vt = ("bottom" if dy > 0 else "top", "top" if dy > 0 else "bottom")
    r = e.get("route", "auto")
    if r == "auto":
        if abs(dy) < 6:
            r = "h"
        elif abs(dx) < 6:
            r = "v"
        else:
            r = "hv" if abs(dx) >= abs(dy) else "vh"
    sa, sb = {"h": hz, "hvh": hz, "v": vt, "vhv": vt, "hv": (hz[0], vt[1]), "vh": (vt[0], hz[1])}[r]
    sa = e.get("from_side", sa)
    sb = e.get("to_side", sb)
    fo = e.get("from_off", auto_off)
    to = e.get("to_off", auto_off)
    pa, pb = a.side(sa, fo), z.side(sb, to)
    if "via" in e:
        return [pa] + [tuple(p) for p in e["via"]] + [pb], (sa, sb)
    ha, hb = sa in ("left", "right"), sb in ("left", "right")
    if ha and hb:
        if abs(pa[1] - pb[1]) < 1:
            pts = [pa, (pb[0], pa[1])]
        else:
            mx = e.get("mid", (pa[0] + pb[0]) / 2)
            pts = [pa, (mx, pa[1]), (mx, pb[1]), pb]
    elif not ha and not hb:
        if abs(pa[0] - pb[0]) < 1:
            pts = [pa, (pa[0], pb[1])]
        else:
            my = e.get("mid", (pa[1] + pb[1]) / 2)
            pts = [pa, (pa[0], my), (pb[0], my), pb]
    elif ha:
        pts = [pa, (pb[0], pa[1]), pb]
    else:
        pts = [pa, (pa[0], pb[1]), pb]
    return pts, (sa, sb)


def _edge_style(t: str, e: dict) -> tuple[str, str, str]:
    k = e.get("kind", DEFAULT_EDGE[t])
    if k == "relation" or (t == "er" and k != "anchor"):
        return "", ER_CARD[e.get("from_card", "one")], ER_CARD[e.get("to_card", "zero_many")]
    return UML_EDGE_GLYPHS[k]


def _draw_edge_line(b: Blueprint, t: str, e: dict, pts: list):
    dash, start, end = _edge_style(t, e)
    color = P["muted"] if e.get("kind") == "anchor" else INK
    d = "M " + " L ".join(f"{x:.1f} {y:.1f}" for x, y in pts)
    a = [f'd="{d}"', f'stroke="{color}" stroke-width="1.35" fill="none" stroke-linejoin="round"']
    if dash:
        a.append(f'stroke-dasharray="{dash}"')
    if start:
        a.append(f'marker-start="url(#{start})"')
    if end:
        a.append(f'marker-end="url(#{end})"')
    b.add(f'<path {" ".join(a)} />')


def _draw_edge_labels(b: Blueprint, t: str, e: dict, pts: list, sides: tuple):
    k = e.get("kind", DEFAULT_EDGE[t])
    label = e.get("label", "")
    if k in ("include", "extend"):
        label = f"«{k}»" + (f" {label}" if label else "")
    if label:
        if "label_at" in e:
            lx, ly = e["label_at"]
        else:
            segs = list(zip(pts, pts[1:]))
            (x1, y1), (x2, y2) = max(segs, key=lambda s: abs(s[1][0] - s[0][0]) + abs(s[1][1] - s[0][1]))
            lx, ly = (x1 + x2) / 2, (y1 + y2) / 2
        lx += e.get("label_dx", 0)
        ly += e.get("label_dy", 0)
        lines = label.split("\n")
        lw = max(vis_width(s) * 9.2 * 0.62 for s in lines) + 18
        lh = 6 + 13 * len(lines)
        b.rect(lx - lw / 2, ly - lh / 2, lw, lh, fill="#ffffff", stroke=P["border_strong"], sw=0.9, rx=4)
        for i, s in enumerate(lines):
            b.text(lx, ly - lh / 2 + 14 + i * 13, s, size=9.2, weight=600, fill=P["ink"], anchor="middle")
    for key, pt, side in (("from_label", pts[0], sides[0]), ("to_label", pts[-1], sides[1])):
        if key in e:
            x, y = pt
            ox, oy, anc = {"top": (7, -7, "start"), "bottom": (7, 15, "start"), "left": (-7, -6, "end"), "right": (7, -6, "start")}[side]
            b.text(x + ox, y + oy, e[key], size=9.0, weight=600, fill=P["ink2"], anchor=anc, mono=True)


def _draw_node(b: Blueprint, nd: _Node):
    n = nd.spec
    k = n["kind"]
    x, y, w, h = nd.x, nd.y, nd.w, nd.h
    t, bg, bd = tone(n.get("tone", {"state": "amber", "entity": "emerald", "interface": "violet", "component": "indigo", "device": "slate", "artifact": "slate"}.get(k, "sky")))
    label = n.get("label", n["id"])
    sub = n.get("sub", "")
    dash = "5,3.5" if n.get("dashed") else ""
    if k in ("initial",):
        b.add(f'<circle cx="{nd.cx:.1f}" cy="{nd.cy:.1f}" r="{w / 2:.1f}" fill="{P["ink"]}"/>')
        if n.get("label"):
            b.text(nd.cx, y - 7, label, size=9.0, fill=P["muted"], anchor="middle")
    elif k == "final":
        b.add(f'<circle cx="{nd.cx:.1f}" cy="{nd.cy:.1f}" r="{w / 2:.1f}" fill="#ffffff" stroke="{P["ink"]}" stroke-width="1.5"/><circle cx="{nd.cx:.1f}" cy="{nd.cy:.1f}" r="{w / 2 - 5:.1f}" fill="{P["ink"]}"/>')
        if n.get("label"):
            b.text(nd.cx, y + h + 14, label, size=9.0, fill=P["muted"], anchor="middle")
    elif k in ("choice", "decision", "merge"):
        b.add(f'<path d="M {nd.cx:.1f} {y:.1f} L {x + w:.1f} {nd.cy:.1f} L {nd.cx:.1f} {y + h:.1f} L {x:.1f} {nd.cy:.1f} Z" fill="#ffffff" stroke="{t}" stroke-width="1.5"/>')
        if n.get("label"):
            b.text(x + w + 8, y + 4, label, size=9.2, weight=600, fill=P["ink2"])
    elif k in ("fork", "join"):
        b.rect(x, y, w, h, fill=P["ink"], rx=2)
    elif k == "state":
        b.rect(x, y, w, h, fill="#ffffff", stroke=t, sw=1.5, rx=14, dash=dash, shadow=True)
        body = n.get("body", [])
        if body:
            b.text(nd.cx, y + 22, fit(label, w - 20, 11.4), size=11.4, weight=700, fill=P["ink"], anchor="middle", mono=True)
            if sub:
                b.text(nd.cx, y + 35, fit(sub, w - 20, 8.8), size=8.8, fill=P["muted"], anchor="middle")
            b.add(f'<line x1="{x:.1f}" y1="{y + 41:.1f}" x2="{x + w:.1f}" y2="{y + 41:.1f}" stroke="{bd}" stroke-width="1"/>')
            b.lines(x + 10, y + 56, [fit(s, w - 20, 8.8) for s in body], size=8.8, lh=15, fill=P["ink2"])
        else:
            b.text(nd.cx, nd.cy - (2 if sub else -4), fit(label, w - 20, 11.4), size=11.4, weight=700, fill=P["ink"], anchor="middle", mono=True)
            if sub:
                b.text(nd.cx, nd.cy + 14, fit(sub, w - 20, 9.0), size=9.0, fill=P["muted"], anchor="middle")
    elif k in ("action", "box"):
        b.rect(x, y, w, h, fill="#ffffff", stroke=t, sw=1.4, rx=10 if k == "action" else 6, dash=dash, shadow=True)
        ls = wrap_lines(label, w - 18, 10.4, max_lines=2)
        base = nd.cy - (len(ls) - 1) * 7 + (3.5 if not sub else -3)
        b.lines(nd.cx, base, ls, size=10.4, lh=14, weight=600, fill=P["ink"], anchor="middle")
        if sub:
            b.text(nd.cx, base + 14 * (len(ls) - 1) + 15, fit(sub, w - 16, 8.6), size=8.6, fill=P["muted"], anchor="middle", mono=True)
    elif k in ("class", "interface", "abstract", "enum"):
        _class_box(b, nd, t, bg, bd)
    elif k == "entity":
        b.rect(x, y, w, h, fill="#ffffff", stroke=t, sw=1.4, rx=5, shadow=True)
        b.rect(x, y, w, 30, fill=t, rx=5)
        b.rect(x, y + 24, w, 6, fill=t)
        b.text(x + 10, y + 20, label, size=11, weight=700, fill="#ffffff", mono=True)
        if sub:
            b.text(x + w - 10, y + 20, sub, size=8.6, fill="#d1fae5", anchor="end")
        for i, row in enumerate(n.get("rows", [])):
            ry = y + 34 + i * 18
            if i % 2 == 1:
                b.rect(x + 1, ry, w - 2, 18, fill=bg, rx=0)
            key = row.get("key", "")
            if key:
                b.pill(x + 6, ry + 3, 24, 12, key, bg=P["amber_bg"] if key == "PK" else P["subtle"], fg=P["amber"] if key == "PK" else P["ink2"], font_size=7.4, rx=2)
            b.text(x + 36, ry + 13, row["name"], size=9.2, weight=700 if key == "PK" else 400, fill=P["ink"], mono=True)
            b.text(x + w - 10, ry + 13, row.get("type", ""), size=8.6, fill=P["muted"], anchor="end", mono=True)
    elif k == "actor":
        _stick(b, nd.cx, y, t)
        b.text(nd.cx, y + 66, label, size=10.6, weight=700, fill=P["ink"], anchor="middle")
        if sub:
            b.text(nd.cx, y + 80, sub, size=8.6, fill=P["muted"], anchor="middle")
    elif k == "usecase":
        b.add(f'<ellipse cx="{nd.cx:.1f}" cy="{nd.cy:.1f}" rx="{w / 2:.1f}" ry="{h / 2:.1f}" fill="{bg}" stroke="{t}" stroke-width="1.4"' + (f' stroke-dasharray="{dash}"' if dash else "") + "/>")
        ls = wrap_lines(label, w - 36, 10.2, max_lines=2)
        b.lines(nd.cx, nd.cy - (len(ls) - 1) * 7 + 3.5 - (6 if sub else 0), ls, size=10.2, lh=14, weight=600, fill=P["ink"], anchor="middle")
        if sub:
            b.text(nd.cx, nd.cy + 13, fit(sub, w - 40, 8.4), size=8.4, fill=P["muted"], anchor="middle", mono=True)
    elif k == "component":
        b.rect(x, y, w, h, fill="#ffffff", stroke=t, sw=1.4, rx=4, dash=dash, shadow=True)
        ix, iy = x + w - 26, y + 9
        b.add(f'<rect x="{ix:.1f}" y="{iy:.1f}" width="15" height="18" fill="#ffffff" stroke="{t}" stroke-width="1.1"/>'
              f'<rect x="{ix - 4:.1f}" y="{iy + 3:.1f}" width="8" height="4" fill="#ffffff" stroke="{t}" stroke-width="1.1"/>'
              f'<rect x="{ix - 4:.1f}" y="{iy + 10:.1f}" width="8" height="4" fill="#ffffff" stroke="{t}" stroke-width="1.1"/>')
        b.text(x + 12, y + 20, "«component»", size=8.4, fill=t, mono=True)
        b.text(x + 12, y + 40, fit(label, w - 48, 11), size=11, weight=700, fill=P["ink"])
        if sub:
            b.text(x + 12, y + 58, fit(sub, w - 24, 8.6), size=8.6, fill=P["muted"], mono=True)
    elif k == "port_provided":
        b.add(f'<circle cx="{nd.cx:.1f}" cy="{nd.cy:.1f}" r="{w / 2:.1f}" fill="#ffffff" stroke="{INK}" stroke-width="1.4"/>')
        b.text(nd.cx, y - 6, label, size=9.0, weight=600, fill=P["ink2"], anchor="middle", mono=True)
    elif k == "port_required":
        r = w / 2
        b.add(f'<path d="M {nd.cx:.1f} {y:.1f} A {r:.1f} {r:.1f} 0 0 0 {nd.cx:.1f} {y + h:.1f}" fill="none" stroke="{INK}" stroke-width="1.4"/>')
        b.text(nd.cx, y - 6, label, size=9.0, weight=600, fill=P["ink2"], anchor="middle", mono=True)
    elif k == "database":
        _cylinder(b, x, y, w, h, t, bg)
        b.text(nd.cx, y + h / 2 + 6, fit(label, w - 16, 10.6), size=10.6, weight=700, fill=P["ink"], anchor="middle")
        if sub:
            b.text(nd.cx, y + h / 2 + 21, fit(sub, w - 16, 8.4), size=8.4, fill=P["muted"], anchor="middle", mono=True)
    elif k == "artifact":
        b.rect(x, y, w, h, fill="#ffffff", stroke=t, sw=1.3, rx=3, dash=dash)
        ix, iy = x + w - 22, y + 8
        b.add(f'<path d="M {ix:.1f} {iy:.1f} h 9 l 5 5 v 13 h -14 z M {ix + 9:.1f} {iy:.1f} v 5 h 5" fill="#ffffff" stroke="{t}" stroke-width="1"/>')
        b.text(x + 10, y + 19, "«artifact»", size=8.2, fill=t, mono=True)
        b.text(x + 10, y + 37, fit(label, w - 40, 10.2), size=10.2, weight=700, fill=P["ink"], mono=True)
        if sub:
            b.text(x + 10, y + 49, fit(sub, w - 20, 8.2), size=8.2, fill=P["muted"])
    elif k == "device":
        d = 10
        b.add(f'<path d="M {x:.1f} {y + d:.1f} l {d} {-d} h {w - d:.1f} v {h - d:.1f} l {-d} {d} Z" fill="{bd}" stroke="{t}" stroke-width="1.1"/>')
        b.rect(x, y + d, w - d, h - d, fill=bg, stroke=t, sw=1.3, rx=0, dash=dash)
        b.text(x + 10, y + d + 17, f"«{n.get('stereotype', 'device')}»", size=8.2, fill=t, mono=True)
        b.text(x + 10, y + d + 36, fit(label, w - 30, 10.6), size=10.6, weight=700, fill=P["ink"])
        if sub:
            b.text(x + 10, y + d + 52, fit(sub, w - 30, 8.4), size=8.4, fill=P["muted"], mono=True)
    elif k == "note":
        _note_shape(b, x, y, w, h)
        b.lines(x + 10, y + 17, wrap_lines(label, w - 20, 9.4, max_lines=6), size=9.4, lh=14, fill=P["ink2"])


def _class_box(b: Blueprint, nd: _Node, t: str, bg: str, bd: str):
    n = nd.spec
    x, y, w, h = nd.x, nd.y, nd.w, nd.h
    stereo = _class_stereo(n)
    hh = 32 + (12 if stereo else 0)
    b.rect(x, y, w, h, fill="#ffffff", stroke=t, sw=1.4, rx=4, shadow=True)
    b.rect(x, y, w, hh, fill=bg, stroke=t, sw=1.4, rx=4)
    ty = y + 21
    if stereo:
        b.text(nd.cx, y + 15, stereo, size=8.4, fill=t, anchor="middle", mono=True)
        ty = y + 32
    style = ' font-style="italic"' if n["kind"] == "abstract" else ""
    b.add(f'<text x="{nd.cx:.1f}" y="{ty:.1f}" font-family=\'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace\' font-size="11.4" font-weight="700" fill="{P["ink"]}" text-anchor="middle"{style}>{_esc(n.get("label", n["id"]))}</text>')
    yy = y + hh + 15
    attrs = n.get("attrs", [])
    for a in attrs or [""]:
        b.text(x + 10, yy, fit(a, w - 20, 9.2), size=9.2, fill=P["ink2"], mono=True)
        yy += 16
    ops = n.get("ops", [])
    if n["kind"] == "enum" and not ops:
        return
    sep = yy - 9
    b.add(f'<line x1="{x:.1f}" y1="{sep:.1f}" x2="{x + w:.1f}" y2="{sep:.1f}" stroke="{bd}" stroke-width="1.1"/>')
    yy = sep + 16
    for o in ops:
        b.text(x + 10, yy, fit(o, w - 20, 9.2), size=9.2, fill=P["ink"], mono=True)
        yy += 16


def _esc(s: str) -> str:
    import html

    return html.escape(s, quote=True)


def render(spec: dict) -> str:
    if spec["type"] == "sequence":
        return render_sequence(spec)
    return render_graph(spec)
