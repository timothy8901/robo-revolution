"""Local dev server for Robo Revolution.

The stock `python3 -m http.server` keeps a listen backlog of 5, and the game's ES-module
graph fires ~30 requests at once, so modules randomly failed with ERR_SOCKET_NOT_CONNECTED.
This one is threaded with a deep backlog and sends no-store so edits are never served stale.

usage: python3 tools/devserver.py [port]   (default 8133, serves the project root)
"""
import http.server
import os
import sys


class Handler(http.server.SimpleHTTPRequestHandler):
    extensions_map = {**http.server.SimpleHTTPRequestHandler.extensions_map,
                      ".js": "text/javascript", ".mjs": "text/javascript", ".glb": "model/gltf-binary"}

    def end_headers(self):
        self.send_header("Cache-Control", "no-store")
        super().end_headers()

    def log_message(self, *args):
        pass


class Server(http.server.ThreadingHTTPServer):
    request_queue_size = 256
    daemon_threads = True


if __name__ == "__main__":
    port = int(sys.argv[1]) if len(sys.argv) > 1 else 8133
    os.chdir(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
    print(f"robo-revolution dev server on http://localhost:{port}", flush=True)
    Server(("127.0.0.1", port), Handler).serve_forever()
