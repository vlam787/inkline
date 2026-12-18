# Local dev server for INKLINE: static files with caching off, so edits show on reload.
import http.server, sys

class NoCache(http.server.SimpleHTTPRequestHandler):
    def end_headers(self):
        self.send_header('Cache-Control', 'no-store')
        super().end_headers()

class Server(http.server.ThreadingHTTPServer):
    # the page asks for ~50 modules at once; the default queue of 5 makes Windows refuse the rest
    request_queue_size = 256
    daemon_threads = True

port = int(sys.argv[1]) if len(sys.argv) > 1 else 5173
Server(('127.0.0.1', port), NoCache).serve_forever()
