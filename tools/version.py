"""Publish a monotonically numbered snapshot of the game's source and assets."""
from contextlib import contextmanager
import hashlib
import os
from pathlib import Path
import re
import tempfile
import threading
import time

try:
    import fcntl
except ImportError:  # Windows
    fcntl = None
    import msvcrt

ROOT = Path(__file__).resolve().parents[1]
VERSION = Path("src/version.js")
_threads = threading.Lock()


def source_paths(root):
    root = Path(root)
    paths = [root / p for p in ("index.html", "style.css", "serve.py", "build-dist.sh", "tools/version.py")]
    paths.extend(p for p in (root / "src").rglob("*") if p.is_file() and p != root / VERSION)
    return sorted(paths)


@contextmanager
def _exclusive(root):
    """One publish per project at a time, across processes and threads."""
    if fcntl:
        lock = os.open(root, os.O_RDONLY)
        try:
            fcntl.flock(lock, fcntl.LOCK_EX)
            yield
        finally:
            os.close(lock)
        return
    # Windows can neither open nor lock a folder, so the first byte of a file in the
    # temporary folder stands in for it. Such a lock belongs to a handle, so threads
    # of one process queue at the thread lock first.
    project = hashlib.sha256(os.fsencode(root.resolve())).hexdigest()[:16]
    with _threads, open(Path(tempfile.gettempdir()) / f"splatdrive-{project}.version.lock", "a+b") as lock:
        lock.seek(0)
        while True:
            try:
                msvcrt.locking(lock.fileno(), msvcrt.LK_NBLCK, 1)
                break
            except OSError:
                time.sleep(0.02)
        try:
            yield
        finally:
            lock.seek(0)
            msvcrt.locking(lock.fileno(), msvcrt.LK_UNLCK, 1)


def publish(root=ROOT):
    root = Path(root)
    target = root / VERSION
    with _exclusive(root):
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
        # Without newline the file would get Windows line endings there and differ from Git's copy.
        with tempfile.NamedTemporaryFile(dir=root, mode="w", newline="\n", delete=False) as out:
            tmp = Path(out.name)
            out.write(f"// sha256: {key}\nexport const programVersion={number};\n")
        try:
            tmp.chmod(0o644)
            tmp.replace(target)
        finally:
            tmp.unlink(missing_ok=True)
        return number


if __name__ == "__main__":
    print(publish())
