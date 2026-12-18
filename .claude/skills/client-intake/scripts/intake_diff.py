#!/usr/bin/env python3
"""Safe writes into a client folder. Standard library only.

  intake_diff.py write <slug> <file> <proposed-file>   write unless a human edited <file>
  intake_diff.py check <slug>                          list human-edited files
  intake_diff.py gap   <slug> "<text>"                 append an item to _gaps.md
Exit 0 ok, 1 refused, 2 bad usage.
"""
import datetime
import difflib
import hashlib
import json
import os
import subprocess
import sys
from pathlib import Path


def root():
    return Path(os.environ.get("CLIENT_ROOT", "~/clients")).expanduser()


def in_repo(path):
    here = path
    while not here.exists() and here != here.parent:
        here = here.parent
    r = subprocess.run(["git", "-C", str(here), "rev-parse", "--git-dir"], capture_output=True, text=True)
    return r.returncode == 0


def folder(slug):
    if not slug or "/" in slug or slug.startswith("."):
        sys.exit("bad slug")
    d = root() / slug
    if in_repo(d):
        sys.exit(f"STOP: {d} is inside a source-control repository; client data must stay outside every repo")
    d.mkdir(parents=True, exist_ok=True)
    os.chmod(d, 0o700)
    return d


def sha(p):
    return hashlib.sha256(p.read_bytes()).hexdigest()


def state(d):
    p = d / ".intake-state.json"
    return json.loads(p.read_text()) if p.is_file() else {}


def human_edited(d, rel, st):
    p = d / rel
    if not p.is_file():
        return False
    if rel in st:
        return sha(p) != st[rel]
    # Content this skill never wrote counts as human, except the empty starter file in layout.md.
    lines = [x.strip() for x in p.read_text(encoding="utf-8").splitlines()]
    return any(x and not x.startswith("#") and x != "No records yet." for x in lines)


def log(d, text):
    lg = d / "_intake-log"
    lg.mkdir(exist_ok=True)
    f = lg / (datetime.date.today().strftime("%Y-%m-%d") + ".md")
    with f.open("a", encoding="utf-8") as h:
        h.write(text.rstrip() + "\n\n")
    return f


def main(a):
    if len(a) < 2:
        return 2
    cmd, slug = a[0], a[1]
    d = folder(slug)
    st = state(d)
    if cmd == "check":
        files = [str(p.relative_to(d)) for p in d.rglob("*.md") if "_intake-log" not in p.parts]
        edited = [f for f in sorted(files) if human_edited(d, f, st)]
        print("\n".join(edited) or "none")
        return 0
    if cmd == "gap" and len(a) == 3:
        g = d / "_gaps.md"
        if not g.exists():
            g.write_text(f"# {slug}: gaps\n\n", encoding="utf-8")
        with g.open("a", encoding="utf-8") as h:
            h.write(f"- {a[2]} (noted {datetime.date.today():%d/%m/%Y})\n")
        return 0
    if cmd == "write" and len(a) == 4:
        rel, prop = a[2], Path(a[3])
        if ".." in Path(rel).parts or Path(rel).is_absolute():
            sys.exit("path must stay inside the client folder")
        new = prop.read_text(encoding="utf-8")
        dest = d / rel
        old = dest.read_text(encoding="utf-8") if dest.is_file() else ""
        diff = "".join(difflib.unified_diff(old.splitlines(True), new.splitlines(True), f"a/{rel}", f"b/{rel}"))
        if human_edited(d, rel, st):
            (d / (rel + ".proposed")).write_text(new, encoding="utf-8")
            log(d, f"### {rel}: HUMAN EDIT DETECTED, left unchanged; proposal saved as {rel}.proposed\n```diff\n{diff}```")
            print(f"human edit in {rel}: proposal saved as {rel}.proposed")
            return 1
        dest.parent.mkdir(parents=True, exist_ok=True)
        dest.write_text(new, encoding="utf-8")
        st[rel] = sha(dest)
        (d / ".intake-state.json").write_text(json.dumps(st, indent=1), encoding="utf-8")
        log(d, f"### {rel}: written\n```diff\n{diff}```")
        print(f"wrote {rel}")
        return 0
    return 2


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
