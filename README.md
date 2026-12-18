# buan381-project

BUAN / ECON 381 project: **Leveraging AI to Build an Interactive Predictive Analytics Experience**.

One self-contained interactive HTML activity (`index.html`) that teaches a reader how to select a predictive model, using two datasets:

| Task | Output | Dataset | Status |
| --- | --- | --- | --- |
| Regression | Home sale price (USD) | [NYC Property Sales](https://www.kaggle.com/datasets/new-york-city/nyc-property-sales), NYC Department of Finance rolling sales, Sept 2016 to Aug 2017 | Approved; data cleaned |
| Classification | Loan default (1 = charged off, 0 = paid in full) | [SBA Loans Case Data Set](https://www.kaggle.com/datasets/larsen0966/sba-loans-case-data-set), U.S. Small Business Administration loans to California real estate and rental/leasing businesses | Approved; data cleaned |

Both tasks live in this one repository and in the one page, as the instructions require.

## Instructions

The full assignment is in [`docs/`](docs/):

- [`docs/project-instructions.md`](docs/project-instructions.md): Markdown copy, with the example screenshots in `docs/img/`
- [`docs/project-instructions.html`](docs/project-instructions.html): the original file as distributed

## Layout

```text
buan381-project/
  index.html        the interactive activity (served by GitHub Pages); built, do not edit by hand
  README.md         this file
  codebook.md       data sources and every cleaning step
  prompt-log.md     the prompts that produced the final page
  data/
    raw/            untouched downloads
    clean/          cleaned .csv files embedded in the page, and the exported partitions
  scripts/
    clean_data.py       raw data -> cleaned data
    build_page.py       src/ + cleaned data + scripts -> index.html
    replication.py      reproduces every number on the page (Python)
    replication.R       the same in R
    page_defaults.csv   the page's values at the default settings
  src/              the page's source: markup, styles, and JavaScript
  tools/            Node helpers that run the page's own calculations outside the browser
  docs/             project instructions
```

## The models

| Task | Candidates | Selected on | Reported on |
| --- | --- | --- | --- |
| Regression (sale price, $ thousands) | Polynomials of degree 1 to 4 and a natural cubic spline in gross square feet; a linear model and k-nearest neighbors (k = 10) on all inputs | Cross-validated RMSE | Holdout RMSE |
| Classification (default) | Linear probability model, logit, probit, and a classification tree (depth 3), all on the same ten input columns | Cross-validated accuracy at the 50% threshold | Holdout accuracy and AUC |

Defaults: seed 381, 70% training share, K = 5 folds.

## Rebuilding

```text
python scripts/clean_data.py      # data/raw -> data/clean (standard library only)
node tools/dump_defaults.js       # page calculations -> scripts/page_defaults.csv and the partition files
python scripts/build_page.py      # everything -> index.html
```

`clean_data.py` prints the row count after every cleaning step; the same steps are recorded in [`codebook.md`](codebook.md). `index.html` is a single self-contained file: the data, styles, scripts, and the text of both replication scripts are embedded, and it opens offline by double-clicking.

## Running the replication scripts

Both scripts load the cleaned data and the partition exported from the page (`data/clean/partition_*.csv`, the same files the page's *Download partition* buttons produce at the default settings), reproduce every coefficient and error the page shows, and print a table of script value, page value, and difference, flagging anything that differs beyond three significant digits.

```text
python scripts/replication.py     # needs numpy
Rscript scripts/replication.R     # base R only
```

Run both from the repository root. Both scripts reproduce all 351 values with nothing flagged (Python 3.13 with numpy; R 4.6.2, run 2026-12-15). The R script is a line-for-line counterpart of the Python one.
