import bcrypt from 'bcrypt';
import { StatusCodes } from 'http-status-codes';
import { JwtPayload, Secret } from 'jsonwebtoken';
import config from '../../../config';
import ApiError from '../../../errors/ApiError';
import { emailHelper } from '../../../helpers/emailHelper';
import { jwtHelper } from '../../../helpers/jwtHelper';
import { emailTemplate } from '../../../shared/emailTemplate';
import {
  IAuthResetPassword,
  IChangePassword,
  ILoginData,
  IVerifyEmail,
} from '../../../types/auth';
import cryptoToken from '../../../util/cryptoToken';
import generateOTP from '../../../util/generateOTP';
import normalizeEmail from '../../../util/normalizeEmail';
import { ResetToken } from '../resetToken/resetToken.model';
import { User } from '../user/user.model';
import { AuthHelper, OTP_TTL_MS } from './auth.helper';

const DEACTIVATED_MESSAGE =
  'You don’t have permission to access this content. It looks like your account has been deactivated.';

const userNotFound = () =>
  new ApiError(StatusCodes.NOT_FOUND, "User doesn't exist!", 'USER_NOT_FOUND');

//login
const loginUserFromDB = async (payload: ILoginData, _res?: unknown) => {
  const { password } = payload;
  const email = normalizeEmail(payload.email) as string;
  const isExistUser = await User.findOne({ email }).select('+password');
  if (!isExistUser) {
    throw userNotFound();
  }

  //check user status
  if (isExistUser.status === 'delete') {
    throw new ApiError(StatusCodes.FORBIDDEN, DEACTIVATED_MESSAGE, 'ACCOUNT_DEACTIVATED');
  }

  //check match password
  if (!password || !(await User.isMatchPassword(password, isExistUser.password))) {
    throw new ApiError(StatusCodes.BAD_REQUEST, 'Password is incorrect!', 'INVALID_CREDENTIALS');
  }

  //check verified (only after the password is proven, so OTP mails can't be triggered by anyone)
  if (!isExistUser.verified) {
    return await AuthHelper.unverifiedAccountHandle(email);
  }

  return AuthHelper.buildAuthPayload(isExistUser);
};

//refresh token
const refreshTokenToDB = async (refreshToken: string) => {
  let decoded: JwtPayload;
  try {
    decoded = jwtHelper.verifyToken(refreshToken, config.jwt.jwt_refresh_secret as Secret);
  } catch {
    throw new ApiError(
      StatusCodes.UNAUTHORIZED,
      'Refresh token is invalid or expired. Please log in again.',
      'INVALID_REFRESH_TOKEN'
    );
  }
  if (decoded?.type !== 'refresh' || !decoded?.id) {
    throw new ApiError(
      StatusCodes.UNAUTHORIZED,
      'Refresh token is invalid or expired. Please log in again.',
      'INVALID_REFRESH_TOKEN'
    );
  }
  const user = await User.findById(decoded.id);
  if (!user || user.status === 'delete') {
    throw new ApiError(
      StatusCodes.UNAUTHORIZED,
      'Refresh token is invalid or expired. Please log in again.',
      'INVALID_REFRESH_TOKEN'
    );
  }
  if (!user.verified) {
    throw new ApiError(
      StatusCodes.FORBIDDEN,
      'Account is not verified. Please check your email for verification code.',
      'ACCOUNT_NOT_VERIFIED',
      { suggestRoute: '/api/v1/auth/verify-email', email: user.email }
    );
  }
  return AuthHelper.buildAuthPayload(user);
};

//forget password
const forgetPasswordToDB = async (rawEmail: string) => {
  const email = normalizeEmail(rawEmail) as string;
  const isExistUser = await User.isExistUserByEmail(email);
  if (!isExistUser) {
    throw userNotFound();
  }
  if (isExistUser.status === 'delete') {
    throw new ApiError(StatusCodes.FORBIDDEN, DEACTIVATED_MESSAGE, 'ACCOUNT_DEACTIVATED');
  }

  //send mail
  const otp = generateOTP();
  const forgetPassword = emailTemplate.resetPassword({
    otp,
    email: isExistUser.email,
    name: isExistUser.name,
  });
  emailHelper.sendEmail(forgetPassword);

  //save to DB
  const authentication = {
    oneTimeCode: otp,
    expireAt: new Date(Date.now() + OTP_TTL_MS),
  };
  await User.findOneAndUpdate({ email }, { $set: { authentication } });

  return {
    email: isExistUser.email,
    expiresInSeconds: OTP_TTL_MS / 1000,
    ...AuthHelper.devOtpField(otp),
  };
};

//verify email
const verifyEmailToDB = async (payload: IVerifyEmail) => {
  const email = normalizeEmail(payload.email) as string;
  const rawCode = payload.oneTimeCode ?? payload.otp;
  const oneTimeCode =
    rawCode === undefined || rawCode === null || rawCode === '' ? undefined : Number(rawCode);
  const isExistUser = await User.findOne({ email }).select('+authentication');
  if (!isExistUser) {
    throw userNotFound();
  }

  if (oneTimeCode === undefined || Number.isNaN(oneTimeCode)) {
    throw new ApiError(
      StatusCodes.BAD_REQUEST,
      'Please give the otp, check your email we send a code',
      'VALIDATION_ERROR'
    );
  }

  if (
    !isExistUser.authentication?.oneTimeCode ||
    isExistUser.authentication.oneTimeCode !== oneTimeCode
  ) {
    throw new ApiError(StatusCodes.BAD_REQUEST, 'You provided wrong otp', 'OTP_INVALID');
  }

  const date = new Date();
  if (!isExistUser.authentication?.expireAt || date > isExistUser.authentication.expireAt) {
    throw new ApiError(StatusCodes.BAD_REQUEST, 'Otp already expired, Please try again', 'OTP_EXPIRED');
  }

  let message;
  let data;

  if (!isExistUser.verified) {
    await User.findOneAndUpdate(
      { _id: isExistUser._id },
      { verified: true, authentication: { oneTimeCode: null, expireAt: null } }
    );
    // the code proves the email is hers: sign her in, so onboarding
    // (POST /user/complete-onboarding/:id) can be called with her token
    data = {
      email: isExistUser.email,
      _id: isExistUser._id,
      onboardingComplete: !!isExistUser.is_onboarding_completed,
      ...AuthHelper.buildAuthPayload({ ...isExistUser.toObject(), verified: true }),
    };
    emailHelper.sendEmail(
      emailTemplate.welcome({ name: isExistUser.name, email: isExistUser.email })
    );
    message = 'Email verify successfully';
  } else {
    await User.findOneAndUpdate(
      { _id: isExistUser._id },
      {
        authentication: {
          isResetPassword: true,
          oneTimeCode: null,
          expireAt: null,
        },
      }
    );

    //create token ;
    const createToken = cryptoToken();
    await ResetToken.create({
      user: isExistUser._id,
      token: createToken,
      expireAt: new Date(Date.now() + 5 * 60000),
    });
    message =
      'Verification Successful: Please securely store and utilize this code for reset password';
    data = createToken;
  }
  return { data, message };
};

//resend otp (registration verification or password recovery)
const OTP_RESEND_COOLDOWN_MS = 30 * 1000;
const resendOtpToDB = async (rawEmail: string) => {
  const email = normalizeEmail(rawEmail) as string;
  const isExistUser = await User.findOne({ email }).select('+authentication');
  if (!isExistUser) {
    throw userNotFound();
  }
  if (isExistUser.status === 'delete') {
    throw new ApiError(StatusCodes.FORBIDDEN, DEACTIVATED_MESSAGE, 'ACCOUNT_DEACTIVATED');
  }

  // basic throttle: an OTP issued less than 30s ago can't be re-sent yet
  const expireAt = isExistUser.authentication?.expireAt;
  if (expireAt) {
    const issuedAt = new Date(expireAt).getTime() - OTP_TTL_MS;
    const waitMs = issuedAt + OTP_RESEND_COOLDOWN_MS - Date.now();
    if (waitMs > 0) {
      throw new ApiError(
        StatusCodes.TOO_MANY_REQUESTS,
        `Please wait ${Math.ceil(waitMs / 1000)} seconds before requesting a new code`,
        'OTP_COOLDOWN',
        { retryAfterSeconds: Math.ceil(waitMs / 1000) }
      );
    }
  }

  const otp = generateOTP();
  const template = isExistUser.verified
    ? emailTemplate.resetPassword({ otp, email: isExistUser.email, name: isExistUser.name })
    : emailTemplate.createAccount({
        otp,
        email: isExistUser.email,
        name: isExistUser.name,
      });
  emailHelper.sendEmail(template);

  await User.findOneAndUpdate(
    { _id: isExistUser._id },
    {
      $set: {
        'authentication.oneTimeCode': otp,
        'authentication.expireAt': new Date(Date.now() + OTP_TTL_MS),
      },
    }
  );

  return {
    email: isExistUser.email,
    purpose: isExistUser.verified ? 'reset_password' : 'verify_email',
    expiresInSeconds: OTP_TTL_MS / 1000,
    ...AuthHelper.devOtpField(otp),
  };
};

//reset password
const resetPasswordToDB = async (token: string, payload: IAuthResetPassword) => {
  const { newPassword, confirmPassword } = payload;

  //check password
  if (newPassword !== confirmPassword) {
    throw new ApiError(
      StatusCodes.BAD_REQUEST,
      "New password and Confirm password doesn't match!",
      'PASSWORD_MISMATCH'
    );
  }

  //isExist token
  const isExistToken = await ResetToken.isExistToken(token);
  if (!isExistToken) {
    throw new ApiError(
      StatusCodes.BAD_REQUEST,
      'Reset token is invalid. Please request a new code from "Forgot Password".',
      'RESET_TOKEN_INVALID'
    );
  }

  //user permission check
  const isExistUser = await User.findById(isExistToken.user).select('+authentication');
  if (!isExistUser?.authentication?.isResetPassword) {
    throw new ApiError(
      StatusCodes.BAD_REQUEST,
      "You don't have permission to change the password. Please click again to 'Forgot Password'",
      'RESET_TOKEN_INVALID'
    );
  }

  //validity check
  const isValid = await ResetToken.isExpireToken(token);
  if (!isValid) {
    throw new ApiError(
      StatusCodes.BAD_REQUEST,
      'Token expired, Please click again to the forget password',
      'RESET_TOKEN_EXPIRED'
    );
  }

  const hashPassword = await bcrypt.hash(newPassword, Number(config.bcrypt_salt_rounds));

  const updateData = {
    password: hashPassword,
    authentication: {
      isResetPassword: false,
    },
  };

  await User.findOneAndUpdate({ _id: isExistToken.user }, updateData, {
    new: true,
  });
  // a reset token is single use
  await ResetToken.deleteMany({ user: isExistToken.user });
  emailHelper.sendEmail(
    emailTemplate.passwordChanged({ name: isExistUser.name, email: isExistUser.email })
  );
};

const changePasswordToDB = async (user: JwtPayload, payload: IChangePassword) => {
  const { currentPassword, newPassword, confirmPassword } = payload;
  const isExistUser = await User.findById(user.id).select('+password');
  if (!isExistUser) {
    throw userNotFound();
  }

  //current password match
  if (currentPassword && !(await User.isMatchPassword(currentPassword, isExistUser.password))) {
    throw new ApiError(StatusCodes.BAD_REQUEST, 'Password is incorrect', 'INVALID_CREDENTIALS');
  }

  //newPassword and current password
  if (currentPassword === newPassword) {
    throw new ApiError(
      StatusCodes.BAD_REQUEST,
      'Please give different password from current password',
      'VALIDATION_ERROR'
    );
  }
  //new password and confirm password check
  if (newPassword !== confirmPassword) {
    throw new ApiError(
      StatusCodes.BAD_REQUEST,
      "Password and Confirm password doesn't matched",
      'PASSWORD_MISMATCH'
    );
  }

  //hash password
  const hashPassword = await bcrypt.hash(newPassword, Number(config.bcrypt_salt_rounds));

  await User.findOneAndUpdate({ _id: user.id }, { password: hashPassword }, { new: true });
  emailHelper.sendEmail(
    emailTemplate.passwordChanged({ name: isExistUser.name, email: isExistUser.email })
  );
};

export const AuthService = {
  verifyEmailToDB,
  loginUserFromDB,
  refreshTokenToDB,
  forgetPasswordToDB,
  resendOtpToDB,
  resetPasswordToDB,
  changePasswordToDB,
};
