import { z } from 'zod';

const createSessionZodSchema = z.object({
  body: z
    .object({
      // where Veriff sends the user when they finish (web page or https deep link)
      returnUrl: z
        .string()
        .url('returnUrl must be a valid URL')
        .refine(u => /^https?:\/\//i.test(u), 'returnUrl must start with http:// or https://')
        .optional(),
    })
    .optional(),
});

const adminDecisionZodSchema = z.object({
  params: z.object({
    id: z.string({ required_error: 'Id is required' }).regex(/^[a-f\d]{24}$/i, 'Invalid id'),
  }),
  body: z.object({
    status: z.enum(['approved', 'declined'], {
      required_error: 'Status is required (approved | declined)',
    }),
  }),
});

export const VerificationValidation = {
  createSessionZodSchema,
  adminDecisionZodSchema,
};
