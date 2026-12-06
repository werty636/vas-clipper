import os
import unittest
from unittest import mock

from core import diagnostics, updater


class TestUpdater(unittest.TestCase):
    def test_parse_version(self):
        self.assertGreater(updater.parse_version("3.1.0"), updater.parse_version("3.0.9"))
        self.assertGreater(updater.parse_version("3.10.0"), updater.parse_version("3.9.0"))

    def test_check_update_detects_newer(self):
        class Resp:
            def __enter__(self): return self
            def __exit__(self, *a): return False
            def read(self, n): return b'APP_VERSION = "9.9.9"\n'
        with mock.patch.dict(os.environ, {"BOCUT_REPO": "user/repo"}), \
             mock.patch.object(updater.network, "host_unreachable_reason", return_value=None), \
             mock.patch.object(updater.urllib.request, "urlopen", return_value=Resp()):
            res = updater.check_update(force=True)
        self.assertTrue(res["available"])
        self.assertEqual(res["latest"], "9.9.9")

    def test_check_update_network_error_is_reported(self):
        with mock.patch.dict(os.environ, {"BOCUT_REPO": "user/repo"}), \
             mock.patch.object(updater.network, "host_unreachable_reason", return_value="нет сети"):
            res = updater.check_update(force=True)
        self.assertFalse(res["available"])
        self.assertIn("нет сети", res["error"])


    def test_not_configured_hides_updates(self):
        with mock.patch.dict(os.environ, {"BOCUT_REPO": ""}), \
             mock.patch.object(updater, "_marker", return_value={}), \
             mock.patch.object(updater, "DEFAULT_REPO", ""):
            res = updater.check_update(force=True)
        self.assertFalse(res["configured"])
        self.assertFalse(res["available"])


class TestDiagnostics(unittest.TestCase):
    def test_report_structure(self):
        with mock.patch.object(diagnostics.network, "host_unreachable_reason", return_value="блок"):
            data = diagnostics.run_diagnostics()
        self.assertIn(data["status"], ("ok", "warn", "fail"))
        self.assertTrue(data["items"])
        yt = next(i for i in data["items"] if i["id"] == "youtube")
        self.assertEqual(yt["status"], "fail")
        self.assertIn("FAIL", diagnostics.format_report(data))
