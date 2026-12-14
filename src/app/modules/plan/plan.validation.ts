import { z } from 'zod';

const createPlanZodSchema = z.object({
  body: z.object({
    name: z.string({ required_error: 'Name is required' }),
    subtitle: z.string({ required_error: 'Subtitle is required' }),
    price: z.coerce.number({ required_error: 'Price is required' }),
    features: z.array(z.string({ required_error: 'Features is required' })),
    category: z.enum(['week', 'month', 'year'], {
      required_error: 'Category is required',
    }),
    duration: z.coerce.number({ required_error: 'Duration is required' }),
  }),
});

const updatePlanZodSchema = z.object({
  body: z.object({
    name: z.string().optional(),
    subtitle: z.string().optional(),
    price: z.coerce.number().optional(),
    features: z.array(z.string()).optional(),
    category: z.enum(['week', 'month', 'year']).optional(),
    duration: z.coerce.number().optional(),
    status: z.enum(['active', 'inactive']).optional(),
  }),
});

export const PlanValidations = {
  createPlanZodSchema,
  updatePlanZodSchema,
};
