"""Tests for intake_diff.py. Run: python3 test_intake_diff.py"""
import os
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

SCRIPT = Path(__file__).resolve().parent / "intake_diff.py"
FACTS = "# newco: facts\n\n| Key | Fact |\n|---|---|\n| domain | newco.example |\n"


class Intake(unittest.TestCase):
    def setUp(self):
        self.t = tempfile.TemporaryDirectory()
        self.addCleanup(self.t.cleanup)
        self.root = Path(self.t.name)
        self.d = self.root / "newco"
        self.d.mkdir()
        self.new = self.root / "proposed.md"
        self.new.write_text(FACTS)

    def run_script(self, *args):
        return subprocess.run([sys.executable, str(SCRIPT), *args],
                              env={**os.environ, "CLIENT_ROOT": str(self.root)}, capture_output=True, text=True).returncode

    def write(self, rel="site.md"):
        return self.run_script("write", "newco", rel, str(self.new))

    def repo(self):
        r = self.root / "repo"
        subprocess.run(["git", "init", "-q", str(r)], check=True)
        return r

    def test_first_write_replaces_the_starter_file(self):
        (self.d / "site.md").write_text("# newco: facts\n\nNo records yet.\n")
        self.assertEqual(self.write(), 0)
        self.assertEqual((self.d / "site.md").read_text(), FACTS)

    def test_starter_file_with_anything_added_is_a_human_edit(self):
        kept = "# newco: facts\n\nNo records yet.\nCall Sam first.\n"
        (self.d / "site.md").write_text(kept)
        self.assertEqual(self.write(), 1)
        self.assertEqual((self.d / "site.md").read_text(), kept)
        self.assertTrue((self.d / "site.md.proposed").is_file())

    def test_edit_after_our_write_is_kept(self):
        self.assertEqual(self.write(), 0)
        edited = FACTS + "| phone | changed by hand |\n"
        (self.d / "site.md").write_text(edited)
        self.assertEqual(self.write(), 1)
        self.assertEqual((self.d / "site.md").read_text(), edited)

    def test_heading_only_notes_are_a_human_edit(self):
        kept = "# Call Sam before editing\n# Old number is wrong\n"
        (self.d / "site.md").write_text(kept)
        self.assertEqual(self.write(), 1)
        self.assertEqual((self.d / "site.md").read_text(), kept)

    def test_edited_proposal_is_never_replaced(self):
        (self.d / "site.md").write_text("a person wrote this\n")
        mine = self.d / "site.md.proposed"
        mine.write_text("a person edited this proposal\n")
        self.assertEqual(self.write(), 1)
        self.assertEqual(mine.read_text(), "a person edited this proposal\n")
        self.assertEqual((self.d / "site.md.proposed-2").read_text(), FACTS)
        self.assertEqual(self.write(), 1)
        self.assertFalse((self.d / "site.md.proposed-3").exists(), "same proposal saved twice")

    def test_linked_folder_is_refused(self):
        r = self.repo()
        (self.d / "nested").symlink_to(r)
        self.assertNotEqual(self.write("nested/out.md"), 0)
        self.assertFalse((r / "out.md").exists())

    def test_every_saved_file_refuses_a_link(self):
        outside = self.root / "outside.md"
        for rel, args in (("site.md", ("write", "newco", "site.md", str(self.new))),
                          ("_gaps.md", ("gap", "newco", "missing fact")),
                          (".intake-state.json", ("write", "newco", "other.md", str(self.new)))):
            outside.write_text("{}")
            (self.d / rel).symlink_to(outside)
            with self.subTest(rel):
                self.assertNotEqual(self.run_script(*args), 0)
                self.assertEqual(outside.read_text(), "{}")
            (self.d / rel).unlink()
        logs = self.root / "logs"
        logs.mkdir()
        (self.d / "_intake-log").symlink_to(logs)
        self.assertNotEqual(self.write("new.md"), 0)
        self.assertEqual(list(logs.iterdir()), [])

    def test_repository_inside_the_client_folder_is_refused(self):
        sub = self.d / "code"
        sub.mkdir()
        subprocess.run(["git", "init", "-q", str(sub)], check=True)
        self.assertNotEqual(self.write("code/out.md"), 0)
        self.assertFalse((sub / "out.md").exists())

    def test_client_folder_linked_into_a_repository_is_refused(self):
        r = self.repo()
        (self.root / "linked").symlink_to(r)
        self.assertNotEqual(self.run_script("gap", "linked", "x"), 0)
        self.assertFalse((r / "_gaps.md").exists())


if __name__ == "__main__":
    unittest.main()
