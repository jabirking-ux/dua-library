# Release Guide

Releases are triggered by pushing a semantic version tag (`v*.*.*`):

```bash
git tag v1.0.0
git push origin v1.0.0
```

The `.github/workflows/release.yml` workflow validates formatting, static analysis, tests, and builds `app-release.aab`.

## Signing

Configure Android signing via `android/key.properties` and GitHub Actions secrets. Never commit keystores or passwords.
