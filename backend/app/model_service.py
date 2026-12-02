"""Loads the attached XGBoost pickle once and explains its predictions with SHAP."""
from __future__ import annotations

import hashlib
import json
import math
import pickle
import threading
import time
import warnings
from typing import Any, Dict, List

import numpy as np
import shap
import xgboost

from .config import FEATURE_COLUMNS_PATH, METRICS_PATH, MODEL_PATH, PINNED_XGBOOST_VERSION
from .features import FEATURE_COLUMNS, FEATURE_LABELS, build_feature_vector

# The pickle was serialised by xgboost 2.1.3. Newer releases warn (and may fail) on old
# pickles, so the version is pinned in requirements.txt; the warning is noisy but harmless.
warnings.filterwarnings("ignore", category=UserWarning, module="xgboost")


def _sigmoid(x: float) -> float:
    return 1.0 / (1.0 + math.exp(-x))


class ModelService:
    def __init__(self) -> None:
        with open(FEATURE_COLUMNS_PATH) as fh:
            columns = json.load(fh)
        if columns != FEATURE_COLUMNS:
            raise RuntimeError("feature_columns.json changed after import; refusing to start")
        if len(columns) != 103:
            raise RuntimeError(f"expected 103 feature columns, found {len(columns)}")

        with open(MODEL_PATH, "rb") as fh:
            self.model = pickle.load(fh)
        self.model.set_params(n_jobs=1)  # keep single-row latency predictable
        self.explainer = shap.TreeExplainer(self.model)
        self.lock = threading.Lock()

        if int(self.model.n_features_in_) != len(columns):
            raise RuntimeError(
                f"model expects {self.model.n_features_in_} features, columns file has {len(columns)}"
            )
        classes = list(self.model.classes_)
        if classes != [0, 1]:
            raise RuntimeError(f"unexpected class order {classes}; class 1 must be the T win")

        self.columns = columns
        self.feature_hash = hashlib.sha256(",".join(columns).encode()).hexdigest()[:16]
        self.xgb_version = xgboost.__version__
        self.base_value = float(np.ravel(self.explainer.expected_value)[0])
        booster = self.model.get_booster()
        self.n_trees = int(self.model.get_params().get("n_estimators", 0))
        self.max_depth = self.model.get_params().get("max_depth")
        self.params = {
            "objective": self.model.get_params().get("objective"),
            "learning_rate": self.model.get_params().get("learning_rate"),
            "n_estimators": self.n_trees,
            "max_depth": self.max_depth,
        }
        # Sanity probe: feature order must produce a finite probability.
        probe = np.zeros((1, len(columns)), dtype=np.float32)
        p = float(self.model.predict_proba(probe)[0, 1])
        if not (0.0 <= p <= 1.0):
            raise RuntimeError("model sanity probe returned an invalid probability")

    # ------------------------------------------------------------------ predict
    def predict(self, payload: dict, top_k: int = 8) -> Dict[str, Any]:
        started = time.perf_counter()
        vector = build_feature_vector(payload)
        x = np.asarray([vector], dtype=np.float32)
        with self.lock:
            proba = self.model.predict_proba(x)[0]
            shap_values = np.ravel(self.explainer.shap_values(x))[: len(self.columns)]

        t_prob = float(proba[1])
        ct_prob = float(proba[0])
        base = self.base_value

        drivers = []
        for idx, feature in enumerate(self.columns):
            value = vector[idx]
            sv = float(shap_values[idx])
            delta_pp = (_sigmoid(base + sv) - _sigmoid(base)) * 100.0
            drivers.append(
                {
                    "feature": feature,
                    "label": FEATURE_LABELS[feature],
                    "value": value,
                    "shap_value": round(sv, 5),
                    "delta_pp": round(delta_pp, 2),
                    "direction": "T" if sv >= 0 else "CT",
                }
            )
        total = sum(abs(d["shap_value"]) for d in drivers) or 1.0
        for d in drivers:
            d["share_pct"] = round(abs(d["shap_value"]) / total * 100.0, 1)
        drivers.sort(key=lambda d: abs(d["shap_value"]), reverse=True)

        return {
            "ct_win_probability": round(ct_prob, 5),
            "t_win_probability": round(t_prob, 5),
            "predicted_winner": "T" if t_prob >= 0.5 else "CT",
            "confidence": round(max(t_prob, ct_prob), 5),
            "top_drivers": drivers[:top_k],
            "base_value_log_odds": round(base, 5),
            "feature_count": len(vector),
            "latency_ms": round((time.perf_counter() - started) * 1000, 2),
            "model": {
                "name": "XGBoost classifier",
                "xgboost_version": self.xgb_version,
                "params": self.params,
            },
            "warnings": self._warnings(payload),
        }

    @staticmethod
    def _warnings(payload: dict) -> List[str]:
        out = []
        for side in ("ct", "t"):
            alive = int((payload.get(side) or {}).get("players_alive", 5))
            health = (payload.get(side) or {}).get("health")
            if health is not None and health > alive * 100:
                out.append(f"{side.upper()} HP exceeds {alive * 100} for {alive} living players")
        if payload.get("bomb_planted") and payload.get("map") is None:
            out.append("Bomb planted but no map selected; map one-hots are all zero")
        if payload.get("map") and payload["map"] not in [c[4:] for c in FEATURE_COLUMNS if c.startswith("map_")]:
            out.append(f"Map '{payload['map']}' is not one of the model's eight map columns")
        return out

    # -------------------------------------------------------------------- meta
    def meta(self) -> Dict[str, Any]:
        return {
            "feature_count": len(self.columns),
            "feature_columns_sha256_16": self.feature_hash,
            "xgboost_version": self.xgb_version,
            "pinned_xgboost_version": PINNED_XGBOOST_VERSION,
            "n_trees": self.n_trees,
            "max_depth": self.max_depth,
            "class_mapping": {"0": "CT win", "1": "T win"},
            "base_value_log_odds": round(self.base_value, 5),
            "model_file": MODEL_PATH.name,
        }

    @staticmethod
    def metrics() -> Dict[str, Any]:
        with open(METRICS_PATH) as fh:
            return json.load(fh)


model_service = ModelService()
