#!/usr/bin/env python3
"""Anti-scale test: may this topic get a new URL?

  anti_scale.py --experience FILE --area TEXT [--draft FILE --site DIR] [--min-unique 0.40]

Passes (exit 0) only when experience.md holds a verified record whose area, or one
comma-separated part of it, is exactly TEXT (any case),
and, if a draft is given, at least min-unique of its 5-word shingles are absent from
every page text in --site. Exit 1 = fail (route to an existing page), 2 = bad input.
Standard library only.
"""
import argparse
import re
import sys
from pathlib import Path


def records(text):
    out = []
    for block in re.split(r"^## ", text, flags=re.M)[1:]:
        head, _, rest = block.partition("\n")
        fields = dict(re.findall(r"^(status|date|area|source|summary):\s*(.*)$", rest, re.M))
        out.append((head.strip(), fields))
    return out


def shingles(text, n=5):
    words = re.findall(r"[a-z0-9']+", re.sub(r"<[^>]+>", " ", text).lower())
    return {" ".join(words[i:i + n]) for i in range(max(0, len(words) - n + 1))}


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--experience", required=True)
    ap.add_argument("--area", required=True)
    ap.add_argument("--draft")
    ap.add_argument("--site")
    ap.add_argument("--min-unique", type=float, default=0.40)
    a = ap.parse_args()
    if not 0 < a.min_unique <= 1:
        print("NOT ALLOWED: --min-unique must be above 0 and no more than 1")
        return 2
    exp = Path(a.experience)
    if not exp.is_file() or not a.area.strip():
        print("NOT ALLOWED: experience file or area missing")
        return 2
    area = a.area.strip().lower()
    jobs = [r for r, f in records(exp.read_text(encoding="utf-8"))
            if f.get("status", "").strip() == "verified" and area in re.split(r"\s*[,/;]\s*", f.get("area", "").strip().lower())]
    print(f"verified jobs for area '{a.area}': {len(jobs)} {jobs}")
    if not jobs:
        print("FAIL: no verified job from that area; route the topic to an existing page")
        return 1
    if a.draft:
        if not a.site or not Path(a.site).is_dir():
            print("NOT ALLOWED: --site directory required with --draft")
            return 2
        mine = shingles(Path(a.draft).read_text(encoding="utf-8", errors="replace"))
        if not mine:
            print("NOT ALLOWED: draft has fewer than 5 words")
            return 2
        others = set()
        for p in Path(a.site).rglob("*"):
            if p.is_file() and p.suffix.lower() in {".html", ".htm", ".md", ".txt"}:
                others |= shingles(p.read_text(encoding="utf-8", errors="replace"))
        unique = len(mine - others) / len(mine)
        print(f"unique body text: {unique:.0%} (needs {a.min_unique:.0%})")
        if unique < a.min_unique:
            print("FAIL: too similar to existing pages; route to an existing page")
            return 1
    print("PASS")
    return 0


if __name__ == "__main__":
    sys.exit(main())
