# Development Guide

## Requirements

- Flutter `>=3.22.0`
- Dart `>=3.4.0 <4.0.0`

## Commands

```bash
# Install dependencies
flutter pub get

# Generate Drift code
dart run build_runner build --delete-conflicting-outputs

# Format check
dart format --output=none --set-exit-if-changed .

# Static analysis
flutter analyze

# Run tests
flutter test
```
