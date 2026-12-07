# Ugly Pets Integrity Checker

`ugly-pets-check` is an optional, standalone C23/POSIX administrative utility.
It independently inspects the SQLite database and photo directory used by the
Koa API. It does not change the database or uploaded files.

## Build and run

Requirements: a C compiler, GNU Make, pkg-config and SQLite development
headers/library. Python 3 with SQLite 3.37+ is needed only for the tests. On
Arch Linux, SQLite headers are supplied by the `sqlite` package. On
Debian/Ubuntu, install `build-essential`, `pkg-config`, `libsqlite3-dev` and
`python3`.

From the repository root:

```sh
make -C native
make -C native test
```

Stop the backend before inspection to avoid transient inconsistencies while an
upload is being written. Then run from the repository root:

```sh
./native/ugly-pets-check --database server/data/ugly-pets.sqlite --uploads server/uploads
```

Run the server at least once to initialize the database. A missing uploads
folder is normal before the first photo is uploaded, provided no photo records
exist. `--help` prints usage.

## Checks

- SQLite `PRAGMA integrity_check` and `PRAGMA foreign_key_check`.
- Duplicate user/pet voting pairs and counts of users, pets and votes.
- Stored names matching the server's UUID-based JPEG/PNG filename format.
- Missing, non-regular, oversized or signature-mismatched referenced files.
- Orphaned regular files and unexpected non-regular directory entries.
- Number and total logical byte size of regular upload files.

Exit status: `0` means all checks passed, `1` means an inconsistency was found,
and `2` means an operational error prevented reliable inspection. Operational
errors take precedence over inconsistencies.

## Implementation

The checker opens SQLite with `SQLITE_OPEN_READONLY`, prepares statements with
`sqlite3_prepare_v2`, iterates rows using `sqlite3_step`, reads column values
and releases statements with `sqlite3_finalize`. One read transaction provides a
consistent database snapshot. Directory enumeration uses `readdir`; `openat` and
`fstatat` inspect files relative to the uploads directory. The checker rejects
symbolic links at the final path component. Orphan lookups bind filenames as SQL
parameters rather than interpolating them.

Image checks inspect magic bytes and file size; they do not fully decode images
or validate every byte. The server's Sharp decoder remains responsible for full
upload validation. This utility does not repair problems, protect against
concurrent filesystem changes, or certify the database against intentional
tampering. It is intended for offline Linux/POSIX administration.

The tests create disposable databases using the real server schema. They never
modify the application's real data. The C utility is not required to build or
run either the server or Android app.

References: [SQLite C interface](https://www.sqlite.org/cintro.html),
[SQLite C API](https://www.sqlite.org/capi3ref.html),
[SQLite PRAGMA documentation](https://www.sqlite.org/pragma.html).

## Terminal Colors

The integrity checker supports three color modes:

| Option           | Behavior                                        |
| ---------------- | ----------------------------------------------- |
| `--color=auto`   | Automatically detect terminal output (default). |
| `--color=always` | Always emit ANSI color sequences.               |
| `--color=never`  | Disable ANSI color sequences.                   |

`--color` and `--no-color` are aliases for the always and never modes,
respectively.

Automatic mode independently detects whether standard output and standard error
are connected to terminals.

A nonempty NO_COLOR environment variable or TERM=dumb disables colors in
automatic mode. Explicit command-line color preferences take precedence.
