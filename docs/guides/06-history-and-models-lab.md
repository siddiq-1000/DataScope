# Lab 06 — History & Models Lab

**Route:** `/history/`

The **History & Models Lab** stores your saved predictions and lab scenarios in a local **SQLite** database (`POST /api/history`), lets you grade them with the real round winner, export graded data for future retraining, and compare benchmark metrics across **Logistic Regression**, **Random Forest**, and **XGBoost**.

---

## What It Does
- **Persistent Prediction History:** Lists all saved predictions and scenarios with timestamp, label, source lab, map, predicted T-win %, and predicted winner.
- **Outcome Grading (`POST /api/outcome`):** Lets you attach the actual round winner (**CT** or **T**) to any saved prediction and tracks your model's **Recorded accuracy** and **Correct** count.
- **Entry Detail Inspector:** Clicking any row reveals the full CT/T probabilities, round score/clock, and the **Top 5 SHAP drivers** recorded at save time.
- **JSON Export:** Downloads all saved entries (raw request features + model responses + graded outcomes) as a `.json` file ready for offline retraining pipelines.
- **Model Comparison (`metrics.json`):** Displays a grouped bar chart and table comparing **Logistic Regression**, **Random Forest**, and **XGBoost** across **Accuracy**, **Precision**, **Recall**, **F1**, **ROC AUC**, and single-prediction latency (`ms`).

---

## How to Use It
1. **Filter & Browse Saved Runs:**
   - Use the **All / Predictions / Scenarios** filter at the top of the **Saved history** table.
   - Click any row to open the **Entry detail** panel below it.
2. **Grade Predictions:**
   - In the **Actual** column, click **CT** or **T** to record who actually won the round. A green check (`✓`) or red cross (`✕`) will appear, and the top **Recorded accuracy** stat will update.
3. **Export for Retraining:**
   - Click **Export JSON** in the header to download `datascope-history-YYYY-MM-DD.json`.
4. **Compare Models:**
   - Review the **Model comparison** chart and table on the right to see how the deployed **XGBoost** model compares to Logistic Regression and Random Forest.
