import { ERROR_CODES, ErrorCode } from './errorCodes';

class ApiError extends Error {
  statusCode: number;
  /** Stable machine-readable code returned to clients as `code`. */
  code?: ErrorCode;
  /** Extra top-level fields merged into the error response (e.g. suggestRoute). */
  extra?: Record<string, unknown>;

  constructor(
    statusCode: number,
    message: string | undefined,
    codeOrStack: ErrorCode | string = '',
    extra?: Record<string, unknown>
  ) {
    super(message);
    this.statusCode = statusCode;
    // Backwards compatible: the 3rd argument used to be `stack`.
    if (codeOrStack && (ERROR_CODES as readonly string[]).includes(codeOrStack)) {
      this.code = codeOrStack as ErrorCode;
      Error.captureStackTrace(this, this.constructor);
    } else if (codeOrStack) {
      this.stack = codeOrStack;
    } else {
      Error.captureStackTrace(this, this.constructor);
    }
    this.extra = extra;
  }
}

export default ApiError;
