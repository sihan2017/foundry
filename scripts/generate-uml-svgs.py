#!/usr/bin/env python3
"""Deterministic UML 2.5 / ER SVG generator and drift validator.

Usage:
  python3 scripts/generate-uml-svgs.py                 # generate all *.uml.json in default roots
  python3 scripts/generate-uml-svgs.py <path> [...]    # generate specific .uml.json file(s) or dir(s)
  python3 scripts/generate-uml-svgs.py --check [...]   # verify schema, SVG XML, DIAGRAM_SPEC invariants, and zero drift
"""

from __future__ import annotations

import argparse
import json
import pathlib
import sys
import xml.etree.ElementTree as ET

ROOT = pathlib.Path(__file__).resolve().parent.parent
sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))

import svgkit_uml  # noqa: E402

DEFAULT_SCAN_DIRS = [
    ROOT / "docs",
    ROOT / ".agents" / "skills" / "svg-diagrams" / "examples",
]


def discover_specs(targets: list[str]) -> list[pathlib.Path]:
    paths: list[pathlib.Path] = []
    scan = [pathlib.Path(t) if pathlib.Path(t).is_absolute() else (ROOT / t) for t in targets] if targets else DEFAULT_SCAN_DIRS
    for item in scan:
        if not item.exists():
            continue
        if item.is_file():
            if item.name.endswith(".uml.json"):
                paths.append(item)
        else:
            paths.extend(sorted(item.rglob("*.uml.json")))
    # deduplicate preserving order
    seen: set[pathlib.Path] = set()
    unique: list[pathlib.Path] = []
    for p in paths:
        rp = p.resolve()
        if rp not in seen:
            seen.add(rp)
            unique.append(p)
    return unique


def svg_path_for(spec_path: pathlib.Path) -> pathlib.Path:
    return spec_path.with_name(spec_path.name[: -len(".uml.json")] + ".svg")


def check_svg_invariants(svg_text: str, rel: str) -> list[str]:
    errs: list[str] = []
    try:
        root_el = ET.fromstring(svg_text)
    except ET.ParseError as exc:
        return [f"[xml] {rel}: invalid XML ({exc})"]
    vb = root_el.attrib.get("viewBox", "")
    if not vb.startswith("0 0 1440 "):
        errs.append(f"[spec] {rel}: viewBox must start with '0 0 1440 ' (got {vb!r})")
    if 'id="hdr-grad"' not in svg_text:
        errs.append(f"[spec] {rel}: missing header gradient id='hdr-grad'")
    if "编号: UML-" not in svg_text:
        errs.append(f"[spec] {rel}: missing metadata badge '编号: UML-'")
    if "图例：" not in svg_text:
        errs.append(f"[spec] {rel}: missing footer legend '图例：'")
    return errs


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Generate or check UML 2.5 SVGs from *.uml.json specs.")
    parser.add_argument("targets", nargs="*", help="Optional .uml.json file(s) or directory(ies).")
    parser.add_argument("--check", action="store_true", help="Check specs and verify rendered SVGs match on disk.")
    args = parser.parse_args(argv)

    specs = discover_specs(args.targets)
    if not specs:
        print("UML SVG check OK: 0 *.uml.json specs found.")
        return 0

    errors: list[str] = []
    types_seen: set[str] = set()
    codes_seen: dict[str, str] = {}

    for spec_path in specs:
        rel = str(spec_path.relative_to(ROOT)) if spec_path.is_relative_to(ROOT) else str(spec_path)
        try:
            spec = json.loads(spec_path.read_text(encoding="utf-8"))
        except json.JSONDecodeError as exc:
            errors.append(f"[json] {rel}: {exc}")
            continue

        val_errs = svgkit_uml.validate(spec)
        if val_errs:
            for ve in val_errs:
                errors.append(f"[schema] {rel}: {ve}")
            continue

        code = spec["code"]
        if code in codes_seen:
            errors.append(f"[duplicate-code] {code} declared in both {codes_seen[code]} and {rel}")
        else:
            codes_seen[code] = rel

        svg_text = svgkit_uml.render(spec)
        out_path = svg_path_for(spec_path)
        out_rel = str(out_path.relative_to(ROOT)) if out_path.is_relative_to(ROOT) else str(out_path)

        inv_errs = check_svg_invariants(svg_text, out_rel)
        if inv_errs:
            errors.extend(inv_errs)
            continue

        types_seen.add(spec["type"])
        if args.check:
            if not out_path.is_file():
                errors.append(f"[missing-svg] {out_rel} not generated (run `make gen-uml-svgs`)")
            else:
                on_disk = out_path.read_text(encoding="utf-8")
                if on_disk != svg_text:
                    errors.append(f"[drift] {out_rel} is out of date with {rel} (run `make gen-uml-svgs`)")
        else:
            out_path.write_text(svg_text, encoding="utf-8")
            print(f"Generated {out_rel} ({len(svg_text):,} bytes) [{spec['type']}]")

    if errors:
        print(f"UML SVG {'check' if args.check else 'generation'} FAILED ({len(errors)} issue(s)):", file=sys.stderr)
        for err in errors:
            print(f"  - {err}", file=sys.stderr)
        return 1

    print(
        f"UML SVG {'check' if args.check else 'generation'} OK: "
        f"{len(specs)} spec(s), {len(types_seen)} diagram type(s) ({', '.join(sorted(types_seen))}), 0 errors."
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
