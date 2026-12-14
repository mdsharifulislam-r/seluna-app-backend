import { z } from 'zod';

const objectId = z
  .string({ required_error: 'Id is required' })
  .regex(/^[a-f\d]{24}$/i, 'Invalid id');

const idParams = z.object({ id: objectId });

const statisticsQueryZodSchema = z.object({
  query: z.object({
    year: z.coerce.number().int().min(2000).max(2100).optional(),
  }),
});

const updateUserStatusZodSchema = z.object({
  params: idParams,
  body: z.object({
    status: z.enum(['active', 'suspended'], {
      required_error: 'Status is required (active | suspended)',
    }),
    reason: z.string().max(500).optional(),
  }),
});

const deleteWithReasonZodSchema = z.object({
  params: idParams,
  body: z
    .object({
      reason: z.string().max(500).optional(),
    })
    .optional(),
});

const idParamZodSchema = z.object({ params: idParams });

const cancelSubscriptionZodSchema = z.object({
  params: idParams,
  body: z
    .object({
      mode: z.enum(['immediate', 'period_end']).optional(),
      reason: z.string().max(500).optional(),
    })
    .optional(),
});

const changeSubscriptionPlanZodSchema = z.object({
  params: idParams,
  body: z.object({
    planId: objectId,
  }),
});

const sendNotificationZodSchema = z.object({
  body: z
    .object({
      title: z.string({ required_error: 'Title is required' }).min(1).max(120),
      message: z
        .string({ required_error: 'Message is required' })
        .min(1)
        .max(1000),
      audience: z.enum(['all', 'subscribers', 'non_subscribers', 'specific'], {
        required_error: 'Audience is required',
      }),
      userIds: z.array(objectId).optional(),
    })
    .refine(
      data => data.audience !== 'specific' || (data.userIds?.length ?? 0) > 0,
      { message: 'userIds is required when audience is specific', path: ['userIds'] }
    ),
});

const changePasswordZodSchema = z.object({
  body: z.object({
    currentPassword: z.string({ required_error: 'Current password is required' }),
    newPassword: z
      .string({ required_error: 'New password is required' })
      .min(8, 'Password must be at least 8 characters'),
    confirmPassword: z.string({ required_error: 'Confirm password is required' }),
  }),
});

const createAdminZodSchema = z.object({
  body: z.object({
    name: z.string({ required_error: 'Name is required' }),
    email: z.string({ required_error: 'Email is required' }).email(),
    password: z
      .string({ required_error: 'Password is required' })
      .min(8, 'Password must be at least 8 characters'),
    contact: z.string().optional(),
  }),
});

const updateAdminProfileZodSchema = z.object({
  name: z.string().optional(),
  contact: z.string().optional(),
});

export const AdminValidations = {
  statisticsQueryZodSchema,
  updateUserStatusZodSchema,
  deleteWithReasonZodSchema,
  idParamZodSchema,
  cancelSubscriptionZodSchema,
  changeSubscriptionPlanZodSchema,
  sendNotificationZodSchema,
  changePasswordZodSchema,
  createAdminZodSchema,
  updateAdminProfileZodSchema,
};
