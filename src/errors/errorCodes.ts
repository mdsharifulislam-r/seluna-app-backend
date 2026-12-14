export const ERROR_CODES = [
  'VALIDATION_ERROR',
  'INVALID_JSON',
  'INVALID_ID',
  'INVALID_FILE',
  'UNAUTHORIZED',
  'INVALID_TOKEN',
  'TOKEN_EXPIRED',
  'FORBIDDEN',
  'NOT_FOUND',
  'CONFLICT',
  'RATE_LIMITED',
  'PAYLOAD_TOO_LARGE',
  'INTERNAL_ERROR',
  'UPSTREAM_ERROR',
  // auth
  'USER_NOT_FOUND',
  'INVALID_CREDENTIALS',
  'ACCOUNT_NOT_VERIFIED',
  'ACCOUNT_DEACTIVATED',
  'EMAIL_ALREADY_EXISTS',
  'OTP_INVALID',
  'OTP_EXPIRED',
  'OTP_COOLDOWN',
  'RESET_TOKEN_INVALID',
  'RESET_TOKEN_EXPIRED',
  'PASSWORD_MISMATCH',
  'INVALID_REFRESH_TOKEN',
  // identity verification (Veriff)
  'IDENTITY_ALREADY_VERIFIED',
  'MANUAL_REVIEW_NOT_ALLOWED',
  'IDENTITY_NOT_VERIFIED',
] as const;

export type ErrorCode = (typeof ERROR_CODES)[number];

/** Fallback code for an HTTP status when the error didn't set one. */
export const codeForStatus = (status: number): ErrorCode => {
  switch (status) {
    case 400:
      return 'VALIDATION_ERROR';
    case 401:
      return 'UNAUTHORIZED';
    case 403:
      return 'FORBIDDEN';
    case 404:
      return 'NOT_FOUND';
    case 409:
      return 'CONFLICT';
    case 413:
      return 'PAYLOAD_TOO_LARGE';
    case 429:
      return 'RATE_LIMITED';
    case 502:
    case 503:
    case 504:
      return 'UPSTREAM_ERROR';
    default:
      return status >= 500 ? 'INTERNAL_ERROR' : 'VALIDATION_ERROR';
  }
};
