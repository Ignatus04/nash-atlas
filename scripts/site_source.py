"""Bundle local assets in the order declared by site/index.html."""
import re
from pathlib import Path


def read_site(directory):
    root = Path(directory)
    html = (root / "index.html").read_text(encoding="utf-8")
    for tag, pattern in (
        ("style", r'<link rel="stylesheet" href="(css/[a-z-]+[.]css)">'),
        ("script", r'<script src="(js/[a-z-]+[.]js)"></script>'),
    ):
        paths = re.findall(pattern, html)
        if not paths:
            raise ValueError(f"No local {tag} assets in index.html")
        parts = [(root / path).read_text(encoding="utf-8") for path in paths]
        if tag == "script":
            strict = '"use strict";\n'
            parts = [strict] + [part.removeprefix(strict) for part in parts]
        bundle = f"<{tag}>\n" + "".join(parts) + f"</{tag}>"
        html = re.sub("(?:" + pattern + r"\n)+", lambda _: bundle + "\n", html, count=1)
    return html
