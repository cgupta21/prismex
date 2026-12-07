#!/usr/bin/env python3
"""Independent structure/content validator for Phase 13E.

Uses only the Python standard library so it does not share parsing or ZIP
handling code with the browser converters.
"""
import csv
import json
import sys
import zipfile
import xml.etree.ElementTree as ET
from html.parser import HTMLParser

NS_W = {
    "w": "http://schemas.openxmlformats.org/wordprocessingml/2006/main",
}
NS_S = {
    "s": "http://schemas.openxmlformats.org/spreadsheetml/2006/main",
}
NS_C = {
    "c": "urn:oasis:names:tc:opendocument:xmlns:container",
}
NS_OPF = {
    "opf": "http://www.idpf.org/2007/opf",
    "dc": "http://purl.org/dc/elements/1.1/",
}


class HtmlCollector(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.tags = []
        self.text_parts = []
        self.blocked = []

    def handle_starttag(self, tag, attrs):
        self.tags.append(tag)
        if tag in ("script", "iframe", "object", "embed"):
            self.blocked.append(tag)

    def handle_data(self, data):
        if data:
            self.text_parts.append(data)


def xml_error(zf, name):
    try:
        ET.fromstring(zf.read(name))
        return None
    except Exception as exc:  # noqa: BLE001 - report exact parser error
        return f"{name}: {exc}"


def all_xml_ok(zf):
    errors = []
    for name in zf.namelist():
        if name.endswith(".xml") or name.endswith(".opf") or name.endswith(".xhtml"):
            err = xml_error(zf, name)
            if err:
                errors.append(err)
    return errors


def validate_docx(path):
    with zipfile.ZipFile(path) as zf:
        names = zf.namelist()
        required = ["[Content_Types].xml", "_rels/.rels", "word/document.xml"]
        missing = [name for name in required if name not in names]
        xml_errors = all_xml_ok(zf)
        paragraphs = []
        if "word/document.xml" in names:
            root = ET.fromstring(zf.read("word/document.xml"))
            for p in root.findall(".//w:p", NS_W):
                paragraphs.append(
                    "".join((t.text or "") for t in p.findall(".//w:t", NS_W))
                )
        return {
            "kind": "docx",
            "names": names,
            "missing": missing,
            "xmlErrors": xml_errors,
            "paragraphs": paragraphs,
            "text": "\n\n".join(p for p in paragraphs if p),
        }


def validate_xlsx(path):
    with zipfile.ZipFile(path) as zf:
        names = zf.namelist()
        required = [
            "[Content_Types].xml",
            "_rels/.rels",
            "xl/workbook.xml",
            "xl/worksheets/sheet1.xml",
        ]
        missing = [name for name in required if name not in names]
        xml_errors = all_xml_ok(zf)

        shared = []
        if "xl/sharedStrings.xml" in names:
            sst = ET.fromstring(zf.read("xl/sharedStrings.xml"))
            for si in sst.findall("s:si", NS_S):
                shared.append(
                    "".join(
                        (t.text or "")
                        for t in si.iter(
                            "{http://schemas.openxmlformats.org/spreadsheetml/2006/main}t"
                        )
                    )
                )

        rows = []
        refs = []
        cell_meta = []
        formula_cells = []
        if "xl/worksheets/sheet1.xml" in names:
            sheet = ET.fromstring(zf.read("xl/worksheets/sheet1.xml"))
            row_els = sheet.findall(".//s:row", NS_S)
            for row_el in row_els:
                cells = []
                refs_in_row = []
                meta_in_row = []
                for cell in row_el.findall("s:c", NS_S):
                    ref = cell.get("r") or ""
                    refs_in_row.append(ref)
                    letters = "".join(ch for ch in ref if ch.isalpha())
                    col = 0
                    for ch in letters:
                        col = col * 26 + (ord(ch) - 64)
                    col -= 1
                    while len(cells) <= col:
                        cells.append("")

                    cell_type = cell.get("t")
                    value = ""
                    if cell_type == "s":
                        v = cell.find("s:v", NS_S)
                        idx = int(v.text) if v is not None and v.text else -1
                        value = shared[idx] if 0 <= idx < len(shared) else ""
                    elif cell_type == "inlineStr":
                        is_el = cell.find("s:is", NS_S)
                        if is_el is not None:
                            value = "".join(
                                (t.text or "")
                                for t in is_el.iter(
                                    "{http://schemas.openxmlformats.org/spreadsheetml/2006/main}t"
                                )
                            )
                    else:
                        v = cell.find("s:v", NS_S)
                        value = v.text if v is not None and v.text is not None else ""

                    if cell.find("s:f", NS_S) is not None:
                        formula_cells.append(ref)

                    cells[col] = value
                    meta_in_row.append(
                        {"ref": ref, "type": cell_type or "n", "value": value}
                    )
                rows.append(cells)
                refs.append(refs_in_row)
                cell_meta.append(meta_in_row)

        return {
            "kind": "xlsx",
            "names": names,
            "missing": missing,
            "xmlErrors": xml_errors,
            "sharedStrings": shared,
            "rows": rows,
            "refs": refs,
            "cellMeta": cell_meta,
            "formulaCells": formula_cells,
        }


def validate_epub(path):
    with zipfile.ZipFile(path) as zf:
        infos = zf.infolist()
        names = zf.namelist()
        first = infos[0] if infos else None
        mimetype_bytes = zf.read("mimetype") if "mimetype" in names else b""
        xml_errors = all_xml_ok(zf)
        rootfile = None
        manifest = []
        spine = []
        chapter_texts = []
        chapter_tags = []

        if "META-INF/container.xml" in names:
            container = ET.fromstring(zf.read("META-INF/container.xml"))
            root = container.find(".//c:rootfile", NS_C)
            if root is not None:
                rootfile = root.get("full-path")

        if rootfile and rootfile in names:
            opf = ET.fromstring(zf.read(rootfile))
            for item in opf.findall(".//opf:manifest/opf:item", NS_OPF):
                manifest.append(
                    {
                        "id": item.get("id"),
                        "href": item.get("href"),
                        "mediaType": item.get("media-type"),
                    }
                )
            for itemref in opf.findall(".//opf:spine/opf:itemref", NS_OPF):
                spine.append(itemref.get("idref"))

            opf_dir = rootfile.rsplit("/", 1)[0] + "/" if "/" in rootfile else ""
            by_id = {item["id"]: item for item in manifest}
            for idref in spine:
                item = by_id.get(idref)
                if not item:
                    continue
                chapter_path = opf_dir + item["href"]
                if chapter_path not in names:
                    continue
                chapter_xml = zf.read(chapter_path)
                chapter = ET.fromstring(chapter_xml)
                chapter_texts.append(" ".join(" ".join(chapter.itertext()).split()))
                chapter_tags.append(
                    [node.tag.rsplit("}", 1)[-1] for node in chapter.iter()]
                )

        return {
            "kind": "epub",
            "names": names,
            "xmlErrors": xml_errors,
            "mimetype": {
                "name": first.filename if first else None,
                "first": bool(first and first.filename == "mimetype"),
                "stored": bool(first and first.compress_type == zipfile.ZIP_STORED),
                "content": mimetype_bytes.decode("ascii", "replace"),
            },
            "hasContainer": "META-INF/container.xml" in names,
            "rootfile": rootfile,
            "manifest": manifest,
            "spine": spine,
            "chapterTexts": chapter_texts,
            "chapterTags": chapter_tags,
        }


def validate_delimited(path, delimiter):
    with open(path, "r", encoding="utf-8-sig", newline="") as fh:
        reader = csv.reader(fh, delimiter=delimiter)
        rows = list(reader)
    return {"kind": "delimited", "rows": rows}


def validate_text(path):
    with open(path, "r", encoding="utf-8", errors="strict") as fh:
        text = fh.read()
    return {"kind": "text", "text": text}


def validate_json(path):
    with open(path, "r", encoding="utf-8") as fh:
        data = json.load(fh)
    return {"kind": "json", "data": data}


def validate_html(path):
    with open(path, "r", encoding="utf-8") as fh:
        html = fh.read()
    collector = HtmlCollector()
    collector.feed(html)
    collector.close()
    return {
        "kind": "html",
        "tags": collector.tags,
        "blocked": collector.blocked,
        "text": " ".join("".join(collector.text_parts).split()),
    }


def main():
    kind = sys.argv[1]
    path = sys.argv[2]
    if kind == "docx":
        result = validate_docx(path)
    elif kind == "xlsx":
        result = validate_xlsx(path)
    elif kind == "epub":
        result = validate_epub(path)
    elif kind == "csv":
        result = validate_delimited(path, ",")
    elif kind == "tsv":
        result = validate_delimited(path, "\t")
    elif kind == "text":
        result = validate_text(path)
    elif kind == "json":
        result = validate_json(path)
    elif kind == "html":
        result = validate_html(path)
    else:
        raise SystemExit(f"unknown kind: {kind}")
    print(json.dumps(result))


if __name__ == "__main__":
    main()
