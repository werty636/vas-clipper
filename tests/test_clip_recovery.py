"""Оборванный перерендер не должен навсегда оставаться в статусе rendering."""
from __future__ import annotations

import sys
import tempfile
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from studio.server.db import StudioDB  # noqa: E402


class TestClipRecovery(unittest.TestCase):
    def test_interrupted_rerender_is_recovered(self):
        with tempfile.TemporaryDirectory() as tmp:
            db = StudioDB(Path(tmp) / "studio.db")
            proj = db.create_project("t", "v.mp4", "video", {})
            base = {"start_sec": 0, "end_sec": 5, "status": "rendering"}
            db.replace_project_clips(proj["id"], [
                {**base, "index_num": 0, "mp4_path": "old.mp4"},
                {**base, "index_num": 1},
            ])
            db.recover_zombie_projects()
            self.assertEqual([c["status"] for c in db.list_clips(proj["id"])], ["ready", "error"])


if __name__ == "__main__":
    unittest.main()
