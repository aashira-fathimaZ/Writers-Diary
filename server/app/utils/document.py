def extract_text(node: dict) -> str:

    node_type = node.get("type")

    if node_type == "text":
        return node.get("text", "")

    if node_type == "hardBreak":
        return "\n"

    children = node.get("content", [])

    separator = "" if node_type in {
        "paragraph",
        "heading"
    } else "\n"

    return separator.join(
        extract_text(child)
        for child in children
    )


def count_words(content: dict) -> int:

    text = extract_text(content)

    return len(text.split())