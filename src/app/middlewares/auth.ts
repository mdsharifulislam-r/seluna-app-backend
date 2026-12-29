import { NextFunction, Request, Response } from 'express';
import { StatusCodes } from 'http-status-codes';
import { JwtPayload, Secret } from 'jsonwebtoken';
import { Types } from 'mongoose';
import config from '../../config';
import ApiError from '../../errors/ApiError';
import { jwtHelper } from '../../helpers/jwtHelper';
import { USER_ROLES } from '../../enums/user';
import { User } from '../modules/user/user.model';

/**
 * Routes an unverified app user may still call: auth (change password,
 * logout...), the verification flow itself, own profile (view / setup /
 * delete account) and notifications (to see the verification result).
 */
const ALLOWED_BEFORE_VERIFICATION: { methods?: string[]; path: RegExp }[] = [
  { path: /^\/api\/v1\/auth(\/|$)/ },
  { path: /^\/api\/v1\/verification(\/|$)/ },
  { path: /^\/api\/v1\/user\/profile(\/gallery)?\/?$/ },
  { path: /^\/api\/v1\/user\/notification-settings\/?$/ },
  { path: /^\/api\/v1\/user\/complete-onboarding\/[^/]+\/?$/ },
  { methods: ['DELETE'], path: /^\/api\/v1\/user\/?$/ },
  { path: /^\/api\/v1\/notification(\/|$)/ },
];

const isAllowedBeforeVerification = (req: Request) => {
  const path = (req.originalUrl || '').split('?')[0];
  return ALLOWED_BEFORE_VERIFICATION.some(
    rule => rule.path.test(path) && (!rule.methods || rule.methods.includes(req.method))
  );
};

const auth =
  (...roles: string[]) =>
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const tokenWithBearer = req.headers.authorization?.trim();
      if (!tokenWithBearer) {
        throw new ApiError(StatusCodes.UNAUTHORIZED, 'You are not authorized', 'UNAUTHORIZED');
      }

      if (!/^Bearer\s+/i.test(tokenWithBearer)) {
        throw new ApiError(
          StatusCodes.UNAUTHORIZED,
          'Authorization format must be Bearer <token>',
          'INVALID_TOKEN'
        );
      }

      const token = tokenWithBearer.replace(/^Bearer\s+/i, '').trim();
      if (!token || token === 'null' || token === 'undefined') {
        throw new ApiError(StatusCodes.UNAUTHORIZED, 'You are not authorized', 'UNAUTHORIZED');
      }

      //verify token
      let verifyUser: JwtPayload;
      try {
        verifyUser = jwtHelper.verifyToken(token, config.jwt.jwt_secret as Secret);
      } catch (error: any) {
        if (error?.name === 'TokenExpiredError') {
          throw new ApiError(
            StatusCodes.UNAUTHORIZED,
            'Your session has expired. Please log in again to continue.',
            'TOKEN_EXPIRED'
          );
        }
        throw new ApiError(StatusCodes.UNAUTHORIZED, 'Invalid or expired token', 'INVALID_TOKEN');
      }

      // refresh tokens can only be used at POST /auth/refresh-token
      if (
        !verifyUser ||
        typeof verifyUser !== 'object' ||
        verifyUser.type === 'refresh' ||
        !verifyUser.id ||
        !Types.ObjectId.isValid(String(verifyUser.id))
      ) {
        throw new ApiError(StatusCodes.UNAUTHORIZED, 'Invalid or expired token', 'INVALID_TOKEN');
      }

      // deleted / deactivated accounts lose access immediately
      const account = await User.findById(verifyUser.id)
        .select('status role identity_verified age_verified verification_status')
        .lean();
      if (!account || account.status === 'delete') {
        throw new ApiError(StatusCodes.UNAUTHORIZED, 'Account no longer exists', 'INVALID_TOKEN');
      }

      // women-only gate: app users must pass identity + age + gender
      // verification (Veriff) before anything except the allow-listed routes
      if (
        config.veriff.require_identity_verification &&
        account.role === USER_ROLES.USER &&
        !(account.identity_verified && account.age_verified) &&
        !isAllowedBeforeVerification(req)
      ) {
        throw new ApiError(
          StatusCodes.FORBIDDEN,
          'Please verify your identity to use Seluna.',
          'IDENTITY_NOT_VERIFIED',
          {
            suggestRoute: '/api/v1/verification/session',
            verification_status: account.verification_status || 'none',
          }
        );
      }

      //set user to header
      req.user = verifyUser;

      //guard user
      if (roles.length && !roles.includes(verifyUser.role)) {
        throw new ApiError(
          StatusCodes.FORBIDDEN,
          "You don't have permission to access this api",
          'FORBIDDEN'
        );
      }

      next();
    } catch (error) {
      next(error);
    }
  };

export default auth;
