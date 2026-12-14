import { z } from 'zod';
import { formBoolean, formStringArray } from '../../../shared/zodHelpers';

const createEventsZodSchema = z.object({
  body: z.object({
    title: z.string({ required_error: 'Title is required' }),
    category: z.string({ required_error: 'Category is required' }),
    about: z.string({ required_error: 'About is required' }),
    date: z.coerce.date({ required_error: 'Date is required' }),
    startTime: z.string({ required_error: 'Start time is required' }),
    endTime: z.string({ required_error: 'End time is required' }),
    city: z.string({ required_error: 'City is required' }),
    country: z.string({ required_error: 'Country is required' }),
    max_joiners: z.coerce.number({ required_error: 'Max joiners is required' }),
    languages: formStringArray('Languages'),
    min_age: z.coerce.number({ required_error: 'Min age is required' }),
    max_age: z.literal('any').or(z.coerce.number()).optional(),
    is_paid: formBoolean('Is paid').optional(),
    open_to_join: formBoolean('Open to join').optional(),
  }),
});

const updateEventsZodSchema = z.object({
  body: z.object({
    title: z.string().optional(),
    category: z.string().optional(),
    about: z.string().optional(),
    date: z.coerce.date().optional(),
    startTime: z.string().optional(),
    endTime: z.string().optional(),
    city: z.string().optional(),
    country: z.string().optional(),
    max_joiners: z.coerce.number().optional(),
    languages: formStringArray('Languages').optional(),
    min_age: z.coerce.number().optional(),
    max_age: z.literal('any').or(z.coerce.number()).optional(),
    is_paid: formBoolean('Is paid').optional(),
    open_to_join: formBoolean('Open to join').optional(),
  }),
});
export const EventValidations = {
  createEventsZodSchema,
  updateEventsZodSchema,
};
