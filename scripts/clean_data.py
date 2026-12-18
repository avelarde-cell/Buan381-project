"""Build the cleaned data files from the untouched raw downloads.

Run from the repository root:

    python scripts/clean_data.py

Reads   data/raw/nyc-rolling-sales.csv      (NYC Department of Finance sales)
        data/raw/SBAcase.11.13.17.csv       (SBA loans case data set)
Writes  data/clean/nyc_home_sales.csv       (regression task)
        data/clean/sba_loans.csv            (classification task)

Uses only the Python standard library. Every step is counted and printed,
and the same steps are recorded in codebook.md.
"""

import csv
import random
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
RAW = ROOT / "data" / "raw"
CLEAN = ROOT / "data" / "clean"

SAMPLE_SEED = 381      # seed for the NYC random sample
SAMPLE_SIZE = 2500     # rows kept for the regression task
PRICE_MIN = 100_000    # below this, sales are mostly transfers, not market sales
PRICE_MAX = 5_000_000  # above this, a handful of mansions dominate the fit

BOROUGHS = {"2": "Bronx", "3": "Brooklyn", "4": "Queens", "5": "Staten Island"}
URBAN_RURAL = {"0": "Undefined", "1": "Urban", "2": "Rural"}


def to_number(text):
    """Return the value as a float, or None when it is blank or '-'."""
    try:
        return float(text.strip().replace(",", ""))
    except ValueError:
        return None


def step(log, label, before, after):
    """Record one cleaning step and how many rows it removed."""
    log.append((label, before - after, after))
    return after


def write_csv(path, header, rows):
    with open(path, "w", newline="", encoding="utf-8") as handle:
        writer = csv.writer(handle, lineterminator="\n")
        writer.writerow(header)
        writer.writerows(rows)


def clean_nyc():
    with open(RAW / "nyc-rolling-sales.csv", newline="", encoding="utf-8-sig") as handle:
        rows = list(csv.DictReader(handle))
    # Remember each row's position in the raw file (1 = first data row).
    for position, row in enumerate(rows, start=1):
        row["raw_row"] = position
    log = [("Raw file", 0, len(rows))]
    n = len(rows)

    # 1. One-family dwellings only: one kind of property, one kind of price.
    rows = [r for r in rows if r["BUILDING CLASS CATEGORY"].strip().startswith("01 ")]
    n = step(log, "Keep building class category 01, one family dwellings", n, len(rows))

    # 2. Exact duplicates (ignoring the unnamed index column and raw_row).
    seen, unique = set(), []
    for r in rows:
        key = tuple(v for k, v in r.items() if k not in ("", "raw_row"))
        if key not in seen:
            seen.add(key)
            unique.append(r)
    rows = unique
    n = step(log, "Drop exact duplicate rows", n, len(rows))

    # 3. Sale price must be recorded.
    rows = [r for r in rows if to_number(r["SALE PRICE"]) is not None]
    n = step(log, "Drop rows with no sale price ('-')", n, len(rows))

    # 4. Market sales only.
    rows = [r for r in rows if to_number(r["SALE PRICE"]) >= PRICE_MIN]
    n = step(log, f"Drop sale price below ${PRICE_MIN:,}", n, len(rows))
    rows = [r for r in rows if to_number(r["SALE PRICE"]) <= PRICE_MAX]
    n = step(log, f"Drop sale price above ${PRICE_MAX:,}", n, len(rows))

    # 5. Inputs must be recorded and positive.
    rows = [r for r in rows if (to_number(r["GROSS SQUARE FEET"]) or 0) > 0]
    n = step(log, "Drop missing or zero gross square feet", n, len(rows))
    rows = [r for r in rows if (to_number(r["LAND SQUARE FEET"]) or 0) > 0]
    n = step(log, "Drop missing or zero land square feet", n, len(rows))
    rows = [r for r in rows if (to_number(r["YEAR BUILT"]) or 0) >= 1800]
    n = step(log, "Drop year built missing, zero, or before 1800", n, len(rows))

    # 6. Manhattan has too few one-family sales to estimate a borough effect.
    rows = [r for r in rows if r["BOROUGH"] in BOROUGHS]
    n = step(log, "Drop Manhattan (borough 1)", n, len(rows))

    # 7. Seeded random sample so the page can embed and refit the data live.
    rng = random.Random(SAMPLE_SEED)
    keep = sorted(rng.sample(range(len(rows)), SAMPLE_SIZE))
    rows = [rows[i] for i in keep]
    n = step(log, f"Random sample of {SAMPLE_SIZE:,} rows, seed {SAMPLE_SEED}", n, len(rows))

    out = [
        [
            r["raw_row"],
            int(to_number(r["SALE PRICE"])),
            int(to_number(r["GROSS SQUARE FEET"])),
            int(to_number(r["LAND SQUARE FEET"])),
            int(to_number(r["YEAR BUILT"])),
            BOROUGHS[r["BOROUGH"]],
        ]
        for r in rows
    ]
    header = ["raw_row", "sale_price", "gross_sqft", "land_sqft", "year_built", "borough"]
    write_csv(CLEAN / "nyc_home_sales.csv", header, out)
    return log


def clean_sba():
    with open(RAW / "SBAcase.11.13.17.csv", newline="", encoding="utf-8-sig") as handle:
        rows = list(csv.DictReader(handle))
    log = [("Raw file", 0, len(rows))]
    n = len(rows)

    # 1. New-versus-existing business must be recorded (1 = existing, 2 = new).
    rows = [r for r in rows if r["NewExist"] in ("1", "2")]
    n = step(log, "Drop rows where NewExist is blank or 0", n, len(rows))

    # Columns are selected by name below; everything else is dropped,
    # including the outcome-revealing columns listed in the codebook.
    out = [
        [
            r["LoanNr_ChkDgt"],
            int(r["Default"]),
            int(r["Term"]),
            int(r["GrAppv"]),
            float(r["Portion"]),
            int(r["NoEmp"]),
            int(r["CreateJob"]),
            int(r["RetainedJob"]),
            1 if r["NewExist"] == "2" else 0,
            int(r["RealEstate"]),
            URBAN_RURAL[r["UrbanRural"]],
            int(r["ApprovalFY"]),
        ]
        for r in rows
    ]
    header = [
        "loan_id", "default", "term_months", "amount_approved", "sba_portion",
        "employees", "jobs_created", "jobs_retained", "new_business",
        "real_estate", "urban_rural", "approval_year",
    ]
    write_csv(CLEAN / "sba_loans.csv", header, out)
    return log


def report(title, log):
    print(title)
    for label, dropped, remaining in log:
        print(f"  {label:<55} dropped {dropped:>6,}  remaining {remaining:>6,}")
    print()


if __name__ == "__main__":
    CLEAN.mkdir(parents=True, exist_ok=True)
    report("NYC home sales (regression)", clean_nyc())
    report("SBA loans (classification)", clean_sba())
