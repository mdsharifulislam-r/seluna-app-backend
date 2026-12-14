import { z } from 'zod';

// OTP may arrive as number (1234) or string ("1234")
const otpSchema = z.union([
  z.number(),
  z.string().trim().regex(/^\d+$/, 'One time code must be numeric'),
]);

export const emailSchema = z
  .string({ required_error: 'Email is required', invalid_type_error: 'Email must be a string' })
  .trim()
  .min(1, 'Email is required')
  .email('Please provide a valid email address');

export const passwordSchema = (label = 'Password') =>
  z
    .string({ required_error: `${label} is required`, invalid_type_error: `${label} must be a string` })
    .min(1, `${label} is required`);

export const newPasswordSchema = (label = 'Password') =>
  z
    .string({ required_error: `${label} is required`, invalid_type_error: `${label} must be a string` })
    .min(8, `${label} must be at least 8 characters`)
    .max(128, `${label} is too long`);

const createVerifyEmailZodSchema = z.object({
  body: z
    .object(
      {
        email: emailSchema,
        oneTimeCode: otpSchema.optional(),
        otp: otpSchema.optional(),
      },
      { required_error: 'Email is required' }
    )
    .refine(data => data.oneTimeCode !== undefined || data.otp !== undefined, {
      message: 'One time code is required',
      path: ['oneTimeCode'],
    }),
});

const createLoginZodSchema = z.object({
  body: z.object(
    {
      email: emailSchema,
      password: passwordSchema(),
    },
    { required_error: 'Email is required' }
  ),
});

const createRefreshTokenZodSchema = z.object({
  body: z.object(
    {
      refreshToken: z
        .string({ required_error: 'Refresh token is required' })
        .min(1, 'Refresh token is required'),
    },
    { required_error: 'Refresh token is required' }
  ),
});

const createForgetPasswordZodSchema = z.object({
  body: z.object({ email: emailSchema }, { required_error: 'Email is required' }),
});

const createResendOtpZodSchema = z.object({
  body: z.object({ email: emailSchema }, { required_error: 'Email is required' }),
});

const createResetPasswordZodSchema = z.object({
  body: z.object(
    {
      resetToken: z.string().optional(),
      newPassword: newPasswordSchema('New password'),
      confirmPassword: passwordSchema('Confirm Password'),
    },
    { required_error: 'New password is required' }
  ),
});

const createChangePasswordZodSchema = z.object({
  body: z.object(
    {
      currentPassword: passwordSchema('Current Password'),
      newPassword: newPasswordSchema('New Password'),
      confirmPassword: passwordSchema('Confirm Password'),
    },
    { required_error: 'Current Password is required' }
  ),
});

export const AuthValidation = {
  createVerifyEmailZodSchema,
  createForgetPasswordZodSchema,
  createResendOtpZodSchema,
  createLoginZodSchema,
  createRefreshTokenZodSchema,
  createResetPasswordZodSchema,
  createChangePasswordZodSchema,
};
