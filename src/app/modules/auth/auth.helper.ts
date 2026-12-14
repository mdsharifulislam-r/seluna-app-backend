import { StatusCodes } from 'http-status-codes';
import { Secret } from 'jsonwebtoken';
import config from '../../../config';
import ApiError from '../../../errors/ApiError';
import { emailHelper } from '../../../helpers/emailHelper';
import { jwtHelper } from '../../../helpers/jwtHelper';
import { emailTemplate } from '../../../shared/emailTemplate';
import generateOTP from '../../../util/generateOTP';
import { User } from '../user/user.model';

export const OTP_TTL_MS = 3 * 60000;

/** `{ devOtp }` in non-production (EXPOSE_DEV_OTP != false), `{}` otherwise. */
const devOtpField = (otp: number) => (config.expose_dev_otp ? { devOtp: otp } : {});

/**
 * Sends a fresh verification OTP and throws the documented 403
 * ACCOUNT_NOT_VERIFIED error (handled by globalErrorHandler).
 */
const unverifiedAccountHandle = async (email: string, _response?: unknown) => {
  const otp = generateOTP();
  const authentication = {
    oneTimeCode: otp,
    expireAt: new Date(Date.now() + OTP_TTL_MS),
  };
  const user = await User.findOneAndUpdate({ email }, { $set: { authentication } });
  const createAccountTemplate = emailTemplate.createAccount({
    otp,
    email,
    name: user?.name || '',
  });
  emailHelper.sendEmail(createAccountTemplate);

  throw new ApiError(
    StatusCodes.FORBIDDEN,
    'Account is not verified. Please check your email for verification code.',
    'ACCOUNT_NOT_VERIFIED',
    {
      suggestRoute: '/api/v1/auth/verify-email',
      email,
      ...devOtpField(otp),
    }
  );
};

const createAccessToken = (user: { _id: any; role: string; email: string }) =>
  jwtHelper.createToken(
    { id: String(user._id), role: user.role, email: user.email },
    config.jwt.jwt_secret as Secret,
    config.jwt.jwt_expire_in as string
  );

const createRefreshToken = (user: { _id: any; role: string; email: string }) =>
  jwtHelper.createToken(
    { id: String(user._id), role: user.role, email: user.email, type: 'refresh' },
    config.jwt.jwt_refresh_secret as Secret,
    config.jwt.jwt_refresh_expire_in as string
  );

/** Public user summary returned by login / refresh / onboarding. */
const toAuthUser = (user: any) => ({
  _id: String(user._id),
  name: user.name ?? null,
  email: user.email,
  role: user.role,
  verified: !!user.verified,
  onboardingComplete: !!user.is_onboarding_completed,
  profileImage: user.image ?? null,
  // women-only identity gate (Veriff): route to verification when false
  identityVerified: !!user.identity_verified && !!user.age_verified,
  verificationStatus: user.verification_status || 'none',
  verificationRequired:
    config.veriff.require_identity_verification &&
    user.role === 'USER' &&
    !(user.identity_verified && user.age_verified),
});

/** `{ accessToken, refreshToken, role, user }` — the documented auth payload. */
const buildAuthPayload = (user: any) => ({
  accessToken: createAccessToken(user),
  refreshToken: createRefreshToken(user),
  role: user.role,
  user: toAuthUser(user),
});

export const AuthHelper = {
  unverifiedAccountHandle,
  devOtpField,
  createAccessToken,
  createRefreshToken,
  toAuthUser,
  buildAuthPayload,
};
