"""Write the Seg-CQ500 SHA-256 manifest and mark the source files read-only.

Not for clinical use. Reads data/raw/seg_cq500/ in place; copies nothing.
Output: data/external/Seg-CQ500/manifests/files.csv
"""

from __future__ import annotations

import csv
import os
import stat
import sys
from pathlib import Path

PROJECT_ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(PROJECT_ROOT / "src"))

from research.external_eval import (  # noqa: E402
    CASE_FILES,
    SEG_CQ500_MANIFEST,
    SEG_CQ500_VOLUMES,
    list_cases,
    sha256_file,
)

FIELDS = ["case_id", "file_role", "relative_path", "size_bytes", "sha256"]


def main() -> None:
    cases = list_cases()
    if not cases:
        raise SystemExit(f"No */CT.nii found under {SEG_CQ500_VOLUMES}")
    rows = []
    for case_id in cases:
        for name in CASE_FILES:
            path = SEG_CQ500_VOLUMES / case_id / name
            if not path.is_file():
                raise SystemExit(f"Missing {path}")
            os.chmod(path, stat.S_IREAD | stat.S_IRGRP | stat.S_IROTH)
            rows.append(
                {
                    "case_id": case_id,
                    "file_role": name.split(".")[0],
                    "relative_path": path.relative_to(PROJECT_ROOT).as_posix(),
                    "size_bytes": path.stat().st_size,
                    "sha256": sha256_file(path),
                }
            )
            print(f"{case_id} {name} {rows[-1]['sha256'][:12]}")
    SEG_CQ500_MANIFEST.parent.mkdir(parents=True, exist_ok=True)
    with SEG_CQ500_MANIFEST.open("w", newline="", encoding="utf-8") as handle:
        writer = csv.DictWriter(handle, fieldnames=FIELDS)
        writer.writeheader()
        writer.writerows(rows)
    print(f"{len(cases)} cases, {len(rows)} files -> {SEG_CQ500_MANIFEST}")


if __name__ == "__main__":
    main()
