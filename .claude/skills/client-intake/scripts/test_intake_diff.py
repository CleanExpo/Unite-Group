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

    def write(self):
        return subprocess.run([sys.executable, str(SCRIPT), "write", "newco", "site.md", str(self.new)],
                              env={**os.environ, "CLIENT_ROOT": str(self.root)}, capture_output=True, text=True).returncode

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


if __name__ == "__main__":
    unittest.main()
