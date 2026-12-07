"""Keep a pre-versioning local server available until its next regular restart."""
import ctypes
import fcntl
import os
from pathlib import Path
import re
import select
import stat
import struct
import sys
import tempfile
import time

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from serve import LIMIT, PNG_HEADER, PNG_END, captured_version, legacy_lock_path
from tools.version import ROOT, publish, source_paths

LEGACY_NAME = re.compile(r'splatdrive-([a-z0-9_]{8})\.png')


def install(path, data):
    with tempfile.NamedTemporaryFile(dir=path.parent, delete=False) as staged:
        try:
            staged.write(data)
            staged.flush()
            try:
                os.link(staged.name, path)
            except FileExistsError:
                if path.is_symlink() or path.read_bytes() != data:
                    raise ValueError(f'Abweichende vorhandene Datei {path}')
        finally:
            os.unlink(staged.name)


def archive_legacy(path, root, current):
    match = LEGACY_NAME.fullmatch(path.name)
    if not match:
        return
    with os.fdopen(os.open(path, os.O_RDONLY | os.O_NOFOLLOW | os.O_NONBLOCK), 'rb') as src:
        info = os.fstat(src.fileno())
        if not stat.S_ISREG(info.st_mode) or info.st_uid != os.getuid() or not 45 <= info.st_size <= LIMIT:
            return
        prefix = src.read(96)
        version = captured_version(prefix)
        if not version or version > current or not prefix.startswith(PNG_HEADER):
            return
        data = prefix + src.read(LIMIT)
    if len(data) != info.st_size or not data.endswith(PNG_END):
        return
    name = f'splatdrive-v{version}-{match[1]}'
    archive = root / 'screenshots'
    receipts = root / 'dist/sierra roja/assets/.capture-receipts'
    for folder in (archive, receipts):
        folder.mkdir(parents=True, exist_ok=True)
    install(archive / (name + '.png'), data)
    install(path.with_name(name + '.png'), data)
    install(receipts / (name + '.css'), b'/* archiviert */\n')
    if path.lstat().st_ino == info.st_ino:
        path.unlink()


def main():
    tmp = Path('/tmp')
    with legacy_lock_path(ROOT).open('a') as lock:
        try:
            fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
        except BlockingIOError:
            return
        server_generation = os.fstat(lock.fileno()).st_mtime_ns
        libc = ctypes.CDLL(None, use_errno=True)
        fd = libc.inotify_init1(os.O_CLOEXEC | os.O_NONBLOCK)
        if fd == -1 or libc.inotify_add_watch(fd, os.fsencode(tmp), 0x8 | 0x80) == -1:
            raise OSError(ctypes.get_errno(), 'inotify')
        event = struct.Struct('iIII')
        current = publish()
        def capture(path):
            try:
                archive_legacy(path, ROOT, current)
            except (OSError, ValueError) as error:
                if not isinstance(error, FileNotFoundError):
                    print(error, file=sys.stderr, flush=True)
        for path in tmp.glob('splatdrive-????????.png'):
            capture(path)
        stamp = None
        next_check = cleanup = 0
        while True:
            now = time.monotonic()
            if now >= next_check:
                if os.fstat(lock.fileno()).st_mtime_ns != server_generation:
                    return
                try:
                    state = [(p, p.stat().st_ctime_ns) for p in source_paths(ROOT)]
                    if state != stamp:
                        current, stamp = publish(), state
                except FileNotFoundError:
                    pass  # An editor replaced a source during enumeration. Recheck next tick.
                next_check = now + .5
            if now >= cleanup:
                for receipt in (ROOT / 'dist/sierra roja/assets/.capture-receipts').glob('splatdrive-v*.css'):
                    if time.time() - receipt.stat().st_mtime > 180:
                        receipt.unlink(missing_ok=True)
                cleanup = now + 60
            ready, _, _ = select.select([fd], [], [], max(0, next_check - time.monotonic()))
            if ready:
                buf = os.read(fd, 65536)
                pos = 0
                while pos < len(buf):
                    _, _, _, size = event.unpack_from(buf, pos)
                    pos += event.size
                    name = os.fsdecode(buf[pos:pos + size].rstrip(b'\0'))
                    pos += size
                    if LEGACY_NAME.fullmatch(name):
                        capture(tmp / name)


if __name__ == '__main__':
    main()
