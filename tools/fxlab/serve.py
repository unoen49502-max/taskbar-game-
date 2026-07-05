#!/usr/bin/env python
"""FX Lab launcher: serve the repo root over http and open the previewer.

  py tools/fxlab/serve.py            # port 8777, opens browser
  py tools/fxlab/serve.py 9000       # custom port

Serving from the repo root lets the page load the LIVE game assets
(/assets/effects/*.png, /assets/meadow/*, hagumay sprite). Regenerate a
sheet into assets/effects/ and the page's auto-reload picks it up.
"""
import http.server, socketserver, os, sys, webbrowser, threading

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
PORT = int(sys.argv[1]) if len(sys.argv) > 1 else 8777
URL = f'http://127.0.0.1:{PORT}/tools/fxlab/index.html'  # 127.0.0.1 明示(localhost→::1 の遅延回避)

class Handler(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *a, **k):
        super().__init__(*a, directory=ROOT, **k)
    def end_headers(self):
        self.send_header('Cache-Control', 'no-store')  # 常に最新シートを読む
        super().end_headers()
    def log_message(self, *a):
        pass

os.chdir(ROOT)
with socketserver.TCPServer(('127.0.0.1', PORT), Handler) as httpd:
    print(f'FX Lab: {URL}')
    print(f'(serving {ROOT} on port {PORT}; Ctrl+C to stop)')
    threading.Timer(0.6, lambda: webbrowser.open(URL)).start()
    try:
        httpd.serve_forever()
    except KeyboardInterrupt:
        print('\nstopped.')
