#!/usr/bin/env python3
"""Safe writes into a client folder. Standard library only.

  intake_diff.py start <slug>                          create the folder and its starter files
  intake_diff.py write <slug> <file> <proposed-file>   write unless a person owns or edited <file>
  intake_diff.py check <slug>                          list the files a person owns or edited
  intake_diff.py gap   <slug> "<text>"                 append an item to _gaps.md
<file> is one of the four client files. Only start creates a client folder.
Exit 0 ok, 1 refused, 2 bad usage.

How nothing a person owns is lost: the script keeps a hash of every file it wrote. A file
with no matching hash belongs to a person, whatever it says, and is never replaced. No file
is ever changed in place: each save makes a new file and swaps it in, so a file linked from
somewhere else stays as it was there. Nothing under CLIENT_ROOT may be a link.
"""
import datetime
import difflib
import hashlib
import json
import os
import re
import subprocess
import sys
import tempfile
from pathlib import Path

FILES = {"site.md": "facts", "voice.md": "voice", "experience.md": "jobs", "keyword-map.md": "keyword map"}
GAPS, STATE, LOG, ASSETS = "_gaps.md", ".intake-state.json", "_intake-log", "assets"
REPO_MARKS = (".git", ".hg", ".svn", ".bzr")


class Refused(Exception):
    """The folder or a file in it is not safe to write to; the message says why."""


class BadUsage(Exception):
    """The command itself is wrong."""


def refuse_repo(path):
    """path is an existing real folder."""
    inside = any((p / m).exists() for p in (path, *path.parents) for m in REPO_MARKS)
    if not inside:
        try:
            r = subprocess.run(["git", "-C", str(path), "rev-parse", "--git-dir"], capture_output=True, text=True)
        except OSError as e:
            raise Refused(f"git is not available, so {path} cannot be shown to be outside a repository ({e})")
        inside = r.returncode == 0
    if inside:
        raise Refused(f"{path} is inside a source-control repository; client data must stay outside every repo")


def real_folder(p):
    """True for a real folder, False when nothing is there. A link or a file in its place is refused."""
    if p.is_symlink() or (p.exists() and not p.is_dir()):
        raise Refused(f"{p} is a link or not a folder; client folders must be real folders")
    return p.exists()


def folder(slug, create):
    if not re.fullmatch(r"[a-z0-9][a-z0-9-]*", slug):
        raise BadUsage("a slug uses lowercase letters, digits and hyphens")
    root = Path(os.environ.get("CLIENT_ROOT") or "~/clients").expanduser().resolve()
    d = root / slug
    if not real_folder(d):
        if not create:
            raise BadUsage(f"no client folder for {slug}; check the spelling, or run start first")
        refuse_repo(next(p for p in (root, *root.parents) if p.exists()))
        root.mkdir(mode=0o700, parents=True, exist_ok=True)
        d.mkdir()
        os.chmod(d, 0o700)
    refuse_repo(d)
    for name in (LOG, ASSETS):
        if real_folder(d / name):
            refuse_repo(d / name)
    return d


def read(p):
    """Bytes of a real file, or None when there is none. A link or a folder in its place is refused."""
    if p.is_symlink() or (p.exists() and not p.is_file()):
        raise Refused(f"{p} is a link or not a file; client files must be real files in the client folder")
    return p.read_bytes() if p.exists() else None


def save(p, data):
    """The only writer. Builds a new file beside the target and swaps it in; never writes in place."""
    read(p)
    fd, tmp = tempfile.mkstemp(dir=str(p.parent), prefix=".intake-")
    try:
        with os.fdopen(fd, "wb") as h:
            h.write(data)
        os.replace(tmp, p)
    except BaseException:
        if os.path.exists(tmp):
            os.unlink(tmp)
        raise


def append(p, text):
    save(p, (read(p) or b"") + text.encode("utf-8"))


def sha(data):
    return hashlib.sha256(data).hexdigest()


def state(d):
    try:
        st = json.loads(read(d / STATE) or b"{}")
    except ValueError as e:
        raise Refused(f"{d / STATE} cannot be read ({e}); without it every file counts as a person's")
    if not isinstance(st, dict):
        raise Refused(f"{d / STATE} does not hold file hashes; without it every file counts as a person's")
    return st


def owned_by_person(data, recorded):
    """Ownership comes from the recorded hash alone, never from what the file says.
    A recorded file that is gone was removed by a person, and only start brings it back."""
    return recorded is not None if data is None else sha(data) != recorded


def write_ours(d, st, rel, data):
    save(d / rel, data)
    st[rel] = sha(data)
    save(d / STATE, json.dumps(st, indent=1).encode("utf-8"))


def propose(d, rel, data):
    """Save a proposal under an unused name, so an edited proposal is never replaced."""
    n = 1
    while True:
        p = d / (f"{rel}.proposed" + ("" if n == 1 else f"-{n}"))
        if not os.path.lexists(p):
            save(p, data)
            return p.name
        if not p.is_symlink() and p.is_file() and p.read_bytes() == data:
            return p.name
        n += 1


def log(d, text):
    (d / LOG).mkdir(exist_ok=True)
    append(d / LOG / f"{datetime.date.today():%Y-%m-%d}.md", text.rstrip() + "\n\n")


def gap(d, slug, text):
    p = d / GAPS
    head = f"# {slug}: gaps\n\n" if read(p) is None else ""
    append(p, f"{head}- {text} (noted {datetime.date.today():%d/%m/%Y})\n")


def run(a):
    if len(a) < 2 or (a[0], len(a)) not in {("start", 2), ("check", 2), ("gap", 3), ("write", 4)}:
        raise BadUsage(__doc__)
    cmd, slug = a[0], a[1]
    if cmd == "gap" and not a[2].strip():
        raise BadUsage("say what is missing and which work it blocks")
    if cmd == "write":
        if a[2] not in FILES:
            raise BadUsage(f"<file> must be one of: {', '.join(FILES)}")
        try:
            new = Path(a[3]).read_bytes()
            new.decode("utf-8")
        except (OSError, UnicodeError) as e:
            raise BadUsage(f"the proposed file cannot be read: {e}")
    d = folder(slug, create=cmd == "start")
    for p in (*FILES, GAPS, STATE, f"{LOG}/{datetime.date.today():%Y-%m-%d}.md"):
        read(d / p)                                    # refuse before the first change, not halfway through
    st = state(d)
    if cmd == "start":
        (d / ASSETS).mkdir(exist_ok=True)
        for rel, name in FILES.items():
            if read(d / rel) is None:
                write_ours(d, st, rel, f"# {slug}: {name}\n\nNo records yet.\n".encode("utf-8"))
                gap(d, slug, f"{rel} has no records yet")
                print(f"created {rel}")
        return 0
    if cmd == "check":
        print("\n".join(f for f in FILES if owned_by_person(read(d / f), st.get(f))) or "none")
        return 0
    if cmd == "gap":
        gap(d, slug, " ".join(a[2].split()))
        return 0
    rel = a[2]
    old = read(d / rel)
    before, after = ((x or b"").decode("utf-8", errors="replace").splitlines(True) for x in (old, new))
    diff = "".join(difflib.unified_diff(before, after, f"a/{rel}", f"b/{rel}"))
    if owned_by_person(old, st.get(rel)):
        name = propose(d, rel, new)
        log(d, f"### {rel}: HUMAN EDIT DETECTED, left unchanged; proposal saved as {name}\n```diff\n{diff}```")
        print(f"human edit in {rel}: proposal saved as {name}")
        return 1
    write_ours(d, st, rel, new)
    log(d, f"### {rel}: written\n```diff\n{diff}```")
    print(f"wrote {rel}")
    return 0


def main(a):
    try:
        return run(a)
    except BadUsage as e:
        print(e, file=sys.stderr)
        return 2
    except (Refused, OSError) as e:
        print(f"STOP: {e}", file=sys.stderr)
        return 1


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
