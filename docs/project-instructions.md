*BUAN / ECON 381 · Dr. Levkoff*

# Leveraging AI to Build an Interactive Predictive Analytics Experience

Find two datasets, select the best predictive model for each, and teach a reader how the best model is selected, all in one interactive HTML page.

**Contents**

- [Overview](#overview)
- [Deliverables and ground rules](#deliverables)
- [Step 1: Find two datasets](#step1)
- [Step 2: Explore the data](#step2)
- [Step 3: Model candidates](#step3)
- [Step 4: Partition, cross-validate, benchmark](#step4)
- [Step 5: Tune or regularize](#step5)
- [Step 6: Assemble the activity](#step6)
  - [Recommended prompts for Claude](#prompts)
- [Step 7: Publish on GitHub Pages](#step7)
- [Submission checklist and rubric](#submission)

<a id="overview"></a>

## Overview

You will build one interactive HTML activity that teaches a reader how to select a predictive model, using two datasets you find yourself. One dataset poses a regression problem (numeric output). The other poses a classification problem (binary categorical output).

For each task, your activity does three things:

1. **Describe.** Explore the descriptive features of the data.
2. **Select.** Compare model candidates using data partitioning and cross-validation, benchmarking expected in-sample error against expected out-of-sample error to identify the optimal model structure.
3. **Tune and regularize.** Apply model tuning or regularization to each model, wherever the model allows it, and test whether it improves expected out-of-sample performance.

The activity should read like the interactive labs used in class. A classmate who has never seen your data should be able to work through it and reach your conclusions by moving the controls.

### Learning goals

- Frame a business question as the supervised learning problem: output, inputs, hypothesis set, and error measure.
- Partition data and explain what each partition is used for.
- Rank model candidates of different complexity and explain the ranking in terms of bias and variance.
- Distinguish a model that fits the training data from a model that generalizes.
- Tune a model or its regularization parameter and judge honestly whether it helped.
- Teach yourself a model that was not covered in class, the spline, and benchmark it against the models you know.
- Communicate all of the above through interaction, so the reader discovers the result instead of being told it.

<a id="deliverables"></a>

## Deliverables and ground rules

You submit five items. The HTML activity is the graded centerpiece; the other four make it reproducible and public.

| Deliverable | What it is | Format |
| --- | --- | --- |
| Dataset proposal | Both datasets, their sources, the output and inputs for each task, and your model candidates for each task | One page, submitted for approval before you build |
| Interactive activity | One self-contained page covering both tasks | A single `.html` file with its own CSS and JavaScript |
| Replication scripts | Code that reproduces every number shown in the activity | One R script and one Python script |
| Published site | Your GitHub repository and the live GitHub Pages address of the activity (Step 7) | Two links |
| Data and codebook | The cleaned data files and a record of every cleaning step | `.csv` files plus a short codebook |

### Ground rules

- **One file, no server.** The activity must open by double-clicking the file. Embed the data in the page. Do not link to a separate script or require an internet connection for the page to work.
- **Live computation.** Models are estimated in the browser when the reader moves a control. A page of pre-rendered images is not an interactive activity.
- **Reproducible.** Every random step uses a seed the reader can see and change. The same seed must give the same partition and the same errors every time.
- **Verified.** The numbers in your page must match your replication scripts at the default settings. Step 6 explains the acceptance tests.
- **Recommended AI assistant: Claude.** Use Claude to write the HTML, CSS, JavaScript, and replication scripts; Step 6 gives recommended prompts. You are responsible for every number and every sentence. Keep a log of the prompts that produced your final page and submit it with the codebook.
- **Original data.** Do not use a dataset from the class repository or one used in a class lab. Do not use standard teaching datasets such as Titanic, iris, mtcars, or Boston housing.
- **Course notation.** Write the cost function as C(β), the coefficient vector as β, and the regularization parameter as λ. Always write “expected in-sample error” and “expected out-of-sample error.”

<a id="step1"></a>

## Step 1: Find two datasets

Find one dataset for a regression problem and one for a classification problem, and get both approved before you build anything. Start from a question someone would pay to have answered, then look for data. Do not start from a file and invent a question for it.

### Requirements for each dataset

| Requirement | Regression task | Classification task |
| --- | --- | --- |
| Output variable | Numeric and continuous, such as a price, a quantity, or a duration | Binary categorical, coded 0/1, such as default / no default |
| Sample size | At least 300 usable rows | At least 300 usable rows |
| Inputs | At least 3 candidate inputs, at least 2 of them numeric | At least 3 candidate inputs, at least 2 of them numeric |
| Signal | At least one input visibly related to the output in a scatter plot | The less common class is at least 20% of the rows |
| Provenance | Public source with a URL, a stated collection method, and a variable dictionary | Same |

You may take both tasks from one source only if the two outputs are different variables. Do not create the binary output by cutting your regression output at a threshold.

### Where to look

Government open-data portals, statistical agencies, research-data repositories, and data published alongside academic papers are the most reliable sources. Competition and community sites are acceptable when the original source is documented. Whatever you use, you must be able to say who collected it, when, and how.

> **Do this**
>
> 1. Write one sentence per task stating the prediction problem: “Predict *output* from *inputs* in order to *decision it informs*.”
> 2. Download the raw data and save an untouched copy.
> 3. Record every cleaning step in your codebook as you go: rows dropped and why, variables renamed, missing values handled, categories recoded.
> 4. Submit the dataset proposal. Wait for approval before starting Step 2.

> **Gotcha**
>
> An input that would not be known at the moment of prediction is leakage. A loan's “amount recovered after default” cannot be used to predict default. Remove any such variable now and say so in the codebook.

<a id="step2"></a>

## Step 2: Explore the descriptive features of the data

Each task opens with a descriptive section that lets the reader see the data before any model appears. Its job is to motivate your model candidates: the reader should finish it already suspecting which inputs matter and whether the relationship is linear.

### Required for both tasks

- **Data card.** Source, date collected, number of rows and columns, and what one row represents.
- **Variable table.** Each variable's name, type (numeric or categorical), units, and a one-line definition.
- **Distribution explorer.** A control that selects a variable and draws its distribution: a histogram for numeric variables, a bar chart for categorical variables. Show the mean, median, standard deviation, minimum, and maximum beside it.
- **Correlation matrix.** All numeric variables, including the output, shown as a color-coded grid with the values printed in the cells.

> **Example: A distribution panel with a control, a histogram, and summary statistics**
>
> ![Lab panel showing a histogram of 100 simulated draws with mean and median lines, a control panel, and a population versus sample table](img/example-01.jpg)
>
> **From the Simulation and Model Complexity lab, Part 1.** One control panel on the left, one histogram on the right, and a table of summary statistics underneath that updates with the picture. Your distribution explorer follows the same layout, with a dropdown of your variables in place of the list of distributions. Note the seed field, the unchecked Lock seed box, and the Restore default values link.

### Required for the regression task

- **Input-versus-output scatter.** A control that selects the input on the horizontal axis, with the output on the vertical axis.
- An option to color the points by a categorical variable.
- **Key input.** State which numeric input has the highest correlation with the output in absolute value, and mark it in the correlation matrix. The two bivariate segments of the regression task in Step 3 use this one input.

### Required for the classification task

- **Class balance.** The count and share of each class.
- **Distributions by class.** For a selected numeric input, overlaid histograms or side-by-side box plots split by the output class.
- **Two-input scatter.** Two selected numeric inputs on the axes, with points colored by class, so the reader can see whether a boundary could separate them.

> **Think about it**
>
> Before moving on, check that your descriptive section lets a reader answer these questions.
>
> - Which input appears most strongly related to the output? Is the relationship a straight line?
> - Are any two inputs so highly correlated that they carry nearly the same information?
> - Are there outliers? Would a single observation change a fitted line noticeably?
> - For classification: if you predicted the more common class for every row, what accuracy would you get? Any model must beat that number.

<a id="step3"></a>

## Step 3: Set up the model candidates

The two tasks are set up differently. The regression task has four segments: the optimal polynomial in the single most highly correlated input, a spline in that same input, a linear multivariate model, and one multivariate model of your choice from the techniques that handle both classification and numeric prediction. The classification task compares four models fixed by family: the linear probability model, the logit model, the probit model, and one multi-class technique.

### Rules for the candidates

- All candidates for a task predict the same output from the same cleaned data.
- Each candidate is written out in the activity with the output variable named: as an equation where it has one, as a decision rule where it does not.
- Each candidate needs a one-sentence justification that refers to something the reader saw in Step 2.

### Regression task

The regression task has four segments. The first two are bivariate: one output and one input, the key input from Step 2. The last two are multivariate. Every model in every segment is benchmarked both in-sample and out-of-sample in Step 4.

| Segment | Models | Inputs | Question it answers |
| --- | --- | --- | --- |
| 1. Optimal polynomial | Polynomials of degree 1 to 4, estimated by linear regression | Key input only | How much curvature does the relationship need? |
| 2. Spline comparison | One spline | Key input only | Does a spline predict better than the optimal polynomial? |
| 3. Linear multivariate | One linear regression with no nonlinear transformations | All of your chosen inputs | How much do the other inputs add? |
| 4. Model of your choice | One technique from the classification tools that also predicts a numeric output | The same inputs as segment 3 | Does a more flexible technique beat linear regression? |

**Segment 1: the optimal polynomial.** Propose four polynomial models in the key input x. Step 4 selects the optimal degree. Polynomial terms stop at degree 4. Because there is one input, all four fitted curves can be drawn over one scatter plot.

| Candidate | Model | Parameters |
| --- | --- | --- |
| Degree 1 | y = β<sub>0</sub> + β<sub>1</sub>x | 2 |
| Degree 2 | Adds β<sub>2</sub>x² | 3 |
| Degree 3 | Adds β<sub>3</sub>x³ | 4 |
| Degree 4 | Adds β<sub>4</sub>x⁴ | 5 |

**Segment 2: the spline comparison.** Benchmark the optimal polynomial against a spline in the same single input. This comparison is bivariate only; do not use a spline in the multivariate segments. Splines were not covered in class. Learning what one is, well enough to explain it to a classmate, is part of this project; the next section tells you what to learn.

**Segment 3: the linear multivariate model.** Estimate one linear regression of the output on all of your chosen inputs, at least three, with no nonlinear transformations: no polynomial terms, no logarithms, no interactions. A categorical input enters as a set of indicator variables, which is not a nonlinear transformation. Write out the equation and state the number of estimated parameters.

**Segment 4: a model of your choice.** Several of the techniques introduced for classification can also predict a numeric output. Choose one of them and apply it to the same inputs as segment 3:

- a neural network;
- a support vector machine;
- a tree-based model: a regression tree (CART), bagging, a random forest, or a boosting method;
- k-nearest neighbors.

Naive Bayes, the logit model, and the probit model are not options, because they predict classes only. Explain to the reader how your technique turns its inputs into a numeric prediction; a regression tree, for example, predicts the average output of the training rows in the same leaf. State its tuning setting and fix a default value for Step 4. The technique does not have to match the one you choose for M4 in the classification task. As with M4, it must be estimated live in the browser from the page’s seed and matched by your replication scripts; a regression tree and k-nearest neighbors are the most practical to build and verify.

### What you need to learn about splines

A polynomial is one curve for the whole range of x, so bending it to fit one region changes it everywhere. A spline instead joins several low-degree polynomial pieces end to end. The points where the pieces meet are called knots, and the pieces are constrained to meet smoothly, so the fitted curve has no jumps or kinks. More knots give a more flexible curve.

Use a natural cubic regression spline:

- Each piece is a cubic, and the curve is a straight line beyond the smallest and largest training values of x.
- Place the interior knots at evenly spaced quantiles of the training values of x. The default is 3 interior knots, at the quartiles.
- It is estimated by least squares, exactly like the polynomials. Only the features built from x are different.
- With 3 interior knots it has 5 estimated parameters, the same number as the degree-4 polynomial, which makes the comparison a fair one.

Your activity must explain, in your own words, what a spline is, what a knot is, and what controls the spline's flexibility. Start by having Claude teach you:

**Learning prompt. Splines.**

```text
Context: I am a business analytics student. I know linear regression, polynomial regression, the bias-variance tradeoff, cross-validation, and ridge and lasso regularization. I have never seen a spline.
Ask: Teach me what a regression spline is, building on polynomial regression. Cover knots, why the pieces join smoothly, what "natural cubic" means, how the number of knots controls flexibility, and how a smoothing spline relates to the regularization I already know. Then quiz me with five questions, one at a time, and correct my answers.
Constraints: Words and simple equations first. No code until I ask for it.
Verify: Finish by asking me to explain a spline in three sentences, and tell me what I got wrong.
```

A penalized smoothing spline is acceptable in place of the regression spline with approval, but it is harder to make the page and the replication scripts agree.

### Classification task

The four candidates are fixed by model family. All four use the same input variables, so differences in error come from the model and not from the data it was given.

| Candidate | Model | How it produces a prediction |
| --- | --- | --- |
| M1 | Linear probability model (LPM) | Linear regression on the 0/1 output; the fitted value is read as a probability |
| M2 | Logit model | The signal passed through the logistic function θ |
| M3 | Probit model | The signal passed through the standard normal cdf |
| M4 | One multi-class technique of your choice | Depends on the technique |

M1, M2, and M3 share one signal: the same inputs and the same transformations in all three. Convert each predicted probability to a predicted class with the 50% threshold by default.

Choose M4 from the techniques introduced in the out-of-class multi-class tools activity: k-nearest neighbors, naive Bayes, a support vector machine, a neural network, or one of the tree-based and ensemble models: CART, bagging, a random forest, or any of the boosting methods from the Trees and Ensembles Lab: AdaBoost, gradient boosting, or XGBoost. Use exactly one. State its tuning setting (for example the number of neighbors, the tree depth, or the network architecture) and fix a default value for Step 4.

Your choice of M4 must be estimated live in the browser and matched by your replication scripts. k-nearest neighbors, naive Bayes, and CART are the most practical to build and verify in a single page. Support vector machines, neural networks, and ensembles are acceptable but take more work, and any technique that uses random numbers must run from the page's seed.

The LPM can return fitted values below 0 or above 1. Show the reader how many of its predictions fall outside that range before applying the threshold.

> **Example: The LPM and its fitted values outside 0 to 1**
>
> ![Lab panel showing a linear probability model line through binary data with fitted values below zero and above one counted](img/example-02.jpg)
>
> **From the Binary Classification Lab, Part 1.** The LPM line is drawn over the 0/1 data with the region outside [0, 1] shaded, and the panel counts how many fitted values fall below 0 and above 1. Show the same count for your M1.

> **Example: Logit and probit side by side**
>
> ![Lab panel showing the logistic and normal cdf curves and a table of logit and probit coefficients side by side](img/example-03.jpg)
>
> **From the Binary Classification Lab, Part 7.** The two activation functions are drawn on one plot and the two sets of estimates share one table, so the reader can compare M2 and M3 term by term. Both models use the same signal.

> **Example: Tree-based and ensemble models compared on one task**
>
> ![Lab panel comparing a single tree, bagging, a random forest, AdaBoost, gradient boosting and XGBoost by training and holdout error](img/example-04.jpg)
>
> **From the Trees and Ensembles Lab, Part 7.** Each tree-based model is listed with its tuning settings in the control panel, its training and holdout error in the table, and grouped bars underneath. If your M4 is a tree-based model, state its settings the same way. The grouped bars are also the display Step 4 asks for on the classification task.

> **Gotcha**
>
> A categorical input stored as a number is still categorical. Decide deliberately whether each coded variable enters as numeric or as a set of categories, and tell the reader which you chose and why.

> **Checkpoint**
>
> Before moving on, the activity should display a table for each task listing the candidates, their equations or decision rules, and their parameter counts or tuning settings.

<a id="step4"></a>

## Step 4: Partition, cross-validate, and benchmark

Select the optimal model structure by cross-validation on the training partition, then report its expected out-of-sample error on a holdout partition the selection never touched. Follow the same procedure for both tasks.

### Procedure

1. **Partition.** Set a seed and split the rows at random into a training partition (70%) and a holdout partition (30%). Confirm the two row counts sum to the total.
2. **Cross-validate.** Split the training partition into K folds, with K = 5 as the default. For each candidate, estimate the model K times, each time leaving one fold out and computing the error on that fold. Average the K errors to get the candidate's cross-validated error.
3. **Benchmark in-sample.** Estimate each candidate on the full training partition and compute its expected in-sample error.
4. **Select.** Choose the candidate with the lowest cross-validated error. If two candidates are nearly tied, prefer the simpler one and say so.
5. **Benchmark out-of-sample.** Compute each candidate's error on the holdout partition. Report the selected candidate's holdout error as your estimate of expected out-of-sample error.
6. **Stress-test.** Change the seed several times. Note whether the ranking of the candidates changes.

For the regression task, apply the procedure to all four segments on one partition and one set of folds, so that every model is benchmarked in-sample and out-of-sample on the same rows. In segment 1 the candidates are the four polynomial degrees, and cross-validation selects the optimal degree. Segments 2, 3, and 4 each add one model to the table. Then compare across segments: the optimal polynomial against the spline, the linear multivariate model against the optimal polynomial, and your segment 4 model against the linear multivariate model. State which model you would use and why.

### Error measures

| Task | Primary measure (used for selection) | Also report |
| --- | --- | --- |
| Regression | An error metric you choose and justify, such as RMSE, MSE, or MAE | None required |
| Classification | Accuracy at the 50% threshold, and area under the ROC curve (AUC), both out-of-sample | Confusion matrix, sensitivity, specificity, and the ROC curve of each model |

**Choosing the regression metric is your decision.** Before showing any results, state which metric benchmarks your regression models and why. Consider the units the metric is reported in, how heavily it punishes a few large errors compared with many small ones, and what a reader in your business setting would find easiest to interpret. Use that one metric for every regression model in all four segments, in-sample and out-of-sample, so the numbers are comparable.

Validate the classification task two ways, both out-of-sample:

- **Accuracy at the 50% threshold.** The share of rows classified correctly when a predicted probability of 50% or more is called a 1. Read it from each model's confusion matrix.
- **ROC analysis and AUC.** Each model's ROC curve plots the true positive rate against the false positive rate across every possible threshold. The AUC summarizes the curve in one number: 0.5 is no better than guessing and 1 is perfect separation. For M4, trace the curve from its predicted probability or score.

Report both measures for all four models as cross-validated values and on the holdout partition, and overlay the four holdout ROC curves on one plot. Select the model with the highest cross-validated accuracy, then state whether AUC ranks the models the same way. If the two disagree, explain why: accuracy judges one threshold and AUC judges all of them.

### Diagnostic tools for the classification task

Accuracy and AUC are summaries. The activity must also show the diagnostics they come from, for every model, computed on the holdout partition:

- **Confusion matrix.** The two-by-two table of predicted class against actual class at the 50% threshold, with the true negatives, false positives, false negatives, and true positives labeled and the row and column totals shown. Print accuracy, sensitivity, and specificity beside it, and let the reader switch among the four models.
- **ROC curves.** One plot with the holdout ROC curves of all four models overlaid, the diagonal line of a random ranking for reference, each model's AUC in the legend, and a marker on each curve at the 50% threshold.
- **Threshold slider.** Moving it updates the confusion matrix and moves the markers along the curves, so the reader sees how the two diagnostics are connected.

> **Example: A confusion matrix with the metrics derived from it**
>
> ![Lab panel showing a labeled two-by-two confusion matrix with totals and a grid of metrics computed from it](img/example-05.jpg)
>
> **From the Binary Classification Lab, Part 5.** The four cells are labeled and color-coded, the totals are shown, and accuracy, sensitivity, specificity, and the other metrics are printed underneath with their formulas. A model selector on the left switches which model the matrix describes.

> **Example: A confusion matrix tied to a point on the ROC curve**
>
> ![Lab panel showing a confusion matrix at a fifty percent threshold beside an ROC curve with its area](img/example-06.jpg)
>
> **From the Binary Classification Lab, Part 6.** Moving the threshold slider updates the confusion matrix and moves the marked point along the ROC curve; the AUC is printed beside the curve. The confusion matrix at one threshold is one point on the curve.

> **Example: ROC curves of two models overlaid, with AUC**
>
> ![Lab panel showing logit and probit ROC curves overlaid with their AUC values and a threshold marker](img/example-07.jpg)
>
> **From the Binary Classification Lab, Part 7.** The logit and probit ROC curves are drawn on one plot against the random-ranking diagonal, with each AUC printed and the threshold point marked on each curve. Your plot does the same for all four of your models.

### Benchmark table

Each task must display this table, updating live as the reader changes the seed, the split, or K:

| Candidate | Parameters | Expected in-sample error | Cross-validated error | Holdout error |
| --- | --- | --- | --- | --- |
| Degree 1 |  |  |  |  |
| Degree 2 |  |  |  |  |
| Degree 3 |  |  |  |  |
| Degree 4 |  |  |  |  |
| Spline |  |  |  |  |
| Multivariate, linear |  |  |  |  |
| Multivariate, model of your choice |  |  |  |  |

The rows above are for the regression task; the classification table has rows M1 through M4. Highlight the selected candidate. For segment 1 of the regression task, plot the three error columns against polynomial degree so the reader can see in-sample error fall while out-of-sample error turns back up. Then show the optimal polynomial, the spline, and the two multivariate models side by side as grouped bars. The classification candidates are different model families, not steps on a complexity ladder, so show their three errors as grouped bars by model. In the Parameters column, list M4's tuning setting. The classification table reports both accuracy and AUC in-sample, cross-validated, and on the holdout partition.

> **Example: Four candidates, one partition, and a live benchmark table**
>
> ![Lab panel showing polynomial fits of degree one to four over a partitioned scatter plot, an error versus degree plot, and a benchmark table](img/example-08.jpg)
>
> **From the Validation and Model Selection Lab, Part 2.** Training rows are blue dots and holdout rows are red triangles. All four fitted curves can be switched on and off in the legend. The error plot shows in-sample error falling with every added degree while out-of-sample error does not, and the table at the bottom highlights the selected candidate. The Re-partition data button redraws everything.

> **Example: K-fold cross-validation with a fold control**
>
> ![Lab panel showing training rows assigned to ten folds, cross-validated error by degree, and a results table](img/example-09.jpg)
>
> **From the Validation and Model Selection Lab, Part 4.** The colored strip shows which fold each training row was dealt into. The reader chooses K, and the cross-validated error for each degree is drawn with its spread across folds. The holdout rows take no part until the final column of the table.

### Required displays for the bivariate regression models

Segments 1 and 2 have one input, so both the data and the search for the best coefficients can be drawn. Show both.

- **Scatter plots.** The output against the key input, with training rows as blue dots and holdout rows as red triangles, each polynomial's fitted curve, and the spline's fitted curve with its knots marked. The first example in this step shows the layout.
- **Parameter space search diagram.** A map of the cost C(β) over the model's coefficients, with the search for its minimum drawn on it. For the degree-1 model the parameter space is the plane of the intercept β<sub>0</sub> and the slope β<sub>1</sub>: draw the level curves of the cost, mark the least-squares solution, and draw the path a gradient descent search takes from a starting guess the reader can set, with a control for the learning rate η. For the optimal polynomial, which may have more than two coefficients, draw the same map over two coefficients you choose, hold the others at their estimates, and tell the reader which two you chose.
- **Regularization constraints on the search.** On the same map, draw the region the penalty confines the coefficients to at the current λ: a circle for ridge and a diamond for lasso. Mark the regularized solution where the cost's level curves first touch that region. As the reader raises λ, the region shrinks and the solution travels from the unregularized solution toward zero. This display belongs with the Step 5 panel for the bivariate models.

Standardize the input before drawing the map. On raw units the cost surface is usually a valley too narrow to read.

> **Example: A scatter plot, a cost trace, and the search drawn on the cost surface**
>
> ![Lab panel showing a scatter plot with a fitted line, the cost at each iteration, a gradient descent path on a contour map of the cost, and the same surface in three dimensions](img/example-10.jpg)
>
> **From the From Bisection to Gradient Descent lab, Part 2.** The scatter shows the fitted line at the current guess. The map underneath shows the level curves of the cost over the intercept and the slope, with the path of the search in red and the exact solution marked. The reader sets the learning rate, the starting guess, and the tolerance.

> **Example: A regularization constraint region on the parameter space**
>
> ![Lab panel showing error contours over two coefficients with a shaded lasso budget region, the regularized and unregularized solutions, and coefficient paths](img/example-11.jpg)
>
> **From the Regularization Lab, Part 5.** The level curves of the in-sample error are drawn over two coefficients, with the lasso region shaded. The regularized solution sits where the curves first touch the region, and the dashed line traces how it moves as the penalty changes. The toggle switches the region between ridge, elastic net, and lasso.

### Required interactions

- A seed field and a re-partition button. The lock-seed checkbox starts unchecked.
- A control for the training share, from 50% to 90%.
- A control for K, including K = n for leave-one-out when the data are small enough to compute it quickly.
- A plot of the partition: blue dots for training rows, red triangles for holdout rows.
- Checkboxes to overlay each polynomial's fitted curve and the spline's fitted curve (regression) or each model's decision boundary on two chosen inputs (classification).
- For the two multivariate regression models, a plot of predicted against actual values with training and holdout rows marked.
- For the regression task, a control for the spline's number of interior knots, from 1 to 5, with the knot positions marked on the scatter plot.
- A “Restore defaults” link on every panel.

> **Gotcha**
>
> The holdout partition is only an honest estimate if it played no part in choosing the model. The moment you pick the candidate with the lowest holdout error, that error is optimistic. Select on cross-validated error; use the holdout to report.

> **Think about it**
>
> - Expected in-sample error falls with every added parameter. Why does that not make the most complex candidate the best one?
> - When you re-partition, which candidates' errors move the most? What does that say about their variance?
> - How does the cross-validated error change as K goes from 3 to 10 to n? What is the cost of a larger K?

<a id="step5"></a>

## Step 5: Tune or regularize each model

For every model you benchmarked in Step 4, in both tasks, try to lower its expected out-of-sample error by model tuning or regularization, wherever the model allows it. Not every model has something to adjust. When one does not, say so in the activity and explain why.

### What applies to each model

| Task | Model | Tuning or regularization to try |
| --- | --- | --- |
| Regression | Optimal polynomial | The degree was already tuned in Step 4. Apply a ridge and a lasso penalty to its coefficients. |
| Regression | Spline | Tune the number of interior knots. A smoothing penalty is an alternative if you used a smoothing spline. |
| Regression | Linear multivariate | Ridge and lasso penalties. Lasso can also remove inputs. |
| Regression | Model of your choice (segment 4) | Its own complexity control, listed in the second table below. The same controls apply when the technique predicts a numeric output. |
| Classification | Linear probability model | Ridge and lasso penalties. |
| Classification | Logit model | Ridge and lasso penalties added to the cross-entropy error. |
| Classification | Probit model | Ridge and lasso penalties if your tools support them. If they do not, say so. |
| Classification | M4 | Its own complexity control, listed in the second table below. |

### Regularizing a model with coefficients

Regularization adds a penalty on the size of the coefficients to the cost function. With the ridge (L2) penalty, the regularized cost is:

$$C_\lambda(\beta) = C(\beta) + \lambda \sum_{j=1}^{k} \beta_j^2$$

The lasso (L1) penalty replaces the squared coefficients with their absolute values. C(β) is the mean squared error for the regression models and the linear probability model, and the cross-entropy error for the logit model. The intercept is not penalized.

1. **Standardize the inputs** using the mean and standard deviation of the training partition only. Apply those same values to the holdout partition.
2. **Set a grid of λ values** starting at λ = 0, which reproduces the unregularized model from Step 4.
3. **Tune λ by cross-validation** on the training partition, using the same folds as Step 4. Do this once for ridge and once for lasso.
4. **Re-estimate** the model on the full training partition at each tuned λ.
5. **Compare on the holdout partition:** unregularized, ridge at its tuned λ, and lasso at its tuned λ.

### Tuning a model through its own control

The spline, the segment 4 regression model, and M4 are adjusted through a tuning setting instead of a coefficient penalty. Tune it by the same cross-validation procedure: try a grid of values on the training folds, pick the value with the lowest cross-validated error, re-estimate on the full training partition, and compare with the default setting on the holdout partition. For the spline, the setting is the number of interior knots. For the segment 4 regression model and for M4, use the control for your technique:

| Technique | Control to tune | More regularization means |
| --- | --- | --- |
| k-nearest neighbors | Number of neighbors | More neighbors |
| Naive Bayes | Laplace correction | A larger correction |
| Support vector machine | Cost of a margin violation | A lower cost and a wider margin |
| Neural network | Weight decay λ | A larger λ |
| CART | Tree depth or minimum rows per leaf | A shallower tree |
| Bagging | Depth of each tree | Shallower trees |
| Random forest | Depth of each tree; inputs tried per split | Shallower trees or fewer inputs per split |
| Boosting (AdaBoost, gradient boosting, or XGBoost) | Depth of each tree; number of boosting rounds; learning rate | Shallower trees, fewer rounds, or a lower learning rate |

### Required displays

- **Error against the tuning value.** For each model you tune or regularize, expected in-sample error in blue and cross-validated error in red, plotted against λ or the tuning setting, with a vertical line at the tuned value.
- **Coefficient paths.** For each penalized model, each coefficient plotted against λ, so the reader sees ridge shrink coefficients toward zero and lasso set some exactly to zero.
- **The constraint region** on the parameter space map for the bivariate regression models, as described in Step 4.
- **A slider** for λ or the tuning setting that moves the fitted curve, the predictions, or the decision boundary and updates the errors live.
- **A ridge / lasso toggle** for the penalized models. An elastic-net mixing control is optional.
- **A model selector** so one panel per task serves all of that task's models.
- **A summary table per task,** with one row for every model from Step 4:

| Model | What was tuned or regularized | Tuned value | Holdout error before | Holdout error after | Improved? |
| --- | --- | --- | --- | --- | --- |
|  |  |  |  |  |  |
|  |  |  |  |  |  |
|  |  |  |  |  |  |
|  |  |  |  |  |  |

Where a model could not be tuned or regularized, write “not applicable” in its row with a one-line reason. For the classification task, report both accuracy and AUC before and after. After tuning, state whether the ranking of the models from Step 4 changed.

> **Example: A penalty slider, error against the penalty, and coefficient paths**
>
> ![Lab panel showing a cubic fit with a penalty slider, error against lambda, coefficient paths, and a coefficient table](img/example-12.jpg)
>
> **From the Validation and Model Selection Lab, Part 3.** The degree chosen in the selection step is carried in, with a ridge / lasso toggle and a penalty slider. The left plot shows in-sample and out-of-sample error against the penalty, the right plot shows the coefficient paths, and the table compares the unregularized and penalized coefficients.

> **Gotcha**
>
> Tuning and regularization are not guaranteed to help. If a model is already simple, the tuned λ may be close to zero and the holdout error may not move. That is a legitimate finding. Report it and explain it; do not search for a seed that makes the tuned model look better.

> **Think about it**
>
> - As λ grows, expected in-sample error must rise. Why can expected out-of-sample error fall anyway?
> - Why must the inputs be standardized before the penalty is applied?
> - Which model gained the most from tuning or regularization, and which gained nothing? Does the number of parameters explain the difference?
> - Which coefficients did lasso remove first? Does that match what you saw in the correlation matrix?

<a id="step6"></a>

## Step 6: Assemble the interactive HTML activity

The finished page has ten numbered Parts, 0 through 9: an introduction, four Parts per task, and a closing comparison. Build the regression task first, verify it, then repeat the pattern for classification.

### Page structure

| Part | Content |
| --- | --- |
| 0 | Introduction: the two prediction problems, why they matter, and how to use the page |
| 1 | Regression: the data and its descriptive features (Step 2) |
| 2 | Regression: the models in the four segments (Step 3) |
| 3 | Regression: partitioning, cross-validation, and the benchmark table (Step 4) |
| 4 | Regression: tuning or regularizing each model (Step 5) |
| 5–8 | Classification: the same four Parts in the same order |
| 9 | Closing: what the two tasks had in common, what differed, and your recommendation for each problem |

End the page with the full R and Python replication scripts in collapsed sections.

### Explanatory text

Open each Part from 1 to 8 with a short explanation: what the panel shows, which controls to move, and what to look for. Keep the prose code-agnostic. Explain concepts in words and equations; code appears only in the replication scripts at the end. Your activity does not need Do this, Checkpoint, or Think about it blocks.

### Recommended prompts for Claude

Build the page with Claude one panel at a time, in the order below, and test each panel before requesting the next. Each prompt has four parts: context, ask, constraints, and verify. Replace the bracketed text with your own details. Attach your cleaned data file and codebook to the first prompt, and keep every prompt you send in your prompt log.

**Prompt 1. Set the context and get a plan.**

```text
Context: I am building a single-file interactive HTML activity for a predictive analytics course. It covers two tasks. The regression task predicts [output] from [inputs] using [dataset]. The classification task predicts [binary output] from [inputs] using [dataset]. My data files and codebook are attached, along with the project instructions.
Ask: Read the instructions and propose a build plan: the Parts of the page (0 through 9), the panels in each Part, and the JavaScript functions each panel needs. Do not write code yet.
Constraints: One .html file with its own CSS and JavaScript. No external libraries, no network requests, data embedded in the page.
Verify: List anything in the instructions that my data cannot support, and any question you need answered before we start.
```

**Prompt 2. Page skeleton and styles (HTML and CSS).**

```text
Context: We agreed on the build plan above.
Ask: Write the page skeleton: a header, a navigation bar linking to Parts 0 through 9, an empty section for each Part, and my two datasets embedded as JavaScript arrays. Write the CSS for the whole page: headings, explanatory text, panels, controls, tables, and figure captions.
Constraints: Readable on a laptop and a phone. Controls are labeled and usable by keyboard. One color palette throughout: training data blue, holdout data red.
Verify: Tell me how to confirm the page opens offline with no console errors, and print the row and column counts of each embedded dataset to the console.
```

**Prompt 3. Shared tools (JavaScript).**

```text
Context: The skeleton is working.
Ask: Add shared JavaScript helpers used by every panel: a seeded random number generator, a function that partitions rows into training and holdout sets for a given seed and training share, a function that assigns training rows to K folds, a function that standardizes inputs using training means and standard deviations, and chart helpers that draw scatter plots, histograms, bar charts, and line plots as SVG.
Constraints: Every panel that uses randomness has a seed field, a lock-seed checkbox that starts unchecked, and a Restore defaults link.
Verify: At seed [10], print the training row indices to the console, and add a button that downloads them as a CSV so my R and Python scripts can use the same rows.
```

**Prompt 4. Descriptive panels (Parts 1 and 5).**

```text
Context: Shared tools are working. My variable types and definitions are in the attached codebook.
Ask: Build the descriptive section for the [regression / classification] task: a data card, a variable table, a distribution explorer with a variable dropdown and summary statistics, and a correlation matrix with values printed in the cells. For regression, add an input-versus-output scatter with a dropdown for the input. For classification, add class counts, distributions split by class, and a two-input scatter colored by class.
Constraints: Histograms for numeric variables, bar charts for categorical variables. All charts update when a dropdown changes.
Verify: Print the mean, median, and standard deviation of every numeric variable so I can check them against my scripts.
```

**Prompt 5. Regression candidates and benchmark (Parts 2 and 3).**

```text
Context: My regression task predicts [output] and has four segments. Segment 1: polynomials of degree 1 to 4 in one input, [key input], the numeric input most highly correlated with the output. Segment 2: a natural cubic regression spline in that same input, with interior knots at evenly spaced quantiles of the training values (default 3 knots, boundary knots at the training minimum and maximum). Segment 3: a linear regression on [list of inputs] with no nonlinear transformations. Segment 4: [my chosen technique: neural network, support vector machine, tree-based model, or k-nearest neighbors] on the same inputs, predicting the numeric output, with default setting [value]. My error metric is [metric], because [reason].
Ask: Estimate the models in segments 1 to 3 by least squares and the segment 4 model by its own training method, all on the training partition. Build a panel with seed, training share, and K controls that fills a benchmark table with expected in-sample error, K-fold cross-validated error, and holdout error for every model, all in my error metric. Highlight the polynomial degree with the lowest cross-validated error. Add a plot of the three errors against polynomial degree, grouped bars comparing the optimal polynomial, the spline, and the two multivariate models, a plot of the partition with blue dots for training and red triangles for holdout, checkboxes that overlay each bivariate fitted curve, a predicted-versus-actual plot for each multivariate model, and a control for the number of interior knots from 1 to 5 with the knots marked on the scatter. For the bivariate models, also draw a parameter space search diagram on standardized inputs: level curves of the cost over the intercept and slope of the degree-1 model, and over two coefficients I choose for the optimal polynomial with the others held at their estimates, with the least-squares solution marked and a gradient descent path from a starting guess and learning rate I can set.
Constraints: Everything recomputes when a control changes. All models use the same partition and the same folds. The segment 4 model uses the page seed for any random step. Show each model's equation or description and its parameter count.
Verify: At the default settings, print every coefficient, the knot positions, and all twenty-one error values to the console.
```

**Prompt 6. Classification candidates and benchmark (Parts 6 and 7).**

```text
Context: My classification candidates are the linear probability model, the logit model, and the probit model, all using the signal [signal equation], plus [my M4 technique] with default setting [value].
Ask: Estimate all four on the training partition in JavaScript. Estimate logit and probit by an iterative method run to convergence, and show the iteration count. Build the same benchmark panel as the regression task, reporting both accuracy at a 50% threshold and AUC for each model in-sample, cross-validated, and on the holdout rows, with grouped bars instead of a complexity plot. Add the diagnostics for the holdout rows: a labeled confusion matrix with accuracy, sensitivity, and specificity and a selector to switch among the four models, the four ROC curves overlaid on one plot with the random-ranking diagonal and each AUC in the legend, and a threshold slider that updates the matrix and moves a marker along each curve. On a scatter of two inputs I choose, shade each model's predicted regions blue and red.
Constraints: Report how many LPM fitted values fall below 0 or above 1. [M4 technique] must use the page's seed for any random step.
Verify: Print each model's coefficients or fitted structure, its confusion matrix, its accuracy, and its AUC on the holdout rows at the default settings.
```

**Prompt 7. Tuning and regularization panels (Parts 4 and 8).**

```text
Context: The [regression / classification] task has these models from the benchmark panel: [list]. I want to tune or regularize each one where that is possible.
Ask: Build one panel with a model selector. For each model with coefficients, standardize the inputs with training statistics, add a ridge / lasso toggle and a lambda slider on a grid that starts at 0, tune lambda by cross-validation using the same folds as before, and plot each coefficient against lambda. For [the spline / my segment 4 regression technique / my M4 technique], tune [number of interior knots / its control] over a grid by the same cross-validation instead. For every tuned model, plot expected in-sample error in blue and cross-validated error in red against the tuning value with a vertical line at the tuned value. For the bivariate regression models, draw the ridge or lasso constraint region for the current lambda on the parameter space map and mark the regularized solution where the cost contours touch it. Fill a summary table with one row per model: what was tuned, the tuned value, and the holdout error before and after.
Constraints: Do not penalize the intercept. At lambda = 0 the coefficients must equal the unregularized ones. If a model cannot be tuned or regularized, show "not applicable" in its row with the reason, and tell me why.
Verify: Print the tuned value and the holdout error before and after for each row of the table.
```

**Prompt 8. Replication scripts.**

```text
Context: The page is complete. Here are the console values it prints at the default settings: [paste].
Ask: Write one R script and one Python script that load my cleaned data and the exported training row indices, then reproduce every coefficient and every error in both benchmark tables and both regularization tables.
Constraints: Use the same fold assignments as the page. Comment every step.
Verify: Have each script print a table comparing its value, the page's value, and the difference, and flag any difference beyond three significant digits.
```

**Prompt 9. Explanatory text.**

```text
Context: Here is the explanatory text I drafted for each Part, and my closing for Part 9: [paste].
Ask: Place my text at the top of the matching Parts and my closing in Part 9. Point out any number I quote that does not match what the page computes, and any statement that is conceptually wrong. Do not rewrite my text.
Constraints: Each of Parts 1 through 8 opens with a short explanation of what the panel shows and which controls to move. Explanations are in words and equations, with no code in the prose.
Verify: List every number quoted in my text beside the value the page computes at the default settings.
```

**Prompt 10. Final audit.**

```text
Context: Attached are my finished page, both scripts, and the project instructions.
Ask: Audit the page against the six acceptance tests and the rubric. For each item, say pass or fail and quote the evidence.
Constraints: Do not fix anything yet. Report only.
Verify: Give me the list of failures in order of the points at risk.
```

Write the explanatory text and the Part 9 closing yourself, then use Prompt 9 to place and check them. When a number on the page disagrees with your scripts, give Claude both values and ask it to find the cause before changing any code.

### Acceptance tests

Your page passes when all of these hold at the default settings:

1. The file opens offline in a current browser with no console errors.
2. The same seed produces the same partition and the same benchmark table on every reload.
3. Every coefficient and error shown matches your replication scripts to at least three significant digits. Export the partition's row indices from the page and load them in your scripts so both use identical rows.
4. At λ = 0, each regularized model reproduces its unregularized coefficients from Step 4.
5. The R script and the Python script agree with each other.
6. Every number quoted in the text of the page matches what the page computes.

> **Gotcha**
>
> An AI assistant will produce a page that looks finished long before it is correct. A logistic regression estimated in the browser that stops before converging gives plausible-looking but wrong coefficients. Acceptance test 3 is how you catch it.

<a id="step7"></a>

## Step 7: Publish your activity on GitHub Pages

Your finished activity lives in a public GitHub repository and is served as a live web page by GitHub Pages, so anyone with the link can open it. There are four stages: create an account, create the repository, sync it with Claude Code, and turn on Pages.

### 7.1 Create a free GitHub account

1. Go to [github.com](https://github.com) and choose **Sign up**.
2. Enter your email address, create a password, and choose a username. The username becomes part of your page's address, so pick one you would put on a résumé.
3. Verify your email address and stay on the free plan.

### 7.2 Create the project repository

1. In the upper-right corner of any GitHub page, open the **+** menu and choose **New repository**.
2. Name it `buan381-project`. Use lowercase letters and hyphens, no spaces.
3. Set the visibility to **Public**. GitHub Pages on a free account publishes from public repositories.
4. Turn on **Add README**, then choose **Create repository**.

Organize the repository like this. The activity must be named exactly `index.html` and sit at the top level, because that is the file GitHub Pages serves as your site's home page.

```text
buan381-project/
  index.html        your interactive activity
  README.md         what the project is and how to run the scripts
  codebook.md       data sources and every cleaning step
  prompt-log.md     the prompts that produced the final page
  data/             raw and cleaned .csv files
  scripts/          replication.R and replication.py
```

### 7.3 Sync the repository with Claude Code

Claude Code is the version of Claude that works directly inside a project folder and handles git for you: it stages changes, writes commit messages, and pushes to GitHub. It requires a paid Claude plan. Choose one of the two routes.

**Route A: on your computer (recommended).**

1. Install the Claude desktop app, sign in, and open its **Code** tab. Claude Code is included, so there is nothing else to install. If you prefer a terminal, install it with the command for your system:

   ```text
   macOS or Linux:        curl -fsSL https://claude.ai/install.sh | bash
   Windows PowerShell:    irm https://claude.ai/install.ps1 | iex
   ```

2. Make an empty folder for the project and open it in the Code tab, or in a terminal move into the folder and run `claude`.

3. Send the setup prompt below. The first time Claude pushes, GitHub asks you to sign in; follow the sign-in steps Claude gives you.

4. After every working session, send the update prompt.

**Setup prompt. Connect the folder to GitHub.**

```text
Context: I have a new GitHub repository at https://github.com/[username]/buan381-project. My project files are in [folder]: the activity [file name].html, my data files, my R and Python scripts, my codebook, and my prompt log.
Ask: Clone the repository into this folder and copy my project files into it. Rename the activity to index.html at the top level, put the data in data/ and the scripts in scripts/, and write a README.md that describes the project and how to run the replication scripts. Then commit everything and push to the main branch.
Constraints: Do not change the contents of the activity, the data, or the scripts. Do not commit anything from outside this folder. If GitHub sign-in is needed, walk me through it one step at a time.
Verify: Show me the output of git status after the push and give me the link to the commit on GitHub.
```

**Update prompt. Send after each working session.**

```text
Context: I changed files in this repository during this session.
Ask: Summarize what changed, commit it with a message that says what changed and why, and push to the main branch.
Constraints: Commit only files inside this repository. Do not rewrite earlier commits.
Verify: Confirm the push succeeded and remind me of the address of my live page so I can check it.
```

**Route B: in the browser, nothing to install.**

1. Upload your existing files to the repository: on the repository page choose **Add file**, then **Upload files**, drag the files in, and commit.
2. Go to [claude.ai/code](https://claude.ai/code), connect your GitHub account when asked, and give Claude access to `buan381-project`.
3. Select the repository and describe the change you want. Claude works on its own copy of the repository and pushes its changes to a branch for you to review.
4. On GitHub, open the pull request for that branch and merge it into `main`. Your live page updates only after the merge.

### 7.4 Turn on GitHub Pages

1. On your repository page, choose **Settings**.
2. In the sidebar, under “Code, planning, and automation,” choose **Pages**.
3. Under “Build and deployment,” set **Source** to **Deploy from a branch**.
4. Set the branch to `main` and the folder to `/ (root)`, then choose **Save**.
5. Wait a few minutes and refresh. The Pages screen shows your live address: `https://[username].github.io/buan381-project/`

From then on, every push to `main` republishes the page automatically.

> **Checkpoint**
>
> Open your live address in a private browser window, or on a different device. The activity should load, and acceptance tests 1 and 2 should pass on the live page exactly as they do on the file.

> **Gotcha**
>
> A GitHub Pages site is public on the internet. Confirm that your data's license allows you to redistribute it, and remove any personal information before you push. If the live address shows a “404” page, check that the file is named `index.html`, that it sits at the top level of `main`, and that a few minutes have passed since the push.

Official instructions, if a screen looks different from these steps: [GitHub Pages quickstart](https://docs.github.com/en/pages/quickstart), [Claude Code quickstart](https://code.claude.com/docs/en/quickstart), and [Claude Code in the browser](https://code.claude.com/docs/en/web-quickstart).

<a id="submission"></a>

## Submission checklist and rubric

Submit one zipped folder containing the items below, together with the links to your GitHub repository and your live page. The project is graded out of 100 points.

### Checklist

- [ ] Approved dataset proposal
- [ ] Activity as a single `.html` file that opens offline
- [ ] Raw data, cleaned data, and codebook with every cleaning step
- [ ] R replication script and Python replication script
- [ ] AI prompt log
- [ ] Links to the GitHub repository and the live GitHub Pages address, with the activity named `index.html`
- [ ] All six acceptance tests pass at the default settings
- [ ] Both tasks include Parts for description, candidates, benchmarking, and tuning or regularization

### Rubric

| Component | Points | Full credit looks like |
| --- | --- | --- |
| Datasets and provenance | 10 | Both datasets meet the requirements, the source is documented, the codebook is complete, and no leakage variables remain |
| Descriptive exploration | 15 | All required displays work for both tasks and the displays lead the reader toward the model candidates |
| Model candidates | 10 | Regression: all four segments present (optimal polynomial, spline, linear multivariate, and one model of your choice that also handles numeric outputs), with the spline explained correctly. Classification: LPM, logit, probit, and one multi-class technique on the same inputs. Each is written out and justified from the data |
| Partitioning, cross-validation, and benchmarking | 25 | Correct procedure, live benchmark table and error-versus-complexity plot, regression error metric chosen and justified, scatter plots and parameter space search diagrams shown for the bivariate models, confusion matrices and ROC curves shown for the classification models, every model benchmarked in-sample and out-of-sample, selection made on cross-validated error, holdout used only to report |
| Tuning and regularization | 15 | Tuning or regularization attempted on every model where it applies and tuned by cross-validation, models where it does not apply are identified with a reason, required displays present, results reported honestly whether or not they helped |
| Interactivity and teaching design | 15 | Controls are responsive and clearly labeled, defaults can be restored, a classmate can complete the activity without help, and the closing Part states a recommendation for each problem using course terminology correctly |
| Reproducibility | 10 | Page, R script, and Python script agree; seeds reproduce results; prompt log included; repository and live page are public and current |

---

BUAN / ECON 381 · Project instructions
