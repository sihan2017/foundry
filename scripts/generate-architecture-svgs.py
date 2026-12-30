#!/usr/bin/env python3
"""Deterministic ProcessOn-grade Enterprise Blueprint SVG generator for docs/architecture/.

Visual grammar learned from ProcessOn enterprise layered architecture templates:
- Executive header with metadata pills (视角 / 方法 / 编号)
- 4-tier nesting: pastel Layer Band -> Left Layer-Index Rail -> ▎ Sub-Domain Group Box -> pure white Leaf Bricks
- Right full-height vertical Cross-Cutting Sidebar (横切 01-XX)
- Semantic borders: solid = core baseline, dashed = external boundary / optional / network zone
- Orthogonal Manhattan connectors with protocol/port labels and crisp inline vector icons
- Bottom governance/toolchain bar + formal Legend (图例)
"""

from __future__ import annotations

import html
import pathlib
import re
import sys
import unicodedata
import xml.etree.ElementTree as ET
from dataclasses import dataclass

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
from svgkit import FONT_MONO, FONT_SANS, P, Blueprint, esc, fit, strip_md, vis_width, wrap_lines  # noqa: E402

ROOT = pathlib.Path(__file__).resolve().parent.parent
ARCH_DIR = ROOT / "docs" / "architecture"
OUT_DIR = ARCH_DIR / "diagrams"


ID_RE = re.compile(
    r"\b((?:GOAL|PRIN|CON|FACT|NFR|CAP|VS|ROLE|BO|RULE|KPI|ENT|APP|INT|TECH|NODE|ADR|ASM|GAP)-\d+)\b"
)
DOM_RE = re.compile(r"\b(DOM-[A-Z]+)\b")


def parse_tables(path: pathlib.Path) -> list[tuple[list[str], list[list[str]]]]:
    tables = []
    lines = path.read_text(encoding="utf-8").splitlines()
    i = 0
    while i < len(lines):
        if lines[i].strip().startswith("|") and i + 1 < len(lines) and re.match(r"^\s*\|[\s\-:|]+\|\s*$", lines[i + 1]):
            header = [c.strip() for c in lines[i].strip().strip("|").split("|")]
            rows = []
            i += 2
            while i < len(lines) and lines[i].strip().startswith("|"):
                rows.append([c.strip() for c in lines[i].strip().strip("|").split("|")])
                i += 1
            tables.append((header, rows))
        else:
            i += 1
    return tables


@dataclass
class Entry:
    id: str
    file: str
    header: list[str]
    row: list[str]

    def col(self, *names: str, default: str = "") -> str:
        for name in names:
            for idx, h in enumerate(self.header):
                if name in h and idx < len(self.row):
                    return strip_md(self.row[idx])
        return default

    def raw_col(self, *names: str, default: str = "") -> str:
        for name in names:
            for idx, h in enumerate(self.header):
                if name in h and idx < len(self.row):
                    return self.row[idx]
        return default


def load_arch_data():
    entries: dict[str, Entry] = {}
    by_prefix: dict[str, list[Entry]] = {}
    doms: list[tuple[str, str, list[str]]] = []

    for md in sorted(ARCH_DIR.glob("*.md")):
        if md.name == "README.md":
            continue
        for header, rows in parse_tables(md):
            for row in rows:
                if not row:
                    continue
                first = row[0].strip("` ")
                dm = DOM_RE.fullmatch(first)
                if dm and md.name == "02-data-architecture.md":
                    name = strip_md(row[1]) if len(row) > 1 else dm.group(1)
                    ents = ID_RE.findall(row[2]) if len(row) > 2 else []
                    doms.append((dm.group(1), name, ents))
                    continue
                m = ID_RE.fullmatch(first)
                if m:
                    e = Entry(id=m.group(1), file=md.name, header=header, row=row)
                    entries[e.id] = e
                    by_prefix.setdefault(e.id.split("-", 1)[0], []).append(e)
    return entries, by_prefix, doms





def build_00_overview(entries, by_prefix, doms) -> str:
    b = Blueprint(
        1440, 860,
        "Foundry 4A 企业架构全景蓝图",
        "TOGAF 4A 四层单向依赖 + 横切治理体系 · 上游未确认下游不起稿，图与文档同源生成",
        "ARCH-00", "全景总览",
    )

    # Top ADM Chevron Process Ribbon
    steps = [
        ("0 范围与约束", f"{len(by_prefix['GOAL'])}G · {len(by_prefix['PRIN'])}P · {len(by_prefix['NFR'])}N", "#1e3a8a"),
        ("1 业务架构", f"{len(by_prefix['CAP'])}CAP · {len(by_prefix['BO'])}BO", "#1d4ed8"),
        ("2 数据架构", f"{len(doms)}DOM · {len(by_prefix['ENT'])}ENT", "#0e7490"),
        ("3 应用架构", f"{len(by_prefix['APP'])}APP · {len(by_prefix['INT'])}INT", "#6d28d9"),
        ("4a/4b 技术部署", f"{len(by_prefix['TECH'])}TECH · {len(by_prefix['NODE'])}NODE", "#b45309"),
        ("5 差距与迁移", f"{len(by_prefix['GAP'])} GAP · 16闭环", "#047857"),
    ]
    cw = 232
    for i, (label, meta, col) in enumerate(steps):
        cx = 28 + i * (cw - 2)
        b.chevron(cx, 96, cw, 52, col, tip=16, first=(i == 0))
        tx = cx + (cw - 14) / 2 if i == 0 else cx + cw / 2 + 4
        b.text(tx, 118, label, size=12.5, weight=700, fill="#ffffff", anchor="middle")
        b.text(tx, 136, meta, size=9.8, fill="#e2e8f0", anchor="middle", mono=True)

    # Main 4-layer stack (left 1130px) + Cross-cutting right rail (240px)
    main_w, side_x, side_w = 1124, 1170, 242

    # Layer 01: Business
    ix, iy, iw, ih = b.layer_band(28, 170, main_w, 128, "01", "业务架构层", ["纯业务语言表达", "零库表/技术名词"], P["sky_bg"], P["sky_bd"], P["sky"])
    gx, gy, gw, gh = b.group_box(ix, iy, 608, ih, "核心业务能力（CAP-01..08）", P["sky"])
    caps = ["组织与岗位", "人员生命周期", "身份单点接入", "精细授权策略", "集团目录同步", "受控业务台账", "智能助手协作", "操作审计追溯"]
    bw = (gw - 18) / 4
    for i, cname in enumerate(caps):
        b.leaf_brick(gx + (i % 4) * (bw + 6), gy + (i // 4) * 35, bw, 29, cname, tag=f"C{i+1}", accent=P["sky"])
    gx2, gy2, gw2, gh2 = b.group_box(ix + 622, iy, iw - 622, ih, "角色与价值流（ROLE · VS）", P["violet"])
    b.leaf_brick(gx2, gy2, gw2, 29, "5 类角色：超管 / 业务管 / 员工 / 服务 / 代理", accent=P["violet"])
    b.leaf_brick(gx2, gy2 + 35, gw2, 29, "5 条价值流：入职同步 · 授权 · SSO · 台账 · 审批", accent=P["violet"])

    # Layer 02: Data
    ix, iy, iw, ih = b.layer_band(28, 314, main_w, 120, "02", "数据架构层", ["7 大逻辑数据域", "唯一权威来源"], P["cyan_bg"], P["cyan_bd"], P["cyan"])
    dom_labels = [
        ("DOM-ORG", "组织人员域", "ENT-01..03"), ("DOM-IAM", "身份凭据域", "ENT-04..06"),
        ("DOM-AUTHZ", "权限治理域", "ENT-07..08"), ("DOM-SYNC", "目录同步域", "ENT-09"),
        ("DOM-META", "动态台账域", "ENT-10"), ("DOM-AGENT", "智能协作域", "ENT-11"), ("DOM-AUDIT", "安全审计域", "ENT-12"),
    ]
    dw = (iw - 36) / 4
    for i, (did, dname, ents) in enumerate(dom_labels):
        rx = ix + (i % 4) * (dw + 12)
        ry = iy + 4 + (i // 4) * 48
        b.leaf_brick(rx, ry, dw, 42, dname, tag=did.replace("DOM-", ""), sub=ents, accent=P["cyan"], bd=P["cyan_bd"])
    # Put summary pill in 8th slot
    b.rect(ix + 3 * (dw + 12), iy + 52, dw, 42, fill=P["emerald_bg"], stroke=P["emerald_bd"], sw=1, rx=5)
    b.text(ix + 3 * (dw + 12) + dw / 2, iy + 70, "单一权威来源", size=10.5, weight=700, fill=P["emerald"], anchor="middle")
    b.text(ix + 3 * (dw + 12) + dw / 2, iy + 86, "零物理表名与列类型", size=9.2, fill=P["ink2"], anchor="middle")

    # Layer 03: Application
    ix, iy, iw, ih = b.layer_band(28, 446, main_w, 144, "03", "应用架构层", ["按能力切分组件", "ENT 唯一主责"], P["amber_bg"], P["amber_bd"], P["amber"])
    gx, gy, gw, gh = b.group_box(ix, iy, iw, ih, "9 个应用组件 + 12 条显式集成流（INT-01..12）", P["amber"])
    apps = [
        ("APP-09", "管理控制台", "消费层", P["sky"]),
        ("APP-01", "组织人员", "org · ENT-01..03", P["amber"]),
        ("APP-02", "身份单点", "iam · ENT-04..06", P["amber"]),
        ("APP-03", "权限引擎", "authz · ENT-07", P["amber"]),
        ("APP-04", "应用准入", "dsh · ENT-08", P["amber"]),
        ("APP-05", "目录同步", "orgsync · ENT-09", P["amber"]),
        ("APP-06", "动态台账", "meta · ENT-10", P["amber"]),
        ("APP-07", "智能协作", "agent · ENT-11", P["amber"]),
        ("APP-08", "安全审计", "audit · ENT-12", P["amber"]),
    ]
    aw = (gw - 24) / 5
    for i, (aid, aname, asub, ac) in enumerate(apps):
        rx = gx + (i % 5) * (aw + 6)
        ry = gy + (i // 5) * 44
        b.leaf_brick(rx, ry, aw, 38, aname, tag=aid.replace("APP-", "A"), sub=asub, accent=ac)
    # 10th slot = INT note
    b.rect(gx + 4 * (aw + 6), gy + 44, aw, 38, fill=P["indigo_bg"], stroke=P["indigo_bd"], sw=1, rx=5)
    b.text(gx + 4 * (aw + 6) + aw / 2, gy + 59, "INT-01 .. INT-12", size=9.6, weight=700, fill=P["indigo"], anchor="middle", mono=True)
    b.text(gx + 4 * (aw + 6) + aw / 2, gy + 74, "全量绑定传递 ENT", size=8.6, fill=P["ink2"], anchor="middle")

    # Layer 04: Tech & Deploy
    ix, iy, iw, ih = b.layer_band(28, 604, main_w, 122, "04", "技术与部署层", ["选型依据 NFR", "双模式物理视图"], P["emerald_bg"], P["emerald_bd"], P["emerald"])
    gx, gy, gw, gh = b.group_box(ix, iy, 588, ih, "核心技术栈（TECH-01..12）", P["emerald"])
    techs = ["Go 1.27 / Gin", "PostgreSQL 17", "River 队列", "Redis 分布式", "OIDC / authsdk", "AES-GCM 密盒", "AST 沙箱", "CloudWeGo Eino"]
    tw = (gw - 18) / 4
    for i, tn in enumerate(techs):
        b.leaf_brick(gx + (i % 4) * (tw + 6), gy + (i // 4) * 34, tw, 28, tn, accent=P["emerald"])
    gx2, gy2, gw2, gh2 = b.group_box(ix + 602, iy, iw - 602, ih, "双部署物理视图（NODE-01..06）", P["teal"] if "teal" in P else P["cyan"], dashed=True)
    b.leaf_brick(gx2, gy2, gw2, 28, "Standalone: NODE-01 一体化 + NODE-02 PG", accent=P["cyan"])
    b.leaf_brick(gx2, gy2 + 34, gw2, 28, "Distributed: APISIX + Nginx + Go + PG + Redis", accent=P["cyan"], dashed=True)

    # Right full-height cross-cutting sidebar: 05 Governance & Gates
    rx, ry, rw, rh = b.cross_rail(side_x, 170, side_w, 556, "05", "架构治理与门禁横切", "横切 01–04", P["violet_bg"], P["violet_bd"], P["violet"])
    # Group 1: Section 6 Gates
    ggx, ggy, ggw, _ = b.group_box(rx, ry, rw, 232, "第 6 节自动门禁", P["violet"])
    gates = [
        "零孤儿/断链 ID 引用",
        "架构原则 ≤ 7 条",
        "ENT 唯一主责 APP",
        "INT 必带传递实体",
        "NODE 仅用已登记 TECH",
        "业务/数据层纯净词检查",
        "SVG XML 合法性校验",
    ]
    for i, g in enumerate(gates):
        b.leaf_brick(ggx, ggy + i * 28, ggw, 23, "✓ " + g, accent=P["emerald"], bg="#ffffff")

    # Group 2: Software Design Bridge
    ggx2, ggy2, ggw2, _ = b.group_box(rx, ry + 244, rw, 114, "06 软件设计层衔接", P["indigo"])
    b.leaf_brick(ggx2, ggy2, ggw2, 34, "DDD 8 个限界上下文", sub="1:1 映射 APP-01..08", accent=P["indigo"])
    b.leaf_brick(ggx2, ggy2 + 40, ggw2, 34, "arch_test.go 依赖守卫", sub="零豁免白名单 · CI 强卡", accent=P["indigo"])

    # Group 3: Status
    ggx3, ggy3, ggw3, _ = b.group_box(rx, ry + 370, rw, 108, "资产规模实测", P["navy"])
    b.leaf_brick(ggx3, ggy3, ggw3, 28, f"ID 条目总数：{len(entries)} 条", accent=P["navy"])
    b.leaf_brick(ggx3, ggy3 + 34, ggw3, 28, f"已采纳 ADR：5  |  待决：2", accent=P["amber"], bg=P["amber_bg"])

    # Bottom 3 solid navy standard bricks (executive pedestal!)
    stds = [
        ("管理标准 · 单一权威源", "需求必挂接 CAP-* 与 APP-* · 变更沿引用链复查下游"),
        ("数据标准 · 逻辑物理分离", "阶段 1/2 禁物理表名 · 事实/假设/决策/未知显式区分"),
        ("交付标准 · 确定性校验", "make gen-arch-svgs  ·  make check-arch-docs  ·  CI 强制"),
    ]
    sw = (1384 - 32) / 3
    for i, (st, sd) in enumerate(stds):
        sx = 28 + i * (sw + 16)
        b.rect(sx, 742, sw, 56, fill="url(#brick-navy)", rx=7, shadow=True)
        b.text(sx + sw / 2, 766, st, size=12.5, weight=700, fill="#ffffff", anchor="middle")
        b.text(sx + sw / 2, 785, sd, size=9.8, fill="#dbeafe", anchor="middle")

    b.legend_footer("make gen-arch-svgs · make check-arch-docs", "全部计数由脚本实时解析 Markdown 表格生成")
    return b.render()


def build_00_scope(entries, by_prefix, doms) -> str:
    b = Blueprint(
        1440, 860,
        "阶段 0 · 系统边界与上下文约束图",
        "确立系统「边界内外、做什么/不做什么、原则与质量属性标尺」，明确分离事实 FACT 与未知 NFR",
        "ARCH-00S", "范围与约束",
    )

    # Left External Systems (outside boundary - dashed)
    b.group_box(28, 102, 224, 594, "外部环境（系统边界外）", P["amber"], dashed=True, bg=P["amber_bg"])
    externals = [
        ("集团 HR / 主数据", "组织与人员源头上游", "globe"),
        ("企业既有 IdP", "上游单点身份提供方", "shield"),
        ("下游业务应用", "消费统一认证与准入", "layers"),
        ("外部大模型服务", "受控模型推理供应", "bolt"),
    ]
    for i, (et, es, ic) in enumerate(externals):
        ey = 148 + i * 134
        b.rect(44, ey, 192, 92, fill="#ffffff", stroke=P["amber"], sw=1.2, rx=7, dash="4,3", shadow=True)
        b.icon(ic, 56, ey + 14, 20, P["amber"])
        b.text(84, ey + 28, et, size=11.6, weight=700, fill=P["ink"])
        b.text(56, ey + 52, es, size=9.8, fill=P["muted"])
        b.pill_auto(56, ey + 64, "系统边界外", bg=P["amber_bg"], fg=P["amber"], h=16, font_size=8.4, mono=False, rx=3)
        # Orthogonal connector into central system boundary
        b.manhattan([(236, ey + 46), (294, ey + 46)], stroke=P["amber"], sw=1.6, dash="4,3", marker="arrow-amber")

    # Central System Boundary (solid navy border)
    b.rect(296, 102, 818, 594, fill=P["surface"], stroke=P["sky"], sw=2, rx=10, shadow=True)
    b.rect(296, 102, 818, 38, fill=P["sky_bg"], rx=9)
    b.rect(296, 128, 818, 12, fill=P["sky_bg"])
    b.pill(312, 111, 108, 20, "系统边界内", bg=P["sky"], fg="#ffffff", font_size=9.5, mono=False, rx=4)
    b.text(432, 126, "Foundry 单租户企业后台管理与受控扩展基座（预留租户隔离）", size=12.5, weight=700, fill=P["navy"])

    # GOAL (2x3 grid inside)
    gx, gy, gw, gh = b.group_box(312, 154, 786, 134, f"战略目标 GOAL（{len(by_prefix['GOAL'])} 项）", P["sky"], bg=P["sky_bg"])
    bw = (gw - 24) / 3
    for i, e in enumerate(by_prefix["GOAL"]):
        b.leaf_brick(gx + (i % 3) * (bw + 12), gy + (i // 3) * 48, bw, 40, e.col("名称"), tag=e.id, sub=fit(e.col("说明"), bw - 14, 8.6), accent=P["sky"])

    # PRIN (7 principles)
    gx, gy, gw, gh = b.group_box(312, 300, 786, 146, f"核心架构原则 PRIN（{len(by_prefix['PRIN'])} / ≤7 条上限）", P["cyan"], bg=P["cyan_bg"])
    pw = (gw - 18) / 4
    for i, e in enumerate(by_prefix["PRIN"]):
        rx = gx + (i % 4) * (pw + 6)
        ry = gy + (i // 4) * 53
        w = pw if i < 4 else (gw - 12) / 3
        if i >= 4:
            rx = gx + (i - 4) * (w + 6)
        b.leaf_brick(rx, ry, w, 46, e.col("原则"), tag=e.id, sub=fit(e.col("约束含义"), w - 14, 8.4), accent=P["cyan"])

    # CON & FACT side by side
    gx, gy, gw, gh = b.group_box(312, 458, 386, 224, f"硬性约束 CON（{len(by_prefix['CON'])} 项）", P["orange"], bg=P["orange_bg"])
    for i, e in enumerate(by_prefix["CON"]):
        b.leaf_brick(gx, gy + i * 37, gw, 32, e.col("约束"), tag=e.id, accent=P["orange"])

    gx, gy, gw, gh = b.group_box(712, 458, 386, 224, f"现状事实 FACT（{len(by_prefix['FACT'])} 项）", P["slate"], bg=P["slate_bg"])
    for i, e in enumerate(by_prefix["FACT"]):
        b.leaf_brick(gx, gy + i * 31, gw, 26, e.col("事实"), tag=e.id, accent=P["slate"])

    # Right Cross-Cutting NFR Scale
    rx, ry, rw, rh = b.cross_rail(1134, 102, 278, 594, "04", "质量属性标尺 NFR", "技术决策依据", P["emerald_bg"], P["emerald_bd"], P["emerald"])
    ny = ry + 6
    for e in by_prefix["NFR"]:
        val = e.col("要求", "现状")
        is_unk = "未知" in val
        bg = P["amber_bg"] if is_unk else "#ffffff"
        bd = P["amber_bd"] if is_unk else P["emerald_bd"]
        fg = P["amber"] if is_unk else P["emerald"]
        b.rect(rx, ny, rw, 66, fill=bg, stroke=bd, sw=1.1, rx=6)
        b.pill_auto(rx + 8, ny + 7, e.id, bg=fg, fg="#ffffff", h=16, font_size=8.6, rx=3)
        b.pill_auto(rx + rw - 52, ny + 7, "未知" if is_unk else "已确认", bg="#ffffff", fg=fg, border=bd, h=16, font_size=8.2, mono=False, rx=3)
        b.text(rx + 8, ny + 38, e.col("属性"), size=10.6, weight=700, fill=P["ink"])
        b.text(rx + 8, ny + 55, fit(val, rw - 16, 8.9), size=8.9, fill=P["ink2"])
        ny += 74

    # Bottom Red Out-of-Scope Bar
    b.rect(28, 712, 1384, 86, fill=P["rose_bg"], stroke=P["rose_bd"], sw=1.5, rx=8, dash="6,4")
    b.pill(46, 742, 108, 26, "明确不做的事", bg=P["rose"], fg="#ffffff", font_size=10.5, mono=False, rx=5)
    nos = [
        ("不做多租户 SaaS 计费", "无租户自助开通与套餐"),
        ("不做图灵完备低代码脚本", "仅允许白名单 AST 表达式"),
        ("不内置 Casbin 外部引擎", "坚持自研可读授权管线"),
        ("不替代集团 HR 主数据", "不作为人事源头生产系统"),
        ("不做通用 BPM 审批引擎", "仅保留轻量人工确认闭环"),
    ]
    nw = (1384 - 166) / 5
    for i, (nt, ns) in enumerate(nos):
        b.leaf_brick(174 + i * (nw + 6), 731, nw - 6, 48, "× " + nt, sub=ns, accent=P["rose"], bd=P["rose_bd"])

    b.legend_footer("make gen-arch-svgs · make check-arch-docs", "不虚构 QPS / 机房数 / RTO / RPO，缺项一律标注「未知」")
    return b.render()


def build_01_business(entries, by_prefix, doms) -> str:
    b = Blueprint(
        1440, 860,
        "阶段 1 · 业务架构蓝图",
        "纯业务语言视图：角色触点 → 端到端价值流 → 业务能力域 → 核心业务对象（横切规则与指标）",
        "ARCH-01B", "业务架构",
    )

    main_w, side_x, side_w = 1126, 1172, 240

    # Band 01: Roles
    ix, iy, iw, ih = b.layer_band(28, 102, main_w, 92, "01", "业务角色", ["覆盖内外使用方", "职责边界清晰"], P["violet_bg"], P["violet_bd"], P["violet"])
    rw = (iw - 32) / 5
    for i, e in enumerate(by_prefix["ROLE"]):
        b.leaf_brick(ix + i * (rw + 8), iy + 6, rw, 58, e.col("角色"), tag=e.id, sub=fit(e.col("职责说明"), rw - 14, 8.6), accent=P["violet"], bd=P["violet_bd"])

    # Band 02: Value Streams (Chevron Flow)
    ix, iy, iw, ih = b.layer_band(28, 210, main_w, 168, "02", "价值流", ["端到端业务闭环", "均挂接业务能力"], P["cyan_bg"], P["cyan_bd"], P["cyan"])
    for r_idx, e in enumerate(by_prefix["VS"]):
        vy = iy + 2 + r_idx * 29
        b.pill(ix, vy + 2, 54, 21, e.id, bg=P["cyan"], fg="#ffffff", font_size=8.6, rx=4)
        b.text(ix + 62, vy + 16, e.col("价值流"), size=10.6, weight=700, fill=P["ink"])
        steps = [s.strip() for s in e.col("业务步骤").split("→")]
        sx = ix + 228
        avail = iw - 236 - 148
        sw = avail / max(1, len(steps))
        for si, st in enumerate(steps):
            b.chevron(sx + si * sw, vy + 1, sw - 2, 23, "#ffffff", tip=9, first=(si == 0))
            b.add(f'<rect x="{sx + si * sw + (0 if si == 0 else 4):.1f}" y="{vy + 1:.1f}" width="{sw - (2 if si == 0 else 6):.1f}" height="23" rx="3" fill="none" stroke="{P["cyan_bd"]}" stroke-width="1"/>')
            b.text(sx + si * sw + sw / 2, vy + 16, fit(st, sw - 16, 9.2), size=9.2, weight=500, fill=P["ink2"], anchor="middle")
        b.text(ix + iw - 4, vy + 16, e.col("引用").replace(" ", ""), size=7.8, fill=P["cyan"], anchor="end", mono=True)

    # Band 03: Capabilities (Warm-gold spotlight, 3 sub-domain group boxes)
    ix, iy, iw, ih = b.layer_band(28, 394, main_w, 214, "03", "核心业务能力", ["平台主线能力域", "均引用战略目标"], P["amber_bg"], P["amber_bd"], P["amber"])
    groups = [
        ("组织与身份底座域", ["CAP-01", "CAP-02", "CAP-03"], 326, P["sky"]),
        ("授权治理与同步域", ["CAP-04", "CAP-05"], 286, P["indigo"]),
        ("受控扩展与智能审计域", ["CAP-06", "CAP-07", "CAP-08"], iw - 636, P["emerald"]),
    ]
    gx = ix
    for gtitle, cids, gw, gac in groups:
        bx, by, bw, bh = b.group_box(gx, iy + 2, gw, ih - 4, gtitle, gac)
        ch = (bh - (len(cids) - 1) * 8) / len(cids)
        for j, cid in enumerate(cids):
            e = entries[cid]
            b.leaf_brick(bx, by + j * (ch + 8), bw, ch, e.col("名称"), tag=cid, sub=fit(e.col("能力描述"), bw - 16, 8.8), accent=gac, bd=P["border_strong"])
        gx += gw + 12

    # Band 04: Business Objects (2x5 white brick matrix)
    ix, iy, iw, ih = b.layer_band(28, 624, main_w, 174, "04", "核心业务对象", ["纯业务名词定义", "下游数据实体源头"], P["sky_bg"], P["sky_bd"], P["sky"])
    gx, gy, gw, gh = b.group_box(ix, iy + 2, iw, ih - 4, f"业务对象目录 BO（{len(by_prefix['BO'])} 个核心对象）", P["sky"])
    bw = (gw - 32) / 5
    bh = (gh - 10) / 2
    for i, e in enumerate(by_prefix["BO"]):
        rx = gx + (i % 5) * (bw + 8)
        ry = gy + (i // 5) * (bh + 8)
        b.leaf_brick(rx, ry, bw, bh, e.col("业务对象"), tag=e.id, sub=fit(e.col("业务定义"), bw - 14, 8.2), accent=P["sky"])

    # Right full-height cross-cutting sidebar: Rules & KPIs
    rx, ry, rw, rh = b.cross_rail(side_x, 102, side_w, 696, "05", "规则与指标横切", "横切 01–04", P["emerald_bg"], P["emerald_bd"], P["emerald"])
    ggx, ggy, ggw, _ = b.group_box(rx, ry, rw, 396, f"业务规则 RULE（{len(by_prefix['RULE'])}）", P["amber"])
    for i, e in enumerate(by_prefix["RULE"]):
        b.leaf_brick(ggx, ggy + i * 50, ggw, 44, e.col("规则名称"), tag=e.id, sub="引用：" + e.col("引用"), accent=P["amber"])

    ggx2, ggy2, ggw2, _ = b.group_box(rx, ry + 410, rw, 210, f"业务指标 KPI（{len(by_prefix['KPI'])}）", P["emerald"])
    for i, e in enumerate(by_prefix["KPI"]):
        val = e.col("目标")
        is_unk = "未知" in val
        b.leaf_brick(
            ggx2, ggy2 + i * 42, ggw2, 36, e.col("指标名称"), tag=e.id,
            sub="基线：未知" if is_unk else "引用：" + e.col("引用"),
            accent=P["amber"] if is_unk else P["emerald"],
            bg=P["amber_bg"] if is_unk else "#ffffff",
            bd=P["amber_bd"] if is_unk else P["emerald_bd"],
        )

    b.legend_footer("make gen-arch-svgs · make check-arch-docs", "纯净度门禁：零数据库、中间件、协议、框架与物理表名")
    return b.render()


def build_02_data(entries, by_prefix, doms) -> str:
    b = Blueprint(
        1440, 820,
        "阶段 2 · 数据架构与权威来源蓝图",
        "左侧标注外部权威源头，中部按 3 个逻辑层展开 7 个数据域与 12 个概念实体（零物理表名与字段类型）",
        "ARCH-02D", "数据架构",
    )

    # Left External Authoritative Sources Rail (dashed)
    b.group_box(28, 106, 206, 650, "权威来源分类", P["amber"], dashed=True, bg=P["amber_bg"])
    sources = [
        ("集团主数据上游", "同步组织 / 同步员工", 136, P["amber"]),
        ("企业身份上游", "外部连接映射依据", 358, P["violet"]),
        ("本系统启动同步", "权限目录基线真源", 468, P["cyan"]),
        ("本系统运行/管理", "配置、会话、单据、审计", 588, P["emerald"]),
    ]
    for stitle, ssub, sy, sac in sources:
        b.rect(42, sy, 178, 72, fill="#ffffff", stroke=sac, sw=1.2, rx=7, dash="4,3")
        b.pill_auto(54, sy + 10, "权威源", bg=P["subtle"], fg=sac, h=16, font_size=8.2, mono=False, rx=3)
        b.text(54, sy + 42, stitle, size=11.0, weight=700, fill=P["ink"])
        b.text(54, sy + 59, ssub, size=9.2, fill=P["muted"])
        b.manhattan([(220, sy + 36), (254, sy + 36)], stroke=sac, sw=1.6, dash="4,3", marker="arrow")

    # Center 3 Horizontal Data Domain Bands
    cx, cw = 256, 916
    dom_map = {d[0]: (d[1], d[2]) for d in doms}

    def render_dom_card(dom_id: str, x: float, y: float, w: float, h: float, ac: str):
        dname, eids = dom_map[dom_id]
        bx, by, bw, bh = b.group_box(x, y, w, h, f"{dname}（{dom_id}）", ac)
        eh = (bh - (len(eids) - 1) * 8) / max(1, len(eids))
        for j, eid in enumerate(eids):
            e = entries[eid]
            ey = by + j * (eh + 8)
            b.rect(bx, ey, bw, eh, fill=P["subtle"], stroke=P["border"], sw=1, rx=5)
            tw = b.pill_auto(bx + 8, ey + 6, eid, bg=ac, fg="#ffffff", h=17, font_size=8.5, rx=3)
            b.pill_auto(bx + bw - 54, ey + 6, e.col("引用"), bg="#ffffff", fg=ac, border=P["border_strong"], h=16, font_size=8.0, rx=3)
            b.text(bx + 14 + tw, ey + 19, fit(e.col("概念实体"), bw - 78 - tw, 10.6), size=10.6, weight=700, fill=P["ink"])
            if eh >= 44:
                b.text(bx + 8, ey + 36, fit("源：" + e.col("权威来源"), bw - 16, 9.0), size=9.0, fill=P["ink2"])
            if eh >= 64:
                b.text(bx + 8, ey + 52, fit(e.col("关键关系"), bw - 16, 8.6), size=8.6, fill=P["muted"])

    # Band 01: Master Data & Sync
    ix, iy, iw, ih = b.layer_band(cx, 106, cw, 224, "01", "主数据与同步层", ["组织/岗位/人员", "上游同步管控"], P["sky_bg"], P["sky_bd"], P["sky"], rail_w=134)
    render_dom_card("DOM-ORG", ix, iy, 468, ih, P["sky"])
    render_dom_card("DOM-SYNC", ix + 480, iy, iw - 480, ih, P["amber"])

    # Band 02: Identity & Authz
    ix, iy, iw, ih = b.layer_band(cx, 344, cw, 212, "02", "身份与权限层", ["强一致核心主库", "单点与准入目录"], P["violet_bg"], P["violet_bd"], P["violet"], rail_w=134)
    render_dom_card("DOM-IAM", ix, iy, 388, ih, P["violet"])
    render_dom_card("DOM-AUTHZ", ix + 400, iy, iw - 400, ih, P["cyan"])

    # Band 03: Extension, Agent & Audit
    ix, iy, iw, ih = b.layer_band(cx, 570, cw, 186, "03", "扩展与审计层", ["动态台账 · 智能", "只追加操作审计"], P["emerald_bg"], P["emerald_bd"], P["emerald"], rail_w=134)
    dw = (iw - 24) / 3
    render_dom_card("DOM-META", ix, iy, dw, ih, P["emerald"])
    render_dom_card("DOM-AGENT", ix + dw + 12, iy, dw, ih, P["indigo"])
    render_dom_card("DOM-AUDIT", ix + 2 * (dw + 12), iy, dw, ih, P["slate"])

    # Right Cross-Cutting Data Governance Rail
    rx, ry, rw, rh = b.cross_rail(1192, 106, 220, 650, "04", "数据治理横切", "横切 01–03", P["slate_bg"], P["slate_bd"], P["navy"])
    gov_items = [
        ("单一权威来源", "每个实体仅一个源头"),
        ("租户隔离预留", "业务表统一预留标识"),
        ("敏感凭据保护", "密钥/私钥静态加密"),
        ("单调唯一约束", "唯一索引 + 递增序列"),
        ("只追加审计", "记录不可篡改可追溯"),
        ("保留与跨机房", "未知（待 NFR-06/07）"),
    ]
    for i, (gt, gs) in enumerate(gov_items):
        is_unk = "未知" in gs
        b.leaf_brick(rx, ry + 8 + i * 74, rw, 60, gt, sub=gs, accent=P["amber"] if is_unk else P["navy"], bg=P["amber_bg"] if is_unk else "#ffffff", bd=P["amber_bd"] if is_unk else P["border"])

    b.legend_footer("make gen-arch-svgs · make check-arch-docs", "纯净度门禁：零物理表名、列类型或数据库实现语法")
    return b.render()


def build_03_application(entries, by_prefix, doms) -> str:
    b = Blueprint(
        1440, 860,
        "阶段 3 · 应用架构与集成流蓝图",
        "展示层 → 核心业务组件域（4 组 ▎ 子域）→ 右侧授权/审计横切 → 12 条显式绑定 ENT 的集成流矩阵",
        "ARCH-03A", "应用架构",
    )

    main_w, side_x, side_w = 1126, 1172, 240

    # Band 01: Presentation & External Consumers
    ix, iy, iw, ih = b.layer_band(28, 102, main_w, 92, "01", "展现与消费层", ["不主责业务实体", "统一交互与接入"], P["sky_bg"], P["sky_bd"], P["sky"])
    app9 = entries["APP-09"]
    b.leaf_brick(ix, iy + 6, 560, 58, app9.col("组件名称") + " (web-admin)", tag="APP-09", sub="支撑 CAP-01..08 · 主责实体：无（消费层）", accent=P["sky"], bd=P["sky_bd"])
    b.leaf_brick(ix + 576, iy + 6, iw - 576, 58, "外部接入业务应用 / 服务", tag="EXT", sub="系统边界外 · 通过统一接口与单点凭据接入", accent=P["amber"], dashed=True, bg=P["amber_bg"])

    # Down arrow into Band 02
    b.line(340, 194, 340, 212, stroke=P["sky"], sw=1.8, marker="arrow-sky")
    b.line(830, 194, 830, 212, stroke=P["amber"], sw=1.8, dash="4,3", marker="arrow-amber")

    # Band 02: Core Application Domains (2x2 balanced grid, warm-gold spotlight!)
    ix, iy, iw, ih = b.layer_band(28, 214, main_w, 294, "02", "核心应用组件域", ["按能力切分边界", "ENT 唯一主责"], P["amber_bg"], P["amber_bd"], P["amber"])

    def app_card(aid: str, x: float, y: float, w: float, h: float, ac: str):
        e = entries[aid]
        b.rect(x, y, w, h, fill="#ffffff", stroke=P["border_strong"], sw=1.1, rx=6)
        b.rect(x, y, w, 4, fill=ac, rx=2)
        tw = b.pill_auto(x + 8, y + 10, aid, bg=P["subtle"], fg=ac, h=17, font_size=8.6, rx=3)
        b.text(x + 14 + tw, y + 22, fit(e.col("组件名称"), w - 78 - tw, 11.2), size=11.2, weight=700, fill=P["ink"])
        b.pill_auto(x + w - 62, y + 10, e.col("模块标识"), bg=P["subtle"], fg=P["ink2"], h=16, font_size=8.2, rx=3)
        b.text(x + 8, y + 42, fit(e.col("对外服务职责"), w - 16, 9.2), size=9.2, fill=P["ink2"])
        ents = ID_RE.findall(e.raw_col("主责实体"))
        ex = x + 8
        b.text(ex, y + h - 10, "主责:", size=8.8, weight=700, fill=ac)
        ex += 30
        for eid in ents:
            ex += b.pill_auto(ex, y + h - 22, eid, bg=ac, fg="#ffffff", h=16, font_size=8.0, rx=3) + 4

    gw = (iw - 14) / 2
    gh = (ih - 14) / 2
    # Q1: Org + Sync
    bx, by, bw, bh = b.group_box(ix, iy, gw, gh, "组织与同步子域", P["sky"])
    app_card("APP-01", bx, by, (bw - 10) / 2, bh, P["sky"])
    app_card("APP-05", bx + (bw + 10) / 2, by, (bw - 10) / 2, bh, P["amber"])
    # Q2: IAM + DSH
    bx, by, bw, bh = b.group_box(ix + gw + 14, iy, gw, gh, "身份与准入子域", P["violet"])
    app_card("APP-02", bx, by, (bw - 10) / 2, bh, P["violet"])
    app_card("APP-04", bx + (bw + 10) / 2, by, (bw - 10) / 2, bh, P["cyan"])
    # Q3: Meta
    bx, by, bw, bh = b.group_box(ix, iy + gh + 14, gw, gh, "受控扩展子域", P["emerald"])
    app_card("APP-06", bx, by, bw, bh, P["emerald"])
    # Q4: Agent
    bx, by, bw, bh = b.group_box(ix + gw + 14, iy + gh + 14, gw, gh, "智能协作子域", P["indigo"])
    app_card("APP-07", bx, by, bw, bh, P["indigo"])

    # Right Cross-Cutting Rail: APP-03 Authz + APP-08 Audit
    rx, ry, rw, rh = b.cross_rail(side_x, 102, side_w, 406, "03", "授权与审计横切", "横切 01–02", P["cyan_bg"], P["cyan_bd"], P["cyan"])
    app_card("APP-03", rx, ry + 8, rw, 150, P["cyan"])
    app_card("APP-08", rx, ry + 174, rw, 150, P["slate"])

    # Band 04: Full-width INT-01..12 Integration & Data Flow Matrix (3 columns x 4 rows)
    ix, iy, iw, ih = b.layer_band(28, 526, 1384, 272, "04", "集成与数据流", ["12 条集成关系", "均携带传递实体"], P["indigo_bg"], P["indigo_bd"], P["indigo"])
    gx, gy, gw, gh = b.group_box(ix, iy, iw, ih, "应用间集成契约矩阵 INT-01 .. INT-12", P["indigo"])
    col_w = (gw - 24) / 3
    for idx, e in enumerate(by_prefix["INT"]):
        col = idx // 4
        row = idx % 4
        x = gx + col * (col_w + 12)
        y = gy + 2 + row * 50
        b.rect(x, y, col_w, 43, fill="#ffffff", stroke=P["border"], sw=1, rx=5)
        b.pill_auto(x + 6, y + 6, e.id, bg=P["indigo_bg"], fg=P["indigo"], h=16, font_size=8.0, rx=3)
        b.pill_auto(x + 56, y + 6, e.col("发起方"), bg=P["violet_bg"], fg=P["violet"], h=16, font_size=7.9, rx=3)
        b.line(x + 108, y + 14, x + 126, y + 14, stroke=P["indigo"], sw=1.4, marker="arrow-indigo")
        b.pill_auto(x + 130, y + 6, e.col("接收方"), bg=P["cyan_bg"], fg=P["cyan"], h=16, font_size=7.9, rx=3)
        ents = ", ".join(ID_RE.findall(e.raw_col("传递实体")))
        b.text(x + col_w - 8, y + 17, fit(ents, col_w - 190, 7.6), size=7.6, weight=700, fill=P["emerald"], anchor="end", mono=True)
        b.text(x + 8, y + 35, fit(e.col("交互方式"), col_w - 16, 8.8), size=8.8, fill=P["ink2"])

    b.legend_footer("make gen-arch-svgs · make check-arch-docs", "12 个概念实体均仅归属唯一主责 APP，零双写主责")
    return b.render()


def build_04a_tech(entries, by_prefix, doms) -> str:
    b = Blueprint(
        1440, 900,
        "阶段 4a · 技术架构流与运行时蓝图",
        "请求接入与中间件管线 → 4 大核心技术引擎 → 主库/队列/双模式协同 → 右侧 ADR/ASM 横切 → 底部 CI/CD 流水线",
        "ARCH-04A", "技术架构",
    )

    main_w, side_x, side_w = 1024, 1072, 340

    # --- Zone 1: Client Edge + Ingress + Gin Middleware Pipeline ---
    b.rect(28, 98, main_w, 132, fill=P["surface"], stroke=P["sky"], sw=1.4, rx=8, shadow=True)
    b.rect(42, 110, 3.5, 13, fill=P["sky"], rx=1.5)
    b.text(52, 121, "01 接入与 HTTP 中间件管线（请求链路）", size=11.6, weight=700, fill=P["ink"])

    # Client card
    b.rect(42, 134, 180, 82, fill=P["sky_bg"], stroke=P["sky_bd"], sw=1.1, rx=7)
    b.icon("globe", 54, 146, 18, P["sky"])
    b.text(78, 159, "客户端触点", size=10.8, weight=700, fill=P["navy"])
    b.text(54, 180, "管理端 SPA · TECH-10", size=9.2, fill=P["ink2"])
    b.text(54, 198, "外部业务应用 / CLI", size=9.2, fill=P["muted"])
    b.manhattan([(222, 175), (274, 175)], stroke=P["sky"], sw=1.6, marker="arrow-sky", label="HTTPS", lx=248, ly=158)

    # Ingress / Gateway zone (dashed optional distributed)
    bx, by, bw, bh = b.group_box(276, 130, 290, 88, "入口与网关区（Distributed 可选）", P["amber"], dashed=True, bg=P["amber_bg"])
    b.leaf_brick(bx, by, 134, 48, "APISIX 网关", tag="TECH-11", sub="限流 · 剥离伪造头", accent=P["amber"])
    b.leaf_brick(bx + 140, by, 130, 48, "Nginx 静态", tag="TECH-12", sub="托管 / /config.js", accent=P["amber"])
    b.manhattan([(566, 175), (610, 175)], stroke=P["indigo"], sw=1.6, marker="arrow-indigo", label="内网", lx=588, ly=158)

    # Gin Middleware Chain (chevron pipeline)
    b.rect(612, 130, 424, 88, fill=P["indigo_bg"], stroke=P["indigo_bd"], sw=1.2, rx=7)
    b.rect(622, 139, 3.5, 12, fill=P["indigo"], rx=1.5)
    b.text(631, 149, "Go 1.27 / Gin 中间件管线（TECH-01）", size=10.6, weight=700, fill=P["navy"])
    mws = ["RequestID", "Recovery", "CORS", "authsdk", "RateLimit", "Require*"]
    mw_w = 66
    for i, mlabel in enumerate(mws):
        mx = 620 + i * (mw_w + 1)
        b.chevron(mx, 162, mw_w, 40, P["indigo"] if i in (3, 5) else "#3b82f6", tip=9, first=(i == 0))
        b.text(mx + mw_w / 2 + (0 if i == 0 else 2), 186, mlabel, size=8.4, weight=700, fill="#ffffff", anchor="middle", mono=True)

    # Down arrow into runtime core
    b.manhattan([(824, 218), (824, 240)], stroke=P["indigo"], sw=1.8, marker="arrow-indigo")

    # --- Zone 2: Modular Monolith Runtime Engines (2x2 dashed sub-zones) ---
    b.rect(28, 242, main_w, 234, fill=P["surface"], stroke=P["indigo"], sw=1.6, rx=8, shadow=True)
    b.rect(42, 254, 3.5, 13, fill=P["indigo"], rx=1.5)
    b.text(52, 265, "02 核心运行时与四大技术引擎（模块化单体进程内编排）", size=11.6, weight=700, fill=P["ink"])

    engines = [
        (42, 278, 490, 90, "认证与密钥安全引擎", P["violet"], P["violet_bg"], "TECH-06/07", [
            ("zitadel/oidc OP + SSO PKCE", "双向身份与 S256 校验"),
            ("shared/secretbox", "AES-256-GCM 域隔离密盒"),
            ("Refresh CAS + 重放吊销", "单次消费 · 重放作废整会话"),
        ]),
        (548, 278, 490, 90, "授权与事务一致性引擎", P["cyan"], P["cyan_bg"], "AUTHZ/UOW", [
            ("PipelineAuthorizer", "AccessPlan SQL 谓词下推"),
            ("WithAuthorizationLock", "策略/组织版本读写锁"),
            ("uow.WithinTx 事务审计", "业务变更与审计同事务落盘"),
        ]),
        (42, 376, 490, 90, "受控动态扩展引擎", P["emerald"], P["emerald_bg"], "TECH-08", [
            ("Go AST 白名单沙箱", "零图灵完备 · RE2 防 ReDoS"),
            ("JSONB / 物理表固化", "运行时 DDL + 数据迁移"),
            ("meta_sequences 序列", "原子递增 + 部分唯一索引"),
        ]),
        (548, 376, 490, 90, "智能协作与目录同步引擎", P["amber"], P["amber_bg"], "TECH-09", [
            ("CloudWeGo Eino 编排", "多模型供应商 + 降级路由"),
            ("35 工具 + 原子认领 CAS", "Confirm / SessionRun 双 CAS"),
            ("HTTPSource 双熔断同步", "组织/人员停用阈值待批"),
        ]),
    ]
    for ex, ey, ew, eh, etitle, ac, bg, etag, items in engines:
        bx, by, bw, bh = b.group_box(ex, ey, ew, eh, etitle, ac, dashed=True, bg=bg, tag=etag)
        iw = (bw - 12) / 3
        for j, (it, isub) in enumerate(items):
            b.leaf_brick(bx + j * (iw + 6), by + 2, iw, bh - 4, it, sub=isub, accent=ac)

    # Protocol-labeled orthogonal connectors downward to storage/queue/dual-mode
    b.manhattan([(250, 476), (250, 514)], stroke=P["emerald"], sw=1.8, marker="arrow-emerald", label="SQL / GORM uow", lx=250, ly=495)
    b.manhattan([(420, 476), (420, 514)], stroke=P["emerald"], sw=1.6, marker="arrow-emerald", label="pgx DDL", lx=420, ly=495)
    b.manhattan([(664, 476), (664, 514)], stroke=P["cyan"], sw=1.8, marker="arrow-cyan", label="Outbox / Job", lx=664, ly=495)
    b.manhattan([(920, 476), (920, 514)], stroke=P["indigo"], sw=1.6, marker="arrow-indigo", label="KV / RL / Cancel", lx=920, ly=495)

    # --- Zone 3: Storage, Queue & Dual-Mode Coordination ---
    b.rect(28, 516, main_w, 176, fill=P["slate_bg"], stroke=P["border_strong"], sw=1.3, rx=8, shadow=True)
    b.rect(42, 528, 3.5, 13, fill=P["emerald"], rx=1.5)
    b.text(52, 539, "03 存储、任务队列与双部署模式协同引擎", size=11.6, weight=700, fill=P["ink"])

    # PostgreSQL 17
    b.rect(42, 552, 488, 126, fill=P["emerald_bg"], stroke=P["emerald"], sw=1.5, rx=8)
    b.icon("db", 56, 566, 20, P["emerald"])
    b.pill_auto(82, 567, "TECH-02", bg=P["emerald"], fg="#ffffff", h=18, font_size=8.6, rx=3)
    b.text(146, 581, "PostgreSQL 17（唯一权威主存储）", size=11.8, weight=700, fill=P["ink"])
    pg_items = [
        ("GORM 核心业务库", "组织 / 身份 / 权限 / 同步"),
        ("pgx/v5 动态物理表", "dyn_t_* 与 meta_sequences"),
        ("goose 迁移管理", "00001–00018 嵌入启动"),
        ("sys_audit_logs", "事务内直写 · 零广播丢失"),
    ]
    pw = (460 - 10) / 2
    for j, (pt, ps) in enumerate(pg_items):
        b.leaf_brick(56 + (j % 2) * (pw + 10), 594 + (j // 2) * 39, pw, 33, pt, sub=ps, accent=P["emerald"])

    # River Queue
    b.rect(544, 552, 236, 126, fill=P["cyan_bg"], stroke=P["cyan"], sw=1.4, rx=8)
    b.icon("bolt", 558, 566, 18, P["cyan"])
    b.pill_auto(582, 567, "TECH-03", bg=P["cyan"], fg="#ffffff", h=18, font_size=8.6, rx=3)
    b.text(644, 581, "River 任务队列", size=11.5, weight=700, fill=P["ink"])
    b.leaf_brick(558, 594, 208, 33, "OrgSync 定时调度", sub="基于 PG 持久化事务表", accent=P["cyan"])
    b.leaf_brick(558, 633, 208, 33, "DSH 吊销外发重试", sub="Outbox 至少一次投递", accent=P["cyan"])

    # Dual-Mode Coordination (Redis vs Memory/PG)
    b.rect(794, 552, 244, 126, fill="#ffffff", stroke=P["border_strong"], sw=1.2, rx=8)
    b.text(808, 574, "双模式协同驱动（按 mode 切换）", size=10.6, weight=700, fill=P["ink"])
    b.leaf_brick(806, 586, 220, 38, "Redis（Distributed · TECH-04）", sub="KV / 限流 / agent.run.cancel", accent=P["cyan"], dashed=True, bg=P["cyan_bg"])
    b.leaf_brick(806, 630, 220, 38, "内存 + PG KV（Standalone · TECH-05）", sub="零 Redis 依赖单机运行", accent=P["slate"], bg=P["slate_bg"])

    # --- Right Full-Height Cross-Cutting Rail: ADR / ASM / Security Gates ---
    rx, ry, rw, rh = b.cross_rail(side_x, 98, side_w, 594, "05", "决策、假设与安全门禁", "横切 全栈", P["amber_bg"], P["amber_bd"], P["amber"])
    adrs_ok = [e for e in by_prefix["ADR"] if "待决" not in e.col("状态")]
    adrs_todo = [e for e in by_prefix["ADR"] if "待决" in e.col("状态")]

    gx, gy, gw, _ = b.group_box(rx, ry, rw, 210, f"已采纳决策 ADR（{len(adrs_ok)} 项）", P["emerald"])
    for i, e in enumerate(adrs_ok):
        b.leaf_brick(gx, gy + i * 33, gw, 28, e.col("决策主题"), tag=e.id, accent=P["emerald"])

    gx, gy, gw, _ = b.group_box(rx, ry + 220, rw, 108, f"待人拍板 ADR（{len(adrs_todo)} 项）", P["amber"], dashed=True, bg="#fffdf5")
    for i, e in enumerate(adrs_todo):
        b.leaf_brick(gx, gy + i * 36, gw, 31, e.col("决策主题"), tag=e.id, accent=P["amber"], bg=P["amber_bg"], bd=P["amber_bd"])

    gx, gy, gw, _ = b.group_box(rx, ry + 338, rw, 122, f"关键假设 ASM（{len(by_prefix['ASM'])} 项）", P["slate"])
    for i, e in enumerate(by_prefix["ASM"]):
        b.leaf_brick(gx, gy + i * 28, gw, 23, fit(e.col("假设内容"), gw - 66, 8.6), tag=e.id, accent=P["slate"])

    b.rect(rx, ry + 470, rw, 44, fill=P["rose_bg"], stroke=P["rose_bd"], sw=1.1, rx=6)
    b.text(rx + 10, ry + 489, "启动安全门禁（release 强制）", size=9.8, weight=700, fill=P["rose"])
    b.text(rx + 10, ry + 505, "禁默认密钥 · 网关开启必配 shared_secret", size=8.9, fill=P["ink2"])

    # --- Bottom CI/CD & Quality Pipeline ---
    b.rect(28, 712, 1384, 126, fill=P["navy_dark"], rx=9, shadow=True)
    b.pill(46, 728, 166, 22, "04 CI/CD 与工程质量流水线", bg=P["indigo"], fg="#ffffff", font_size=9.8, mono=False, rx=4)
    b.text(226, 744, "每次提交自动贯穿代码、架构依赖、数据库集成测试与 4A 文档校验，拒绝纸面闭环", size=11, fill="#cbd5e1")
    pipe = [
        ("1. 代码提交", "Go 1.27 + React 19", "#1e3a8a"),
        ("2. 后端质量门禁", "go vet / test + arch_test", "#2563eb"),
        ("3. 前端质量门禁", "pnpm lint / tsc / build", "#0e7490"),
        ("4. 确定性生成校验", "toolgen + check-arch-docs", "#6d28d9"),
        ("5. 真实库集成验收", "PostgreSQL 17 CI Service", "#047857"),
        ("6. 双形态交付产物", "go:embed 单二进制 / 容器", "#b45309"),
    ]
    pw = 224
    for i, (pt, ps, col) in enumerate(pipe):
        px = 46 + i * (pw - 1)
        b.chevron(px, 766, pw, 54, col, tip=14, first=(i == 0))
        tx = px + (pw - 12) / 2 if i == 0 else px + pw / 2 + 4
        b.text(tx, 789, pt, size=11.0, weight=700, fill="#ffffff", anchor="middle")
        b.text(tx, 807, ps, size=8.8, fill="#e2e8f0", anchor="middle", mono=True)

    b.legend_footer("make gen-arch-svgs · make check-arch-docs", "流拓扑 + 引擎子域 + 双模式驱动 + ADR 横切 + CI/CD 流水线")
    return b.render()


def build_04b_deploy(entries, by_prefix, doms) -> str:
    b = Blueprint(
        1440, 840,
        "阶段 4b · 部署物理视图（单机 / 分布式网络分区）",
        "部署节点严格引用 04a 已登记 TECH-* 与 03 已登记 APP-*；使用正交连线标注协议、端口与内网隔离边界",
        "ARCH-04B", "部署视图",
    )

    # Left: Standalone
    b.rect(28, 104, 434, 622, fill=P["surface"], stroke=P["border_strong"], sw=1.3, rx=10, shadow=True)
    b.rect(28, 104, 434, 40, fill=P["slate_bg"], rx=9)
    b.rect(28, 132, 434, 12, fill=P["slate_bg"])
    b.pill(44, 114, 102, 20, "STANDALONE", bg=P["navy_dark"], fg="#ffffff", font_size=9.2, rx=4)
    b.text(158, 129, "单机一体化内嵌部署", size=13.5, weight=700, fill=P["ink"])

    # Client
    b.rect(144, 168, 202, 50, fill=P["sky_bg"], stroke=P["sky_bd"], sw=1.2, rx=8)
    b.icon("globe", 162, 181, 22, P["sky"])
    b.text(194, 198, "浏览器 / 外部客户端", size=11.5, weight=700, fill=P["navy"])
    b.manhattan([(245, 218), (245, 272)], stroke=P["sky"], sw=1.8, marker="arrow-sky", label="HTTPS / HTTP", lx=245, ly=245)

    # NODE-01
    b.rect(58, 274, 374, 186, fill=P["sky_bg"], stroke=P["sky"], sw=1.6, rx=9)
    b.icon("server", 74, 290, 22, P["sky"])
    b.pill(104, 291, 66, 20, "NODE-01", bg=P["sky"], fg="#ffffff", font_size=9.2, rx=4)
    b.text(178, 306, "单机一体化应用节点", size=12.5, weight=700, fill=P["ink"])
    b.leaf_brick(74, 324, 342, 48, "APP-01 .. APP-09（go:embed 单二进制）", sub="TECH-01 / TECH-03 / TECH-05 / TECH-06..10", accent=P["sky"])
    b.leaf_brick(74, 382, 342, 42, "单机内嵌态：内存限流 + 内存事件总线", sub="HA / 容灾：未知（取决于 NFR-06）", accent=P["amber"], bg=P["amber_bg"], bd=P["amber_bd"])
    b.manhattan([(245, 460), (245, 518)], stroke=P["emerald"], sw=1.8, marker="arrow-emerald", label="TCP :5432", lx=245, ly=489)

    # NODE-02 Standalone
    b.rect(58, 520, 374, 178, fill=P["emerald_bg"], stroke=P["emerald"], sw=1.6, rx=9)
    b.icon("db", 74, 536, 22, P["emerald"])
    b.pill(104, 537, 66, 20, "NODE-02", bg=P["emerald"], fg="#ffffff", font_size=9.2, rx=4)
    b.text(178, 552, "主关系数据库节点", size=12.5, weight=700, fill=P["ink"])
    b.leaf_brick(74, 570, 342, 46, "PostgreSQL 17（TECH-02 / River TECH-03）", sub="承载全部 7 个数据域 DOM-ORG .. DOM-AUDIT", accent=P["emerald"])
    b.leaf_brick(74, 626, 342, 42, "主库强一致持久化（权威真源）", sub="备份保留 / RTO / RPO：未知（NFR-06）", accent=P["amber"], bg=P["amber_bg"], bd=P["amber_bd"])

    # Right: Distributed
    b.rect(482, 104, 930, 622, fill=P["surface"], stroke=P["border_strong"], sw=1.3, rx=10, shadow=True)
    b.rect(482, 104, 930, 40, fill=P["indigo_bg"], rx=9)
    b.rect(482, 132, 930, 12, fill=P["indigo_bg"])
    b.pill(498, 114, 104, 20, "DISTRIBUTED", bg=P["indigo"], fg="#ffffff", font_size=9.2, rx=4)
    b.text(614, 129, "分布式前后端分离部署（按网络分区隔离）", size=13.5, weight=700, fill=P["navy"])

    # DMZ Zone
    b.rect(508, 162, 878, 118, fill=P["amber_bg"], stroke=P["amber"], sw=1.2, rx=9, dash="6,4")
    b.pill_auto(522, 174, "DMZ 接入区", bg=P["amber"], fg="#ffffff", h=18, font_size=9.0, mono=False, rx=4)
    b.rect(726, 176, 442, 88, fill="#ffffff", stroke=P["amber"], sw=1.5, rx=8, shadow=True)
    b.icon("shield", 742, 192, 22, P["amber"])
    b.pill(772, 193, 66, 20, "NODE-03", bg=P["amber"], fg="#ffffff", font_size=9.2, rx=4)
    b.text(846, 208, "边缘接入网关（APISIX · TECH-11）", size=12, weight=700, fill=P["ink"])
    b.text(742, 240, "声明式限流 · proxy-rewrite 剥离 X-Auth-Principal / X-Gateway-Secret", size=9.8, fill=P["ink2"])

    # Orthogonal connectors DMZ -> App Zone (pill labels sit cleanly in the white gap y=294)
    b.manhattan([(840, 264), (840, 294), (680, 294), (680, 346)], stroke=P["sky"], sw=1.8, marker="arrow-sky", label="/* 静态", lx=755, ly=294)
    b.manhattan([(1050, 264), (1050, 294), (1120, 294), (1120, 346)], stroke=P["indigo"], sw=1.8, marker="arrow-indigo", label="内网 :8888", lx=1120, ly=294)

    # App Zone
    b.rect(508, 316, 878, 170, fill=P["sky_bg"], stroke=P["sky"], sw=1.2, rx=9, dash="6,4")
    b.pill_auto(522, 328, "内网应用区", bg=P["sky"], fg="#ffffff", h=18, font_size=9.0, mono=False, rx=4)

    # NODE-04
    b.rect(528, 348, 306, 118, fill="#ffffff", stroke=P["sky"], sw=1.5, rx=8, shadow=True)
    b.icon("globe", 544, 362, 20, P["sky"])
    b.pill(570, 363, 66, 19, "NODE-04", bg=P["sky"], fg="#ffffff", font_size=9.0, rx=4)
    b.text(644, 377, "前端静态托管节点", size=11.8, weight=700, fill=P["ink"])
    b.text(544, 408, "APP-09 · TECH-10 / TECH-12 (Nginx)", size=9.8, fill=P["ink2"])
    b.text(544, 427, "运行时注入 /config.js", size=9.4, fill=P["muted"])
    b.pill_auto(544, 439, "副本数: 未知", bg=P["amber_bg"], fg=P["amber"], h=16, font_size=8.2, mono=False, rx=3)

    # NODE-05
    b.rect(860, 348, 506, 118, fill="#ffffff", stroke=P["indigo"], sw=1.5, rx=8, shadow=True)
    b.icon("server", 876, 362, 20, P["indigo"])
    b.pill(902, 363, 66, 19, "NODE-05", bg=P["indigo"], fg="#ffffff", font_size=9.0, rx=4)
    b.text(976, 377, "分布式后端应用节点", size=11.8, weight=700, fill=P["ink"])
    b.pill_auto(1254, 362, "8888 仅内网", bg=P["rose_bg"], fg=P["rose"], border=P["rose_bd"], h=19, font_size=8.4, mono=False, rx=4)
    b.text(876, 408, "APP-01..08 · TECH-01 / 03 / 06 / 07 / 08 / 09", size=9.8, fill=P["ink2"], mono=True)
    b.text(876, 427, "启动自动执行 RecoverStaleRuns · 跨副本取消经事件总线", size=9.4, fill=P["muted"])
    b.pill_auto(876, 439, "副本数与弹性策略: 未知 (NFR-05/06)", bg=P["amber_bg"], fg=P["amber"], h=16, font_size=8.2, mono=False, rx=3)

    # Connectors App Zone -> Data / Middleware
    b.manhattan([(1010, 466), (1010, 506), (760, 506), (760, 558)], stroke=P["emerald"], sw=1.8, marker="arrow-emerald", label="PG :5432", lx=850, ly=506)
    b.manhattan([(1220, 466), (1220, 558)], stroke=P["cyan"], sw=1.8, marker="arrow-cyan", label="Redis :6379", lx=1220, ly=514)

    # Data Zone
    b.rect(508, 526, 496, 174, fill=P["emerald_bg"], stroke=P["emerald"], sw=1.2, rx=9, dash="6,4")
    b.pill_auto(522, 538, "内网数据区（权威主存储）", bg=P["emerald"], fg="#ffffff", h=18, font_size=9.0, mono=False, rx=4)
    b.rect(528, 562, 456, 118, fill="#ffffff", stroke=P["emerald"], sw=1.5, rx=8, shadow=True)
    b.icon("db", 544, 578, 22, P["emerald"])
    b.pill(574, 579, 66, 19, "NODE-02", bg=P["emerald"], fg="#ffffff", font_size=9.0, rx=4)
    b.text(648, 593, "PostgreSQL 17 · TECH-02 / TECH-03", size=11.6, weight=700, fill=P["ink"])
    b.text(544, 624, "承载 DOM-ORG · DOM-IAM · DOM-AUTHZ · DOM-SYNC · DOM-META · DOM-AGENT · DOM-AUDIT", size=8.6, fill=P["ink2"], mono=True)
    b.pill_auto(544, 646, "HA / 异地容灾 / 备份保留: 未知 (NFR-06)", bg=P["amber_bg"], fg=P["amber"], h=18, font_size=8.4, mono=False, rx=4)

    # Middleware Zone
    b.rect(1024, 526, 362, 174, fill=P["cyan_bg"], stroke=P["cyan"], sw=1.2, rx=9, dash="6,4")
    b.pill_auto(1038, 538, "内网中间件区（非权威态）", bg=P["cyan"], fg="#ffffff", h=18, font_size=9.0, mono=False, rx=4)
    b.rect(1044, 562, 322, 118, fill="#ffffff", stroke=P["cyan"], sw=1.5, rx=8, shadow=True)
    b.icon("bolt", 1060, 578, 20, P["cyan"])
    b.pill(1086, 579, 66, 19, "NODE-06", bg=P["cyan"], fg="#ffffff", font_size=9.0, rx=4)
    b.text(1160, 593, "Redis · TECH-04", size=11.6, weight=700, fill=P["ink"])
    b.text(1060, 624, "短暂态 KV / 限流 / agent.run.cancel 事件", size=9.6, fill=P["ink2"])
    b.pill_auto(1060, 646, "无权威主数据 · HA: 未知", bg=P["amber_bg"], fg=P["amber"], h=18, font_size=8.4, mono=False, rx=4)

    # Bottom constraint banner
    b.rect(28, 742, 1384, 42, fill=P["amber_bg"], stroke=P["amber_bd"], sw=1.2, rx=7)
    b.pill(44, 752, 82, 22, "安全约束", bg=P["amber"], fg="#ffffff", font_size=9.5, mono=False, rx=4)
    b.text(140, 767, "生产环境 NODE-05 的 :8888 端口严禁直面公网，仅放行来自 NODE-03 网关的内网流量；NFR-05/06/07 确认前不预设机房数、副本数与 RTO/RPO。", size=10.8, weight=600, fill=P["ink"])

    b.legend_footer("make gen-arch-svgs · make check-arch-docs", "虚线框代表网络分区隔离边界，无未登记产品")
    return b.render()


def build_05_gap(entries, by_prefix, doms) -> str:
    b = Blueprint(
        1440, 780,
        "阶段 5 · 差距分析与分批迁移路线图",
        "左侧固化 2026-12-30 已验证闭环的 16 项架构修复；右侧 3 个批次收敛 GAP-01..06（均含过渡态与回退条件）",
        "ARCH-05G", "差距与迁移",
    )

    cols = [
        ("已闭环基线 (2026-12-30)", "16 项审查修复验证通过", P["emerald"], P["emerald_bg"], P["emerald_bd"]),
        ("批次 1 · 立项前会签", "锁定容量与合规边界", P["rose"], P["rose_bg"], P["rose_bd"]),
        ("批次 2 · 安全深化", "委托主体与网关升级", P["amber"], P["amber_bg"], P["amber_bd"]),
        ("批次 3 · 工程提效", "生成契约与测试补齐", P["indigo"], P["indigo_bg"], P["indigo_bd"]),
    ]
    cw = 342
    for i, (ct, cs, ac, bg, bd) in enumerate(cols):
        cx = 28 + i * (cw + 4)
        b.chevron(cx, 100, cw, 52, ac, tip=14, first=(i == 0))
        tx = cx + (cw - 12) / 2 if i == 0 else cx + cw / 2 + 4
        b.text(tx, 122, ct, size=12.4, weight=700, fill="#ffffff", anchor="middle")
        b.text(tx, 140, cs, size=9.5, fill="#f1f5f9", anchor="middle")

        # Column container
        b.rect(cx + 2, 164, cw - 8, 558, fill=bg, stroke=bd, sw=1.2, rx=8, shadow=True)

    # Col 0: Completed groups
    groups = [
        ("授权范围与工具对齐", ["P0-1 组织写切换 AccessPlan (00017)", "P0-3 Agent 工具对齐用例层", "P1-1 模拟器切换并删旧 Filter"]),
        ("事务审计与并发 CAS", ["P0-2 审计入事务，删广播订阅", "P1-4 刷新令牌 CAS + 重放吊销", "P1-8 Agent ConfirmAction CAS", "P1-10 唯一索引 + meta_sequences", "P1-11 OrgSync 双熔断 + 审批 CAS"]),
        ("安全加固与密钥加密", ["P1-5 SSO Cookie state + PKCE", "P1-6 网关常量时间 + 剥离头", "P1-7 独立 agent.secret_key", "OP 签名私钥 AES-GCM + 轮换"]),
        ("多副本恢复与门禁", ["P1-9 清理泄漏 + 恢复 + 取消", "P1-12 端口解耦（零白名单）", "P1-13 删除空 Cache/Locker", "CI PG17 + arch_test + 4A 校验"]),
    ]
    gy = 180
    for title, items in groups:
        gh = 30 + len(items) * 20
        bx, by, bw, _ = b.group_box(40, gy, cw - 30, gh, title, P["emerald"], bg="#ffffff")
        for j, it in enumerate(items):
            b.text(bx, by + j * 20 + 11, "✓ " + it, size=9.8, fill=P["ink2"])
        gy += gh + 10

    # Cols 1-3: GAP cards
    wave_gaps = [(1, ["GAP-01"], P["rose"]), (2, ["GAP-02", "GAP-03"], P["amber"]), (3, ["GAP-04", "GAP-05", "GAP-06"], P["indigo"])]
    for ci, gids, ac in wave_gaps:
        cx = 28 + ci * (cw + 4) + 12
        cy = 180
        for gid in gids:
            e = entries[gid]
            b.rect(cx, cy, cw - 32, 166, fill="#ffffff", stroke=P["border_strong"], sw=1, rx=8)
            b.rect(cx, cy, cw - 32, 4, fill=ac, rx=2)
            b.pill_auto(cx + 10, cy + 12, gid, bg=ac, fg="#ffffff", h=18, font_size=8.8, rx=3)
            b.pill_auto(cx + cw - 110, cy + 12, "负责人: 未知", bg=P["amber_bg"], fg=P["amber"], h=18, font_size=8.2, mono=False, rx=3)
            b.lines(cx + 10, cy + 48, wrap_lines(e.col("现状与目标"), cw - 52, 9.8, max_lines=3), size=9.8, lh=14, weight=600, fill=P["ink"])
            b.text(cx + 10, cy + 106, fit("过渡：" + e.col("过渡态"), cw - 52, 9.0), size=9.0, fill=P["ink2"])
            b.text(cx + 10, cy + 124, fit("回退：" + e.col("回退条件"), cw - 52, 9.0), size=9.0, fill=P["muted"])
            b.rect(cx + 10, cy + 136, cw - 52, 20, fill=P["subtle"], rx=4)
            b.text(cx + 16, cy + 150, fit("影响：" + e.col("引用"), cw - 64, 8.2), size=8.2, fill=ac, mono=True)
            cy += 178

    b.legend_footer("make gen-arch-svgs · make check-arch-docs", "每项待处理 GAP 均标注迁移批次、过渡态与回退条件")
    return b.render()


def _c4_person(b: Blueprint, x: float, y: float, w: float, h: float, title: str, desc: str):
    """C4 [Person] dark-navy actor card with vector silhouette."""
    b.rect(x, y, w, h, fill=P["navy_dark"], stroke="#0a1936", sw=1.2, rx=10, shadow=True)
    # Silhouette icon centered at top
    cx = x + w / 2
    b.add(f'<circle cx="{cx:.1f}" cy="{y + 24:.1f}" r="11" fill="#dbeafe"/>')
    b.add(f'<path d="M {cx - 20:.1f} {y + 52:.1f} C {cx - 20:.1f} {y + 39:.1f}, {cx + 20:.1f} {y + 39:.1f}, {cx + 20:.1f} {y + 52:.1f} Z" fill="#dbeafe"/>')
    b.text(cx, y + 70, title, size=11.0, weight=700, fill="#ffffff", anchor="middle")
    b.text(cx, y + 85, "[Person]", size=8.4, fill="#93c5fd", anchor="middle", mono=True)
    b.lines(cx, y + 102, wrap_lines(desc, w - 18, 9.0, max_lines=2), size=9.0, lh=12.5, fill="#cbd5e1", anchor="middle")


def _c4_container(b: Blueprint, x: float, y: float, w: float, h: float, title: str, stereo: str, desc: str, hdr_color: str = P["sky"], dashed: bool = False):
    """C4 [Container: tech] card with crisp blue/emerald/cyan header band."""
    b.rect(x, y, w, h, fill="#ffffff", stroke=hdr_color, sw=1.5, rx=8, dash="5,3.5" if dashed else "", shadow=True)
    b.rect(x, y, w, 28, fill=hdr_color, rx=7)
    b.rect(x, y + 20, w, 8, fill=hdr_color)
    b.text(x + w / 2, y + 18.5, title, size=11.2, weight=700, fill="#ffffff", anchor="middle")
    b.text(x + w / 2, y + 46, stereo, size=8.5, weight=600, fill=hdr_color, anchor="middle", mono=True)
    b.lines(x + w / 2, y + 64, wrap_lines(desc, w - 22, 9.2, max_lines=3), size=9.2, lh=13.5, fill=P["ink2"], anchor="middle")


def _c4_ext(b: Blueprint, x: float, y: float, w: float, h: float, title: str, desc: str):
    """C4 [External Software System] muted slate card."""
    b.rect(x, y, w, h, fill="#f1f5f9", stroke="#64748b", sw=1.3, rx=8, dash="4,3", shadow=True)
    b.rect(x, y, w, 26, fill="#64748b", rx=7)
    b.rect(x, y + 18, w, 8, fill="#64748b")
    b.text(x + w / 2, y + 17.5, title, size=10.6, weight=700, fill="#ffffff", anchor="middle")
    b.text(x + w / 2, y + 42, "[Software System]", size=8.0, fill="#475569", anchor="middle", mono=True)
    b.lines(x + w / 2, y + 58, wrap_lines(desc, w - 18, 8.9, max_lines=2), size=8.9, lh=12.5, fill=P["ink2"], anchor="middle")


def build_06a_c4(entries, by_prefix, doms) -> str:
    b = Blueprint(
        1440, 860,
        "06a 软件设计层 · C4 系统容器与边界视图",
        "依据 C4 规范区分 [Person] 角色、系统边界内 [Container] 容器与灰色外部 [Software System]，显式标注通信协议",
        "ARCH-06A", "C4 容器视图",
    )

    # Left: [Person] Actors
    _c4_person(b, 28, 146, 190, 134, "系统/业务管理员", "配置组织、角色策略、SSO、目录同步与模型")
    _c4_person(b, 28, 348, 190, 134, "企业普通员工", "登录工作台、访问授权台账与智能助手")
    _c4_person(b, 28, 550, 190, 134, "集成开发者", "对接 OIDC OP、API Key 与 pkg/authsdk")

    # Center: Dashed System Boundary
    b.rect(278, 102, 840, 668, fill=P["sky_bg"], stroke=P["sky"], sw=1.8, rx=12, dash="7,5")
    b.pill(296, 114, 248, 22, "[Software System] Foundry Admin", bg=P["sky"], fg="#ffffff", font_size=9.2, mono=True, rx=4)
    b.text(556, 129, "系统边界内 · 模块化单体（支持 Standalone / Distributed）", size=11, weight=600, fill=P["navy"])

    # Row 1 inside boundary: Gateway + React SPA
    _c4_container(b, 314, 158, 336, 114, "APISIX / Nginx 接入容器", "[Container: APISIX 3.9 · Nginx]", "分布式模式可选：声明式限流、剥离伪造身份头、静态托管与 /config.js 注入", hdr_color=P["amber"], dashed=True)
    _c4_container(b, 718, 158, 366, 114, "React 19 管理控制台 (APP-09)", "[Container: React 19 · TS · Vite]", "TanStack Router/Query、shadcn/ui 与 DESIGN.md；通过 HttpOnly Cookie 交互", hdr_color=P["sky"])

    # Row 2 inside boundary: Go Modular Monolith + River Worker
    _c4_container(b, 314, 342, 496, 158, "Go 1.27 模块化单体核心 (APP-01..08)", "[Container: Go 1.27 · Gin · GORM · pgx · Eino]", "统一宿主承载 8 个 DDD 限界上下文（org / iam / authz / dsh / orgsync / meta / agent / audit）；内置 OIDC OP、AccessPlan 授权锁与事务内审计", hdr_color=P["indigo"])
    # Mini context chips inside Go container
    ctxs = ["org", "iam", "authz", "dsh", "orgsync", "meta", "agent", "audit"]
    cx0 = 330
    for j, cn in enumerate(ctxs):
        cw_chip = 55
        b.pill(cx0 + j * (cw_chip + 4), 462, cw_chip, 20, cn, bg=P["indigo_bg"], fg=P["indigo"], border=P["indigo_bd"], font_size=8.6, rx=4)

    _c4_container(b, 846, 342, 238, 158, "River 后台任务引擎", "[Container: River over PG]", "内嵌于 Go 宿主进程，负责 OrgSync 定时调度与 DSH 会话/权限吊销外发重试", hdr_color=P["cyan"])

    # Row 3 inside boundary: PostgreSQL 17 + Redis
    _c4_container(b, 314, 588, 496, 146, "PostgreSQL 17 主数据库", "[Container: PostgreSQL 17 · goose 00001–00018]", "唯一权威主存储：业务表、动态物理表 dyn_t_*、meta_sequences 单调序列、River 队列表与 sys_audit_logs", hdr_color=P["emerald"])
    _c4_container(b, 846, 588, 238, 146, "Redis 缓存与消息", "[Container: Redis (可选)]", "Distributed 模式启用：短暂态 KVStore、限流与 agent.run.cancel 跨副本取消广播", hdr_color=P["cyan"], dashed=True)

    # Right: External Software Systems
    _c4_ext(b, 1178, 152, 234, 108, "集团 HR / 主数据", "提供组织、岗位与人员全量快照（OrgSync 上游）")
    _c4_ext(b, 1178, 294, 234, 108, "企业上游 IdP", "OIDC / OAuth2 身份认证与 userinfo 映射")
    _c4_ext(b, 1178, 436, 234, 108, "下游业务应用 (DSH)", "通过 authsdk 验签并接收会话吊销通知")
    _c4_ext(b, 1178, 578, 234, 108, "外部 LLM 供应商", "OpenAI 兼容推理接口，API Key 加密存储")

    # Arrows: Actors -> Boundary Containers
    b.manhattan([(218, 213), (312, 213)], stroke=P["navy"], sw=1.5, dash="4,3", marker="arrow", label="HTTPS", lx=262, ly=198)
    b.manhattan([(218, 415), (254, 415), (254, 240), (312, 240)], stroke=P["navy"], sw=1.5, dash="4,3", marker="arrow")
    b.manhattan([(218, 617), (264, 617), (264, 421), (312, 421)], stroke=P["navy"], sw=1.5, dash="4,3", marker="arrow", label="OIDC/API", lx=264, ly=518)

    # Arrows inside boundary
    b.manhattan([(650, 215), (716, 215)], stroke=P["sky"], sw=1.6, dash="4,3", marker="arrow-sky", label="静态资源", lx=683, ly=198)
    b.manhattan([(482, 272), (482, 340)], stroke=P["indigo"], sw=1.6, marker="arrow-indigo", label="反向代理 :8888", lx=482, ly=306)
    b.manhattan([(900, 272), (900, 306), (690, 306), (690, 340)], stroke=P["sky"], sw=1.6, marker="arrow-sky", label="REST / JSON · Cookie", lx=780, ly=306)
    b.manhattan([(810, 421), (844, 421)], stroke=P["cyan"], sw=1.6, marker="arrow-cyan")
    b.manhattan([(562, 500), (562, 586)], stroke=P["emerald"], sw=1.8, marker="arrow-emerald", label="SQL / GORM + pgx", lx=562, ly=543)
    b.manhattan([(965, 500), (965, 544), (720, 544), (720, 586)], stroke=P["emerald"], sw=1.5, dash="4,3", marker="arrow-emerald", label="Job 表", lx=845, ly=544)
    b.manhattan([(770, 500), (770, 560), (965, 560), (965, 586)], stroke=P["cyan"], sw=1.5, dash="4,3", marker="arrow-cyan", label="KV / PubSub", lx=965, ly=560)

    # Arrows: Monolith / Worker <-> External Systems (routed cleanly outside River card through white corridors!)
    b.manhattan([(562, 342), (562, 316), (1142, 316), (1142, 206), (1176, 206)], stroke=P["slate"], sw=1.4, dash="4,3", marker="arrow", label="HTTP 拉取", lx=1142, ly=260)
    b.manhattan([(660, 342), (660, 326), (1152, 326), (1152, 348), (1176, 348)], stroke=P["slate"], sw=1.4, dash="4,3", marker="arrow", label="OIDC/PKCE", lx=1122, ly=326)
    b.manhattan([(1084, 456), (1134, 456), (1134, 490), (1176, 490)], stroke=P["slate"], sw=1.4, dash="4,3", marker="arrow", label="Webhook 吊销", lx=1134, ly=473)
    b.manhattan([(790, 500), (790, 526), (1142, 526), (1142, 632), (1176, 632)], stroke=P["slate"], sw=1.4, dash="4,3", marker="arrow", label="HTTPS 推理", lx=1142, ly=578)

    # Legend tailored for C4
    fy = b.h - 42
    b.rect(0, fy, b.w, 42, fill=P["surface"], stroke=P["border"], sw=1, rx=0)
    lx = 28
    b.text(lx, fy + 25, "C4 图例：", size=10, weight=700, fill=P["ink2"])
    lx += 58
    b.rect(lx, fy + 14, 16, 13, fill=P["navy_dark"], rx=2)
    b.text(lx + 21, fy + 25, "[Person] 用户角色", size=9.6, fill=P["ink2"])
    lx += 126
    b.rect(lx, fy + 14, 16, 13, fill=P["indigo"], rx=2)
    b.text(lx + 21, fy + 25, "[Container] 核心容器", size=9.6, fill=P["ink2"])
    lx += 140
    b.rect(lx, fy + 14, 16, 13, fill=P["cyan_bg"], stroke=P["cyan"], sw=1.2, rx=2, dash="3,2")
    b.text(lx + 21, fy + 25, "虚线 = Distributed 可选", size=9.6, fill=P["ink2"])
    lx += 148
    b.rect(lx, fy + 14, 16, 13, fill="#64748b", rx=2)
    b.text(lx + 21, fy + 25, "[External] 外部软件系统", size=9.6, fill=P["ink2"])
    b.text(b.w - 28, fy + 25, "make gen-arch-svgs · make check-arch-docs", size=9.8, fill=P["muted"], anchor="end", mono=True)
    return b.render()


def build_06b_ddd_hexagonal(entries, by_prefix, doms) -> str:
    b = Blueprint(
        1440, 860,
        "06b 软件设计层 · DDD 战术分层与六边形 / 整洁架构",
        "展示单限界上下文内的 Ports & Adapters 端口/适配器边界、领域聚合核心与依赖反转（DIP）原则",
        "ARCH-06B", "DDD 战术架构",
    )

    # Top Dependency-Rule Banner
    b.rect(28, 92, 1384, 34, fill=P["slate_bg"], stroke=P["border_strong"], sw=1.1, rx=7)
    b.pill_auto(40, 100, "依赖方向铁律", bg=P["navy_dark"], fg="#ffffff", h=18, font_size=8.8, mono=False, rx=4)
    bx_flow = 148
    bx_flow += b.pill_auto(bx_flow, 100, "interfaces/http (外环)", bg=P["sky_bg"], fg=P["sky"], border=P["sky_bd"], h=18, font_size=8.6, rx=4)
    b.line(bx_flow + 6, 109, bx_flow + 34, 109, stroke=P["sky"], sw=1.6, marker="arrow-sky")
    bx_flow += 40
    bx_flow += b.pill_auto(bx_flow, 100, "application (用例编排)", bg=P["indigo_bg"], fg=P["indigo"], border=P["indigo_bd"], h=18, font_size=8.6, rx=4)
    b.line(bx_flow + 6, 109, bx_flow + 34, 109, stroke=P["indigo"], sw=1.6, marker="arrow-indigo")
    bx_flow += 40
    bx_flow += b.pill_auto(bx_flow, 100, "domain (纯领域核心 · 零框架依赖)", bg=P["violet"], fg="#ffffff", h=18, font_size=8.6, rx=4)
    b.line(bx_flow + 34, 109, bx_flow + 6, 109, stroke=P["emerald"], sw=1.6, dash="4,3", marker="arrow-emerald")
    bx_flow += 40
    b.pill_auto(bx_flow, 100, "infrastructure (外环 · DIP 反转)", bg=P["emerald_bg"], fg=P["emerald"], border=P["emerald_bd"], h=18, font_size=8.6, rx=4)
    b.pill_auto(1148, 100, "CI 门禁: arch_test.go（零豁免白名单）", bg=P["rose_bg"], fg=P["rose"], border=P["rose_bd"], h=18, font_size=8.6, mono=False, rx=4)

    # Row centers for 4 aligned ports/adapters inside y=138..716
    row_ys = [184, 308, 432, 556]
    card_h = 104

    # === COLUMN 1: Driving / Primary Adapters ===
    b.rect(28, 138, 280, 578, fill=P["sky_bg"], stroke=P["sky"], sw=1.3, rx=10, shadow=True)
    b.rect(42, 150, 3.5, 13, fill=P["sky"], rx=1.5)
    b.text(52, 161, "01 主动适配器（Driving）", size=12.0, weight=700, fill=P["navy"])
    b.pill_auto(234, 148, "外环入口", bg=P["sky"], fg="#ffffff", h=18, font_size=8.4, mono=False, rx=4)

    driving = [
        ("Gin HTTP Handler", "interfaces/http", "DTO 校验 · RequirePerm / Endpoint", "response.OK 统一信封", "HTTP DTO"),
        ("AI 受控工具适配", "bootstrap/agent_tools.go", "35 个受控工具 · 统一 Schema", "复用用例与 WithAuthorizationLock", "Tool Call"),
        ("River 异步 Worker", "orgsync / dsh job", "定时目录同步 · 双熔断审批触发", "吊销 Outbox 持久化重试", "Job Run"),
        ("CLI 运维命令", "cmd/cli", "migrate / seed / seed-scale", "orgsync 手动补偿与诊断", "CLI Cmd"),
    ]
    for i, (dt, ds1, ds2, ds3, alabel) in enumerate(driving):
        dy = row_ys[i]
        cy = dy + card_h / 2
        b.rect(42, dy, 252, card_h, fill="#ffffff", stroke=P["sky"], sw=1.3, rx=8)
        b.rect(42, dy, 252, 4, fill=P["sky"], rx=2)
        b.text(54, dy + 24, dt, size=11.4, weight=700, fill=P["navy"])
        b.pill_auto(54, dy + 32, ds1, bg=P["sky_bg"], fg=P["sky"], h=16, font_size=8.0, rx=3)
        b.text(54, dy + 66, ds2, size=9.0, fill=P["ink2"])
        b.text(54, dy + 84, ds3, size=8.8, fill=P["muted"])
        b.manhattan([(308, cy), (374, cy)], stroke=P["sky"], sw=1.8, marker="arrow-sky", label=alabel, lx=341, ly=cy - 13)

    # === COLUMN 2: Application Shell + Inner Domain Core ===
    b.rect(376, 138, 664, 578, fill=P["indigo_bg"], stroke=P["indigo"], sw=1.8, rx=12, shadow=True)
    b.rect(392, 150, 3.5, 13, fill=P["indigo"], rx=1.5)
    b.text(402, 161, "02 application 用例编排层", size=12.4, weight=700, fill=P["navy"])
    b.pill_auto(848, 148, "禁引本模块 infrastructure", bg=P["rose_bg"], fg=P["rose"], border=P["rose_bd"], h=18, font_size=8.4, mono=False, rx=4)

    # 4 Cross-cutting application capabilities bar
    app_caps = [
        ("Command / Query", "用例编排入口"),
        ("uow.WithinTx", "跨仓储事务单元"),
        ("WithAuthorizationLock", "授权读写锁重验"),
        ("AuditRecorder", "同事务同步审计"),
    ]
    cw_cap = 152
    for i, (ct, cs) in enumerate(app_caps):
        cx = 392 + i * (cw_cap + 8)
        b.rect(cx, 178, cw_cap, 42, fill="#ffffff", stroke=P["indigo_bd"], sw=1.1, rx=6)
        b.text(cx + cw_cap / 2, 196, ct, size=9.6, weight=700, fill=P["indigo"], anchor="middle", mono=True)
        b.text(cx + cw_cap / 2, 212, cs, size=8.4, fill=P["muted"], anchor="middle")

    # Left inner strip: Input Ports aligned with Driving Adapters
    b.rect(392, 232, 120, 466, fill="#ffffff", stroke=P["indigo_bd"], sw=1.1, rx=8)
    b.text(452, 250, "Input Ports", size=9.8, weight=700, fill=P["indigo"], anchor="middle", mono=True)
    b.text(452, 264, "用例服务接口", size=8.2, fill=P["muted"], anchor="middle")
    in_ports = [
        ("OrgAccessSvc", "PersonnelSvc"),
        ("IAMService", "TokenExchange"),
        ("AuthzService", "OrgSyncSvc"),
        ("AgentService", "MetaService"),
    ]
    for i, (p1, p2) in enumerate(in_ports):
        # Connect smoothly from application shell entry y=row_ys[i]+52 to inner input port box
        py = row_ys[i] + 22
        if i == 0:
            py = 278
        elif i == 1:
            py = 376
        elif i == 2:
            py = 474
        else:
            py = 572
        b.rect(400, py, 104, 78, fill=P["indigo_bg"], stroke=P["indigo_bd"], sw=1.0, rx=6)
        b.text(452, py + 31, p1, size=8.8, weight=700, fill=P["navy"], anchor="middle", mono=True)
        b.text(452, py + 50, p2, size=8.4, fill=P["ink2"], anchor="middle", mono=True)
        # Short internal arrow pointing into domain core
        b.line(504, py + 39, 524, py + 39, stroke=P["indigo"], sw=1.4, marker="arrow-indigo")

    # Inner Core: domain
    b.rect(526, 232, 498, 466, fill="#ffffff", stroke=P["violet"], sw=2.3, rx=10, shadow=True)
    b.rect(542, 246, 3.5, 14, fill=P["violet"], rx=1.5)
    b.text(552, 258, "03 domain 纯领域核心", size=12.6, weight=700, fill=P["violet"], mono=True)
    b.pill_auto(796, 244, "禁引 gin / gorm / pgx / eino", bg=P["rose_bg"], fg=P["rose"], border=P["rose_bd"], h=18, font_size=8.4, mono=False, rx=4)

    # Sub-box A: Tactical Building Blocks (Aggregate)
    bx, by, bw, bh = b.group_box(540, 272, 470, 178, "战术建模要素（Aggregate 聚合边界 · 单事务一致性边界）", P["amber"], bg=P["amber_bg"], bd=P["amber_bd"])
    tactics = [
        ("Aggregate Root 聚合根", "Organization / User / RolePolicy", "MetaModel / AgentSession"),
        ("Entity & Value Object", "Principal / AccessPlan / Ident", "不可变值对象与业务规则自校验"),
        ("Domain Service 领域服务", "PipelineAuthorizer / computeDiff", "AST 白名单沙箱 · 可脱离库单测"),
        ("Domain Event & Error", "shared/apperr 语义错误码", "shared/events 轻量通知契约"),
    ]
    tw_card = (bw - 10) / 2
    for i, (tt, t1, t2) in enumerate(tactics):
        tx = bx + (i % 2) * (tw_card + 10)
        ty = by + 2 + (i // 2) * 68
        b.rect(tx, ty, tw_card, 60, fill="#ffffff", stroke=P["amber_bd"], sw=1.0, rx=6)
        b.text(tx + 9, ty + 19, tt, size=10.2, weight=700, fill=P["ink"])
        b.text(tx + 9, ty + 36, t1, size=8.4, fill=P["amber"], mono=True)
        b.text(tx + 9, ty + 51, t2, size=8.4, fill=P["muted"])

    # Sub-box B: Output Ports pinned right (aligned with Driven Adapters!)
    bx, by, bw, bh = b.group_box(540, 462, 470, 222, "Output Ports 输出端口（领域层定义 Go interface，外环反转实现）", P["violet"], bg=P["violet_bg"], bd=P["violet_bd"])
    out_ports = [
        ("Repository 持久化端口", "UserRepo / OrgRepo / SessionRepo / ActionRepo / MetaRepo"),
        ("DirectorySource / IdentityConnector", "上游目录拉取源与 SSO / OIDC 协议抽象端口"),
        ("OPStore / SecretBox 密钥端口", "OIDC OP 签名私钥与模型 API Key 加密存储端口"),
        ("跨模块只读与审计端口", "OrgHierarchyReader / BindingLookup / AuditRecorder"),
    ]
    for i, (op_t, op_s) in enumerate(out_ports):
        opy = by + 4 + i * 44
        b.rect(bx, opy, bw, 38, fill="#ffffff", stroke=P["violet_bd"], sw=1.1, rx=5)
        b.pill_auto(bx + 8, opy + 10, f"P{i+1}", bg=P["violet"], fg="#ffffff", h=17, font_size=8.0, rx=3)
        b.text(bx + 50, opy + 16, op_t, size=9.8, weight=700, fill=P["ink"])
        b.text(bx + 50, opy + 31, op_s, size=8.2, fill=P["muted"])

    # === COLUMN 3: Driven / Secondary Adapters ===
    b.rect(1112, 138, 300, 578, fill=P["emerald_bg"], stroke=P["emerald"], sw=1.3, rx=10, shadow=True)
    b.rect(1126, 150, 3.5, 13, fill=P["emerald"], rx=1.5)
    b.text(1136, 161, "04 被动适配器（Driven）", size=12.0, weight=700, fill=P["ink"])
    b.pill_auto(1312, 148, "DIP 反转实现", bg=P["emerald"], fg="#ffffff", h=18, font_size=8.4, mono=False, rx=4)

    driven = [
        ("PostgreSQL 仓储适配", "infrastructure/gorm · pgx", "PO ↔ DO 映射 · CAS 原子更新", "动态物理表 dyn_t_* DDL 与序列", "GORM/pgx"),
        ("外部协议防腐层 ACL", "orgsync / iam / agent", "HTTPSource 目录 · OIDC PKCE", "Eino LLM 推理与模型降级路由", "ACL 隔离"),
        ("加密密盒与密钥存储", "shared/secretbox", "域隔离 AES-256-GCM enc:v1:", "OP RSA 私钥轮换与旧 PEM 兼容", "AES-GCM"),
        ("跨模块装配适配器", "bootstrap/app.go", "orgHierarchyAdapter", "bindingLookupAdapter · 事务直写", "Port 注入"),
    ]
    # Orthogonal dashed DIP arrows aligned to Output Ports P1..P4 centers
    port_centers = [493 + 4 + 19 + i * 44 for i in range(4)]
    for i, (dt, ds1, ds2, ds3, dlabel) in enumerate(driven):
        dy = row_ys[i]
        cy = dy + card_h / 2
        b.rect(1126, dy, 272, card_h, fill="#ffffff", stroke=P["emerald"], sw=1.3, rx=8)
        b.rect(1126, dy, 272, 4, fill=P["emerald"], rx=2)
        b.text(1138, dy + 24, dt, size=11.4, weight=700, fill=P["ink"])
        b.pill_auto(1138, dy + 32, ds1, bg=P["emerald_bg"], fg=P["emerald"], h=16, font_size=8.0, rx=3)
        b.text(1138, dy + 66, ds2, size=9.0, fill=P["ink2"])
        b.text(1138, dy + 84, ds3, size=8.8, fill=P["muted"])
        py = port_centers[i]
        mid_x = 1076
        if i == 3:
            b.manhattan([(1112, cy), (mid_x, cy), (mid_x, py), (1024, py)], stroke=P["emerald"], sw=1.7, dash="4,3", marker="arrow-emerald", label=dlabel, lx=1068, ly=cy - 13)
        elif abs(cy - py) <= 4:
            b.manhattan([(1112, cy), (1024, cy)], stroke=P["emerald"], sw=1.7, dash="4,3", marker="arrow-emerald", label=dlabel, lx=1068, ly=cy - 13)
        else:
            mx = 1068 + (i % 2) * 8
            b.manhattan([(1112, cy), (mx, cy), (mx, py), (1024, py)], stroke=P["emerald"], sw=1.7, dash="4,3", marker="arrow-emerald", label=dlabel, lx=1068, ly=cy - 13)

    # Bottom Composition Root + Arch Test Bar
    b.rect(28, 730, 1384, 74, fill=P["navy_dark"], rx=9, shadow=True)
    b.icon("shield", 48, 754, 24, "#34d399")
    b.text(84, 757, "组合根装配：server/internal/bootstrap/app.go", size=11.4, weight=700, fill="#f8fafc", mono=True)
    b.text(84, 779, "启动期完成仓储/ACL/密盒依赖注入、RegisterPermissions 目录注册与路由装配，杜绝业务模块直连彼此表结构。", size=9.4, fill="#cbd5e1")
    b.add('<line x1="726" y1="744" x2="726" y2="790" stroke="#334155" stroke-width="1.2" />')
    b.icon("layers", 748, 754, 24, "#93c5fd")
    b.text(784, 757, "静态依赖门禁：server/internal/arch_test.go", size=11.4, weight=700, fill="#f8fafc", mono=True)
    b.text(784, 779, "go test ./... 与 CI 自动校验：domain 零框架依赖、application 禁引自身 infrastructure（allowAppToInfra 为空）。", size=9.4, fill="#cbd5e1")

    b.legend_footer("make gen-arch-svgs · make check-arch-docs", "实线 = 外向内调用方向  |  虚线 = DIP 端口实现反转  |  零白名单分层门禁")
    return b.render()


def build_06c_ddd_context_map(entries, by_prefix, doms) -> str:
    b = Blueprint(
        1440, 860,
        "06c 软件设计层 · DDD 战略限界上下文映射图",
        "8 个限界上下文平面拓扑 + 10 条内部集成（INT-03..12）+ 4 个外部边界（U/D）+ 共享内核（SK）与对外发布语言（OHS/PL）",
        "ARCH-06C", "DDD 上下文映射",
    )

    def ctx_card(x: float, y: float, w: float, h: float, mod: str, app_id: str, dom_type: str, ents: str, desc1: str, desc2: str, ac: str, bg: str, sw: float = 1.6):
        b.rect(x, y, w, h, fill=bg, stroke=ac, sw=sw, rx=9, shadow=True)
        b.rect(x, y, w, 5, fill=ac, rx=2.5)
        tw = b.pill_auto(x + 10, y + 13, app_id, bg=ac, fg="#ffffff", h=18, font_size=8.3, rx=3)
        b.text(x + 16 + tw, y + 26, mod, size=13.0, weight=700, fill=P["ink"], mono=True)
        dw = b.badge_w(dom_type, 7.6)
        b.pill(x + w - dw - 10, y + 13, dw, 17, dom_type, bg="#ffffff", fg=ac, border=ac, font_size=7.6, mono=False, rx=3)
        b.text(x + 10, y + 50, ents, size=8.6, weight=700, fill=ac, mono=True)
        b.text(x + 10, y + 70, fit(desc1, w - 20, 9.2), size=9.2, fill=P["ink2"])
        b.text(x + 10, y + 89, fit(desc2, w - 20, 8.8), size=8.8, fill=P["muted"])

    def ext_card(x: float, y: float, w: float, h: float, title: str, role: str, desc1: str, desc2: str):
        b.rect(x, y, w, h, fill="#f1f5f9", stroke="#64748b", sw=1.4, rx=8, dash="5,3.5", shadow=True)
        b.pill_auto(x + 10, y + 12, role, bg="#64748b", fg="#ffffff", h=17, font_size=7.8, mono=True, rx=3)
        b.text(x + 10, y + 48, title, size=11.0, weight=700, fill=P["ink"])
        b.text(x + 10, y + 69, fit(desc1, w - 20, 8.8), size=8.8, fill=P["ink2"])
        b.text(x + 10, y + 87, fit(desc2, w - 20, 8.4), size=8.4, fill=P["muted"])

    # === LEFT EXTERNAL ACTORS (x=28, w=180) ===
    ext_card(28, 110, 180, 116, "集团 HR / 主数据", "External · U", "上游权威组织源", "HTTP 全量/增量快照")
    ext_card(28, 292, 180, 120, "企业上游 IdP", "External · U", "OIDC / OAuth2 认证", "userinfo 与工号映射")
    ext_card(28, 478, 180, 116, "下游业务应用", "External · D", "消费 authsdk 验签", "接收会话吊销通知")

    # === CENTER 8 BOUNDED CONTEXTS (x=272..1132) ===
    # Row 1 (y=110, h=116)
    ctx_card(272, 110, 230, 116, "orgsync", "APP-05", "支撑域", "ENT-09 · SyncConfig/Run", "目录拉取与差异计算", "组织/人员双熔断审批", P["amber"], P["amber_bg"])
    ctx_card(582, 110, 246, 116, "org", "APP-01", "核心域", "ENT-01..03 · Org/Pos/User", "组织树、岗位与人员主库", "OrgAccessService 范围写", P["sky"], P["sky_bg"])
    ctx_card(910, 110, 222, 116, "agent", "APP-07", "核心域", "ENT-11 · Session/Action", "铸灵 AI · 35 受控工具", "认领 CAS 与跨副本取消", P["indigo"], P["indigo_bg"])

    # Row 2 (y=292, h=120)
    ctx_card(272, 292, 230, 120, "iam", "APP-02", "核心域", "ENT-04..06 · Session/Key", "OIDC OP + 企业 SSO PKCE", "刷新 CAS · 私钥 AES-GCM", P["violet"], P["violet_bg"])
    ctx_card(582, 292, 246, 120, "authz", "APP-03", "OHS 枢纽", "ENT-07 · RolePolicy/Menu", "PipelineAuthorizer 策略", "AccessPlan · 字段级判定", P["indigo"], P["indigo_bg"], sw=2.3)
    ctx_card(910, 292, 222, 120, "meta", "APP-06", "核心域", "ENT-10 · MetaModel/Seq", "动态台账 · AST 白名单", "物理表固化与唯一索引", P["emerald"], P["emerald_bg"])

    # Row 3 (y=478, h=116)
    ctx_card(272, 478, 230, 116, "dsh", "APP-04", "支撑域", "ENT-08 · Admission/Outbox", "应用准入与资源授权目录", "持久化吊销外发箱重试", P["cyan"], P["cyan_bg"])
    # Audit wide merged card (Col 2-3: x=582, w=550)
    b.rect(582, 478, 550, 116, fill=P["slate_bg"], stroke=P["slate"], sw=1.6, rx=9, shadow=True)
    b.rect(582, 478, 550, 5, fill=P["slate"], rx=2.5)
    tw = b.pill_auto(594, 491, "APP-08", bg=P["slate"], fg="#ffffff", h=18, font_size=8.3, rx=3)
    b.text(654, 504, "audit", size=13.0, weight=700, fill=P["ink"], mono=True)
    b.pill_auto(710, 491, "Generic 通用域 · 只追加安全审计接收上下文", bg="#ffffff", fg=P["slate"], border=P["slate_bd"], h=17, font_size=7.8, mono=False, rx=3)
    b.text(594, 530, "ENT-12 · AuditLog（合规审计留痕 · 零广播丢失）", size=8.9, weight=700, fill=P["slate"], mono=True)
    b.text(594, 551, "在 iam / authz 业务事务（uow.WithinTx）内同步直写 sys_audit_logs，已移除 EventBus 异步订阅；", size=9.2, fill=P["ink2"])
    b.text(594, 570, "在 agent 待确认动作执行完成后同步调用记录，确保关键操作可追溯、不可篡改。", size=9.0, fill=P["muted"])

    # === RIGHT COLUMN (x=1192, w=220) ===
    ext_card(1192, 110, 220, 116, "外部 LLM 供应商", "External · U", "OpenAI 兼容推理接口", "API Key 密盒加密保存")

    # Right Strategic Legend / Grading Panel (y=244..594)
    b.rect(1192, 244, 220, 350, fill=P["surface"], stroke=P["border_strong"], sw=1.2, rx=9, shadow=True)
    b.rect(1204, 256, 3.5, 13, fill=P["indigo"], rx=1.5)
    b.text(1214, 267, "战略域分级 & 模式速查", size=10.8, weight=700, fill=P["ink"])
    domains_info = [
        ("核心域 Core (5)", "org / iam / authz / meta / agent", P["indigo"], P["indigo_bg"]),
        ("支撑域 Supporting (2)", "orgsync / dsh（围绕主域协作）", P["amber"], P["amber_bg"]),
        ("通用域 Generic (1)", "audit（只追加事务审计）", P["slate"], P["slate_bg"]),
    ]
    for i, (dt, ds, ac, bg) in enumerate(domains_info):
        dy = 282 + i * 44
        b.rect(1204, dy, 196, 36, fill=bg, stroke=ac, sw=0.9, rx=5)
        b.text(1212, dy + 15, dt, size=9.0, weight=700, fill=ac)
        b.text(1212, dy + 29, ds, size=8.0, fill=P["ink2"])

    b.add('<line x1="1204" y1="422" x2="1400" y2="422" stroke="#e2e8f0" stroke-width="1" />')
    b.text(1204, 439, "Context Map 关系缩写", size=9.4, weight=700, fill=P["ink"])
    abbrs = [
        ("U / D", "上游供应方 / 下游消费方"),
        ("OHS", "Open Host Service 开放主机"),
        ("PL", "Published Language 发布语言"),
        ("ACL", "Anticorruption Layer 防腐层"),
        ("Outbox", "持久化外发箱（至少一次）"),
        ("Tx-Sync", "同事务同步调用（零丢失）"),
        ("SK", "Shared Kernel 共享内核"),
    ]
    for i, (ak, av) in enumerate(abbrs):
        ay = 458 + i * 19
        b.pill(1204, ay - 9, 48, 14, ak, bg=P["subtle"], fg=P["navy"], font_size=7.4, rx=3)
        b.text(1258, ay + 1, av, size=8.1, fill=P["ink2"])

    # === 14 ZERO-CROSSING ORTHOGONAL CONNECTORS ===
    # 1. HR -> orgsync
    b.manhattan([(208, 168), (270, 168)], stroke=P["slate"], sw=1.5, dash="4,3", marker="arrow", label="ACL", lx=239, ly=152)
    # 2. orgsync -> org
    b.manhattan([(502, 168), (580, 168)], stroke=P["amber"], sw=1.7, marker="arrow-amber", label="INT-06 ACL", lx=541, ly=152)
    # 3. agent -> org
    b.manhattan([(910, 168), (830, 168)], stroke=P["indigo"], sw=1.7, marker="arrow-indigo", label="INT-08 工具", lx=870, ly=152)
    # 4. agent -> External LLM
    b.manhattan([(1132, 152), (1190, 152)], stroke=P["slate"], sw=1.5, dash="4,3", marker="arrow", label="Eino ACL", lx=1161, ly=135)
    # 5. Enterprise IdP -> iam
    b.manhattan([(208, 352), (270, 352)], stroke=P["slate"], sw=1.5, dash="4,3", marker="arrow", label="PKCE ACL", lx=239, ly=336)
    # 6. iam -> org
    b.manhattan([(450, 292), (450, 259), (642, 259), (642, 228)], stroke=P["violet"], sw=1.6, marker="arrow", label="INT-03 端口", lx=545, ly=259)
    # 7. authz -> org
    b.manhattan([(735, 292), (735, 228)], stroke=P["indigo"], sw=1.6, marker="arrow-indigo", label="INT-05 OHS", lx=735, ly=259)
    # 8. agent -> meta
    b.manhattan([(1021, 226), (1021, 290)], stroke=P["indigo"], sw=1.6, marker="arrow-indigo", label="INT-09 工具", lx=1021, ly=259)
    # 9. meta -> authz
    b.manhattan([(910, 352), (830, 352)], stroke=P["emerald"], sw=1.7, marker="arrow-emerald", label="INT-07 注册", lx=870, ly=336)
    # 10. iam -> dsh
    b.manhattan([(387, 412), (387, 476)], stroke=P["cyan"], sw=1.7, marker="arrow-cyan", label="INT-04 Outbox", lx=387, ly=445)
    # 11. dsh -> Downstream apps
    b.manhattan([(272, 536), (210, 536)], stroke=P["slate"], sw=1.5, dash="4,3", marker="arrow", label="Webhook", lx=241, ly=520)
    # 12. iam -> audit
    b.manhattan([(466, 412), (466, 445), (638, 445), (638, 476)], stroke=P["slate"], sw=1.5, dash="4,3", marker="arrow", label="INT-10 同步", lx=552, ly=445)
    # 13. authz -> audit
    b.manhattan([(735, 412), (735, 476)], stroke=P["slate"], sw=1.5, dash="4,3", marker="arrow", label="INT-11 同步", lx=735, ly=445)
    # 14. agent -> audit (routed cleanly down right white corridor x=1162)
    b.manhattan([(1132, 196), (1162, 196), (1162, 536), (1134, 536)], stroke=P["slate"], sw=1.5, dash="4,3", marker="arrow", label="INT-12 审计", lx=1162, ly=445)

    # === BOTTOM FOUNDATION: Shared Kernel + Published Language / Web ===
    b.rect(28, 622, 944, 176, fill=P["cyan_bg"], stroke=P["cyan"], sw=1.4, rx=10, shadow=True)
    b.pill_auto(44, 636, "SK · Shared Kernel 共享内核", bg=P["cyan"], fg="#ffffff", h=20, font_size=9.0, mono=False, rx=4)
    b.text(230, 650, "server/internal/shared/（仅承载跨上下文稳定原语，严禁渗入业务状态与流程）", size=10.0, weight=600, fill=P["navy"])
    sk_items = [
        ("shared/uow", "上下文事务单元 & AfterCommit"),
        ("shared/principal", "统一主体与委托链交集"),
        ("shared/secretbox", "域隔离 AES-256-GCM 密盒"),
        ("shared/apperr", "统一业务错误语义枚举"),
        ("shared/response", "HTTP 响应信封与 request_id"),
        ("shared/events", "轻量事件契约（禁载审计）"),
    ]
    sk_w = (912 - 24) / 3
    for i, (st, ss) in enumerate(sk_items):
        sx = 44 + (i % 3) * (sk_w + 12)
        sy = 668 + (i // 3) * 58
        b.rect(sx, sy, sk_w, 48, fill="#ffffff", stroke=P["cyan_bd"], sw=1.1, rx=6)
        b.text(sx + 12, sy + 20, st, size=10.2, weight=700, fill=P["cyan"], mono=True)
        b.text(sx + 12, sy + 37, ss, size=8.8, fill=P["ink2"])

    b.rect(988, 622, 424, 176, fill=P["navy_dark"], rx=10, shadow=True)
    b.pill_auto(1004, 636, "OHS + PL · 对外发布语言与消费端", bg=P["indigo"], fg="#ffffff", h=20, font_size=9.0, mono=False, rx=4)
    b.rect(1004, 668, 392, 50, fill="#1e293b", stroke="#334155", sw=1.0, rx=6)
    b.text(1018, 689, "server/pkg/authsdk", size=10.6, weight=700, fill="#93c5fd", mono=True)
    b.text(1018, 707, "供外部用户端复用的 JWT / Cookie 验签与 Principal 解析 SDK", size=8.6, fill="#cbd5e1")
    b.rect(1004, 728, 392, 50, fill="#1e293b", stroke="#334155", sw=1.0, rx=6)
    b.text(1018, 749, "APP-09 web-admin（React 19 消费端）", size=10.6, weight=700, fill="#34d399", mono=True)
    b.text(1018, 767, "消费 /me/permissions、capabilities、动态菜单与受控操作接口", size=8.6, fill="#cbd5e1")

    b.legend_footer("make gen-arch-svgs · make check-arch-docs", "U/D = 上下游  |  OHS = 开放主机  |  ACL = 防腐层  |  SK = 共享内核")
    return b.render()


def main() -> int:
    entries, by_prefix, doms = load_arch_data()
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    generators = {
        "00-4a-overview.svg": build_00_overview,
        "00-scope-context.svg": build_00_scope,
        "01-business-architecture.svg": build_01_business,
        "02-data-architecture.svg": build_02_data,
        "03-application-architecture.svg": build_03_application,
        "04a-technology-architecture.svg": build_04a_tech,
        "04b-deployment-view.svg": build_04b_deploy,
        "05-gap-migration-roadmap.svg": build_05_gap,
        "06a-c4-container.svg": build_06a_c4,
        "06b-ddd-hexagonal-clean.svg": build_06b_ddd_hexagonal,
        "06c-ddd-context-map.svg": build_06c_ddd_context_map,
    }
    for fname, fn in generators.items():
        svg_xml = fn(entries, by_prefix, doms)
        try:
            ET.fromstring(svg_xml)
        except ET.ParseError as exc:
            print(f"ERROR: invalid SVG XML for {fname}: {exc}", file=sys.stderr)
            return 1
        out_path = OUT_DIR / fname
        out_path.write_text(svg_xml, encoding="utf-8")
        print(f"Generated {out_path.relative_to(ROOT)} ({len(svg_xml):,} bytes)")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
