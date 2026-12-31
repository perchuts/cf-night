#!/usr/bin/env python3
"""cf-night-notes.py with the installed gitgud and made-up notes, in a throwaway home folder.
Your own notes, practice log and pairing key are never opened: every path gitgud uses is under HOME."""
import json
import os
from pathlib import Path
import subprocess
import sys
import tempfile
import time
import unittest

HELPER = Path(__file__).resolve().parent.parent / "cf-night-notes.py"
GITGUD = Path.home() / "gitgud"
KEY, PORT, GYM = "ab" * 32, 23456, 700001


@unittest.skipUnless((GITGUD / "gitgud_core.py").exists(), "gitgud is not installed in ~/gitgud")
class Notes(unittest.TestCase):
    def setUp(self):
        folder = tempfile.TemporaryDirectory(prefix="cf-night-notes-")
        self.addCleanup(folder.cleanup)
        self.home = Path(folder.name)
        (self.home / "gitgud").symlink_to(GITGUD)
        self.write(".config/cf-night/notes.json", {"owner": "cf-night-notes", "port": PORT, "key": KEY, "handle": "tester"})
        # An empty practice log keeps gitgud from looking for an older one.
        self.write(".cache/gitgud/solved_cache.json", {})

    def write(self, path, data):
        path = self.home / path
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(json.dumps(data))

    def request(self, body, key=KEY, host=f"127.0.0.1:{PORT}", path="/cf-night/v1/note"):
        raw = json.dumps(body).encode()
        head = (f"POST {path} HTTP/1.1\r\nHost: {host}\r\nContent-Type: application/json\r\n"
                f"X-CF-Night-Key: {key}\r\nContent-Length: {len(raw)}\r\n\r\n").encode()
        # The same command as the installed service, with nothing inherited that could point at real data.
        done = subprocess.run([sys.executable, "-I", "-B", HELPER, "receive"], input=head + raw, capture_output=True,
                              env={"HOME": str(self.home), "PATH": os.environ["PATH"]}, timeout=20)
        self.assertEqual(done.stderr, b"")
        head, _, answer = done.stdout.partition(b"\r\n\r\n")
        return int(head.split()[1]), json.loads(answer)

    def note(self, mode, contest=1919, index="A", text="Try  a greedy\nfirst", confidence=60, **more):
        return self.request({"mode": mode, "contest": contest, "index": index, "text": text, "confidence": confidence, **more})

    def saved(self):
        path = self.home / ".local/share/gitgud/notes.json"
        return json.loads(path.read_text())["tester"] if path.exists() else {}

    def test_first_note_opens_a_session_and_the_next_one_joins_it(self):
        for mode, kind in (("start-vc", "virtual"), ("start-live", "live")):
            with self.subTest(mode=mode):
                name = mode.removeprefix("start-")
                self.assertEqual(self.note(mode), (200, {"ok": True, "mode": name}))
                self.assertEqual(self.note(mode, index="B", confidence=None), (200, {"ok": True, "mode": name}))
                context, = [c for c in self.saved()["contests"] if c["kind"] == kind]
                self.assertEqual((context["contest_id"], context["finished_at"]), (1919, None))
                self.assertEqual([(n["index"], n["text"], n["confidence"]) for n in context["notes"]],
                                 [("A", "Try a greedy first", 60), ("B", "Try a greedy first", None)])

    def test_auto_needs_exactly_one_open_session(self):
        self.assertEqual(self.note("auto")[0], 422)
        self.note("start-vc")
        self.assertEqual(self.note("auto"), (200, {"ok": True, "mode": "vc"}))
        self.assertEqual(self.note("auto", contest=1920)[0], 422)
        self.note("start-live")
        self.assertEqual(self.note("auto")[0], 422)

    def test_another_open_contest_is_never_replaced(self):
        self.note("start-vc")
        status, answer = self.note("start-vc", contest=1920)
        self.assertEqual(status, 422)
        self.assertIn("gitgud vc finish", answer["error"])
        self.assertEqual([c["contest_id"] for c in self.saved()["contests"]], [1919])

    def test_practice_only_takes_the_active_problem(self):
        self.assertEqual(self.note("practice")[0], 422)
        self.write(".cache/gitgud/solved_cache.json", {"tester": {"created_at": 1, "active": {
            "session_id": "s1", "picked_at": int(time.time()) - 600, "contestId": 1919, "index": "A", "name": "Made up", "tags": []}}})
        self.assertEqual(self.note("practice", index="B")[0], 422)
        self.assertEqual(self.note("practice"), (200, {"ok": True, "mode": "practice"}))
        note, = self.saved()["sessions"]["s1"]["notes"]
        self.assertEqual((note["text"], note["confidence"]), ("Try a greedy first", 60))

    def mashups(self, **gyms):
        """Saved mashups, by local ID, with the Gym each one is attached to."""
        self.write(".local/share/gitgud/mashups.json", {"version": 1, "mashups": [{
            "manifest": {"v": 1, "id": local, "name": "gitgud " + local, "durationMinutes": 120,
                         "problems": [{"letter": "A", "contestId": 1919, "index": "D"}]},
            "handles": ["tester"], "reports": {}, "created_at": 1, "preset": "", "contest_id": gym}
            for local, gym in gyms.items()]})

    def test_mashup_is_known_by_its_name_before_gitgud_attaches_it(self):
        local, latest, attached = "0123456789abcdef", "a" * 16, "b" * 16
        self.mashups(**{local: None, latest: None, attached: GYM + 1})
        path = self.home / ".local/share/gitgud/mashups.json"
        before = path.read_bytes()
        # Without the name nothing is guessed, not even from the latest mashup.
        status, answer = self.note("mashup", contest=GYM)
        self.assertEqual(status, 422)
        self.assertIn(f"gitgud mashup attach {GYM}", answer["error"])
        for wrong in ("c" * 16, attached, "A" * 16, "", 5):
            with self.subTest(mashup=wrong):
                self.assertEqual(self.note("mashup", contest=GYM, mashup=wrong)[0], 422)
        self.assertEqual(self.note("start-vc", mashup=local)[0], 422)
        self.assertEqual(self.saved(), {})
        self.assertEqual(self.note("mashup", contest=GYM, index="B", mashup=local)[0], 422)
        self.assertEqual(self.note("mashup", contest=GYM, mashup=local), (200, {"ok": True, "mode": "mashup"}))
        # An attachment made by the user counts more than the name.
        self.assertEqual(self.note("mashup", contest=GYM + 1, mashup=local)[0], 200)
        self.assertEqual(sorted(self.saved()["mashups"]), [local, attached])
        self.assertEqual(path.read_bytes(), before)

    def test_mashup_takes_its_own_letters(self):
        self.assertEqual(self.note("mashup", contest=GYM)[0], 422)
        local = "0123456789abcdef"
        self.mashups(**{local: GYM})
        self.assertEqual(self.note("mashup", contest=GYM, index="B")[0], 422)
        self.assertEqual(self.note("mashup", contest=GYM), (200, {"ok": True, "mode": "mashup"}))
        self.assertEqual(self.saved()["mashups"][local][0]["letter"], "A")

    def test_bad_requests_save_nothing(self):
        good = {"mode": "start-vc", "contest": 1919, "index": "A", "text": "x", "confidence": None}
        self.assertEqual(self.request(good, key="cd" * 32)[0], 403)
        self.assertEqual(self.request(good, host="codeforces.com")[0], 403)
        self.assertEqual(self.request(good, path="/other")[0], 404)
        for change in ({"mode": "other"}, {"contest": "1919"}, {"contest": 0}, {"index": "A;ls"}, {"text": " "},
                       {"text": "x" * 4001}, {"confidence": 101}, {"confidence": True}, {"extra": 1}):
            with self.subTest(change=change):
                self.assertEqual(self.request({**good, **change})[0], 422)
        self.assertEqual(self.request({"ping": True}), (200, {"ok": True}))
        self.assertEqual(self.saved(), {})


if __name__ == "__main__":
    unittest.main()
