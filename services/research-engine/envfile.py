"""Reads settings from a file named .env next to this program, so they need not be typed into every window.
Lines look like NAME=value. A value already set in the window wins over the file."""
import os, pathlib

def load(path=None):
    path = pathlib.Path(path) if path else pathlib.Path(__file__).parent / ".env"
    if not path.is_file():
        return 0
    n = 0
    for line in path.read_text(encoding="utf-8-sig").splitlines():
        line = line.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        name, value = (x.strip() for x in line.split("=", 1))
        if len(value) >= 2 and value[0] == value[-1] and value[0] in "\"'":
            value = value[1:-1]
        if name and value and name not in os.environ:
            os.environ[name] = value; n += 1
    return n
