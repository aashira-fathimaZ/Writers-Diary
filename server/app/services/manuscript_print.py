from html import escape

from app.models import Document


def render_node(node: dict) -> str:
    """Convert saved editor content into printable HTML."""
    kind = node.get("type")
    attrs = node.get("attrs") or {}

    if kind == "text":
        text = escape(node.get("text", ""))
        mark_tags = {
            "bold": "strong",
            "italic": "em",
            "underline": "u",
            "strike": "s",
            "code": "code",
        }
        for mark in node.get("marks") or []:
            tag = mark_tags.get(mark.get("type"))
            if tag:
                text = f"<{tag}>{text}</{tag}>"
        return text

    if kind == "hardBreak":
        return "<br>"

    if kind == "horizontalRule":
        return "<hr>"

    body = "".join(render_node(child) for child in node.get("content") or [])

    if kind in {"paragraph", "heading"}:
        tag = "p"
        if kind == "heading":
            level = attrs.get("level", 1)
            tag = f"h{level}" if type(level) is int and 1 <= level <= 6 else "h1"

        alignment = attrs.get("textAlign")
        style = (
            f' style="text-align: {alignment}"'
            if alignment in ("left", "center", "right", "justify")
            else ""
        )
        return f"<{tag}{style}>{body or '<br>'}</{tag}>"

    if kind == "orderedList":
        start = attrs.get("start", 1)
        start_attr = f' start="{start}"' if type(start) is int else ""
        return f"<ol{start_attr}>{body}</ol>"

    if kind == "codeBlock":
        return f"<pre><code>{body}</code></pre>"

    tags = {
        "bulletList": "ul",
        "listItem": "li",
        "blockquote": "blockquote",
    }
    tag = tags.get(kind)
    if tag:
        return f"<{tag}>{body}</{tag}>"

    return body


PRINT_CSS = """
@page {
    size: auto;
    margin: 20mm;
}

* { box-sizing: border-box; }

body {
    margin: 0;
    background: #f5f2ea;
    color: #27231e;
    font: 12pt/1.55 Georgia, "Times New Roman", serif;
}

.print-help, main {
    max-width: 800px;
    margin: 20px auto;
    padding: 0 24px;
}

.print-help { font: 15px/1.5 system-ui, sans-serif; }

main {
    background: white;
    padding: 48px;
    overflow-wrap: anywhere;
}

h1, h2, h3, h4, h5, h6 { line-height: 1.2; }
p { margin: 0 0 0.8em; }
blockquote { margin: 1em 0 1em 1.5em; }
pre { white-space: pre-wrap; }
li > p { margin-bottom: 0.25em; }

@media print {
    body { background: white; color: black; }
    .print-help { display: none; }
    main { max-width: none; margin: 0; padding: 0; }
    .new-page { break-before: page; }
    h1, h2, h3, h4, h5, h6 { break-after: avoid; }
    p { widows: 3; orphans: 3; }
}
"""


def render_manuscript_print(title: str, documents: list[Document]) -> str:
    safe_title = escape(title)
    sections = [f"<h1>{safe_title}</h1>"]
    seen_chapter = False

    for document in documents:
        kind = document.document_type
        page_class = ' class="new-page"' if kind == "chapter" and seen_chapter else ""
        sections.append(f"<h2{page_class}>{escape(document.title)}</h2>")

        if kind == "chapter":
            seen_chapter = True

        if kind != "folder" and document.content:
            sections.append(render_node(document.content))

    return f"""<!doctype html>
<html lang="en">
<head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title>{safe_title}</title>
    <style>{PRINT_CSS}</style>
</head>
<body>
    <p class="print-help">
        Press Ctrl+P (Mac: Command+P), then choose Print or Save as PDF.
    </p>
    <main>{"".join(sections)}</main>
</body>
</html>"""