"""Replication script (Python) for the BUAN / ECON 381 interactive activity.

Reproduces every coefficient and every error the page shows at its default
settings, and compares each one with the value the page computed.

Run from the repository root (needs numpy):

    python scripts/replication.py

Inputs
    data/clean/nyc_home_sales.csv             regression data
    data/clean/sba_loans.csv                  classification data
    data/clean/partition_regression.csv       rows, partition and fold, exported
    data/clean/partition_classification.csv     from the page (Download partition)
    scripts/page_defaults.csv                 the page's values at the defaults
"""

import csv
import math
from pathlib import Path

import numpy as np

ROOT = Path(__file__).resolve().parent.parent
CLEAN = ROOT / "data" / "clean"

K_NEIGHBORS = 10        # default k for k-nearest neighbors
KNOTS = 3               # default interior knots for the spline
DEPTH = 3               # default depth for the classification tree
MIN_LEAF = 5            # fewest training rows allowed in a tree leaf
KNN_GRID = [1, 2, 3, 5, 7, 10, 15, 20, 30, 40, 50, 75, 100]
DEPTH_GRID = [8, 7, 6, 5, 4, 3, 2, 1]     # ordered deep to shallow
KNOT_GRID = [5, 4, 3, 2, 1]               # ordered flexible to stiff

results = {}            # flat name -> value, filled in as we go


def put(name, value):
    """Store one number, or a list of numbers as name.0, name.1, ..."""
    if isinstance(value, (list, tuple, np.ndarray)):
        for i, v in enumerate(value):
            results[f"{name}.{i}"] = float(v)
    else:
        results[name] = float(value)


# --------------------------------------------------------------------------
# Loading
# --------------------------------------------------------------------------

def read_csv(path):
    with open(path, newline="", encoding="utf-8") as handle:
        return list(csv.DictReader(handle))


def read_partition(name):
    """Training rows (0-based, in the page's shuffled order), their fold
    numbers (0-based), and the holdout rows."""
    rows = read_csv(CLEAN / name)
    train = [int(r["row"]) - 1 for r in rows if r["partition"] == "train"]
    fold = [int(r["fold"]) - 1 for r in rows if r["partition"] == "train"]
    hold = [int(r["row"]) - 1 for r in rows if r["partition"] == "holdout"]
    return np.array(train), np.array(fold), np.array(hold)


def fold_splits(train, fold):
    """For each fold: (rows to estimate on, rows to predict)."""
    return [(train[fold != f], train[fold == f]) for f in range(fold.max() + 1)]


# --------------------------------------------------------------------------
# Building blocks (the same definitions the page uses)
# --------------------------------------------------------------------------

def col_stats(X):
    """Column means and sample standard deviations (n - 1)."""
    return X.mean(axis=0), X.std(axis=0, ddof=1)


def poly_features(x_fit, degree):
    """Powers 1..degree of the standardized input."""
    m, s = x_fit.mean(), x_fit.std(ddof=1)
    return lambda x: np.column_stack([((x - m) / s) ** d for d in range(1, degree + 1)])


def spline_features(x_fit, n_knots):
    """Natural cubic regression spline basis. Interior knots at evenly spaced
    quantiles of the estimation rows, boundary knots at their min and max."""
    m, s = x_fit.mean(), x_fit.std(ddof=1)
    interior = [np.quantile(x_fit, i / (n_knots + 1)) for i in range(1, n_knots + 1)]
    knots = np.array([x_fit.min()] + interior + [x_fit.max()])
    kz = (knots - m) / s
    M = len(kz)

    def cube(v):
        return np.where(v > 0, v ** 3, 0.0)

    def d(z, k):
        return (cube(z - kz[k]) - cube(z - kz[M - 1])) / (kz[M - 1] - kz[k])

    def features(x):
        z = (x - m) / s
        last = d(z, M - 2)
        return np.column_stack([z] + [d(z, k) - last for k in range(M - 2)])

    features.interior = interior
    return features


def lasso_quadratic(G, c, t, free=None, start=None):
    """Coordinate descent for: minimize (1/2) b'Gb - c'b + t * sum|b_j|.
    Coefficients marked in `free` are not penalized."""
    p = len(c)
    beta = np.zeros(p) if start is None else start.copy()
    for _ in range(100000):
        max_change = 0.0
        for j in range(p):
            rho = c[j] - G[j] @ beta + G[j, j] * beta[j]
            if free is None or not free[j]:
                rho = math.copysign(max(abs(rho) - t, 0.0), rho)   # soft threshold
            new = rho / G[j, j]
            max_change = max(max_change, abs(new - beta[j]))
            beta[j] = new
        if max_change < 1e-10:
            break
    return beta


def fit_linear(F, y, penalty="none", lam=0.0):
    """Least squares, ridge or lasso on standardized feature columns.
    Cost: mean squared error + lam * sum(b^2) or lam * sum(|b|).
    The intercept is not penalized. Returns a predict function."""
    mu, sd = col_stats(F)
    Z = (F - mu) / sd
    n, p = Z.shape
    ybar = y.mean()
    G = Z.T @ Z / n
    c = Z.T @ (y - ybar) / n
    if penalty == "lasso" and lam > 0:
        beta = lasso_quadratic(G, c, lam / 2)
    else:
        beta = np.linalg.solve(G + (lam if penalty == "ridge" else 0.0) * np.eye(p), c)

    def predict(Fnew):
        return ybar + ((Fnew - mu) / sd) @ beta

    predict.coef = np.concatenate([[ybar], beta])
    predict.c = c
    return predict


_pnorm = np.vectorize(lambda v: 0.5 * math.erfc(-v / math.sqrt(2.0)))


def fit_glm(F, y, link, penalty="none", lam=0.0):
    """Logit or probit by iteratively reweighted least squares, run until no
    coefficient changes by more than 1e-9. Cost: mean negative log-likelihood
    + lam * sum(b^2) or lam * sum(|b|). The intercept is not penalized."""
    mu, sd = col_stats(F)
    Z = (F - mu) / sd
    n, p = Z.shape
    X1 = np.column_stack([np.ones(n), Z])
    b = np.zeros(p + 1)
    free = np.array([True] + [False] * p)
    iterations = 0
    for _ in range(200):
        iterations += 1
        eta = X1 @ b
        if link == "logit":
            pr = np.clip(1.0 / (1.0 + np.exp(-eta)), 1e-10, 1 - 1e-10)
            w = pr * (1 - pr)
            work = eta + (y - pr) / w
        else:
            pr = np.clip(_pnorm(eta), 1e-10, 1 - 1e-10)
            dens = np.maximum(np.exp(-0.5 * eta ** 2) / math.sqrt(2 * math.pi), 1e-10)
            w = dens ** 2 / (pr * (1 - pr))
            work = eta + (y - pr) / dens
        A = (X1 * w[:, None]).T @ X1 / n
        cv = X1.T @ (w * work) / n
        if penalty == "lasso" and lam > 0:
            new = lasso_quadratic(A, cv, lam, free, b)
        else:
            if penalty == "ridge":
                A = A + 2 * lam * np.diag(np.r_[0.0, np.ones(p)])
            new = np.linalg.solve(A, cv)
        change = np.max(np.abs(new - b))
        b = new
        if change < 1e-9:
            break

    def predict(Fnew):
        eta = b[0] + ((Fnew - mu) / sd) @ b[1:]
        return 1.0 / (1.0 + np.exp(-eta)) if link == "logit" else _pnorm(eta)

    predict.coef = b
    predict.iterations = iterations
    return predict


def knn_neighbors(X_fit, y_fit, X_new, max_k):
    """For each new row, the outputs of the max_k nearest estimation rows,
    nearest first (Euclidean distance on standardized inputs; ties broken by
    position in the estimation rows)."""
    mu, sd = col_stats(X_fit)
    Z, Q = (X_fit - mu) / sd, (X_new - mu) / sd
    out = np.empty((len(Q), min(max_k, len(Z))))
    for q in range(len(Q)):
        d = np.zeros(len(Z))
        for j in range(Z.shape[1]):
            d += (Q[q, j] - Z[:, j]) ** 2
        out[q] = y_fit[np.argsort(d, kind="stable")[: out.shape[1]]]
    return out


def knn_predict(neighbors, k):
    return neighbors[:, :k].mean(axis=1)


def fit_tree(X, y, max_depth):
    """Classification tree (CART). Each split minimizes the Gini impurity of
    the two children; a row goes left when its value is <= the threshold,
    and thresholds are midpoints between neighboring distinct values."""
    def grow(rows, depth):
        n, c = len(rows), int(y[rows].sum())
        node = {"prob": c / n}
        if depth >= max_depth or c == 0 or c == n or n < 2 * MIN_LEAF:
            return node
        best, best_j, best_t = 2 * c * (n - c) / n - 1e-12, -1, 0.0
        for j in range(X.shape[1]):
            order = rows[np.argsort(X[rows, j], kind="stable")]
            v = X[order, j]
            cL = np.cumsum(y[order])[:-1]
            nL = np.arange(1, n)
            nR, cR = n - nL, c - cL
            score = 2 * cL * (nL - cL) / nL + 2 * cR * (nR - cR) / nR
            ok = (v[:-1] != v[1:]) & (nL >= MIN_LEAF) & (nR >= MIN_LEAF)
            if not ok.any():
                continue
            score = np.where(ok, score, np.inf)
            i = int(np.argmin(score))                 # first of the lowest scores
            if score[i] < best - 1e-12:
                best, best_j, best_t = score[i], j, (v[i] + v[i + 1]) / 2
        if best_j < 0:
            return node
        node.update(feature=best_j, threshold=best_t,
                    left=grow(rows[X[rows, best_j] <= best_t], depth + 1),
                    right=grow(rows[X[rows, best_j] > best_t], depth + 1))
        return node

    tree = grow(np.arange(len(y)), 0)

    def predict(Xnew):
        out = np.empty(len(Xnew))
        for i, r in enumerate(Xnew):
            nd = tree
            while "left" in nd:
                nd = nd["left"] if r[nd["feature"]] <= nd["threshold"] else nd["right"]
            out[i] = nd["prob"]
        return out

    def leaves(nd):
        return leaves(nd["left"]) + leaves(nd["right"]) if "left" in nd else 1

    predict.leaves = leaves(tree)
    return predict


def rmse(y, yhat):
    return math.sqrt(np.mean((y - yhat) ** 2))


def accuracy(y, prob):
    return float(np.mean((prob >= 0.5) == (y == 1)))


def auc(y, score):
    """Share of (1, 0) pairs ranked correctly, ties counted as one half."""
    order = np.argsort(score, kind="stable")
    s, yy = score[order], y[order]
    ranks = np.empty(len(s))
    i = 0
    while i < len(s):
        j = i
        while j + 1 < len(s) and s[j + 1] == s[i]:
            j += 1
        ranks[i:j + 1] = (i + j) / 2 + 1
        i = j + 1
    n1 = yy.sum()
    n0 = len(yy) - n1
    return float((ranks[yy == 1].sum() - n1 * (n1 + 1) / 2) / (n1 * n0))


def lambda_grid(lo, hi):
    """0, then 25 values evenly spaced on a log scale from lo to hi."""
    return [0.0] + [lo * (hi / lo) ** (i / 24) for i in range(25)]


def argmin_last(err):
    """Index of the lowest error; among values within 1e-12 of the lowest,
    the last one (lists are ordered so that later = more regularized)."""
    m = min(err)
    return max(i for i, e in enumerate(err) if e <= m + 1e-12)


# --------------------------------------------------------------------------
# Regression task: sale price (thousands of dollars)
# --------------------------------------------------------------------------

def regression():
    rows = read_csv(CLEAN / "nyc_home_sales.csv")
    y = np.array([float(r["sale_price"]) / 1000 for r in rows])
    x = np.array([float(r["gross_sqft"]) for r in rows])          # key input
    X = np.array([[float(r["gross_sqft"]), float(r["land_sqft"]), float(r["year_built"]),
                   float(r["borough"] == "Bronx"), float(r["borough"] == "Brooklyn"),
                   float(r["borough"] == "Staten Island")] for r in rows])
    train, fold, hold = read_partition("partition_regression.csv")
    splits = fold_splits(train, fold)
    put("regression.n_train", len(train))
    put("regression.n_hold", len(hold))

    # One model = a function that, given estimation rows (and an optional
    # penalty), returns a function predicting for any rows.
    def one_input(make_features):
        def fit(fit_rows, penalty="none", lam=0.0):
            feat = make_features(x[fit_rows])
            f = fit_linear(feat(x[fit_rows]), y[fit_rows], penalty, lam)
            pred = lambda r: f(feat(x[r]))
            pred.coef, pred.c, pred.feat = f.coef, f.c, feat
            return pred
        return fit

    def linear(fit_rows, penalty="none", lam=0.0):
        f = fit_linear(X[fit_rows], y[fit_rows], penalty, lam)
        pred = lambda r: f(X[r])
        pred.coef, pred.c = f.coef, f.c
        return pred

    def knn(k):
        return lambda fit_rows: (lambda r: knn_predict(knn_neighbors(X[fit_rows], y[fit_rows], X[r], k), k))

    models = {f"poly{d}": one_input(lambda xf, d=d: poly_features(xf, d)) for d in range(1, 5)}
    models["spline"] = one_input(lambda xf: spline_features(xf, KNOTS))
    models["linear"] = linear
    models["knn"] = knn(K_NEIGHBORS)

    def three_errors(fit):
        pred = fit(train)
        folds = [rmse(y[te], fit(tr)(te)) for tr, te in splits]
        return rmse(y[train], pred(train)), float(np.mean(folds)), rmse(y[hold], pred(hold)), folds, pred

    bench = {}
    for name, fit in models.items():
        ins, cv, ho, folds, pred = three_errors(fit)
        bench[name] = dict(ins=ins, cv=cv, hold=ho, folds=folds)
        put(f"regression.benchmark.{name}.ins", ins)
        put(f"regression.benchmark.{name}.cv", cv)
        put(f"regression.benchmark.{name}.hold", ho)
        if name != "knn":
            put(f"regression.coef.{name}", pred.coef)
        if name == "spline":
            put("regression.knots", pred.feat.interior)

    # Optimal degree: lowest cross-validated error, then the simplest degree
    # within one standard error of it.
    cvs = [bench[f"poly{d}"]["cv"] for d in range(1, 5)]
    low = int(np.argmin(cvs))
    se = np.std(bench[f"poly{low + 1}"]["folds"], ddof=1) / math.sqrt(len(splits))
    best_degree = next(d for d in range(1, 5) if cvs[d - 1] <= cvs[low] + se)
    put("regression.best_degree", best_degree)

    # Ridge and lasso on the optimal polynomial and the linear multivariate model.
    for label, fit in (("poly", models[f"poly{best_degree}"]), ("linear", linear)):
        lam_max = 2 * np.max(np.abs(fit(train).c))
        for penalty in ("ridge", "lasso"):
            grid = lambda_grid(1e-4, 10) if penalty == "ridge" else lambda_grid(1e-4 * lam_max, lam_max)
            cv = [float(np.mean([rmse(y[te], fit(tr, penalty, lam)(te)) for tr, te in splits])) for lam in grid]
            b = argmin_last(cv)
            tuned = fit(train, penalty, grid[b])
            key = f"regression.tuning.{label}.{penalty}"
            put(key + ".lambda", grid[b])
            put(key + ".cv", cv[b])
            put(key + ".hold", rmse(y[hold], tuned(hold)))
            put(key + ".coef", tuned.coef)
            put(key + ".coef_at_zero", fit(train, penalty, 0.0).coef)

    # Spline: number of interior knots.
    cv, ho = [], []
    for kn in KNOT_GRID:
        fit = one_input(lambda xf, kn=kn: spline_features(xf, kn))
        cv.append(float(np.mean([rmse(y[te], fit(tr)(te)) for tr, te in splits])))
        ho.append(rmse(y[hold], fit(train)(hold)))
    b = argmin_last(cv)
    put("regression.tuning.spline.knots", KNOT_GRID[b])
    put("regression.tuning.spline.cv", cv[b])
    put("regression.tuning.spline.hold", ho[b])

    # k-nearest neighbors: number of neighbors.
    max_k = KNN_GRID[-1]
    near_hold = knn_neighbors(X[train], y[train], X[hold], max_k)
    near_fold = [knn_neighbors(X[tr], y[tr], X[te], max_k) for tr, te in splits]
    cv = [float(np.mean([rmse(y[te], knn_predict(nf, k)) for (tr, te), nf in zip(splits, near_fold)])) for k in KNN_GRID]
    b = argmin_last(cv)
    put("regression.tuning.knn.k", KNN_GRID[b])
    put("regression.tuning.knn.cv", cv[b])
    put("regression.tuning.knn.hold", rmse(y[hold], knn_predict(near_hold, KNN_GRID[b])))


# --------------------------------------------------------------------------
# Classification task: loan default (1) or paid in full (0)
# --------------------------------------------------------------------------

def classification():
    rows = read_csv(CLEAN / "sba_loans.csv")
    y = np.array([float(r["default"]) for r in rows])
    X = np.array([[float(r["term_months"]), float(r["amount_approved"]), float(r["sba_portion"]),
                   float(r["employees"]), float(r["jobs_created"]), float(r["jobs_retained"]),
                   float(r["new_business"]), float(r["real_estate"]),
                   float(r["urban_rural"] == "Rural"), float(r["urban_rural"] == "Undefined")] for r in rows])
    train, fold, hold = read_partition("partition_classification.csv")
    splits = fold_splits(train, fold)
    put("classification.n_train", len(train))
    put("classification.n_hold", len(hold))

    def lpm(fit_rows, penalty="none", lam=0.0):
        return fit_linear(X[fit_rows], y[fit_rows], penalty, lam)

    def glm(link):
        return lambda fit_rows, penalty="none", lam=0.0: fit_glm(X[fit_rows], y[fit_rows], link, penalty, lam)

    def tree(depth):
        return lambda fit_rows: fit_tree(X[fit_rows], y[fit_rows], depth)

    models = {"lpm": lpm, "logit": glm("logit"), "probit": glm("probit"), "tree": tree(DEPTH)}

    def scores(fit, *args):
        """Accuracy and AUC: in-sample, cross-validated, holdout."""
        f = fit(train, *args)
        p_tr, p_ho = f(X[train]), f(X[hold])
        fs = [(accuracy(y[te], g(X[te])), auc(y[te], g(X[te]))) for tr, te in splits for g in [fit(tr, *args)]]
        return dict(acc_ins=accuracy(y[train], p_tr), acc_cv=float(np.mean([s[0] for s in fs])), acc_hold=accuracy(y[hold], p_ho),
                    auc_ins=auc(y[train], p_tr), auc_cv=float(np.mean([s[1] for s in fs])), auc_hold=auc(y[hold], p_ho),
                    fit=f, p_tr=p_tr, p_ho=p_ho)

    for name, fit in models.items():
        s = scores(fit)
        for k in ("acc_ins", "acc_cv", "acc_hold", "auc_ins", "auc_cv", "auc_hold"):
            put(f"classification.benchmark.{name}.{k}", s[k])
        hat, act = s["p_ho"] >= 0.5, y[hold] == 1
        put(f"classification.confusion.{name}.tn", np.sum(~hat & ~act))
        put(f"classification.confusion.{name}.fp", np.sum(hat & ~act))
        put(f"classification.confusion.{name}.fn", np.sum(~hat & act))
        put(f"classification.confusion.{name}.tp", np.sum(hat & act))
        if name != "tree":
            put(f"classification.coef.{name}", s["fit"].coef)
        if name in ("logit", "probit"):
            put(f"classification.iterations.{name}", s["fit"].iterations)
        if name == "lpm":
            for part, p in (("train", s["p_tr"]), ("hold", s["p_ho"])):
                put(f"classification.lpm_outside.{part}.below", np.sum(p < 0))
                put(f"classification.lpm_outside.{part}.above", np.sum(p > 1))
                put(f"classification.lpm_outside.{part}.n", len(p))
        if name == "tree":
            put("classification.tree_leaves", s["fit"].leaves)

    # Ridge and lasso on the three models with coefficients. The tuned lambda
    # has the lowest cross-validated misclassification rate (1 - accuracy).
    mu, sd = col_stats(X[train])
    Z = (X[train] - mu) / sd
    grad = np.max(np.abs(Z.T @ (y[train] - y[train].mean()) / len(train)))
    for name in ("lpm", "logit", "probit"):
        fit = models[name]
        lam_max = grad * (2 if name == "lpm" else 1)
        for penalty in ("ridge", "lasso"):
            grid = lambda_grid(1e-4, 10) if penalty == "ridge" else lambda_grid(1e-4 * lam_max, lam_max)
            cv = [1 - float(np.mean([accuracy(y[te], fit(tr, penalty, lam)(X[te])) for tr, te in splits])) for lam in grid]
            b = argmin_last(cv)
            tuned = fit(train, penalty, grid[b])
            key = f"classification.tuning.{name}.{penalty}"
            put(key + ".lambda", grid[b])
            put(key + ".cv", 1 - cv[b])
            put(key + ".hold", accuracy(y[hold], tuned(X[hold])))
            put(key + ".hold_auc", auc(y[hold], tuned(X[hold])))
            put(key + ".coef", tuned.coef)
            put(key + ".coef_at_zero", fit(train, penalty, 0.0).coef)

    # Tree depth.
    cv = [1 - float(np.mean([accuracy(y[te], tree(d)(tr)(X[te])) for tr, te in splits])) for d in DEPTH_GRID]
    b = argmin_last(cv)
    tuned = tree(DEPTH_GRID[b])(train)
    put("classification.tuning.tree.depth", DEPTH_GRID[b])
    put("classification.tuning.tree.cv", 1 - cv[b])
    put("classification.tuning.tree.hold", accuracy(y[hold], tuned(X[hold])))
    put("classification.tuning.tree.hold_auc", auc(y[hold], tuned(X[hold])))


# --------------------------------------------------------------------------
# Compare with the page
# --------------------------------------------------------------------------

def compare():
    page = {r["name"]: float(r["value"]) for r in read_csv(ROOT / "scripts" / "page_defaults.csv")}
    flagged = 0
    print(f"{'value':<52}{'script':>16}{'page':>16}{'difference':>14}")
    for name in sorted(set(page) | set(results)):
        mine, theirs = results.get(name), page.get(name)
        if mine is None or theirs is None:
            print(f"{name:<52}{'missing in ' + ('script' if mine is None else 'page'):>46}  <-- CHECK")
            flagged += 1
            continue
        diff = mine - theirs
        # Flag anything that differs beyond three significant digits.
        bad = abs(diff) > 5e-4 * max(abs(theirs), 1e-6)
        flagged += bad
        print(f"{name:<52}{mine:>16.6f}{theirs:>16.6f}{diff:>14.2e}{'  <-- CHECK' if bad else ''}")
    print(f"\n{len(results)} values computed, {flagged} flagged.")


if __name__ == "__main__":
    regression()
    classification()
    compare()
