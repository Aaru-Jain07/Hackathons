"""Open the board on your own computer:  python dev_server.py   (team sharing works on the deployed site)"""
import http.server, webbrowser
from functools import partial
from pathlib import Path

PORT = 8080
if __name__ == "__main__":
    print(f"Hackathon board: http://localhost:{PORT}")
    webbrowser.open(f"http://localhost:{PORT}")
    http.server.ThreadingHTTPServer(("127.0.0.1", PORT), partial(http.server.SimpleHTTPRequestHandler, directory=Path(__file__).parent)).serve_forever()
