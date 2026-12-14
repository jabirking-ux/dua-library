import 'dart:developer' as developer;

/// Log severity levels.
enum LogLevel { debug, info, warning, error }

/// Application logger that avoids logging private user content
/// (e.g., Dua titles, meaning/benefits text, or user-specific filenames).
class AppLogger {
  const AppLogger(this.tag);

  final String tag;

  void debug(String message) => _log(LogLevel.debug, message);

  void info(String message) => _log(LogLevel.info, message);

  void warning(String message, {Object? error, StackTrace? stackTrace}) =>
      _log(LogLevel.warning, message, error: error, stackTrace: stackTrace);

  void error(String message, {Object? error, StackTrace? stackTrace}) =>
      _log(LogLevel.error, message, error: error, stackTrace: stackTrace);

  void _log(
    LogLevel level,
    String message, {
    Object? error,
    StackTrace? stackTrace,
  }) {
    final levelValue = switch (level) {
      LogLevel.debug => 500,
      LogLevel.info => 800,
      LogLevel.warning => 900,
      LogLevel.error => 1000,
    };
    developer.log(
      message,
      name: 'dua_library.$tag',
      level: levelValue,
      error: error,
      stackTrace: stackTrace,
    );
  }
}
