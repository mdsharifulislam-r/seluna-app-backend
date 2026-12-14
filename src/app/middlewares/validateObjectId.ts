import { NextFunction, Request, RequestParamHandler, Response } from 'express';
import { StatusCodes } from 'http-status-codes';
import { Types } from 'mongoose';
import ApiError from '../../errors/ApiError';

const isObjectId = (value: string) =>
  Types.ObjectId.isValid(value) && /^[a-fA-F0-9]{24}$/.test(value);

/**
 * Use with `router.param('id', objectIdParam())` so any `:id` route param that
 * is not a 24-hex ObjectId is rejected with 400 "Invalid id" instead of a 500.
 * `allow` lists literal values that are valid in place of an id (e.g. "admin-chat").
 */
export const objectIdParam =
  (allow: string[] = []): RequestParamHandler =>
  (req: Request, res: Response, next: NextFunction, value: string) => {
    if (allow.includes(value) || isObjectId(value)) {
      return next();
    }
    next(new ApiError(StatusCodes.BAD_REQUEST, 'Invalid id', 'INVALID_ID'));
  };

export default objectIdParam;
