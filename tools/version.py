"""Publish a monotonically numbered snapshot of the game's source and assets."""
import fcntl
import hashlib
import os
from pathlib import Path
import re
import tempfile

ROOT = Path(__file__).resolve().parents[1]
VERSION = Path("src/version.js")


def source_paths(root):
    root = Path(root)
    paths = [root / p for p in ("index.html", "style.css", "serve.py", "build-dist.sh", "tools/version.py")]
    paths.extend(p for p in (root / "src").rglob("*") if p.is_file() and p != root / VERSION)
    return sorted(paths)


def publish(root=ROOT):
    root = Path(root)
    target = root / VERSION
    lock = os.open(root, os.O_RDONLY)
    try:
        fcntl.flock(lock, fcntl.LOCK_EX)
        digest = hashlib.sha256()
        for path in source_paths(root):
            digest.update(path.relative_to(root).as_posix().encode() + b"\0")
            digest.update(hashlib.sha256(path.read_bytes()).digest())
        key = digest.hexdigest()
        previous = target.read_text() if target.exists() else ""
        if previous:
            match = re.fullmatch(r"// sha256: ([a-f0-9]{64})\nexport const programVersion=([1-9][0-9]*);\n", previous)
            if not match:
                raise ValueError(f"Unlesbarer Versionsstand in {target}")
            number = int(match[2])
            if key == match[1]:
                return number
            number += 1
        else:
            number = 1
        with tempfile.NamedTemporaryFile(dir=root, mode="w", delete=False) as out:
            tmp = Path(out.name)
            out.write(f"// sha256: {key}\nexport const programVersion={number};\n")
        try:
            tmp.chmod(0o644)
            tmp.replace(target)
        finally:
            tmp.unlink(missing_ok=True)
        return number
    finally:
        os.close(lock)


if __name__ == "__main__":
    print(publish())
