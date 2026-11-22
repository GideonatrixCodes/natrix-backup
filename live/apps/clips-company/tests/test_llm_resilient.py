"""Real tests for the resilient LLM client (stdlib unittest, no mocks-as-fiction:
a stub Ollama HTTP server in a thread provides the 5xx/4xx/success responses)."""
import json
import sys
import threading
import time
import unittest
from http.server import BaseHTTPRequestHandler, HTTPServer
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from engine.llm_resilient import (Circuit, LLMError, LLMUnavailable,  # noqa: E402
                                  ResilientLLM, fallback_score, parse_clips_json)


class StubOllama(BaseHTTPRequestHandler):
    """Behaviour is per-server (set on the HTTPServer instance), so several stubs
    can act differently at once."""

    def do_POST(self):
        self.server.calls += 1
        length = int(self.headers.get("Content-Length", 0) or 0)
        self.rfile.read(length)
        if self.server.behavior == "500":
            self.send_response(500)
            self.end_headers()
            self.wfile.write(b'{"error":"llama-server process has terminated"}')
            return
        if self.server.behavior == "404":
            self.send_response(404)
            self.end_headers()
            self.wfile.write(b'{"error":"model not found"}')
            return
        body = json.dumps({"response": '{"clips": []}'}).encode()
        self.send_response(200)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def log_message(self, *a):
        pass


def start_stub(behavior):
    srv = HTTPServer(("127.0.0.1", 0), StubOllama)
    srv.behavior = behavior
    srv.calls = 0
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    return srv, srv.server_address[1]


class TestResilientLLM(unittest.TestCase):
    def test_failover_to_second_host_on_500(self):
        srv1, p1 = start_stub("500")
        srv2, p2 = start_stub("ok")
        try:
            llm = ResilientLLM([f"http://127.0.0.1:{p1}", f"http://127.0.0.1:{p2}"],
                               "qwen:latest", timeout=5)
            self.assertEqual(llm.generate("hi"), '{"clips": []}')
            self.assertEqual(srv1.calls, 1)  # the 500
            self.assertEqual(srv2.calls, 1)  # the success
        finally:
            srv1.shutdown(); srv1.server_close(); srv1.server_close(); srv2.shutdown(); srv2.server_close()

    def test_4xx_is_terminal_no_failover(self):
        srv1, p1 = start_stub("404")
        srv2, p2 = start_stub("ok")
        try:
            llm = ResilientLLM([f"http://127.0.0.1:{p1}", f"http://127.0.0.1:{p2}"],
                               "qwen:latest", timeout=5)
            with self.assertRaises(LLMError):
                llm.generate("hi")
            self.assertEqual(srv1.calls, 1)
            self.assertEqual(srv2.calls, 0)  # second host never tried
        finally:
            srv1.shutdown(); srv1.server_close(); srv1.server_close(); srv2.shutdown(); srv2.server_close()

    def test_breaker_opens_and_fails_fast(self):
        srv1, p1 = start_stub("500")
        try:
            llm = ResilientLLM([f"http://127.0.0.1:{p1}"], "qwen:latest",
                               timeout=5, breaker_threshold=2, breaker_cooldown=60)
            for _ in range(2):
                with self.assertRaises(LLMUnavailable):
                    llm.generate("hi")
            self.assertEqual(llm.breakers[f"http://127.0.0.1:{p1}"].state, "open")
            before = srv1.calls
            t0 = time.monotonic()
            with self.assertRaises(LLMUnavailable):
                llm.generate("hi")
            elapsed = time.monotonic() - t0
            self.assertEqual(srv1.calls, before, "open breaker must not hit the wire")
            self.assertLess(elapsed, 0.1, "open breaker must fail in milliseconds")
        finally:
            srv1.shutdown(); srv1.server_close()

    def test_dead_hosts_report_per_host_errors(self):
        llm = ResilientLLM(["http://127.0.0.1:9", "http://127.0.0.1:10"],
                           "qwen:latest", timeout=2, breaker_threshold=99)
        with self.assertRaises(LLMUnavailable) as ctx:
            llm.generate("hi")
        self.assertEqual(len(ctx.exception.host_errors), 2)

    def test_circuit_half_open_probe(self):
        c = Circuit(threshold=1, cooldown=0.2)
        c.record_failure()
        self.assertEqual(c.state, "open")
        self.assertFalse(c.allow())
        time.sleep(0.25)
        self.assertTrue(c.allow())
        self.assertEqual(c.state, "half-open")
        c.record_success()
        self.assertEqual(c.state, "closed")


class TestParseAndFallback(unittest.TestCase):
    def test_parse_tolerant(self):
        self.assertEqual(parse_clips_json('```json\n{"clips": []}\n```'), [])
        self.assertEqual(parse_clips_json('sure! {"clips": [{"start": 1}]}'), [{"start": 1}])
        self.assertIsNone(parse_clips_json("no json here"))
        self.assertEqual(parse_clips_json('{"clips": []}'), [])

    def test_parse_survives_stray_prose_braces(self):
        # first-{ to last-} would span "{is} ... {more}" and fail; the balanced
        # scan must land on the real object.
        raw = 'Here {is} the answer: {"clips": [{"start": 1, "end": 2}]} and {more}'
        self.assertEqual(parse_clips_json(raw), [{"start": 1, "end": 2}])
        # a quoted brace inside a string must not break the depth count
        self.assertEqual(parse_clips_json('{"clips": [{"hook": "a {brace} word"}]}'),
                         [{"hook": "a {brace} word"}])
        self.assertIsNone(parse_clips_json('{broken'))

    def test_fallback_score_ranks_hype(self):
        hype = fallback_score("oh my god that clutch play was insane, no way he won")
        flat = fallback_score("and then we went to the store and bought some milk")
        self.assertGreater(hype, flat)
        self.assertGreater(hype, 50)
        self.assertLess(flat, 20)
        neg = fallback_score("that was not insane at all")
        pos = fallback_score("that was insane")
        self.assertLess(neg, pos)
        # two-word negation: "not at all insane" must not score positive
        self.assertLess(fallback_score("that was not at all insane"),
                        fallback_score("that was insane"))


if __name__ == "__main__":
    unittest.main(verbosity=2)
