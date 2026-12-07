"""Exercise the inspector against isolated copies of the application schema."""
import base64
from pathlib import Path
import sqlite3
import subprocess
import sys
import tempfile
import unittest

BINARY = Path(sys.argv.pop(1)).resolve()
SCHEMA = Path(__file__).resolve().parents[2] / "server/src/db/schema.sql"
NAME = "12345678-1234-1234-1234-123456789abc.png"
PNG = base64.b64decode("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII=")


class CheckerTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        self.root = Path(self.temp.name)
        self.database = self.root / "test.sqlite"
        self.uploads = self.root / "uploads"
        self.uploads.mkdir()
        with sqlite3.connect(self.database) as db:
            db.executescript(SCHEMA.read_text())
            db.execute("INSERT INTO users(username,password_hash) VALUES(?,?)", ("fixture", "fixture-hash"))

    def add_pet(self, name=NAME, owner=1):
        with sqlite3.connect(self.database) as db:
            db.execute("INSERT INTO pets(owner_id,name,image_path) VALUES(?,?,?)", (owner, "Fixture", name))

    def run_checker(self, status, message):
        result = subprocess.run([str(BINARY), "--database", str(self.database), "--uploads", str(self.uploads)], capture_output=True, text=True)
        output = result.stdout + result.stderr
        self.assertEqual(result.returncode, status, output)
        self.assertIn(message, output)

    def test_clean_storage(self):
        self.add_pet()
        (self.uploads / NAME).write_bytes(PNG)
        before = self.database.read_bytes()
        self.run_checker(0, "All integrity checks passed")
        self.assertEqual(self.database.read_bytes(), before)
        self.assertEqual((self.uploads / NAME).read_bytes(), PNG)

    def test_empty_storage(self):
        self.uploads.rmdir()
        self.run_checker(0, "All integrity checks passed")

    def test_missing_photo(self):
        self.add_pet()
        self.run_checker(1, NAME)

    def test_orphan(self):
        (self.uploads / NAME).write_bytes(PNG)
        self.run_checker(1, "Orphaned file")

    def test_invalid_signature(self):
        self.add_pet()
        (self.uploads / NAME).write_bytes(b"not a photo")
        self.run_checker(1, "Image signature mismatch")

    def test_oversized_photo(self):
        self.add_pet()
        (self.uploads / NAME).write_bytes(PNG + b"\0" * (5 * 1024 * 1024))
        self.run_checker(1, "Invalid photo file or size")

    def test_unsafe_filename(self):
        self.add_pet("../secret")
        self.run_checker(1, "Invalid filename")

    def test_symlink(self):
        self.add_pet()
        outside = self.root / "outside.png"
        outside.write_bytes(PNG)
        (self.uploads / NAME).symlink_to(outside)
        self.run_checker(1, "Unexpected non-regular upload entry")

    def test_foreign_key_violation(self):
        self.add_pet(owner=999)
        (self.uploads / NAME).write_bytes(PNG)
        self.run_checker(1, "Foreign key consistency")

    def test_missing_database(self):
        self.database.unlink()
        self.run_checker(2, "Cannot open database")
        self.assertFalse(self.database.exists())

    def test_not_database(self):
        self.database.write_text("not a database")
        self.run_checker(2, "SQLite:")

    def test_missing_arguments(self):
        result = subprocess.run([str(BINARY)], capture_output=True, text=True)
        self.assertEqual(result.returncode, 2)
        self.assertIn("Usage:", result.stderr)


if __name__ == "__main__":
    unittest.main(verbosity=2)
