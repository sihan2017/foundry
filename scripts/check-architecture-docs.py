#!/usr/bin/env python3
"""Deterministic validator for docs/architecture/ 4A tables and Section-6 checklist."""

from __future__ import annotations

import pathlib
import re
import sys
import xml.etree.ElementTree as ET

ROOT = pathlib.Path(__file__).resolve().parent.parent
ARCH_DIR = ROOT / "docs" / "architecture"

ID_PATTERN = re.compile(
    r"\b((?:GOAL|PRIN|CON|FACT|NFR|CAP|VS|ROLE|BO|RULE|KPI|ENT|APP|INT|TECH|NODE|ADR|ASM|GAP)-\d+)\b"
)
DOM_PATTERN = re.compile(r"\b(DOM-[A-Z]+)\b")

BANNED_IN_BUSINESS = [
    "PostgreSQL",
    "Redis",
    "GORM",
    "Gin",
    "pgx",
    "Docker",
    "APISIX",
    "Nginx",
    "React",
    "微服务",
    "JSONB",
    "Cookie",
    "JWT",
    "OIDC",
    "OAuth2",
    "River",
    "Eino",
    "sys_",
    "iam_",
    "authz_",
    "meta_",
]

BANNED_IN_DATA = [
    "sys_",
    "iam_",
    "authz_",
    "meta_records",
    "VARCHAR",
    "JSONB",
    "TIMESTAMPTZ",
]


def parse_tables(path: pathlib.Path) -> list[tuple[list[str], list[list[str]]]]:
    tables: list[tuple[list[str], list[list[str]]]] = []
    lines = path.read_text(encoding="utf-8").splitlines()
    i = 0
    while i < len(lines):
        if lines[i].strip().startswith("|") and i + 1 < len(lines) and re.match(r"^\s*\|[\s\-:|]+\|\s*$", lines[i + 1]):
            header = [c.strip() for c in lines[i].strip().strip("|").split("|")]
            rows: list[list[str]] = []
            i += 2
            while i < len(lines) and lines[i].strip().startswith("|"):
                row = [c.strip() for c in lines[i].strip().strip("|").split("|")]
                rows.append(row)
                i += 1
            tables.append((header, rows))
        else:
            i += 1
    return tables


def ids_in(text: str) -> list[str]:
    return ID_PATTERN.findall(text)


def prefix_of(item_id: str) -> str:
    return item_id.split("-", 1)[0]


def main() -> int:
    errors: list[str] = []
    if not ARCH_DIR.is_dir():
        print(f"ERROR: missing {ARCH_DIR}", file=sys.stderr)
        return 1

    declared: dict[str, tuple[str, list[str], list[str]]] = {}  # id -> (file, header, row)
    dom_ids: set[str] = set()
    ent_owners: dict[str, list[str]] = {}
    tech_ids: set[str] = set()

    for md in sorted(ARCH_DIR.glob("*.md")):
        if md.name == "README.md":
            continue
        text = md.read_text(encoding="utf-8")

        # Layer purity checks
        if md.name == "01-business-architecture.md":
            for term in BANNED_IN_BUSINESS:
                if term in text:
                    errors.append(f"[purity] {md.name} contains banned technical term: {term}")
        if md.name == "02-data-architecture.md":
            for term in BANNED_IN_DATA:
                if term in text:
                    errors.append(f"[purity] {md.name} contains banned physical schema term: {term}")

        for header, rows in parse_tables(md):
            for row in rows:
                if not row:
                    continue
                first = row[0]
                dm = DOM_PATTERN.fullmatch(first.strip("` "))
                if dm and md.name == "02-data-architecture.md":
                    dom_ids.add(dm.group(1))
                    continue

                m = ID_PATTERN.fullmatch(first.strip("` "))
                if not m:
                    continue
                item_id = m.group(1)
                if item_id in declared:
                    errors.append(f"[duplicate] {item_id} declared in both {declared[item_id][0]} and {md.name}")
                    continue
                declared[item_id] = (md.name, header, row)
                if prefix_of(item_id) == "TECH":
                    tech_ids.add(item_id)

    # Check PRIN count <= 7
    prins = [k for k in declared if prefix_of(k) == "PRIN"]
    if len(prins) > 7:
        errors.append(f"[principles] expected <= 7 PRIN items, found {len(prins)}")

    # Check references & metamodel rules
    for item_id, (fname, header, row) in declared.items():
        pfx = prefix_of(item_id)
        rest_text = " | ".join(row[1:])
        refs = set(ids_in(rest_text))
        ref_prefixes = {prefix_of(r) for r in refs}

        for r in sorted(refs):
            if r not in declared:
                errors.append(f"[broken-ref] {fname} {item_id} references unknown ID {r}")

        if pfx == "CAP" and "GOAL" not in ref_prefixes:
            errors.append(f"[metamodel] {item_id} must reference at least one GOAL")
        elif pfx in {"VS", "ROLE", "BO"} and "CAP" not in ref_prefixes:
            errors.append(f"[metamodel] {item_id} must reference at least one CAP")
        elif pfx in {"RULE", "KPI"} and not (ref_prefixes & {"BO", "VS"}):
            errors.append(f"[metamodel] {item_id} must reference BO or VS")
        elif pfx == "ENT" and "BO" not in ref_prefixes:
            errors.append(f"[metamodel] {item_id} must reference at least one BO")
        elif pfx == "APP":
            if "CAP" not in ref_prefixes:
                errors.append(f"[metamodel] {item_id} must reference at least one CAP")
            if "主责实体" in header:
                idx = header.index("主责实体")
                if idx < len(row):
                    for ent in ids_in(row[idx]):
                        if prefix_of(ent) == "ENT":
                            ent_owners.setdefault(ent, []).append(item_id)
        elif pfx == "INT":
            apps = [r for r in refs if prefix_of(r) == "APP"]
            ents = [r for r in refs if prefix_of(r) == "ENT"]
            if len(apps) < 2:
                errors.append(f"[metamodel] {item_id} must reference two APP endpoints (found {apps})")
            if len(ents) < 1:
                errors.append(f"[metamodel] {item_id} must reference at least one transferred ENT")
        elif pfx == "TECH" and not (ref_prefixes & {"APP", "NFR"}):
            errors.append(f"[metamodel] {item_id} must reference APP or NFR")
        elif pfx == "NODE":
            if not (ref_prefixes & {"APP", "TECH"}):
                errors.append(f"[metamodel] {item_id} must reference hosted APP or TECH")
            for r in refs:
                if prefix_of(r) == "TECH" and r not in tech_ids:
                    errors.append(f"[deploy] {item_id} references unregistered TECH {r}")
            for d in DOM_PATTERN.findall(rest_text):
                if d not in dom_ids:
                    errors.append(f"[deploy] {item_id} references unknown data domain {d}")
        elif pfx in {"ADR", "ASM", "GAP"} and not refs:
            errors.append(f"[metamodel] {item_id} must reference at least one affected ID")

    # Every ENT must have exact single APP owner
    ents = sorted(k for k in declared if prefix_of(k) == "ENT")
    for ent in ents:
        owners = ent_owners.get(ent, [])
        if len(owners) != 1:
            errors.append(f"[ownership] {ent} must have exactly 1 primary APP owner, found {owners}")

    # Canonical diagram specification must exist
    if not (ROOT / "docs" / "DIAGRAM_SPEC.md").is_file():
        errors.append("[spec-missing] docs/DIAGRAM_SPEC.md is missing")

    # SVG embed, XML validity, DIAGRAM_SPEC invariants, and layer purity checks
    svg_count = 0
    svg_link_re = re.compile(r"!\[[^\]]*\]\((diagrams/[^)]+\.svg)\)")
    for md in sorted(ARCH_DIR.glob("*.md")):
        md_text = md.read_text(encoding="utf-8")
        links = svg_link_re.findall(md_text)
        if not links:
            errors.append(f"[svg-missing] {md.name} does not embed any diagrams/*.svg architecture diagram")
            continue
        for rel in links:
            svg_path = ARCH_DIR / rel
            if not svg_path.is_file():
                errors.append(f"[svg-missing] {md.name} references missing file {rel}")
                continue
            svg_text = svg_path.read_text(encoding="utf-8")
            try:
                root_el = ET.fromstring(svg_text)
            except ET.ParseError as exc:
                errors.append(f"[svg-xml] {rel} is invalid XML: {exc}")
                continue
            view_box = root_el.attrib.get("viewBox", "")
            if not view_box.startswith("0 0 1440 "):
                errors.append(f"[svg-spec] {rel} viewBox must start with '0 0 1440 ' (got {view_box!r})")
            if 'id="hdr-grad"' not in svg_text:
                errors.append(f"[svg-spec] {rel} missing standard header gradient id='hdr-grad'")
            if "编号: ARCH-" not in svg_text:
                errors.append(f"[svg-spec] {rel} missing metadata badge '编号: ARCH-'")
            if "图例：" not in svg_text:
                errors.append(f"[svg-spec] {rel} missing legend footer '图例：'")
            if svg_path.name == "01-business-architecture.svg":
                for term in BANNED_IN_BUSINESS:
                    if term in svg_text:
                        errors.append(f"[svg-purity] {rel} contains banned technical term: {term}")
            if svg_path.name == "02-data-architecture.svg":
                for term in BANNED_IN_DATA:
                    if term in svg_text:
                        errors.append(f"[svg-purity] {rel} contains banned physical schema term: {term}")
            svg_count += 1

    if errors:
        print(f"4A architecture check FAILED ({len(errors)} issue(s)):", file=sys.stderr)
        for err in errors:
            print(f"  - {err}", file=sys.stderr)
        return 1

    print(
        f"4A architecture check OK: {len(declared)} IDs, {len(prins)} PRINs, "
        f"{len(ents)} ENTs (unique APP owner), {len(dom_ids)} DOMs, {len(tech_ids)} TECHs, "
        f"{svg_count} SVGs, 0 errors."
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
