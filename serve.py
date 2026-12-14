"""Serve the local study site and the user's existing Biofotoquiz photo files."""

import argparse
from functools import partial
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
import json
from pathlib import Path
from urllib.parse import unquote, urlsplit
import webbrowser


ROOT = Path(__file__).resolve().parent
ASSETS = {
    "/": ("index.html", "text/html; charset=utf-8"),
    "/index.html": ("index.html", "text/html; charset=utf-8"),
    "/style.css": ("style.css", "text/css; charset=utf-8"),
    "/app.mjs": ("app.mjs", "text/javascript; charset=utf-8"),
    "/deck.mjs": ("deck.mjs", "text/javascript; charset=utf-8"),
    "/species.json": ("species.json", "application/json; charset=utf-8"),
}


def collect_photo_paths():
    data = json.loads((ROOT / "species.json").read_text(encoding="utf-8"))
    names = {
        Path(urlsplit(photo["url"]).path).name
        for row in data["species"]
        for photo in row["photos"]
    }
    folders = (
        ROOT / "photos",
        ROOT.parent / "tmp" / "Biofotoquiz_Pilot_Photos",
        ROOT.parent / "tmp" / "Biofotoquiz_Pass2_Photos",
        ROOT.parent / "tmp" / "Biofotoquiz_Pass3_Photos",
    )
    paths = {}
    for folder in folders:
        for name in names - paths.keys():
            path = folder / name
            if path.is_file():
                paths[name] = path
    return paths


class StudyHandler(BaseHTTPRequestHandler):
    def __init__(self, *args, photo_paths, **kwargs):
        self.photo_paths = photo_paths
        super().__init__(*args, **kwargs)

    def do_GET(self):
        self.send_asset()

    def do_HEAD(self):
        self.send_asset(head_only=True)

    def send_asset(self, head_only=False):
        route = unquote(urlsplit(self.path).path)
        if route in ASSETS:
            name, content_type = ASSETS[route]
            path = ROOT / name
        elif route.startswith("/media/") and route.removeprefix("/media/") in self.photo_paths:
            path = self.photo_paths[route.removeprefix("/media/")]
            content_type = "image/jpeg"
        else:
            self.send_error(404)
            return

        try:
            body = path.read_bytes()
        except OSError:
            self.send_error(404)
            return
        self.send_response(200)
        self.send_header("Content-Type", content_type)
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-cache")
        self.send_header("X-Content-Type-Options", "nosniff")
        self.end_headers()
        if not head_only:
            self.wfile.write(body)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--port", type=int, default=8766)
    parser.add_argument("--open", action="store_true", help="Open the site in the default browser.")
    args = parser.parse_args()
    paths = collect_photo_paths()
    with ThreadingHTTPServer(("127.0.0.1", args.port), partial(StudyHandler, photo_paths=paths)) as server:
        url = f"http://127.0.0.1:{server.server_port}/"
        print(f"Plant Systematics I: {url} ({len(paths)} local photos)", flush=True)
        if args.open:
            webbrowser.open(url)
        try:
            server.serve_forever()
        except KeyboardInterrupt:
            pass


if __name__ == "__main__":
    main()
