
"""Read HTML into the node format used by the browser and CLI import engine."""
import json
import sys
from html.parser import HTMLParser


VOID = set("area base br col embed hr img input link meta param source track wbr".split())
HEAD = set("base link meta title style script".split())
BLOCK = set("article aside blockquote div dl fieldset figure footer form h1 h2 h3 h4 h5 h6 header hr main nav ol p pre section table ul".split())


def node(name, attrs=()):
    return {"name": name, "attrs": {key: value or "" for key, value in attrs}, "children": []}


class Tree(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.root = node("document")
        self.stack = [self.root]

    def close_at(self, tags, boundaries):
        for index in range(len(self.stack) - 1, 0, -1):
            tag = self.stack[index]["name"]
            if tag in tags:
                del self.stack[index:]
                return
            if tag in boundaries:
                return

    def handle_starttag(self, tag, attrs):
        if tag in BLOCK:
            self.close_at({"p"}, {"table", "svg", "td", "form"})
        if tag in {"li", "dt", "dd"}:
            self.close_at({tag} if tag == "li" else {"dt", "dd"}, {"ul", "ol", "dl"})
        if tag in {"td", "th", "tr"}:
            self.close_at({"td", "th"} if tag != "tr" else {"tr"}, {"table"})
        entry = node(tag, attrs)
        self.stack[-1]["children"].append(entry)
        if tag not in VOID:
            if len(self.stack) >= 245:
                raise ValueError("HTML 元素嵌套过深")
            self.stack.append(entry)

    def handle_startendtag(self, tag, attrs):
        before = len(self.stack)
        self.handle_starttag(tag, attrs)
        if tag not in VOID and self.stack[-1]["name"] == tag and len(self.stack) <= before + 1:
            self.stack.pop()

    def handle_endtag(self, tag):
        self.close_at({tag}, set())

    def handle_data(self, data):
        if data:
            siblings = self.stack[-1]["children"]
            if siblings and "text" in siblings[-1]:
                siblings[-1]["text"] += data
            else:
                siblings.append({"text": data})


def inner_text(entry):
    return entry["text"] if "text" in entry else "".join(map(inner_text, entry["children"]))


def parse(source):
    parser = Tree()
    parser.feed(source)
    parser.close()
    nodes = parser.root["children"]
    html = next((entry for entry in nodes if entry.get("name") == "html"), None)
    if html:
        nodes = html["children"]
    head = next((entry for entry in nodes if entry.get("name") == "head"), None)
    body = next((entry for entry in nodes if entry.get("name") == "body"), None)
    head_nodes = head["children"] if head else nodes
    title = next((inner_text(entry) for entry in head_nodes if entry.get("name") == "title"), "")
    base = next((entry["attrs"].get("href", "") for entry in head_nodes if entry.get("name") == "base"), "")
    summary = next((entry["attrs"].get("content", "") for entry in head_nodes
                    if entry.get("name") == "meta" and entry["attrs"].get("name", "").lower() == "description"), "")
    children = body["children"] if body else [entry for entry in nodes if entry.get("name") not in HEAD | {"head"}]
    export = next((entry for entry in children if "data-wenxu-body" in entry.get("attrs", {})), None)
    if export:
        children = export["children"]
    return {"title": title, "summary": summary, "base": base, "children": children}


if __name__ == "__main__":
    sys.stdin.reconfigure(encoding="utf-8")
    sys.stdout.reconfigure(encoding="utf-8")
    request = json.load(sys.stdin)
    json.dump([parse(source) for source in request], sys.stdout, ensure_ascii=False, separators=(",", ":"))

