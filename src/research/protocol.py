"""Load the frozen research protocol YAML."""

from __future__ import annotations

from pathlib import Path
from typing import Any

import yaml

PROJECT_ROOT = Path(__file__).resolve().parents[2]
DEFAULT_PROTOCOL = PROJECT_ROOT / "config" / "research" / "protocol.yaml"
EDH_EXPERIMENT = PROJECT_ROOT / "config" / "research" / "edh_gated_experiment.yaml"


def load_yaml(path: Path) -> dict[str, Any]:
    if not path.is_file():
        raise FileNotFoundError(f"Missing config: {path}")
    payload = yaml.safe_load(path.read_text(encoding="utf-8"))
    if not isinstance(payload, dict):
        raise ValueError(f"Invalid YAML mapping in {path}")
    return payload


def load_protocol(path: Path | None = None) -> dict[str, Any]:
    return load_yaml(path or DEFAULT_PROTOCOL)


def load_edh_experiment(path: Path | None = None) -> dict[str, Any]:
    return load_yaml(path or EDH_EXPERIMENT)


def reports_root(protocol: dict[str, Any] | None = None) -> Path:
    cfg = protocol or load_protocol()
    return PROJECT_ROOT / str(cfg["paths"]["reports_root"])
