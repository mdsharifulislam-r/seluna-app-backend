import { ErrorRequestHandler } from 'express';
import { StatusCodes } from 'http-status-codes';
import { MulterError } from 'multer';
import config from '../../config';
import ApiError from '../../errors/ApiError';
import { codeForStatus, ErrorCode } from '../../errors/errorCodes';
import handleValidationError from '../../errors/handleValidationError';
import handleZodError from '../../errors/handleZodError';
import { errorLogger } from '../../shared/logger';
import { IErrorMessage } from '../../types/errors.types';
import { unlinkUnuseFile } from '../../helpers/unlinkUnuseFile';

const isProduction = () => config.node_env === 'production';

// Logging must never throw: util.inspect crashes on some error objects
// (e.g. ZodError on recent Node versions), which used to make Express fall
// back to its HTML error page.
const safeLog = (error: any) => {
  try {
    const summary = `${error?.name || 'Error'}: ${error?.message || ''}`;
    if (config.node_env === 'development') {
      console.error(summary, error?.stack ? `\n${error.stack}` : '');
    } else {
      errorLogger.error(error?.stack || summary);
    }
  } catch {
    /* ignore logging failures */
  }
};

const globalErrorHandler: ErrorRequestHandler = (error, req, res, next) => {
  if (res.headersSent) {
    return next(error);
  }

  try {
    safeLog(error);
    if (req.files) {
      try {
        unlinkUnuseFile(req.files as any);
      } catch {
        /* ignore */
      }
    }

    let statusCode: number = StatusCodes.INTERNAL_SERVER_ERROR;
    let message = 'Something went wrong';
    let code: ErrorCode | undefined;
    let errorMessages: IErrorMessage[] = [];
    let extra: Record<string, unknown> | undefined;

    if (error?.name === 'ZodError') {
      const simplifiedError = handleZodError(error);
      statusCode = simplifiedError.statusCode;
      message = simplifiedError.message;
      errorMessages = simplifiedError.errorMessages;
      code = 'VALIDATION_ERROR';
    } else if (error?.name === 'ValidationError') {
      const simplifiedError = handleValidationError(error);
      statusCode = simplifiedError.statusCode;
      message = simplifiedError.errorMessages?.[0]?.message || simplifiedError.message;
      errorMessages = simplifiedError.errorMessages;
      code = 'VALIDATION_ERROR';
    } else if (error?.name === 'TokenExpiredError') {
      statusCode = StatusCodes.UNAUTHORIZED;
      message = 'Your session has expired. Please log in again to continue.';
      code = 'TOKEN_EXPIRED';
    } else if (error?.name === 'JsonWebTokenError' || error?.name === 'NotBeforeError') {
      statusCode = StatusCodes.UNAUTHORIZED;
      message = 'Invalid or expired token';
      code = 'INVALID_TOKEN';
    } else if (error?.name === 'CastError' || error?.name === 'BSONError') {
      statusCode = StatusCodes.BAD_REQUEST;
      message = error?.path ? `Invalid ${error.path}` : 'Invalid id';
      code = 'INVALID_ID';
      errorMessages = [{ path: error?.path || '', message }];
    } else if (error?.code === 11000) {
      const field = Object.keys(error.keyValue || error.keyPattern || {})[0];
      statusCode = StatusCodes.CONFLICT;
      message =
        field === 'email' ? 'Email already exists' : `Duplicate value for ${field || 'a unique field'}`;
      code = field === 'email' ? 'EMAIL_ALREADY_EXISTS' : 'CONFLICT';
      errorMessages = [{ path: field || '', message }];
    } else if (error instanceof MulterError) {
      // 400 for every upload problem: the app treats 400 as "show the message"
      statusCode = StatusCodes.BAD_REQUEST;
      message =
        error.code === 'LIMIT_UNEXPECTED_FILE'
          ? `Unexpected file field "${error.field}" or too many files`
          : error.code === 'LIMIT_FILE_SIZE'
            ? `File too large. The limit is ${Number(process.env.MAX_UPLOAD_MB) || 20} MB per file`
            : error.message;
      code = 'INVALID_FILE';
      errorMessages = [{ path: error.field || '', message }];
    } else if (error?.type === 'entity.parse.failed') {
      statusCode = StatusCodes.BAD_REQUEST;
      message = 'Request body is not valid JSON';
      code = 'INVALID_JSON';
    } else if (error?.type === 'entity.too.large') {
      statusCode = StatusCodes.REQUEST_TOO_LONG;
      message = 'Request body is too large';
      code = 'PAYLOAD_TOO_LARGE';
    } else if (error instanceof ApiError) {
      statusCode = error.statusCode || StatusCodes.INTERNAL_SERVER_ERROR;
      message = error.message;
      code = error.code;
      extra = error.extra;
    } else if (typeof error?.status === 'number' && error.status >= 400 && error.status < 500) {
      // errors thrown by express / body-parser / other middleware with a status
      statusCode = error.status;
      message = error.message || message;
    } else if (error instanceof Error) {
      // unexpected fault: don't leak internals in production
      message = isProduction() ? 'Something went wrong' : error.message;
    }

    if (!errorMessages.length && message) {
      errorMessages = [{ path: '', message }];
    }

    res.status(statusCode).json({
      success: false,
      code: code || codeForStatus(statusCode),
      message,
      errorMessages,
      ...(extra || {}),
      // stack traces are opt-in (SHOW_ERROR_STACK=true) and never sent in production
      ...(!isProduction() && process.env.SHOW_ERROR_STACK === 'true' && error?.stack
        ? { stack: error.stack }
        : {}),
    });
  } catch (handlerError) {
    // last resort: still answer with JSON
    res.status(StatusCodes.INTERNAL_SERVER_ERROR).json({
      success: false,
      code: 'INTERNAL_ERROR',
      message: 'Something went wrong',
      errorMessages: [{ path: '', message: 'Something went wrong' }],
    });
  }
};

export default globalErrorHandler;
