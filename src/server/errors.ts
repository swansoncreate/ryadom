export class AppError extends Error {
  readonly status: number;
  readonly retryable: boolean;
  readonly kind: string;

  constructor(
    message: string,
    options: { status?: number; retryable?: boolean; kind?: string } = {},
  ) {
    super(message);
    this.name = "AppError";
    this.status = options.status ?? 500;
    this.retryable = options.retryable ?? false;
    this.kind = options.kind ?? "other";
  }
}

export function isAppError(error: unknown): error is AppError {
  return error instanceof AppError;
}
