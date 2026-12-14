"""Build the directly openable field guide from the same source as the HTTP site."""

import json
from pathlib import Path
import re


ROOT = Path(__file__).resolve().parent


def main():
    html = (ROOT / "index.html").read_text(encoding="utf-8")
    css = (ROOT / "style.css").read_text(encoding="utf-8")
    deck = (ROOT / "deck.mjs").read_text(encoding="utf-8")
    app = (ROOT / "app.mjs").read_text(encoding="utf-8")
    data = json.dumps(json.loads((ROOT / "species.json").read_text(encoding="utf-8")), ensure_ascii=True)
    data = data.replace("<", r"\u003c")
    main_js, imports = re.subn(r'^import [^\n]+ from "\./deck\.mjs";\n', "", app, count=1)
    if imports != 1:
        raise ValueError("Expected a single import for the shared deck module.")
    html = html.replace('<link rel="stylesheet" href="./style.css">', f"<style>\n{css}</style>")
    html = html.replace(
        '<script type="module" src="./app.mjs"></script>',
        f'<script type="application/json" id="field-guide-data">{data}</script>\n'
        f'<script type="module">\n{deck}\n{main_js}\n</script>',
    )
    (ROOT / "Field_Guide.html").write_text(html, encoding="utf-8")


if __name__ == "__main__":
    main()
