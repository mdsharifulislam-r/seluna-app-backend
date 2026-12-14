import { z } from 'zod';

const createDealZodSchema = z.object({
  body: z.object({
    title: z.string({ required_error: 'Title is required' }),
    description: z.string({ required_error: 'Description is required' }),
    ref_url: z.string({ required_error: 'Referral url is required' }),
    address: z.string({ required_error: 'Address is required' }),
    discount_percent: z
      .union([z.literal(''), z.coerce.number().min(0).max(100)])
      .optional()
      .transform(value => (value === '' ? undefined : value)),
    coupon_code: z
      .string()
      .optional()
      .transform(value => (value === '' ? undefined : value)),
    partner: z.string().optional(),
    valid_until: z.coerce.date().optional(),
  }),
});

const updateDealZodSchema = z.object({
  body: z.object({
    title: z.string().optional(),
    description: z.string().optional(),
    ref_url: z.string().optional(),
    address: z.string().optional(),
    discount_percent: z
      .union([z.literal(''), z.coerce.number().min(0).max(100)])
      .optional()
      .transform(value => (value === '' ? undefined : value)),
    coupon_code: z
      .string()
      .optional()
      .transform(value => (value === '' ? undefined : value)),
    partner: z.string().optional(),
    valid_until: z.coerce.date().optional(),
  }),
  params: z.object({
    id: z.string({ required_error: 'Id is required' }),
  }),
});

export const DealValidations = {
  createDealZodSchema,
  updateDealZodSchema,
};
