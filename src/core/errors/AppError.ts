export class AppError extends Error {
  constructor(
    message: string,
    public readonly code:
      | "DATABASE_ERROR"
      | "STORAGE_ERROR"
      | "VALIDATION_ERROR"
      | "BACKUP_ERROR"
      | "NOT_FOUND",
    public override readonly cause?: unknown,
  ) {
    super(message);
    this.name = "AppError";
  }
}

export class DatabaseError extends AppError {
  constructor(message: string, cause?: unknown) {
    super(message, "DATABASE_ERROR", cause);
    this.name = "DatabaseError";
  }
}

export class StorageError extends AppError {
  constructor(message: string, cause?: unknown) {
    super(message, "STORAGE_ERROR", cause);
    this.name = "StorageError";
  }
}

export class ValidationError extends AppError {
  constructor(message: string, cause?: unknown) {
    super(message, "VALIDATION_ERROR", cause);
    this.name = "ValidationError";
  }
}

export class BackupError extends AppError {
  constructor(message: string, cause?: unknown) {
    super(message, "BACKUP_ERROR", cause);
    this.name = "BackupError";
  }
}

export class NotFoundError extends AppError {
  constructor(message: string, cause?: unknown) {
    super(message, "NOT_FOUND", cause);
    this.name = "NotFoundError";
  }
}
