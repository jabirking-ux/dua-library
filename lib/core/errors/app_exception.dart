/// Structured exception hierarchy for the Dua Library application.
sealed class AppException implements Exception {
  const AppException(this.message, {this.cause, this.stackTrace});

  final String message;
  final Object? cause;
  final StackTrace? stackTrace;

  @override
  String toString() => '$runtimeType: $message';
}

/// Thrown when a database operation fails.
final class DatabaseException extends AppException {
  const DatabaseException(super.message, {super.cause, super.stackTrace});
}

/// Thrown when a file storage or image processing operation fails.
final class StorageException extends AppException {
  const StorageException(super.message, {super.cause, super.stackTrace});
}

/// Thrown when domain or input validation fails.
final class ValidationException extends AppException {
  const ValidationException(super.message, {super.cause, super.stackTrace});
}

/// Thrown when backup export or restore fails.
final class BackupException extends AppException {
  const BackupException(super.message, {super.cause, super.stackTrace});
}

/// Thrown when a requested entity cannot be found.
final class NotFoundException extends AppException {
  const NotFoundException(super.message, {super.cause, super.stackTrace});
}
