import { z } from 'zod';
import { formBoolean, formStringArray } from '../../../shared/zodHelpers';

const createTripZodSchema = z.object({
    body: z.object({
        name: z.string({message: 'Name is required'}),
        description: z.string({message: 'Description is required'}),
        start_date: z.coerce.date({message: 'Start date is required'}),
        end_date: z.coerce.date({message: 'End date is required'}),
        country: z.string({message: 'Country is required'}),
        city: z.string({message: 'City is required'}),
        travel_type: formStringArray('Travel type'),
        looking_for: formStringArray('Looking for'),
        is_public: formBoolean('Is public'),
        budget: z.coerce.number().min(0).optional(),
    }).refine(d => d.start_date <= d.end_date, { message: 'Start date cannot be after end date', path: ['start_date'] }),
});


const updateTripZodSchema = z.object({
    body: z.object({
        name: z.string({message: 'Name is required'}).optional(),
        description: z.string({message: 'Description is required'}).optional(),
        start_date: z.coerce.date({message: 'Start date is required'}).optional(),
        end_date: z.coerce.date({message: 'End date is required'}).optional(),
        country: z.string({message: 'Country is required'}).optional(),
        city: z.string({message: 'City is required'}).optional(),
        travel_type: formStringArray('Travel type').optional(),
        looking_for: formStringArray('Looking for').optional(),
        is_public: formBoolean('Is public').optional(),
        budget: z.coerce.number().min(0).optional(),
    }), 
    params: z.object({
        id: z.string({message: 'Id is required'}),
    }),
});

const deleteTripZodSchema = z.object({
    params: z.object({
        id: z.string({message: 'Id is required'}),
    }),
});


export const TripValidations = {  createTripZodSchema, updateTripZodSchema, deleteTripZodSchema };
