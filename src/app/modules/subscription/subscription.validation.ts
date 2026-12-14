import { z } from 'zod';

const subscribeByStripeZodSchema = z.object({
  body: z.object({
    planId: z.string({ required_error: 'Plan id is required' }),
  }),
});

export const SubscriptionValidation = {
  subscribeByStripeZodSchema,
};
