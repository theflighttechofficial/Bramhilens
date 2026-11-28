"""Mock AI provider for end-to-end tests: answers OpenAI, Anthropic and Gemini request shapes.

Run: python tests/mock_ai.py 9911
"""
import json
import sys
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

ANSWER = {
    "english": "Kaṇiy Nanti — a learned ascetic named Nanti.",
    "modern_tamil": "கற்றறிந்த துறவி நந்தி.",
    "explanation": "A short label naming a teacher, typical of early cave inscriptions.",
    "uncertain_notes": "",
}
WRITE_ANSWER = {"tamil": "நன்றி நண்பரே", "note": "Polite thanks to a friend."}
LOG = []


class H(BaseHTTPRequestHandler):
    def _cors(self):
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Access-Control-Allow-Headers", "*")
        self.send_header("Access-Control-Allow-Methods", "POST, OPTIONS, GET")

    def do_OPTIONS(self):
        self.send_response(204)
        self._cors()
        self.end_headers()

    def do_GET(self):
        self.send_response(200)
        self._cors()
        self.send_header("Content-Type", "application/json")
        self.end_headers()
        self.wfile.write(json.dumps(LOG).encode())

    def do_POST(self):
        body = json.loads(self.rfile.read(int(self.headers.get("Content-Length", 0))) or b"{}")
        writing = "translate English into Tamil" in json.dumps(body)
        text = json.dumps(WRITE_ANSWER if writing else ANSWER, ensure_ascii=False)
        if self.path.endswith("/chat/completions"):
            kind, out = "openai", {"choices": [{"message": {"role": "assistant", "content": text}}]}
        elif self.path.endswith("/v1/messages"):
            kind, out = "anthropic", {"content": [{"type": "text", "text": text}]}
        elif ":generateContent" in self.path:
            kind, out = "gemini", {"candidates": [{"content": {"parts": [{"text": text}]}}]}
        else:
            self.send_response(404)
            self._cors()
            self.end_headers()
            return
        LOG.append({"kind": kind, "task": "write" if writing else "read", "path": self.path, "model": body.get("model"), "auth": bool(
            self.headers.get("Authorization") or self.headers.get("x-api-key") or self.headers.get("x-goog-api-key"))})
        data = json.dumps(out, ensure_ascii=False).encode()
        self.send_response(200)
        self._cors()
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(data)))
        self.end_headers()
        self.wfile.write(data)

    def log_message(self, *a):
        pass


if __name__ == "__main__":
    ThreadingHTTPServer(("127.0.0.1", int(sys.argv[1]) if len(sys.argv) > 1 else 9911), H).serve_forever()
