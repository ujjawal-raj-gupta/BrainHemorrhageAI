"""Demo-cohort file list. Not the locked 29."""

from __future__ import annotations

import math
from dataclasses import dataclass
from pathlib import Path

import pandas as pd

from research.protocol import PROJECT_ROOT

MANIFEST = PROJECT_ROOT / "data" / "demo" / "MANIFEST.csv"
DEMO_IMAGES = PROJECT_ROOT / "data" / "demo"
DEMO_LABELS = PROJECT_ROOT / "data" / "demo" / "ground_truth"


class DemoCohortError(ValueError):
    """Raised when a demo cohort includes a locked-test id or a blank split."""


@dataclass(frozen=True)
class DemoCase:
    case_id: str
    ct_path: Path
    gt_path: Path
    split: str
    subtypes: str
    edh_ml: float
    total_ml: float


def _split_text(value: object) -> str:
    if value is None:
        return ""
    if isinstance(value, float) and math.isnan(value):
        return ""
    text = str(value).strip()
    if text.lower() in {"", "nan", "none"}:
        return ""
    return text


def _case_id(filename: str) -> str:
    return filename.replace(".nii.gz", "").replace(".nii", "")


def validate_demo_cohort(cases: list[DemoCase]) -> None:
    """Reject locked-test ids and unresolved splits in the cohort that will be scored.

    Does not rewrite the manifest. ``split=test`` must stay ``split=test``.
    """
    problems: list[str] = []
    for case in cases:
        split = _split_text(case.split)
        if split.lower() == "test":
            problems.append(f"locked-test id in demo cohort: {case.case_id}")
        elif split == "":
            problems.append(f"blank split in demo cohort: {case.case_id}")
    if problems:
        raise DemoCohortError(
            "Demo cohort failed test-set protection. "
            + "; ".join(problems)
            + ". Do not relabel split=test as split=demo."
        )


def partition_demo_table(table: pd.DataFrame) -> dict[str, list[str]]:
    """Split manifest filenames into active, locked-test, and unresolved."""
    active: list[str] = []
    locked_test: list[str] = []
    unresolved: list[str] = []
    for row in table.itertuples(index=False):
        filename = str(row.filename)
        case_id = _case_id(filename)
        split = _split_text(getattr(row, "split", ""))
        if split.lower() == "test":
            locked_test.append(case_id)
        elif split == "":
            unresolved.append(case_id)
        else:
            active.append(case_id)
    return {
        "active": active,
        "locked_test": locked_test,
        "unresolved": unresolved,
    }


def list_demo_cases(manifest: Path | None = None) -> list[DemoCase]:
    path = manifest or MANIFEST
    if not path.is_file():
        raise FileNotFoundError(f"Missing demo manifest: {path}")
    table = pd.read_csv(path)
    parts = partition_demo_table(table)
    if parts["unresolved"]:
        raise DemoCohortError(
            "Demo manifest has an unresolved blank split for "
            + ", ".join(parts["unresolved"])
            + ". splits.csv is not in this checkout, so the split was not guessed. "
            "Locked-test rows stay split=test and are excluded: "
            + ", ".join(parts["locked_test"])
            + "."
        )
    cases: list[DemoCase] = []
    held = set(parts["locked_test"])
    for row in table.itertuples(index=False):
        filename = str(row.filename)
        case_id = _case_id(filename)
        if case_id in held:
            continue
        folder = str(row.folder).replace("\\", "/")
        rel = Path(folder) / filename
        image_root = path.parent if manifest is not None else DEMO_IMAGES
        label_root = (
            path.parent / "ground_truth" if manifest is not None else DEMO_LABELS
        )
        ct_path = image_root / rel
        gt_path = label_root / rel
        if manifest is None and (not ct_path.is_file() or not gt_path.is_file()):
            continue
        split = _split_text(getattr(row, "split", ""))
        cases.append(
            DemoCase(
                case_id=case_id,
                ct_path=ct_path,
                gt_path=gt_path,
                split=split,
                subtypes=str(getattr(row, "subtypes", "")),
                edh_ml=float(getattr(row, "EDH_mL", 0.0) or 0.0),
                total_ml=float(getattr(row, "total_mL", 0.0) or 0.0),
            )
        )
    validate_demo_cohort(cases)
    if manifest is None and not cases:
        raise FileNotFoundError("No demo CT/GT pairs found under data/demo.")
    return cases
