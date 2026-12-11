import json
import sqlite3
import tempfile
import threading
import unittest
import urllib.error
import urllib.request
from pathlib import Path

import sys

ROOT = Path(__file__).resolve().parents[1]
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

import app as study_app  # noqa: E402


class TestStudyLabBackend(unittest.TestCase):
    @classmethod
    def setUpClass(cls) -> None:
        cls.tmpdir = tempfile.TemporaryDirectory()
        cls.db_path = Path(cls.tmpdir.name) / "test_study.db"
        cls.store = study_app.StudyLabStore(
            db_path=cls.db_path,
            data_dir=ROOT / "data",
            dio_repo=study_app.DEFAULT_DIO_REPO,
        )
        cls.server = study_app.ThreadedHTTPServer(
            ("127.0.0.1", 0),
            study_app.make_handler(cls.store, ROOT / "frontend" / "dist"),
        )
        cls.port = cls.server.server_address[1]
        cls.base = f"http://127.0.0.1:{cls.port}"
        cls.thread = threading.Thread(target=cls.server.serve_forever, daemon=True)
        cls.thread.start()

    @classmethod
    def tearDownClass(cls) -> None:
        cls.server.shutdown()
        cls.server.server_close()
        cls.tmpdir.cleanup()

    def _req(self, path: str, method: str = "GET", body: dict | None = None, headers: dict | None = None):
        data = json.dumps(body).encode("utf-8") if body is not None else None
        hdrs = {"Content-Type": "application/json", "Origin": self.base}
        if headers:
            hdrs.update(headers)
        req = urllib.request.Request(f"{self.base}{path}", data=data, method=method, headers=hdrs)
        try:
            with urllib.request.urlopen(req, timeout=15) as resp:
                raw = resp.read()
                ct = resp.headers.get("Content-Type", "")
                return resp.status, json.loads(raw.decode("utf-8")) if "json" in ct else raw.decode("utf-8")
        except urllib.error.HTTPError as err:
            raw = err.read()
            return err.code, json.loads(raw.decode("utf-8"))

    def test_01_dataset_integrity(self) -> None:
        self.assertEqual(len(self.store.chapters), 8)
        self.assertGreaterEqual(len(self.store.questions), 300)
        ids = [q["id"] for q in self.store.questions]
        self.assertEqual(len(ids), len(set(ids)), "Duplicate question IDs found")
        blind_count = sum(1 for q in self.store.questions if q.get("is_blind"))
        self.assertGreaterEqual(blind_count, 72)
        for ch in self.store.chapters:
            self.assertTrue(len(ch.get("syllabus_sections", [])) >= 1)
            self.assertTrue(len(ch.get("worked_examples", [])) >= 1)
            self.assertTrue(len(ch.get("confusable_pairs", [])) >= 1)
        for q in self.store.questions:
            self.assertIn(q["chapter_id"], self.store.chapter_map)
            if q["type"] == "choice":
                self.assertIn("options", q)
                self.assertTrue(0 <= q["answer_index"] < len(q["options"]), f"Bad answer_index on {q['id']}")
            else:
                self.assertTrue(len(q.get("rubric", [])) >= 2, f"Missing rubric on {q['id']}")

    def test_02_anti_leak_and_blind_isolation(self) -> None:
        status, res = self._req("/api/next-question?chapter=ch1&mode=practice")
        self.assertEqual(status, 200)
        q = res["question"]
        self.assertIsNotNone(q)
        self.assertFalse(q["is_blind"])
        for forbidden in ("answer_index", "reference_answer", "rubric", "explanation", "concept_bridge", "code_bridge"):
            self.assertNotIn(forbidden, q)

        status, exam = self._req("/api/exam-paper?kind=blind")
        self.assertEqual(status, 200)
        self.assertGreaterEqual(len(exam["questions"]), 72)
        for eq in exam["questions"]:
            self.assertTrue(eq["is_blind"])
            self.assertIsNone(eq["hint_l1"])
            self.assertNotIn("answer_index", eq)

    def test_03_submit_wrong_queue_and_self_grade(self) -> None:
        # Wrong choice enters wrong queue
        status, r1 = self._req("/api/submit", "POST", {"question_id": "ch1-c1", "answer_index": 0, "mode": "practice"})
        self.assertEqual(status, 200)
        self.assertFalse(r1["is_correct"])
        self.assertEqual(r1["correct_index"], 1)

        _, wq = self._req("/api/wrong")
        self.assertTrue(any(item["question_id"] == "ch1-c1" for item in wq["items"]))

        # Correct retry resolves wrong queue
        status, r2 = self._req("/api/submit", "POST", {"question_id": "ch1-c1", "answer_index": 1, "mode": "wrong"})
        self.assertEqual(status, 200)
        self.assertTrue(r2["is_correct"])
        _, wq2 = self._req("/api/wrong")
        self.assertFalse(any(item["question_id"] == "ch1-c1" for item in wq2["items"]))

        # Subjective submit + self-grade
        status, s1 = self._req("/api/submit", "POST", {"question_id": "ch1-s1", "answer_text": "SQL过滤剩3条，Python全扫3条，返回blog:a。", "mode": "practice"})
        self.assertEqual(status, 200)
        self.assertTrue(s1["needs_self_grade"])
        status, sg = self._req("/api/self-grade", "POST", {"attempt_id": s1["attempt_id"], "checked_indices": [0, 1, 2, 3]})
        self.assertEqual(status, 200)
        self.assertTrue(sg["is_correct"])

    def test_04_live_dio_code_reader_and_security(self) -> None:
        status, tree = self._req("/api/code/tree")
        self.assertEqual(status, 200)
        self.assertTrue(tree["connected"])

        status, code = self._req("/api/code/file?path=backend/app/middleware_security.py&start=125&end=175")
        self.assertEqual(status, 200)
        self.assertGreater(len(code["lines"]), 30)
        self.assertGreaterEqual(len(code["annotations"]), 2)

        # Path traversal & DB blocking
        status, _ = self._req("/api/code/file?path=../../Windows/win.ini")
        self.assertEqual(status, 403)
        status, _ = self._req("/api/code/file?path=backend/data/dio_v12.db")
        self.assertEqual(status, 403)

    def test_05_live_readonly_sql_explain_and_benchmarks(self) -> None:
        status, ex_hit = self._req("/api/lab/explain-sql", "POST", {"preset_id": "composite_index_hit"})
        self.assertEqual(status, 200)
        self.assertTrue(ex_hit["uses_index"])
        self.assertFalse(ex_hit["uses_temp_sort"])

        status, ex_scan = self._req("/api/lab/explain-sql", "POST", {"preset_id": "like_leading_wildcard_scan"})
        self.assertEqual(status, 200)
        self.assertTrue(ex_scan["full_scan"])

        # Reject mutating SQL
        status, _ = self._req("/api/lab/explain-sql", "POST", {"sql": "DELETE FROM catalog_items"})
        self.assertEqual(status, 400)

        # Run all 4 live benchmarks
        for exp_id, n in [("deque_vs_list", 3000), ("hash_vs_linear", 1000), ("heap_vs_sort", 10000), ("inverted_vs_scan", 15)]:
            status, b = self._req("/api/lab/benchmark", "POST", {"exp_id": exp_id, "n": n, "query": "多巴胺"})
            self.assertEqual(status, 200, f"Benchmark {exp_id} failed: {b}")
            self.assertGreater(b["speedup"], 0)

    def test_06_notes_roadmap_and_same_origin_guard(self) -> None:
        status, saved = self._req(
            "/api/notes/ch1",
            "POST",
            {
                "one_liner": "逻辑结构定关系，存储结构定物理放法。",
                "dio_mapping": "catalog.py 内存全扫排序 O(N log N)。",
            },
        )
        self.assertEqual(status, 200)
        self.assertTrue(saved["ok"])

        status, md = self._req("/api/notes/export")
        self.assertEqual(status, 200)
        self.assertIn("逻辑结构定关系", md)

        status, tog = self._req("/api/roadmap/toggle", "POST", {"item_id": "w1_ch1_concepts", "done": True})
        self.assertEqual(status, 200)
        self.assertTrue(tog["done"])

        # Cross-origin write blocked for untrusted origin, allowed for Netlify permanent HTTPS origin
        status, _ = self._req("/api/roadmap/toggle", "POST", {"item_id": "x", "done": True}, headers={"Origin": "https://evil.example.com"})
        self.assertEqual(status, 403)
        status, _ = self._req("/api/roadmap/toggle", "POST", {"item_id": "w1_ch1_concepts", "done": True}, headers={"Origin": "https://code408-studio.netlify.app"})
        self.assertEqual(status, 200)

    def test_07_ai_status_and_universal_project_import(self) -> None:
        status, ai_st = self._req("/api/ai/status")
        self.assertEqual(status, 200)
        self.assertIn("chatgpt_sub", ai_st)

        # Import a custom code snippet and verify 408 auto-detection (deque + OrderedDict + heapq + visited BFS)
        code = (
            "from collections import deque, OrderedDict\n"
            "import heapq\n"
            "def run_bfs(graph, start):\n"
            "    q = deque([start])\n"
            "    seen = set()\n"
            "    cache = OrderedDict()\n"
            "    while q:\n"
            "        u = q.popleft()\n"
            "        seen.add(u)\n"
            "    return heapq.nlargest(3, [1, 5, 2, 9])\n"
        )
        status, proj = self._req("/api/projects/import", "POST", {"source_type": "snippet", "name": "DemoAlgo", "filename": "algo.py", "code": code})
        self.assertEqual(status, 200)
        self.assertGreaterEqual(proj["anchor_count"], 3)
        self.assertIn("ch3", proj["matched_chapters"])
        self.assertIn("ch8", proj["matched_chapters"])

        # Browse imported project file
        status, fdata = self._req(f"/api/code/file?project={proj['id']}&path=algo.py")
        self.assertEqual(status, 200)
        self.assertGreaterEqual(len(fdata["annotations"]), 3)

        # Delete custom project
        status, d = self._req(f"/api/projects/{proj['id']}", "DELETE")
        self.assertEqual(status, 200)
        self.assertTrue(d["ok"])

    def test_08_fsrs_spaced_repetition(self):
        status, due = self._req("/api/fsrs/due?chapter=ch1")
        self.assertEqual(status, 200)
        self.assertIsNotNone(due["question"])
        qid = due["question"]["id"]
        self.assertIn("1", due["interval_preview"])
        self.assertIn("4", due["interval_preview"])

        # Rate 3 (Good) -> scheduled >= 1 day
        status, card = self._req("/api/fsrs/review", "POST", {"question_id": qid, "rating": 3})
        self.assertEqual(status, 200)
        self.assertEqual(card["reps"], 1)
        self.assertGreaterEqual(card["scheduled_days"], 1)
        self.assertGreater(card["stability"], 0)

        # Rate 1 (Again) -> lapses += 1, relearning
        status, card2 = self._req("/api/fsrs/review", "POST", {"question_id": qid, "rating": 1})
        self.assertEqual(status, 200)
        self.assertEqual(card2["lapses"], 1)
        self.assertEqual(card2["state"], "relearning")

    def test_09_oj_sandbox_ac_wa_and_security(self):
        status, data = self._req("/api/oj/problems")
        self.assertEqual(status, 200)
        self.assertGreaterEqual(len(data["problems"]), 10)
        p = data["problems"][0]

        # Run starter reference solution -> AC
        status, res = self._req("/api/oj/run", "POST", {"problem_id": p["id"], "code": p["starter_python"]})
        self.assertEqual(status, 200)
        self.assertEqual(res["verdict"], "AC")
        self.assertEqual(res["passed"], res["total"])

        # Wrong answer -> WA
        bad_code = f"def {p['fn_name']}(*args):\n    return -999999\n"
        status, res_wa = self._req("/api/oj/run", "POST", {"problem_id": p["id"], "code": bad_code})
        self.assertEqual(status, 200)
        self.assertEqual(res_wa["verdict"], "WA")

        # Forbidden OS import -> sandbox blocks with RE
        evil_code = f"import os\ndef {p['fn_name']}(*args): return os.getcwd()\n"
        status, res_re = self._req("/api/oj/run", "POST", {"problem_id": p["id"], "code": evil_code})
        self.assertEqual(status, 200)
        self.assertEqual(res_re["verdict"], "RE")
        self.assertIn("沙箱安全拦截", res_re["error"])

    def test_10_ai_sessions_git_diff_and_full_backup(self):
        # Multi-session AI persistence
        status, sess = self._req("/api/ai/sessions", "POST", {"title": "第7章 B+ 树精研", "project_id": "dio-lab", "chapter_id": "ch7"})
        self.assertEqual(status, 200)
        sid = sess["id"]
        self.store.append_ai_message(sid, "user", "解释最左前缀")
        self.store.append_ai_message(sid, "assistant", "复合索引按定义顺序依次比较")
        status, loaded = self._req(f"/api/ai/sessions/{sid}")
        self.assertEqual(status, 200)
        self.assertEqual(len(loaded["messages"]), 2)

        # Full backup export & idempotent restore merge
        status, raw_bak = self._req("/api/backup/export")
        self.assertEqual(status, 200)
        self.assertEqual(raw_bak["schema"], "code408-studio-backup-v4")
        self.assertGreaterEqual(len(raw_bak["ai_sessions"]), 1)

        status, imp = self._req("/api/backup/import", "POST", raw_bak)
        self.assertEqual(status, 200)
        self.assertTrue(imp["ok"])

        # Delete session
        status, deleted = self._req(f"/api/ai/sessions/{sid}", "DELETE")
        self.assertEqual(status, 200)
        self.assertTrue(deleted["ok"])

        # Git diff incremental audit against this repo
        status, gdiff = self._req("/api/projects/git-diff", "POST", {"repo_dir": str(Path(__file__).resolve().parent.parent)})
        self.assertEqual(status, 200)
        self.assertIn("changed_files", gdiff)


if __name__ == "__main__":
    unittest.main(verbosity=2)
