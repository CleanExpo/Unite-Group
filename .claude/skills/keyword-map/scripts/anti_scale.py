#!/usr/bin/env python3
"""Anti-scale test: may this topic get a new URL?

  anti_scale.py --experience FILE --area TEXT [--draft FILE --site DIR] [--min-unique 0.40]

Passes (exit 0) only when experience.md holds a complete verified record whose area, or one
comma-separated part of it, is exactly TEXT (any case), and, if a draft is given, at least
min-unique of its 5-word shingles are absent from every other page in --site. seo-gate owns
what counts as a verified job and as body text, and this script asks it. Exit 1 = fail (route
to an existing page), 2 = bad input. Standard library only.
"""
import argparse
import os
import re
import sys
from pathlib import Path

sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "seo-gate" / "scripts"))
from gate import job_problem, parse_experience, parse_html, read_text, shingles, words_of  # noqa: E402


def body_shingles(path):
    return shingles(words_of(parse_html(path).body_text))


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
    area = a.area.strip().lower()
    if not area:
        print("NOT ALLOWED: area missing")
        return 2
    try:
        return judge(a, area)
    except (OSError, ValueError) as e:
        print(f"NOT ALLOWED: cannot read an input: {e}")
        return 2


def judge(a, area):
    jobs = [job for job, r in parse_experience(read_text(a.experience)).items()
            if job_problem(r) is None and area in re.split(r"\s*[,/;]\s*", r["area"].strip().lower())]
    print(f"verified jobs for area '{a.area}': {len(jobs)} {jobs}")
    if not jobs:
        print("FAIL: no verified job from that area; route the topic to an existing page")
        return 1
    if a.draft is not None:
        if not a.site or not Path(a.site).is_dir():
            print("NOT ALLOWED: --site directory required with --draft")
            return 2
        mine = body_shingles(a.draft)
        if not mine:
            print("NOT ALLOWED: draft has fewer than 5 words of body text")
            return 2
        others, compared = set(), 0
        for p in sorted(Path(a.site).rglob("*")):
            if p.is_file() and p.suffix.lower() in {".html", ".htm", ".md", ".txt"} and not os.path.samefile(p, a.draft):
                theirs = body_shingles(p)
                others |= theirs
                compared += 1 if theirs else 0
        if not compared:
            print("NOT ALLOWED: no other page in --site to compare with")
            return 2
        unique = len(mine - others) / len(mine)
        print(f"unique body text: {unique:.0%} (needs {a.min_unique:.0%})")
        if unique < a.min_unique:
            print("FAIL: too similar to existing pages; route to an existing page")
            return 1
    print("PASS")
    return 0


if __name__ == "__main__":
    sys.exit(main())
