"""Red-proof: break each check in a COPY of gate.py and confirm test_gate.py goes red.

    python3 mutation_check.py        exit 0 only when every mutation is caught
"""
import os
import re
import subprocess
import sys
import tempfile
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

HERE = Path(__file__).resolve().parent
SRC = (HERE / "gate.py").read_text(encoding="utf-8")

MUTATIONS = [
    (1, "overlap limit raised to 100%", "MAX_OVERLAP_PCT = 60", "MAX_OVERLAP_PCT = 100"),
    (2, "status not required to be verified",
     'if rec.get("status", "").lower() != "verified":', "if False:"),
    (2, "a verified record needs no source, area or date", "    if missing:\n", "    if False:\n"),
    (2, "a name inside a longer word counts as visible", 'r"(?<!\\w)" + re.escape(squash(name)) + r"(?!\\w)"', "re.escape(squash(name))"),
    (4, "any JSON-LD context accepted", "if not (isinstance(context, str) and SCHEMA_ORG_RE.match(context)):", "if False:"),
    (5, "a page on another domain counts as ours", 'if h in ("", host)}', "}"),
    (6, "a date in the future accepted", ".date() <= datetime.now", ".date() != datetime.now"),
    (3, "duplicate titles ignored", "squash(o.title) == squash(title)", "False"),
    (4, "unparsable JSON-LD ignored", 'problems.append(f"block {i} does not parse ({e})")', "pass"),
    (5, "broken links ignored", "if not resolves(target, ctx):", "if False:"),
    (6, "no sentence counts as a claim", "is_claim = bool(CLAIM_RE.search(strip_tags(s)))", "is_claim = False"),
    (4, "FAQPage no longer banned", '"FAQPage": "FAQPage: Google stopped FAQ rich results on 7 May 2026",', ""),
    (6, "a site fact needs no source or date", "if cells[1] and cells[2] and seen and valid_date(seen.group(0)):", "if True:"),
    (2, "a good proof tag hides a bad one beside it", "    if bad:\n        reasons.append(\"exp tags", "    if bad and not good:\n        reasons.append(\"exp tags"),
    (6, "a tag that does not resolve is accepted", "            if p:\n                bad.append(p)", "            if False:\n                bad.append(p)"),
    (5, "an address in prose counts as a page", r'm = re.match(r"\s*(?:\||[-*]\s|\d+\.\s)\s*[`<]?(', r'm = re.search(r"[`<]?('),
    (5, "a missing domain is ignored", "if not host:", "if False:"),
    (0, "ambiguous page markup accepted", "            if page.problems:\n", "            if False:\n"),
    (2, "a job field given twice accepted", 'if key in recs[cur] and key in ("status", "source", "date", "area"):', "if False:"),
    (6, "a broken source tag accepted", "if LOOSE_TAG_RE.search(strip_tags(pg.visible_text)):", "if False:"),
    (0, "strip runs even when the gate fails", "if ok and args.strip:", "if args.strip:"),
    (0, "missing client file no longer fails closed", 'setattr(self, attr + "_err", f"client/{name} missing or unreadable: {e}")',
     'setattr(self, attr, {})'),
]


def suite(gate):
    return subprocess.run([sys.executable, str(HERE / "test_gate.py")], capture_output=True, text=True,
                          timeout=120, env={**os.environ, "SEO_GATE_PATH": str(gate)})


def try_mutation(mutation):
    _, _, old, new = mutation
    with tempfile.TemporaryDirectory() as t:
        m = Path(t) / "gate.py"
        m.write_text(SRC.replace(old, new), encoding="utf-8")
        return suite(m)


def main():
    bad = 0
    if suite(HERE / "gate.py").returncode != 0:
        print("SETUP ERROR: the suite already fails on the unchanged gate, so a red result would prove nothing")
        return 2
    for _, label, old, _ in MUTATIONS:
        if SRC.count(old) != 1:
            print(f"SETUP ERROR: {label}: pattern found {SRC.count(old)} times")
            return 2
    with ThreadPoolExecutor(max_workers=6) as pool:
        results = list(pool.map(try_mutation, MUTATIONS))
    for (cid, label, _, _), r in zip(MUTATIONS, results):
        names = sorted(set(re.findall(r"^(?:FAIL|ERROR): (\S+)", r.stderr, re.M)))
        red = r.returncode != 0
        bad += 0 if red else 1
        print(f"{'RED ' if red else 'GREEN (NOT CAUGHT)'} check {cid or '-'}: {label}: {len(names)} test(s) failed {names[:3]}")
    print("all mutations caught" if not bad else f"{bad} mutation(s) NOT caught")
    return 1 if bad else 0


if __name__ == "__main__":
    sys.exit(main())
