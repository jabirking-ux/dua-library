# Contributing to Dua Library

Thank you for your interest in contributing to Dua Library.

## Core Principles

1. **Strict Three-Section Model**: Section 1 (The Dua) is images-only. Never add typed text, transliteration, or OCR to Section 1.
2. **Local-First & Private**: Never commit user data, backups, or secrets. Never log private user content.
3. **Islamic Content Integrity**: Never auto-generate religious rulings, authenticity grades, or benefits.

## Pull Request Process

1. Create a feature branch from `main`.
2. Ensure formatting, static analysis, and all tests pass:
   ```bash
   dart format --output=none --set-exit-if-changed .
   flutter analyze
   flutter test
   ```
3. Open a pull request using the repository template.
