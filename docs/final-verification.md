# Final Verification and Submission

Perform these checks on the revision that will be submitted. Check an item only after observing its result.

## Automated checks

From the repository root:

```sh
(cd server && npm test)
(cd android && ./gradlew :app:assembleDebug :app:testDebugUnitTest)
make -C native clean
make -C native test
gh run list --workflow backend.yml --limit 5
```

- [ ] Backend tests pass (34 at the last recorded run).
- [ ] Android debug APK builds and JVM unit tests pass.
- [ ] Native checker compiles and all integration tests pass (12 originally supplied).
- [ ] Latest backend CI results are successful.

## End-to-end checks

- [ ] Register a new account; a duplicate username is rejected.
- [ ] Incorrect password is rejected and correct credentials allow sign-in.
- [ ] Force-stop and reopen the app; session is retained.
- [ ] Select and preview a JPEG/PNG, enter a pet name, and upload.
- [ ] Feed shows the new pet first with correct owner, image and vote count.
- [ ] Vote and confirm the count updates without refresh. Vote again; count is unchanged.
- [ ] Sign in with another account and vote; count increases by one.
- [ ] Open the leaderboard; confirm ranking, thumbnails, counts and tie-breaking.
- [ ] Stop the server and refresh; app displays a readable error without crashing.
- [ ] Restart server; prior account, pet, vote and image data remain accessible.
- [ ] Sign out and confirm sign-in screen returns.

## Native storage check

Stop the server and run from the repository root:

```sh
./native/ugly-pets-check --database server/data/ugly-pets.sqlite --uploads server/uploads
echo "Exit status: $?"
```

- [ ] All integrity checks pass with exit status 0.
- [ ] Color is disabled through a pipe in automatic mode and explicit color options work.

## Reproducibility and repository

- [ ] A fresh clone can install/start the server and build/run the Android app using only the README instructions.
- [ ] No databases, photographs, signing secrets, generated executables, machine-specific SDK settings or build outputs are tracked.
- [ ] All intended source files and documentation are committed and pushed.
- [ ] `git status --short` is empty.
- [ ] The instructor has access to the repository.
- [ ] Follow any course-specific AI assistance or disclosure rules.
- [ ] Submit the repository URL in the course submission portal.
