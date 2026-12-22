"""Sandbox only. Use python3 -I -B run.py COMMAND."""
from pathlib import Path
import sys

if __name__ == "__main__":
    sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
    from financial_compass.cli import execute
    from financial_compass.storage import Store

    execute(Store())
