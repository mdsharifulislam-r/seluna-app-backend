import { z } from "zod";
import { DISCLAIMER_TYPES } from "./disclaimer.interface";

const createDisclaimerZodSchema = z.object({
    body: z.object({
        content: z.string({
            required_error: 'Content is required'
        }),
        type: z.enum(DISCLAIMER_TYPES, {
            required_error: 'Type is required'
        })
    })
})

const getDisclaimerZodSchema = z.object({
    query: z.object({
        type: z.enum(DISCLAIMER_TYPES, {
            invalid_type_error: `type must be one of: ${DISCLAIMER_TYPES.join(', ')}`,
            message: `type must be one of: ${DISCLAIMER_TYPES.join(', ')}`,
        }).optional(),
    })
})


export const DisclaimerValidation = {
    createDisclaimerZodSchema,
    getDisclaimerZodSchema
}