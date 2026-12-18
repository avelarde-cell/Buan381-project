"""Assemble index.html, the single-file activity, from the pieces in src/.

Run from the repository root:

    python scripts/build_page.py

It embeds the two cleaned data files, the style sheet, the JavaScript, and the
text of the two replication scripts, so the page needs no other file.
"""

import csv
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / "src"

REG_COLUMNS = ["sale_price", "gross_sqft", "land_sqft", "year_built", "borough"]
CLS_COLUMNS = ["default", "term_months", "amount_approved", "sba_portion", "employees",
               "jobs_created", "jobs_retained", "new_business", "real_estate",
               "urban_rural", "approval_year"]
TEXT_COLUMNS = {"borough", "urban_rural"}
SCRIPTS = ["core.js", "setup.js", "charts.js", "ui.js", "reg.js", "cls.js", "main.js"]


def read(path):
    return path.read_text(encoding="utf-8")


def columns(csv_name, keep):
    """Read a cleaned CSV into {column: [values]}, numbers as numbers."""
    with open(ROOT / "data" / "clean" / csv_name, newline="", encoding="utf-8") as handle:
        rows = list(csv.DictReader(handle))
    out = {}
    for name in keep:
        if name in TEXT_COLUMNS:
            out[name] = [r[name] for r in rows]
        else:
            out[name] = [float(r[name]) if "." in r[name] else int(r[name]) for r in rows]
    return out


def script_text(name):
    path = ROOT / "scripts" / name
    text = read(path) if path.exists() else "# " + name + " has not been written yet."
    # Keep the text from closing the <script> block it is stored in.
    return text.replace("</script", "<\\/script")


def main():
    data = {"reg": columns("nyc_home_sales.csv", REG_COLUMNS),
            "cls": columns("sba_loans.csv", CLS_COLUMNS)}
    js = "\n".join(read(SRC / name) for name in SCRIPTS)
    # The Node export lines are not needed in the browser.
    js = "\n".join(line for line in js.split("\n") if "typeof module !== 'undefined') module.exports" not in line)
    page = "\n".join([
        "<!DOCTYPE html>",
        '<html lang="en">',
        "<head>",
        '<meta charset="utf-8">',
        '<meta name="viewport" content="width=device-width, initial-scale=1">',
        "<title>Choosing a Predictive Model: Home Prices and Loan Defaults</title>",
        "<style>", read(SRC / "style.css"), "</style>",
        "</head>",
        "<body>",
        read(SRC / "body.html"),
        '<script type="text/plain" id="src-r">', script_text("replication.R"), "</script>",
        '<script type="text/plain" id="src-py">', script_text("replication.py"), "</script>",
        "<script>",
        "const DATA = " + json.dumps(data, separators=(",", ":")) + ";",
        js,
        "</script>",
        "</body>",
        "</html>",
        "",
    ])
    (ROOT / "index.html").write_text(page, encoding="utf-8", newline="\n")
    print("index.html written:", round(len(page.encode("utf-8")) / 1024), "KB")


if __name__ == "__main__":
    main()
