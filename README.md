# Ugly Pets

[![Backend CI](https://github.com/BMAGS6/ugly-pets/actions/workflows/backend.yml/badge.svg)](https://github.com/BMAGS6/ugly-pets/actions/workflows/backend.yml)

[![JavaScript](https://img.shields.io/badge/JavaScript-F7DF1E?logo=javascript&logoColor=black)](https://developer.mozilla.org/en-US/docs/Web/JavaScript)
[![Kotlin](https://img.shields.io/badge/Kotlin-7F52FF?logo=kotlin&logoColor=white)](https://kotlinlang.org/)
[![C23](https://img.shields.io/badge/C-C23-659AD2?logo=c&logoColor=white)](native/README.md)

[![Node.js](https://img.shields.io/badge/Node.js-24%2B-339933?logo=nodedotjs&logoColor=white)](https://nodejs.org/)
[![Koa](https://img.shields.io/badge/Framework-Koa-333333)](https://koajs.com/)
[![SQLite](https://img.shields.io/badge/Database-SQLite-003B57?logo=sqlite&logoColor=white)](https://sqlite.org/)
[![Android](https://img.shields.io/badge/Android-API%2026%2B-3DDC84?logo=android&logoColor=white)](https://developer.android.com/)
[![POSIX](https://img.shields.io/badge/Native-POSIX-555555?logo=linux&logoColor=white)](native/README.md)

A full-stack pet photo sharing and voting application developed for the Survey
of Programming Languages course at Johnson & Wales University. Users can
register, sign in, upload photographs of their pets, cast ugly votes, and view a
ranked leaderboard.

## Quick start

Both the backend and Android application must be running. No external database
server, cloud account, or manually configured signing secret is required.

### 1. Start the backend

Install Node.js 24 or newer and npm. From the repository root:

```sh
cd server
npm install
npm start
```

Leave this terminal running. The API listens at `http://127.0.0.1:3000` by
default. SQLite initializes automatically on first startup. `npm ci` is an
alternative for installing the exact locked dependencies.

To stop the server, press Ctrl+C. For development with automatic restarts, use
`npm run dev`.

### 2. Run the Android application

Requirements:

- Android Studio compatible with Android Gradle Plugin 9.4.1 and Gradle 9.6.0.
- Android SDK Platform 37, Android SDK Platform-Tools, and an Android emulator
  (API 26 or newer).
- Gradle daemon JVM 25, as specified by the checked-in toolchain configuration.
  Allow Gradle to provision it or configure a compatible installed JDK.

1. In Android Studio, open the repository's `android/` directory as a project.
2. Allow Gradle synchronization and install any requested SDK components. The
   Gradle wrapper is included.
3. Create or start an Android Virtual Device using Device Manager.
4. Select the `app` run configuration and the emulator, then click Run.
5. If prompted for local network access on Android 17 or newer, grant it.
6. Register a new account or sign in with an account already in your local
   server database.

The default emulator API URL is `http://10.0.2.2:3000`. This special emulator
address reaches the host computer's loopback interface. No configuration changes
are necessary when the server and emulator run on the same computer with the
default port.

The base URL is defined in exactly one application source file:
[`ApiConfig.kt`](android/app/src/main/java/com/bmags/uglypets/network/ApiConfig.kt).
If changing the port, update that constant and start the server on the
corresponding port. For example, on a POSIX shell, `PORT=3001 npm start`. The
network security configuration permits cleartext HTTP specifically to
`10.0.2.2`. A different host may require a corresponding network security
configuration change. The default setup is intended for emulator development,
not public deployment.

### 3. Add a photograph and try the application

If the emulator has no photographs, use Android Studio's SDK Platform-Tools
(`adb`) to copy a JPEG or PNG from the host. With a single emulator running,
substitute the actual path to your photograph:

```sh
adb devices
adb shell mkdir -p /sdcard/DCIM/Camera
adb push /path/to/pet.jpg /sdcard/DCIM/Camera/pet.jpg
adb shell am broadcast -a android.intent.action.MEDIA_SCANNER_SCAN_FILE -d file:///sdcard/DCIM/Camera/pet.jpg
```

On Linux, `adb` is normally available under the Android SDK's `platform-tools/`
directory; add that directory to your PATH if necessary. Reopen the photo picker
after copying. If the photograph still does not appear, reboot the emulator
without wiping its data.

- Register with a username of 3–20 characters and a password of at least 8
  characters.
- Open **Add Pet**, choose a photograph, preview it, enter a name of 1–40
  characters, and upload it.
- The feed shows the newest uploads first, including photographs, owners and
  vote counts.
- Press **Ugly Vote** to vote. Repeated votes by the same account on the same
  pet do not increase the count.
- Open **Leaderboard** for the ten highest-voted pets. Ties favor earlier
  uploads.
- Sign out and register another account to test independent votes.

The database and photographs start empty on a fresh installation. Development
accounts and uploads are intentionally not included in Git.

## Architecture

```text
Android app (Kotlin, XML Views, Volley, Picasso)
                     |
                 HTTP API
                     |
               Node.js / Koa
                 /       \
           SQLite       Uploaded photos
                 \       /
               C integrity checker
                 (optional, offline)
```

The Android app accesses application data only through the REST API. The server
owns the database, photo storage, authentication and voting rules. The optional
native C utility independently inspects server storage and is not a runtime
dependency.

| Directory  | Purpose                                                              |
| ---------- | -------------------------------------------------------------------- |
| `server/`  | Koa REST API, SQLite schema and automated tests                      |
| `android/` | Native Android application and Gradle configuration                  |
| `native/`  | C23/POSIX read-only integrity checker, Makefile and tests            |
| `docs/`    | API reference, requirements tracker and final verification checklist |

## REST API

| Method | Path                 | Authentication | Success |
| ------ | -------------------- | -------------- | ------- |
| POST   | `/api/auth/register` | No             | 201     |
| POST   | `/api/auth/login`    | No             | 200     |
| GET    | `/api/pets`          | Yes            | 200     |
| POST   | `/api/pets`          | Yes            | 201     |
| PUT    | `/api/pets/:id/vote` | Yes            | 200     |
| GET    | `/api/leaderboard`   | Yes            | 200     |
| GET    | `/uploads/:filename` | No             | 200     |

See [the API reference](docs/api.md) for request and response details. Protected
requests use `Authorization: Bearer <token>`. Error responses contain a
user-facing JSON `error` field.

## Persistence and validation

- SQLite stores users, pets and votes; a composite primary key enforces one vote
  per user per pet. Foreign keys enforce relational consistency.
- Passwords are hashed using Argon2id and are not returned to clients. Signed
  JWTs expire after seven days. Android stores the session in SharedPreferences.
- The server automatically generates and persists a signing secret. A
  high-entropy `JWT_SECRET` environment variable of at least 32 bytes can
  override it.
- The server validates JPEG and PNG uploads, limits them to 5 MiB (5,242,880
  bytes) and 64 million decoded pixels, and stores original bytes under randomly
  generated UUID filenames. It stores only filenames and metadata in SQLite.
- SQL parameters are bound rather than interpolating user input into queries.

Persistent files are `server/data/ugly-pets.sqlite`, `server/data/jwt-secret`,
and `server/uploads/`. They are excluded from Git. Stop the server before making
a backup of the data and uploads directories together. Retain the signing secret
to preserve existing sessions. Original photo metadata may be retained in
uploads.

Local HTTP and this application are intended for coursework and development. A
public deployment would require HTTPS and additional security hardening.

## Tests

Backend, from the repository root:

```sh
(cd server && npm install && npm test)
```

GitHub Actions is configured to test Node.js 24 and 26 on pushes and pull
requests to `master`. Backend tests use isolated databases and temporary upload
directories.

Android, on Linux/macOS with the SDK and JVM configured:

```sh
cd android
./gradlew :app:assembleDebug :app:testDebugUnitTest
```

On Windows, run `gradlew.bat :app:assembleDebug :app:testDebugUnitTest` from
`android/`. The JVM tests include multipart encoding and binary data
preservation. Use an emulator for end-to-end testing of the screens and
networking.

## Optional native C integrity checker

This standalone utility inspects SQLite integrity, foreign key consistency,
duplicate votes, photo references, filenames, file sizes, image signatures and
orphaned files. It does not modify application data.

Requirements: a C23-capable compiler, POSIX environment (such as Linux, masOS,
BSD, UNIX, etc.), GNU Make, pkg-config and SQLite development headers/library.
Python 3 with SQLite 3.37+ is needed for tests. See
[native documentation](native/README.md) for details.

From the repository root:

```sh
make -C native
make -C native test
```

After running the server at least once, stop it and inspect its storage:

```sh
./native/ugly-pets-check \
    --database server/data/ugly-pets.sqlite \
    --uploads server/uploads
```

Use `--color=auto` (default), `--color=always`, or `--color=never` to control
ANSI formatting. `--help` displays usage. Exit statuses: 0 = consistent, 1 =
inconsistencies detected, 2 = operational error.

The checker inspects image signatures, not complete image decoding. It is
intended for offline inspection and does not repair inconsistencies.

## Additional documentation

- [API reference](docs/api.md)
- [Requirements tracking](docs/requirements.md)
- [Final verification checklist](docs/final-verification.md)
- [Native utility documentation](native/README.md)

## Screenshots

### Android Application

<table>
    <tr>
        <th>Sign In</th>
        <th>Pet Feed</th>
    </tr>
    <tr>
        <td><img src="docs/screenshots/login.png" width="260" alt="Sign-in screen"></td>
        <td><img src="docs/screenshots/feed.png" width="260" alt="Pet feed"></td>
    </tr>
    <tr>
        <th>Add Pet</th>
        <th>Leaderboard</th>
    </tr>
    <tr>
        <td><img src="docs/screenshots/add-pet.png" width="260" alt="Pet upload"></td>
        <td><img src="docs/screenshots/leaderboard.png" width="260" alt="Leaderboard"></td>
    </tr>
</table>

### Native C Integrity Checker

The standalone C23/POSIX utility independently verifies
database integrity, photograph storage, and application
consistency.

![Native C integrity checker](docs/screenshots/integrity-checker.png)
