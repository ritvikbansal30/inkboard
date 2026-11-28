#!/usr/bin/env python3
"""Inkboard's local server for the Mac app.

Serves this folder on 127.0.0.1 and answers /__update by pulling the newest
Inkboard from GitHub, so the app updates itself however it is opened.
"""
import json, os, subprocess, sys, time
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler

ROOT = os.path.dirname(os.path.abspath(__file__))
PORT = int(sys.argv[1]) if len(sys.argv) > 1 else 8777
_last = {'t': 0.0}


def git(*args, timeout=20):
    r = subprocess.run(['git', '-C', ROOT, *args], capture_output=True, text=True, timeout=timeout)
    return r.stdout.strip()


class Handler(SimpleHTTPRequestHandler):
    def __init__(self, *a, **kw):
        super().__init__(*a, directory=ROOT, **kw)

    def end_headers(self):
        self.send_header('Cache-Control', 'no-cache')
        super().end_headers()

    def log_message(self, *a):
        pass

    def do_GET(self):
        if self.path.split('?')[0] != '/__update':
            return super().do_GET()
        out = {'updated': False}
        try:
            if time.time() - _last['t'] > 60:
                _last['t'] = time.time()
                before = git('rev-parse', 'HEAD')
                git('pull', '--ff-only', '-q')
                after = git('rev-parse', 'HEAD')
                out = {'updated': bool(before and after and before != after), 'head': after[:7]}
        except Exception as e:  # offline, git missing, etc.
            out = {'updated': False, 'error': str(e)}
        body = json.dumps(out).encode()
        self.send_response(200)
        self.send_header('Content-Type', 'application/json')
        self.send_header('Content-Length', str(len(body)))
        self.end_headers()
        self.wfile.write(body)


if __name__ == '__main__':
    ThreadingHTTPServer(('127.0.0.1', PORT), Handler).serve_forever()
