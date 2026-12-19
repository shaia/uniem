"""Execute the course's Python notebooks and fail on the first error.

Every notebook in public/notebooks/ ends in asserts that compare its numerical result with an analytic one, so
running it is its test. The notebooks are executed in memory and never written back: the published file stays
without outputs, small and diff-able.

Usage (from the repository root, with the environment of notebooks/requirements.txt):
    .venv/Scripts/python.exe scripts/run-notebooks.py              # every notebook
    .venv/Scripts/python.exe scripts/run-notebooks.py <path> ...   # some of them
"""

from __future__ import annotations

import os
import sys
import time
from pathlib import Path

import nbformat
from nbclient import NotebookClient
from nbclient.exceptions import CellExecutionError

ROOT = Path(__file__).resolve().parent.parent
NOTEBOOKS = ROOT / "public" / "notebooks"


def run(path: Path) -> bool:
    nb = nbformat.read(path, as_version=4)
    has_outputs = any(c.get("outputs") for c in nb.cells if c.cell_type == "code")
    client = NotebookClient(
        nb,
        timeout=300,
        kernel_name="python3",
        resources={"metadata": {"path": str(path.parent)}},
    )
    start = time.perf_counter()
    try:
        client.execute()
    except CellExecutionError as e:
        print(f"FAIL {path.relative_to(ROOT)}\n{e}", file=sys.stderr)
        return False
    took = time.perf_counter() - start
    note = "  (the file holds outputs: clear them before committing)" if has_outputs else ""
    print(f"ok   {path.relative_to(ROOT)}  {took:.1f} s{note}")
    return True


def main(argv: list[str]) -> int:
    # headless plotting, and UTF-8 for Hebrew in printed output
    os.environ.setdefault("MPLBACKEND", "Agg")
    os.environ.setdefault("PYTHONIOENCODING", "utf-8")
    paths = [Path(a).resolve() for a in argv] if argv else sorted(NOTEBOOKS.rglob("*.ipynb"))
    paths = [p for p in paths if ".ipynb_checkpoints" not in p.parts]
    if not paths:
        print("no notebooks")
        return 0
    failed = [p for p in paths if not run(p)]
    if failed:
        print(f"{len(failed)} of {len(paths)} notebook(s) failed", file=sys.stderr)
        return 1
    print(f"{len(paths)} notebook(s) ran clean")
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
