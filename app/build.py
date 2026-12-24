"""Puts the pages of app/src together: styles, scripts and fonts go into the HTML files, which then work offline.

python app/build.py          writes app/index.html and app/lab.html
python app/build.py --check  only reports whether they are up to date
"""

import base64
import re
import sys
from pathlib import Path

APP = Path(__file__).resolve().parent
SRC = APP / "src"
PAGES = {"demo.html": "index.html", "lab.html": "lab.html"}


def read(name):
    return (SRC / name).read_text(encoding="utf-8")


def styles(name):
    def font(match):
        data = base64.b64encode((SRC / match[1]).read_bytes()).decode()
        return f"url(data:font/woff2;base64,{data})"

    return re.sub(r"url\((fonts/[^)]+)\)", font, read(name)).strip()


def build(page):
    html = read(page)
    html = re.sub(r'<link rel="stylesheet" href="([^"]+)">', lambda m: f"<style>\n{styles(m[1])}\n</style>", html)
    names = re.findall(r'<script src="([^"]+)"></script>\n', html)
    scripts = "\n\n".join(read(n).strip() for n in names)
    first, rest = html.split(f'<script src="{names[0]}"></script>\n')
    rest = re.sub(r'<script src="[^"]+"></script>\n', "", rest)
    return f"{first}<script>\n{scripts}\n</script>\n{rest}"


def main(check=False):
    old = []
    for page, out in PAGES.items():
        html, path = build(page), APP / out
        if check:
            if not path.exists() or path.read_text(encoding="utf-8") != html:
                old.append(out)
        else:
            path.write_text(html, encoding="utf-8")
            print(f"app/{out}: {len(html) / 1000:.0f} kB")
    if old:
        sys.exit(f"Not up to date: {', '.join(old)}. Run python app/build.py")


if __name__ == "__main__":
    main("--check" in sys.argv[1:])
