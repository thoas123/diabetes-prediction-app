# Machine learning pipeline

The training code uses the Pima Indians Diabetes Database, a small historical cohort of 768 women of Pima heritage and eight health measurements. It is useful as a reproducible teaching benchmark, but is not representative of the general population and cannot support diagnosis or clinical risk claims.

Run `python -m ml.download_dataset` to fetch and verify the commonly distributed CSV at `data/pima.csv` (SHA-256 is pinned in the fetcher). The accepted header is `pregnancies,glucose,blood_pressure,skin_thickness,insulin,bmi,diabetes_pedigree_function,age,outcome`. The first eight columns are inputs and `outcome` is the historical binary label. The common distribution encodes zero as unavailable for glucose, blood pressure, skin thickness, insulin, and BMI. Training converts those sentinels to missing values and performs median imputation inside each cross-validation and fitted pipeline.

`python -m ml.train` makes a stratified 80/20 split, compares logistic regression, random forest, SVM, and gradient boosting using five-fold stratified CV on training data, selects by mean training CV ROC-AUC, evaluates the winner once on the holdout set, and writes `backend/model.joblib` and `ml/evaluation.json`. No test data is used for model selection. The estimator's raw probabilities are not calibrated clinical risks.

Dataset documentation: [UCI Machine Learning Repository](https://archive.ics.uci.edu/dataset/34/pima%2Bindians%2Bdiabetes). The dataset has important population and historical limitations; see also the [mlbench documentation on zero-coded missing measurements](https://search.r-project.org/CRAN/refmans/mlbench/help/PimaIndiansDiabetes.html).
