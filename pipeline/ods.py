"""Minimal reader for OpenDocument spreadsheets (.ods), standard library only.

ORR publishes its official statistics tables as .ods files. This reads every
sheet into a list of rows (lists of cell values), which is all we need.
"""
import zipfile
import xml.etree.ElementTree as ET

NS = {
    "table": "urn:oasis:names:tc:opendocument:xmlns:table:1.0",
    "office": "urn:oasis:names:tc:opendocument:xmlns:office:1.0",
    "text": "urn:oasis:names:tc:opendocument:xmlns:text:1.0",
}
T = "{%s}" % NS["table"]
O = "{%s}" % NS["office"]
X = "{%s}" % NS["text"]

# Guard against files that repeat empty rows/columns millions of times.
MAX_REPEAT = 500


def _cell_value(cell):
    vtype = cell.get(O + "value-type")
    if vtype in ("float", "percentage", "currency"):
        v = float(cell.get(O + "value"))
        return int(v) if v.is_integer() else v
    if vtype == "date":
        return cell.get(O + "date-value")
    parts = []
    for p in cell.iter(X + "p"):
        parts.append("".join(p.itertext()))
    text = "\n".join(parts).strip()
    return text if text else None


def read_ods(path):
    """Return {sheet_name: [[cell, ...], ...]} with trailing blanks trimmed."""
    with zipfile.ZipFile(path) as z:
        root = ET.fromstring(z.read("content.xml"))
    sheets = {}
    for table in root.iter(T + "table"):
        rows = []
        for row in table.iter(T + "table-row"):
            cells = []
            for cell in row:
                if cell.tag not in (T + "table-cell", T + "covered-table-cell"):
                    continue
                rep = min(int(cell.get(T + "number-columns-repeated", "1")), MAX_REPEAT)
                cells.extend([_cell_value(cell)] * rep)
            while cells and cells[-1] is None:
                cells.pop()
            rrep = min(int(row.get(T + "number-rows-repeated", "1")), MAX_REPEAT)
            rows.extend([cells] * rrep if cells else [[]] * rrep)
        while rows and not rows[-1]:
            rows.pop()
        sheets[table.get(T + "name")] = rows
    return sheets
