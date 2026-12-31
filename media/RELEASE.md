# Making a release

A tag releases Datalayer Desktop: pushing `vX.Y.Z` builds the installers for
macOS, Windows and Linux and publishes them on
[GitHub Releases](https://github.com/datalayer/desktop/releases). No secret, no
certificate and no setup is needed.

## What a release holds

| Platform | Files           | Architecture                        |
| -------- | --------------- | ----------------------------------- |
| macOS    | `.dmg`, `.zip`  | Universal (Intel and Apple Silicon) |
| Windows  | `.exe`          | x64                                 |
| Linux    | `.AppImage`     | x64                                 |

There is no `.deb`, `.rpm` or `.msi`: Linux is the AppImage alone.

The builds are not signed. On first launch:

- **macOS**: right-click the app, then **Open** (or System Settings → Privacy
  & Security → **Open Anyway**).
- **Windows**: on the SmartScreen warning, **More info**, then **Run anyway**.
- **Linux**: `chmod +x Datalayer-Desktop-*.AppImage`, then run it.

The app does not update itself: a new version is a new download.

## Steps

1. On a branch, set the version in `package.json` and add its section to
   `CHANGELOG.md`, titled `## X.Y.Z` exactly: the release notes are that
   section, and a tag whose version has no section fails.

1. Open a pull request to `main`. The workflows run on pull requests to
   `main` and on pushes to `main` only, so a branch without a pull request is
   not checked: format, lint, type check, unit tests, and on each platform
   the app packaged unpacked with the end-to-end tests run on it. The
   installers themselves are built by a manual or nightly run of the `Build`
   workflow, and by the release.

1. Merge, then tag the merge commit and push the tag:

   ```bash
   git checkout main && git pull
   git tag vX.Y.Z
   git push origin vX.Y.Z
   ```

1. The `Release` workflow (`.github/workflows/release.yml`):
   - checks that the tag names the version of `package.json`;
   - installs every dependency from the registry (no cache), lints,
     type-checks and builds the app's JavaScript once, on Linux;
   - packages that build on macOS, Windows and Linux, in parallel, and runs
     the end-to-end tests on each packaged app: one that does not start or
     fails a journey is not released;
   - creates the GitHub release with the installers and the notes from
     `CHANGELOG.md`. A version with a hyphen (`1.2.0-beta.1`) is published as
     a pre-release.

A release that failed is not retagged: fix it and release the next patch.

## Versions

[Semantic versioning](https://semver.org/): a patch for fixes, a minor for new
features, a major for breaking changes.

## Building an installer by hand

Node.js 22 and the dependencies installed (`npm install`).

```bash
npm run dist:mac-universal   # .dmg and .zip, Intel and Apple Silicon
npm run dist:mac-arm         # Apple Silicon only
npm run dist:mac-intel       # Intel only
npm run dist:win             # .exe
npm run dist:linux           # .AppImage
```

Each builds the app first (`npm run build`: type check, then electron-vite)
and writes to `dist-electron/`. The packaging is configured under `build` in
`package.json` (electron-builder): macOS `default` targets as a universal
binary with no signing identity and no notarization, Windows `nsis`, Linux
`AppImage`, and nothing published by electron-builder itself.

`npm run package:mac`, `package:win` and `package:linux` package a build that
already exists in `dist/`, as the workflow does; `npm run package:dir`
(`package:dir:mac` for the universal build) stops at the unpacked app, with
no installer.

The app holds the packages listed under `dependencies` in `package.json`,
which are the ones its main process loads at run time; the rest is bundled
in `dist/` and listed under `devDependencies` (see DEVELOPMENT.md).

## Signing

Not set up. Signed builds would need an Apple Developer ID certificate with
notarization for macOS and a code signing certificate for Windows, given to
electron-builder through its environment variables (see its
[code signing guide](https://www.electron.build/code-signing)), and
`mac.identity` and `mac.notarize` changed in `package.json`. Certificates and
passwords never go in the repository.

## When a release is wrong

Fix it and release the next patch: whoever downloaded the bad version keeps it
either way. A release can be removed from GitHub Releases (`gh release delete
vX.Y.Z`), but its tag stays.
