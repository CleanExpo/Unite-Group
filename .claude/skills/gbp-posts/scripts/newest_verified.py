#!/usr/bin/env python3
"""Print complete verified experience records, newest first. Standard library only.

  newest_verified.py <experience.md> [--limit N]

Prints "<job-id> | <date> | <area>". seo-gate owns what counts as a verified job, and this
script asks it, so both always agree. Exit 1 = the file is fine but holds no usable job, so
an empty output is never a pass. Exit 2 = bad input, including a file that cannot be read.
"""
import argparse
import datetime
import sys
from pathlib import Path

sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "seo-gate" / "scripts"))
from gate import job_problem, parse_experience, read_text  # noqa: E402


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("experience")
    ap.add_argument("--limit", type=int, default=3)
    a = ap.parse_args()
    if a.limit < 1:
        print("--limit must be at least 1", file=sys.stderr)
        return 2
    try:
        records = parse_experience(read_text(a.experience))
    except (OSError, ValueError) as e:
        print(f"experience file cannot be read: {e}", file=sys.stderr)
        return 2
    rows = [(datetime.datetime.strptime(r["date"], "%d/%m/%Y").date(), job, r["area"])
            for job, r in records.items() if job_problem(r) is None]
    rows.sort(reverse=True)
    for d, job, area in rows[: a.limit]:
        print(f"{job} | {d:%d/%m/%Y} | {area}")
    return 0 if rows else 1


if __name__ == "__main__":
    sys.exit(main())
