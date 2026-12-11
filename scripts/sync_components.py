#!/usr/bin/env python3
"""Sync shared HTML components and BibTeX files into static pages.

Run `python scripts/sync_components.py` whenever components/*.html or
assets/citations/*.bib are edited. Pre-inlining components eliminates
runtime fetch latency, avoids layout shift (CLS), lets `position: sticky`
on `<nav>` work natively, and keeps pages readable without JavaScript.
"""

import html
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
COMPONENTS = ROOT / "components"
CITATIONS = ROOT / "assets" / "citations"

PAGES = [
    "index.html",
    "publications.html",
    "internship.html",
    "education.html",
    "awards.html",
    "friends.html",
    "interests.html",
    "ktv.html",
    "douban.html",
]


def load_component(name: str) -> str:
    return (COMPONENTS / f"{name}.html").read_text(encoding="utf-8").strip()


def indent_block(text: str, prefix: str) -> str:
    return "\n".join(prefix + line if line else "" for line in text.splitlines())


def mark_active_nav(nav_html: str, page_name: str) -> str:
    pattern = rf'(<a\s+href="{re.escape(page_name)}")(\s*>)'
    return re.sub(pattern, r'\1 class="active" aria-current="page"\2', nav_html, count=1)


def sync_component(content: str, name: str, snippet: str) -> str:
    marker_re = re.compile(
        rf"(?P<indent>[ \t]*)<!-- component:{name} -->.*?<!-- /component:{name} -->",
        re.DOTALL,
    )
    if marker_re.search(content):
        def repl(m: re.Match) -> str:
            ind = m.group("indent")
            body = indent_block(snippet, ind)
            return f"{ind}<!-- component:{name} -->\n{body}\n{ind}<!-- /component:{name} -->"
        return marker_re.sub(repl, content, count=1)

    div_re = re.compile(rf'(?P<indent>[ \t]*)<div id="{name}-container"></div>')
    if div_re.search(content):
        def repl_div(m: re.Match) -> str:
            ind = m.group("indent")
            body = indent_block(snippet, ind)
            return f"{ind}<!-- component:{name} -->\n{body}\n{ind}<!-- /component:{name} -->"
        return div_re.sub(repl_div, content, count=1)

    return content


def sync_bibtex(content: str) -> str:
    bib_re = re.compile(
        r"(<!-- bibtex:(?P<slug>[a-z0-9-]+) -->).*?(<!-- /bibtex:(?P=slug) -->)",
        re.DOTALL,
    )

    def repl(m: re.Match) -> str:
        slug = m.group("slug")
        bib_path = CITATIONS / f"{slug}.bib"
        if not bib_path.exists():
            return m.group(0)
        escaped = html.escape(bib_path.read_text(encoding="utf-8").strip(), quote=True)
        return f"{m.group(1)}{escaped}\n{m.group(3)}"

    return bib_re.sub(repl, content)


def main() -> None:
    header_html = load_component("header")
    nav_html = load_component("nav")
    footer_html = load_component("footer")

    updated = 0
    for page_name in PAGES:
        path = ROOT / page_name
        if not path.exists():
            continue
        original = path.read_text(encoding="utf-8")
        text = original

        text = sync_component(text, "header", header_html)
        text = sync_component(text, "nav", mark_active_nav(nav_html, page_name))
        text = sync_component(text, "footer", footer_html)

        if page_name == "publications.html":
            text = sync_bibtex(text)

        if text != original:
            path.write_text(text, encoding="utf-8", newline="\n")
            updated += 1
            print(f"synced {page_name}")

    print(f"Done ({updated} file(s) updated).")


if __name__ == "__main__":
    main()
