"""Pack the prototype into one HTML file that opens anywhere: build_single.py OUT_FILE"""
import base64
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent


def css(match):
    text = (ROOT / match.group(1)).read_text()

    def font(m):
        data = base64.b64encode(((ROOT / match.group(1)).parent / m.group(1)).read_bytes()).decode()
        return f'url("data:font/woff2;base64,{data}")'

    return "<style>\n" + re.sub(r"""url\(["']?((?:\.\./)?fonts/[^"')]+)["']?\)""", font, text) + "\n</style>"


def script(match):
    text = (ROOT / match.group(1)).read_text().replace("</script", "<\\/script")
    return f"<script>\n{text}\n</script>"


html = (ROOT / "index.html").read_text()
html = re.sub(r'<link rel="stylesheet" href="([^"]+)">', css, html)
html = re.sub(r'<script src="([^"]+)"></script>', script, html)
Path(sys.argv[1]).write_text(html)
