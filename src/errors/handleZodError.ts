import { ZodError } from 'zod';
import { IErrorMessage } from '../types/errors.types';

// Note: never console.log a ZodError instance; util.inspect throws on it in
// recent Node versions, which used to turn every validation error into an HTML 500.
const handleZodError = (error: ZodError) => {
  const errorMessages: IErrorMessage[] = error.errors.map(el => {
    // drop the leading "body" / "query" / "params" segment
    const path = el.path.length > 1 ? el.path.slice(1) : el.path;
    return {
      path: path.join('.'),
      message: el.message,
    };
  });

  const statusCode = 400;
  return {
    statusCode,
    message: errorMessages?.[0]?.message || 'Validation Error',
    errorMessages,
  };
};

export default handleZodError;
