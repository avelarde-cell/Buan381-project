# Codebook

Data sources and every cleaning step, recorded as the work happens.

## Regression dataset

- **Prediction problem:** Predict the sale price of a home from its size, age, and location in order to set a realistic asking price before a one-family home is listed.
- **Source (URL):** <https://www.kaggle.com/datasets/new-york-city/nyc-property-sales>, a copy of the NYC Department of Finance Rolling Sales files.
- **Collected by / when / how:** New York City Department of Finance. Administrative record of every building or building unit sold in the five boroughs, sale dates 2016-09-01 to 2017-08-31. Variable dictionary: the Department of Finance [Glossary of Terms](http://www1.nyc.gov/assets/finance/downloads/pdf/07pdf/glossary_rsf071607.pdf) and [Building Classifications Glossary](http://www1.nyc.gov/assets/finance/jump/hlpbldgcode.html).
- **License / redistribution:** CC0: Public Domain (as listed on Kaggle).
- **One row represents:** One recorded sale of a building or building unit.
- **Raw file:** `data/raw/nyc-rolling-sales.csv`, downloaded 2026-12-14, SHA-256 `97228c77c1558c70cac0d8949556fd6dc43d70d8deebc66d6333d76e5ee817be`.
- **Rows × columns (raw → cleaned):** 84,548 × 22 → 2,500 × 6 (`data/clean/nyc_home_sales.csv`, built by `scripts/clean_data.py`)

### Raw data notes (before cleaning)

- `SALE PRICE` is `-` (missing) in 14,561 rows and 0 in 10,228 rows; zero and near-zero prices are deed transfers, not market sales.
- `GROSS SQUARE FEET` is missing in 27,612 rows and 0 in 11,417; `LAND SQUARE FEET` is missing in 26,252 and 0 in 10,326.
- 765 rows are exact duplicates of an earlier row once the unnamed index column is ignored.
- `BOROUGH`, `ZIP CODE`, `BLOCK`, `LOT`, and the tax class columns are codes stored as numbers; they are categorical.

### Variables

| Name | Role | Type | Units | Definition |
| --- | --- | --- | --- | --- |
| `raw_row` | Identifier | Integer | None | Position of the sale in the raw file (1 = first data row). Not an input. |
| `sale_price` | Output | Numeric | U.S. dollars | Price paid for the property (raw `SALE PRICE`). |
| `gross_sqft` | Input (key input) | Numeric | Square feet | Total floor area of the building (raw `GROSS SQUARE FEET`). Correlation with `sale_price`: 0.535, the highest of the numeric inputs. |
| `land_sqft` | Input | Numeric | Square feet | Area of the lot (raw `LAND SQUARE FEET`). Correlation with `sale_price`: 0.320. |
| `year_built` | Input | Numeric | Calendar year | Year the building was constructed (raw `YEAR BUILT`). Correlation with `sale_price`: −0.104. |
| `borough` | Input | Categorical, 4 levels | None | Bronx, Brooklyn, Queens, or Staten Island (raw `BOROUGH` codes 2, 3, 4, 5). Stored as a number in the raw file but entered as indicator variables, because the codes have no order. |

### Cleaning log

| # | Step | Rows affected | Reason |
| --- | --- | --- | --- |
| 1 | Keep `BUILDING CLASS CATEGORY` = "01 ONE FAMILY DWELLINGS" | 66,313 dropped, 18,235 remain | One property type, so price means the same thing in every row. Condos, co-ops, and commercial buildings mostly lack square footage. |
| 2 | Drop exact duplicate rows (all columns except the unnamed index) | 128 dropped, 18,107 remain | The same sale recorded twice. |
| 3 | Drop rows where `SALE PRICE` is `-` | 3,704 dropped, 14,403 remain | Output not recorded. |
| 4 | Drop `SALE PRICE` below $100,000 | 1,891 dropped, 12,512 remain | $0 and token prices are deed transfers between parties, not market sales. |
| 5 | Drop `SALE PRICE` above $5,000,000 | 69 dropped, 12,443 remain | A few mansions sit far outside the market the model is meant for. |
| 6 | Drop missing or zero `GROSS SQUARE FEET` | 76 dropped, 12,367 remain | Key input not recorded. |
| 7 | Drop missing or zero `LAND SQUARE FEET` | 0 dropped, 12,367 remain | Input not recorded (none left after the earlier steps). |
| 8 | Drop `YEAR BUILT` missing, zero, or before 1800 | 1 dropped, 12,366 remain | Input not recorded. |
| 9 | Drop Manhattan (`BOROUGH` = 1) | 28 dropped, 12,338 remain | Too few one-family sales to estimate a borough effect. |
| 10 | Random sample of 2,500 rows without replacement, seed 381 | 9,838 dropped, 2,500 remain | Keeps the page small enough to embed the data and re-estimate every model live. |
| 11 | Rename columns; recode `BOROUGH` codes to names; keep 6 columns | 0 | Readable names. Address, block, lot, ZIP code, and the other columns are not used. |

### Leakage check

Variables removed because they would not be known at the moment of prediction: none. Size, lot, age, and borough are all known before a home is listed. `SALE DATE` is not used as an input.

## Classification dataset

- **Prediction problem:** Predict whether a loan defaults from what is known at approval in order to decide whether a lender should approve the loan.
- **Source (URL):** <https://www.kaggle.com/datasets/larsen0966/sba-loans-case-data-set>, a copy of the "SBA Case" file published with Li, Mickel and Taylor (2018), "Should This Loan be Approved or Denied?", _Journal of Statistics Education_ 26(1).
- **Collected by / when / how:** U.S. Small Business Administration loan database (administrative records, 1987 to 2014). This file is the authors' subset: loans to California businesses in NAICS sector 53, Real Estate and Rental and Leasing. Variable dictionary: the documentation published with the article.
- **License / redistribution:** CC0: Public Domain (as listed on Kaggle).
- **One row represents:** One SBA-guaranteed loan.
- **Raw file:** `data/raw/SBAcase.11.13.17.csv`, downloaded 2026-12-14, SHA-256 `3fc1a6519ae8450cbf6721c9f37797224d77c755b5b52baf58ee046478f8932b`.
- **Rows × columns (raw → cleaned):** 2,102 × 35 → 2,100 × 12 (`data/clean/sba_loans.csv`, built by `scripts/clean_data.py`)
- **Class balance (share of the less common class, must be at least 20%):** 686 defaults of 2,100 loans, 32.7%. Predicting "no default" for every loan is right 67.3% of the time.

### Raw data notes (before cleaning)

- `Default` is the output and is the same information as `MIS_Status` (`CHGOFF` = 1, `P I F` = 0).
- `Selected` is the article authors' own training/testing flag, not a loan characteristic.
- `ApprovalDate`, `DisbursementDate`, `ChgOffDate` and `xx` are dates stored as day counts.
- `NAICS`, `Zip`, `FranchiseCode`, `UrbanRural` and `NewExist` are codes stored as numbers; they are categorical.
- `Name` holds borrower names, some of them individuals.

### Variables

| Name | Role | Type | Units | Definition |
| --- | --- | --- | --- | --- |
| `loan_id` | Identifier | Integer | None | SBA loan number (raw `LoanNr_ChkDgt`). Not an input. |
| `default` | Output | Binary | 0/1 | 1 = loan charged off, 0 = paid in full (raw `Default`). |
| `term_months` | Input | Numeric | Months | Length of the loan (raw `Term`). See the caveat under the leakage check. |
| `amount_approved` | Input | Numeric | U.S. dollars | Gross loan amount approved by the bank (raw `GrAppv`). |
| `sba_portion` | Input | Numeric | Share, 0 to 1 | Share of the loan guaranteed by the SBA (raw `Portion`). |
| `employees` | Input | Numeric | People | Number of employees of the business (raw `NoEmp`). |
| `jobs_created` | Input | Numeric | Jobs | Jobs the borrower expected to create (raw `CreateJob`). |
| `jobs_retained` | Input | Numeric | Jobs | Jobs the borrower expected to retain (raw `RetainedJob`). |
| `new_business` | Input | Binary | 0/1 | 1 = business two years old or less, 0 = existing business (raw `NewExist` 2 and 1). |
| `real_estate` | Input | Binary | 0/1 | 1 = loan backed by real estate, defined by the article's authors as a term of 240 months or more (raw `RealEstate`). |
| `urban_rural` | Input | Categorical, 3 levels | None | Urban, Rural, or Undefined (raw `UrbanRural` codes 1, 2, 0). Stored as a number in the raw file but entered as indicator variables. |
| `approval_year` | Descriptive | Numeric | Fiscal year | Fiscal year the loan was approved (raw `ApprovalFY`). Kept for description; a calendar year cannot help score a future loan. |

### Cleaning log

| # | Step | Rows affected | Reason |
| --- | --- | --- | --- |
| 1 | Drop rows where `NewExist` is blank or 0 | 2 dropped, 2,100 remain | New-versus-existing status not recorded. |
| 2 | Recode `NewExist` to `new_business` (2 → 1, 1 → 0) and `UrbanRural` codes to names | 0 | Readable 0/1 and category names. |
| 3 | Drop the leakage columns listed below | 0 | Not known at approval. |
| 4 | Drop `Name`, `City`, `State`, `Zip`, `Bank`, `BankState`, `NAICS`, `FranchiseCode`, `RevLineCr`, `LowDoc`, `ApprovalDate`, `SBA_Appv`, `New`, `daysterm` | 0 | Identifiers and names (`Name` includes individuals), a constant (`State`), categories with too many levels or undocumented codes, and duplicates of kept variables. |
| 5 | Rename the remaining columns | 0 | Readable names. |

### Leakage check

Variables removed because they would not be known at the moment of prediction:

- `MIS_Status`: the loan's final status; it is the output under another name.
- `ChgOffDate` and `ChgOffPrinGr`: the date and amount charged off, which exist only after a default.
- `BalanceGross`: the balance outstanding after the loan has run.
- `DisbursementDate` and `DisbursementGross`: recorded when the money is paid out, after the approval decision.
- `Recession` and `xx`: whether the loan was active during the 2007 to 2009 recession. A lender cannot know at approval that a recession is coming.
- `Selected`: the article authors' own training/testing flag, not a loan characteristic.

**Caveat on `term_months`.** The term is set at approval, so it is kept. It is also the input most strongly related to default (correlation −0.481), and SBA records can show a shortened term for loans that ended early, so part of that relationship may reflect the outcome. `real_estate` is derived from the term and carries the same caveat.
