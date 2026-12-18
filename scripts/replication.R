# Replication script (R) for the BUAN / ECON 381 interactive activity.
#
# Reproduces every coefficient and every error the page shows at its default
# settings, and compares each one with the value the page computed.
#
# Run from the repository root (base R only, no packages):
#
#     Rscript scripts/replication.R
#
# Inputs
#   data/clean/nyc_home_sales.csv             regression data
#   data/clean/sba_loans.csv                  classification data
#   data/clean/partition_regression.csv       rows, partition and fold, exported
#   data/clean/partition_classification.csv     from the page (Download partition)
#   scripts/page_defaults.csv                 the page's values at the defaults

CLEAN <- file.path("data", "clean")

K_NEIGHBORS <- 10       # default k for k-nearest neighbors
KNOTS <- 3              # default interior knots for the spline
DEPTH <- 3              # default depth for the classification tree
MIN_LEAF <- 5           # fewest training rows allowed in a tree leaf
KNN_GRID <- c(1, 2, 3, 5, 7, 10, 15, 20, 30, 40, 50, 75, 100)
DEPTH_GRID <- c(8, 7, 6, 5, 4, 3, 2, 1)    # ordered deep to shallow
KNOT_GRID <- c(5, 4, 3, 2, 1)              # ordered flexible to stiff

results <- new.env()    # flat name -> value, filled in as we go

# Store one number, or a vector of numbers as name.0, name.1, ...
put <- function(name, value) {
  if (length(value) > 1) {
    for (i in seq_along(value)) assign(paste0(name, ".", i - 1), as.numeric(value[i]), envir = results)
  } else {
    assign(name, as.numeric(value), envir = results)
  }
}

# ---------------------------------------------------------------------------
# Loading
# ---------------------------------------------------------------------------

# Training rows (in the page's shuffled order), their fold numbers, and the
# holdout rows. Row numbers count from 1, as in the cleaned data file.
read_partition <- function(name) {
  p <- read.csv(file.path(CLEAN, name), stringsAsFactors = FALSE)
  is_train <- p$partition == "train"
  list(train = p$row[is_train], fold = p$fold[is_train], hold = p$row[!is_train])
}

# For each fold: the rows to estimate on and the rows to predict.
fold_splits <- function(train, fold) {
  lapply(seq_len(max(fold)), function(f) list(fit = train[fold != f], test = train[fold == f]))
}

# ---------------------------------------------------------------------------
# Building blocks (the same definitions the page uses)
# ---------------------------------------------------------------------------

# Column means and sample standard deviations (n - 1).
col_stats <- function(M) list(mu = colMeans(M), sd = apply(M, 2, sd))
standardize <- function(M, st) sweep(sweep(M, 2, st$mu, "-"), 2, st$sd, "/")

# Powers 1..degree of the standardized input.
poly_features <- function(x_fit, degree) {
  m <- mean(x_fit); s <- sd(x_fit)
  function(x) {
    z <- (x - m) / s
    sapply(seq_len(degree), function(d) z^d)
  }
}

# Natural cubic regression spline basis. Interior knots at evenly spaced
# quantiles of the estimation rows, boundary knots at their min and max.
spline_features <- function(x_fit, n_knots) {
  m <- mean(x_fit); s <- sd(x_fit)
  interior <- as.numeric(quantile(x_fit, (1:n_knots) / (n_knots + 1)))   # type 7
  knots <- c(min(x_fit), interior, max(x_fit))
  kz <- (knots - m) / s
  M <- length(kz)
  cube <- function(v) ifelse(v > 0, v^3, 0)
  d <- function(z, k) (cube(z - kz[k]) - cube(z - kz[M])) / (kz[M] - kz[k])
  features <- function(x) {
    z <- (x - m) / s
    last <- d(z, M - 1)
    cbind(z, sapply(seq_len(M - 2), function(k) d(z, k) - last))
  }
  attr(features, "interior") <- interior
  features
}

# Coordinate descent for: minimize (1/2) b'Gb - c'b + t * sum|b_j|.
# Coefficients marked in `free` are not penalized.
lasso_quadratic <- function(G, cvec, t, free = NULL, start = NULL) {
  p <- length(cvec)
  beta <- if (is.null(start)) rep(0, p) else start
  for (sweep_number in 1:100000) {
    max_change <- 0
    for (j in 1:p) {
      rho <- cvec[j] - sum(G[j, ] * beta) + G[j, j] * beta[j]
      if (is.null(free) || !free[j]) rho <- sign(rho) * max(abs(rho) - t, 0)   # soft threshold
      new <- rho / G[j, j]
      max_change <- max(max_change, abs(new - beta[j]))
      beta[j] <- new
    }
    if (max_change < 1e-10) break
  }
  beta
}

# Least squares, ridge or lasso on standardized feature columns.
# Cost: mean squared error + lambda * sum(b^2) or lambda * sum(|b|).
# The intercept is not penalized. Returns a list with a predict function.
fit_linear <- function(Fm, y, penalty = "none", lambda = 0) {
  Fm <- as.matrix(Fm)
  st <- col_stats(Fm)
  Z <- standardize(Fm, st)
  n <- nrow(Z); p <- ncol(Z)
  ybar <- mean(y)
  G <- crossprod(Z) / n
  cvec <- as.numeric(crossprod(Z, y - ybar)) / n
  if (penalty == "lasso" && lambda > 0) {
    beta <- lasso_quadratic(G, cvec, lambda / 2)
  } else {
    beta <- solve(G + (if (penalty == "ridge") lambda else 0) * diag(p), cvec)
  }
  list(coef = c(ybar, beta), cvec = cvec,
       predict = function(Fnew) as.numeric(ybar + standardize(as.matrix(Fnew), st) %*% beta))
}

# Logit or probit by iteratively reweighted least squares, run until no
# coefficient changes by more than 1e-9. Cost: mean negative log-likelihood
# + lambda * sum(b^2) or lambda * sum(|b|). The intercept is not penalized.
fit_glm <- function(Fm, y, link, penalty = "none", lambda = 0) {
  st <- col_stats(Fm)
  Z <- standardize(Fm, st)
  n <- nrow(Z); p <- ncol(Z)
  X1 <- cbind(1, Z)
  b <- rep(0, p + 1)
  free <- c(TRUE, rep(FALSE, p))
  iterations <- 0
  for (step in 1:200) {
    iterations <- iterations + 1
    eta <- as.numeric(X1 %*% b)
    if (link == "logit") {
      pr <- pmin(pmax(1 / (1 + exp(-eta)), 1e-10), 1 - 1e-10)
      w <- pr * (1 - pr)
      work <- eta + (y - pr) / w
    } else {
      pr <- pmin(pmax(pnorm(eta), 1e-10), 1 - 1e-10)
      dens <- pmax(dnorm(eta), 1e-10)
      w <- dens^2 / (pr * (1 - pr))
      work <- eta + (y - pr) / dens
    }
    A <- crossprod(X1 * w, X1) / n
    cvec <- as.numeric(crossprod(X1, w * work)) / n
    if (penalty == "lasso" && lambda > 0) {
      new <- lasso_quadratic(A, cvec, lambda, free, b)
    } else {
      if (penalty == "ridge") A <- A + 2 * lambda * diag(c(0, rep(1, p)))
      new <- solve(A, cvec)
    }
    change <- max(abs(new - b))
    b <- new
    if (change < 1e-9) break
  }
  list(coef = b, iterations = iterations,
       predict = function(Fnew) {
         eta <- as.numeric(b[1] + standardize(Fnew, st) %*% b[-1])
         if (link == "logit") 1 / (1 + exp(-eta)) else pnorm(eta)
       })
}

# For each new row, the outputs of the max_k nearest estimation rows, nearest
# first (Euclidean distance on standardized inputs; ties broken by position
# in the estimation rows). One row of the result per new row.
knn_neighbors <- function(X_fit, y_fit, X_new, max_k) {
  st <- col_stats(X_fit)
  Z <- standardize(X_fit, st); Q <- standardize(X_new, st)
  m <- min(max_k, nrow(Z))
  out <- matrix(0, nrow(Q), m)
  for (q in seq_len(nrow(Q))) {
    d <- rep(0, nrow(Z))
    for (j in seq_len(ncol(Z))) d <- d + (Q[q, j] - Z[, j])^2
    out[q, ] <- y_fit[order(d)[1:m]]          # order() keeps ties in their original order
  }
  out
}
knn_predict <- function(neighbors, k) rowMeans(neighbors[, 1:k, drop = FALSE])

# Classification tree (CART). Each split minimizes the Gini impurity of the
# two children; a row goes left when its value is <= the threshold, and
# thresholds are midpoints between neighboring distinct values.
fit_tree <- function(X, y, max_depth) {
  grow <- function(rows, depth) {
    n <- length(rows); ones <- sum(y[rows])
    node <- list(prob = ones / n)
    if (depth >= max_depth || ones == 0 || ones == n || n < 2 * MIN_LEAF) return(node)
    best <- 2 * ones * (n - ones) / n - 1e-12; best_j <- 0; best_t <- 0
    for (j in seq_len(ncol(X))) {
      ord <- rows[order(X[rows, j])]
      v <- X[ord, j]
      cL <- cumsum(y[ord])[-n]
      nL <- 1:(n - 1); nR <- n - nL; cR <- ones - cL
      score <- 2 * cL * (nL - cL) / nL + 2 * cR * (nR - cR) / nR
      ok <- (v[-n] != v[-1]) & (nL >= MIN_LEAF) & (nR >= MIN_LEAF)
      if (!any(ok)) next
      score[!ok] <- Inf
      i <- which.min(score)                    # first of the lowest scores
      if (score[i] < best - 1e-12) { best <- score[i]; best_j <- j; best_t <- (v[i] + v[i + 1]) / 2 }
    }
    if (best_j == 0) return(node)
    node$feature <- best_j; node$threshold <- best_t
    node$left <- grow(rows[X[rows, best_j] <= best_t], depth + 1)
    node$right <- grow(rows[X[rows, best_j] > best_t], depth + 1)
    node
  }
  tree <- grow(seq_along(y), 0)
  leaves <- function(nd) if (is.null(nd$left)) 1 else leaves(nd$left) + leaves(nd$right)
  list(leaves = leaves(tree),
       predict = function(Xnew) {
         sapply(seq_len(nrow(Xnew)), function(i) {
           nd <- tree
           while (!is.null(nd$left)) nd <- if (Xnew[i, nd$feature] <= nd$threshold) nd$left else nd$right
           nd$prob
         })
       })
}

rmse <- function(y, yhat) sqrt(mean((y - yhat)^2))
accuracy <- function(y, prob) mean((prob >= 0.5) == (y == 1))

# Share of (1, 0) pairs ranked correctly, ties counted as one half.
auc <- function(y, score) {
  r <- rank(score, ties.method = "average")
  n1 <- sum(y == 1); n0 <- sum(y == 0)
  (sum(r[y == 1]) - n1 * (n1 + 1) / 2) / (n1 * n0)
}

# 0, then 25 values evenly spaced on a log scale from lo to hi.
lambda_grid <- function(lo, hi) c(0, lo * (hi / lo)^((0:24) / 24))

# Index of the lowest error; among values within 1e-12 of the lowest, the
# last one (lists are ordered so that later = more regularized).
argmin_last <- function(err) max(which(err <= min(err) + 1e-12))

# ---------------------------------------------------------------------------
# Regression task: sale price (thousands of dollars)
# ---------------------------------------------------------------------------

regression <- function() {
  dat <- read.csv(file.path(CLEAN, "nyc_home_sales.csv"), stringsAsFactors = FALSE)
  y <- dat$sale_price / 1000
  x <- as.numeric(dat$gross_sqft)                                   # key input
  X <- cbind(dat$gross_sqft, dat$land_sqft, dat$year_built,
             as.numeric(dat$borough == "Bronx"), as.numeric(dat$borough == "Brooklyn"),
             as.numeric(dat$borough == "Staten Island"))
  part <- read_partition("partition_regression.csv")
  train <- part$train; hold <- part$hold
  splits <- fold_splits(train, part$fold)
  put("regression.n_train", length(train))
  put("regression.n_hold", length(hold))

  # One model = a function that, given estimation rows (and an optional
  # penalty), returns a list with the coefficients and a predict function
  # that takes row numbers.
  one_input <- function(make_features) {
    force(make_features)
    function(fit_rows, penalty = "none", lambda = 0) {
      feat <- make_features(x[fit_rows])
      f <- fit_linear(feat(x[fit_rows]), y[fit_rows], penalty, lambda)
      list(coef = f$coef, cvec = f$cvec, feat = feat, predict = function(r) f$predict(feat(x[r])))
    }
  }
  make_poly <- function(d) { force(d); one_input(function(xf) poly_features(xf, d)) }
  make_spline <- function(kn) { force(kn); one_input(function(xf) spline_features(xf, kn)) }
  linear <- function(fit_rows, penalty = "none", lambda = 0) {
    f <- fit_linear(X[fit_rows, , drop = FALSE], y[fit_rows], penalty, lambda)
    list(coef = f$coef, cvec = f$cvec, predict = function(r) f$predict(X[r, , drop = FALSE]))
  }
  make_knn <- function(k) {
    force(k)
    function(fit_rows) list(predict = function(r)
      knn_predict(knn_neighbors(X[fit_rows, , drop = FALSE], y[fit_rows], X[r, , drop = FALSE], k), k))
  }

  models <- list(poly1 = make_poly(1), poly2 = make_poly(2), poly3 = make_poly(3), poly4 = make_poly(4),
                 spline = make_spline(KNOTS), linear = linear, knn = make_knn(K_NEIGHBORS))

  cv_error <- function(fit, ...) mean(sapply(splits, function(s) rmse(y[s$test], fit(s$fit, ...)$predict(s$test))))
  fold_errors <- list()
  cvs <- c()
  for (name in names(models)) {
    fit <- models[[name]]
    full <- fit(train)
    folds <- sapply(splits, function(s) rmse(y[s$test], fit(s$fit)$predict(s$test)))
    fold_errors[[name]] <- folds
    cvs[name] <- mean(folds)
    put(paste0("regression.benchmark.", name, ".ins"), rmse(y[train], full$predict(train)))
    put(paste0("regression.benchmark.", name, ".cv"), mean(folds))
    put(paste0("regression.benchmark.", name, ".hold"), rmse(y[hold], full$predict(hold)))
    if (name != "knn") put(paste0("regression.coef.", name), full$coef)
    if (name == "spline") put("regression.knots", attr(full$feat, "interior"))
  }

  # Optimal degree: lowest cross-validated error, then the simplest degree
  # within one standard error of it.
  poly_cv <- cvs[paste0("poly", 1:4)]
  low <- which.min(poly_cv)
  se <- sd(fold_errors[[paste0("poly", low)]]) / sqrt(length(splits))
  best_degree <- min(which(poly_cv <= poly_cv[low] + se))
  put("regression.best_degree", best_degree)

  # Ridge and lasso on the optimal polynomial and the linear multivariate model.
  penalized <- list(poly = models[[paste0("poly", best_degree)]], linear = linear)
  for (label in names(penalized)) {
    fit <- penalized[[label]]
    lam_max <- 2 * max(abs(fit(train)$cvec))
    for (penalty in c("ridge", "lasso")) {
      grid <- if (penalty == "ridge") lambda_grid(1e-4, 10) else lambda_grid(1e-4 * lam_max, lam_max)
      cv <- sapply(grid, function(lam) cv_error(fit, penalty, lam))
      b <- argmin_last(cv)
      tuned <- fit(train, penalty, grid[b])
      key <- paste0("regression.tuning.", label, ".", penalty)
      put(paste0(key, ".lambda"), grid[b])
      put(paste0(key, ".cv"), cv[b])
      put(paste0(key, ".hold"), rmse(y[hold], tuned$predict(hold)))
      put(paste0(key, ".coef"), tuned$coef)
      put(paste0(key, ".coef_at_zero"), fit(train, penalty, 0)$coef)
    }
  }

  # Spline: number of interior knots.
  cv <- sapply(KNOT_GRID, function(kn) cv_error(make_spline(kn)))
  ho <- sapply(KNOT_GRID, function(kn) rmse(y[hold], make_spline(kn)(train)$predict(hold)))
  b <- argmin_last(cv)
  put("regression.tuning.spline.knots", KNOT_GRID[b])
  put("regression.tuning.spline.cv", cv[b])
  put("regression.tuning.spline.hold", ho[b])

  # k-nearest neighbors: number of neighbors.
  max_k <- max(KNN_GRID)
  near_hold <- knn_neighbors(X[train, , drop = FALSE], y[train], X[hold, , drop = FALSE], max_k)
  near_fold <- lapply(splits, function(s) knn_neighbors(X[s$fit, , drop = FALSE], y[s$fit], X[s$test, , drop = FALSE], max_k))
  cv <- sapply(KNN_GRID, function(k)
    mean(sapply(seq_along(splits), function(f) rmse(y[splits[[f]]$test], knn_predict(near_fold[[f]], k)))))
  b <- argmin_last(cv)
  put("regression.tuning.knn.k", KNN_GRID[b])
  put("regression.tuning.knn.cv", cv[b])
  put("regression.tuning.knn.hold", rmse(y[hold], knn_predict(near_hold, KNN_GRID[b])))
}

# ---------------------------------------------------------------------------
# Classification task: loan default (1) or paid in full (0)
# ---------------------------------------------------------------------------

classification <- function() {
  dat <- read.csv(file.path(CLEAN, "sba_loans.csv"), stringsAsFactors = FALSE)
  y <- as.numeric(dat$default)
  X <- cbind(dat$term_months, dat$amount_approved, dat$sba_portion, dat$employees,
             dat$jobs_created, dat$jobs_retained, dat$new_business, dat$real_estate,
             as.numeric(dat$urban_rural == "Rural"), as.numeric(dat$urban_rural == "Undefined"))
  part <- read_partition("partition_classification.csv")
  train <- part$train; hold <- part$hold
  splits <- fold_splits(train, part$fold)
  put("classification.n_train", length(train))
  put("classification.n_hold", length(hold))
  rows_of <- function(r) X[r, , drop = FALSE]

  lpm <- function(fit_rows, penalty = "none", lambda = 0) fit_linear(rows_of(fit_rows), y[fit_rows], penalty, lambda)
  make_glm <- function(link) {
    force(link)
    function(fit_rows, penalty = "none", lambda = 0) fit_glm(rows_of(fit_rows), y[fit_rows], link, penalty, lambda)
  }
  make_tree <- function(depth) { force(depth); function(fit_rows) fit_tree(rows_of(fit_rows), y[fit_rows], depth) }
  models <- list(lpm = lpm, logit = make_glm("logit"), probit = make_glm("probit"), tree = make_tree(DEPTH))

  for (name in names(models)) {
    fit <- models[[name]]
    full <- fit(train)
    p_tr <- full$predict(rows_of(train)); p_ho <- full$predict(rows_of(hold))
    fold_acc <- c(); fold_auc <- c()
    for (s in splits) {
      p <- fit(s$fit)$predict(rows_of(s$test))
      fold_acc <- c(fold_acc, accuracy(y[s$test], p)); fold_auc <- c(fold_auc, auc(y[s$test], p))
    }
    key <- paste0("classification.benchmark.", name)
    put(paste0(key, ".acc_ins"), accuracy(y[train], p_tr))
    put(paste0(key, ".acc_cv"), mean(fold_acc))
    put(paste0(key, ".acc_hold"), accuracy(y[hold], p_ho))
    put(paste0(key, ".auc_ins"), auc(y[train], p_tr))
    put(paste0(key, ".auc_cv"), mean(fold_auc))
    put(paste0(key, ".auc_hold"), auc(y[hold], p_ho))
    hat <- p_ho >= 0.5; act <- y[hold] == 1
    key <- paste0("classification.confusion.", name)
    put(paste0(key, ".tn"), sum(!hat & !act)); put(paste0(key, ".fp"), sum(hat & !act))
    put(paste0(key, ".fn"), sum(!hat & act)); put(paste0(key, ".tp"), sum(hat & act))
    if (name != "tree") put(paste0("classification.coef.", name), full$coef)
    if (name %in% c("logit", "probit")) put(paste0("classification.iterations.", name), full$iterations)
    if (name == "lpm") {
      put("classification.lpm_outside.train.below", sum(p_tr < 0)); put("classification.lpm_outside.train.above", sum(p_tr > 1))
      put("classification.lpm_outside.train.n", length(p_tr))
      put("classification.lpm_outside.hold.below", sum(p_ho < 0)); put("classification.lpm_outside.hold.above", sum(p_ho > 1))
      put("classification.lpm_outside.hold.n", length(p_ho))
    }
    if (name == "tree") put("classification.tree_leaves", full$leaves)
  }

  # Ridge and lasso on the three models with coefficients. The tuned lambda
  # has the lowest cross-validated misclassification rate (1 - accuracy).
  Z <- standardize(rows_of(train), col_stats(rows_of(train)))
  grad <- max(abs(crossprod(Z, y[train] - mean(y[train])) / length(train)))
  cv_miss <- function(fit, ...) 1 - mean(sapply(splits, function(s) accuracy(y[s$test], fit(s$fit, ...)$predict(rows_of(s$test)))))
  for (name in c("lpm", "logit", "probit")) {
    fit <- models[[name]]
    lam_max <- grad * (if (name == "lpm") 2 else 1)
    for (penalty in c("ridge", "lasso")) {
      grid <- if (penalty == "ridge") lambda_grid(1e-4, 10) else lambda_grid(1e-4 * lam_max, lam_max)
      cv <- sapply(grid, function(lam) cv_miss(fit, penalty, lam))
      b <- argmin_last(cv)
      tuned <- fit(train, penalty, grid[b])
      p_ho <- tuned$predict(rows_of(hold))
      key <- paste0("classification.tuning.", name, ".", penalty)
      put(paste0(key, ".lambda"), grid[b])
      put(paste0(key, ".cv"), 1 - cv[b])
      put(paste0(key, ".hold"), accuracy(y[hold], p_ho))
      put(paste0(key, ".hold_auc"), auc(y[hold], p_ho))
      put(paste0(key, ".coef"), tuned$coef)
      put(paste0(key, ".coef_at_zero"), fit(train, penalty, 0)$coef)
    }
  }

  # Tree depth.
  cv <- sapply(DEPTH_GRID, function(d) cv_miss(make_tree(d)))
  b <- argmin_last(cv)
  p_ho <- make_tree(DEPTH_GRID[b])(train)$predict(rows_of(hold))
  put("classification.tuning.tree.depth", DEPTH_GRID[b])
  put("classification.tuning.tree.cv", 1 - cv[b])
  put("classification.tuning.tree.hold", accuracy(y[hold], p_ho))
  put("classification.tuning.tree.hold_auc", auc(y[hold], p_ho))
}

# ---------------------------------------------------------------------------
# Compare with the page
# ---------------------------------------------------------------------------

compare <- function() {
  page <- read.csv(file.path("scripts", "page_defaults.csv"), stringsAsFactors = FALSE)
  mine <- unlist(mget(ls(results), envir = results))
  tab <- merge(data.frame(name = names(mine), script = as.numeric(mine), stringsAsFactors = FALSE),
               data.frame(name = page$name, page = page$value, stringsAsFactors = FALSE), by = "name", all = TRUE)
  tab$difference <- tab$script - tab$page
  # Flag anything missing, or that differs beyond three significant digits.
  tab$check <- ifelse(is.na(tab$difference) | abs(tab$difference) > 5e-4 * pmax(abs(tab$page), 1e-6), "<-- CHECK", "")
  print(format(tab, digits = 8), row.names = FALSE)
  cat("\n", length(mine), " values computed, ", sum(tab$check != ""), " flagged.\n", sep = "")
}

regression()
classification()
compare()
