"""Case-level bootstrap confidence intervals."""

from __future__ import annotations

from typing import Sequence

import numpy as np


def bootstrap_mean_ci(
    values: Sequence[float],
    *,
    cohort: str,
    resampling_unit: str,
    estimand: str,
    n_boot: int = 1000,
    seed: int = 42,
    confidence: float = 0.95,
) -> dict[str, float | int | str | None]:
    """Bootstrap the mean of per-case values.

    ``estimand`` names the statistic. A mean of per-case Dice is not the
    pooled registry Dice.
    """
    array = np.asarray(list(values), dtype=np.float64)
    array = array[np.isfinite(array)]
    n = int(array.size)
    header: dict[str, float | int | str | None] = {
        "cohort": str(cohort),
        "resampling_unit": str(resampling_unit),
        "estimand": str(estimand),
        "n": n,
        "n_boot": int(n_boot),
        "seed": int(seed),
        "confidence_level": float(confidence),
    }
    if n == 0:
        return {**header, "mean": None, "ci_low": None, "ci_high": None}
    observed = float(array.mean())
    if n == 1:
        return {**header, "mean": observed, "ci_low": observed, "ci_high": observed}
    rng = np.random.default_rng(int(seed))
    draws = rng.integers(0, n, size=(int(n_boot), n))
    means = array[draws].mean(axis=1)
    alpha = (1.0 - float(confidence)) / 2.0
    lo, hi = np.quantile(means, [alpha, 1.0 - alpha])
    return {**header, "mean": observed, "ci_low": float(lo), "ci_high": float(hi)}
