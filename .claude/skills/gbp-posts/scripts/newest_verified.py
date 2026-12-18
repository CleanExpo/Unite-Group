#!/usr/bin/env python3
"""Print verified experience records, newest first. Standard library only.

  newest_verified.py <experience.md> [--limit N]

Prints "<job-id> | <date> | <area>" for records with status: verified and a parseable
DD/MM/YYYY date. Records with another status or no valid date are skipped, so an empty
output means nothing is usable (exit 1), never a pass.
"""
import argparse
import datetime
import re
import sys
from pathlib import Path


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("experience")
    ap.add_argument("--limit", type=int, default=3)
    a = ap.parse_args()
    if a.limit < 1:
        print("--limit must be at least 1", file=sys.stderr)
        return 2
    p = Path(a.experience)
    if not p.is_file():
        print("experience file not found", file=sys.stderr)
        return 2
    rows = []
    for block in re.split(r"^## ", p.read_text(encoding="utf-8"), flags=re.M)[1:]:
        head, _, rest = block.partition("\n")
        f = dict(re.findall(r"^(status|date|area):\s*(.*)$", rest, re.M))
        if f.get("status", "").strip() != "verified":
            continue
        try:
            d = datetime.datetime.strptime(f.get("date", "").strip(), "%d/%m/%Y").date()
        except ValueError:
            continue
        rows.append((d, head.strip(), f.get("area", "").strip()))
    rows.sort(reverse=True)
    for d, job, area in rows[: a.limit]:
        print(f"{job} | {d:%d/%m/%Y} | {area}")
    return 0 if rows else 1


if __name__ == "__main__":
    sys.exit(main())
