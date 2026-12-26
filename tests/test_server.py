import base64, json, sys, threading, unittest, urllib.error, urllib.request
from http.server import ThreadingHTTPServer
from pathlib import Path
from unittest import mock

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import server

PNG = base64.b64encode((server.STATIC / "sample-ce.png").read_bytes()).decode()


class ServerTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        server.Handler.log_message = lambda *a: None
        cls.srv = ThreadingHTTPServer(("127.0.0.1", 0), server.Handler)
        threading.Thread(target=cls.srv.serve_forever, daemon=True).start()

    @classmethod
    def tearDownClass(cls):
        cls.srv.shutdown()

    def setUp(self):
        server._hits.clear()

    def post(self, path, obj):
        url = f"http://127.0.0.1:{self.srv.server_port}{path}"
        try:
            with urllib.request.build_opener(urllib.request.ProxyHandler({})).open(url, json.dumps(obj).encode()) as r:
                return r.status, json.load(r)
        except urllib.error.HTTPError as e:
            return e.code, json.load(e)

    def test_rejects_non_image(self):
        self.assertEqual(self.post("/api/analyze", {"image": base64.b64encode(b"hello").decode()})[0], 400)

    def test_missing_key_is_explained(self):
        with mock.patch.dict("os.environ", {}, clear=True):
            status, body = self.post("/api/analyze", {"image": PNG})
        self.assertEqual(status, 503)
        self.assertIn("GEMINI_API_KEY", body["error"])

    def test_analysis_passthrough(self):
        with mock.patch.object(server, "call_gemini", return_value='{"is_circuit": true}'):
            self.assertEqual(self.post("/api/analyze", {"image": PNG}), (200, {"is_circuit": True}))

    def test_bad_ai_answer(self):
        with mock.patch.object(server, "call_gemini", return_value="not json"):
            self.assertEqual(self.post("/api/analyze", {"image": PNG})[0], 502)

    def test_rate_limit(self):
        for _ in range(server.RATE_LIMIT):
            self.post("/api/ask", {})
        self.assertEqual(self.post("/api/ask", {})[0], 429)


if __name__ == "__main__":
    unittest.main()
