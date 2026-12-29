import { z } from 'zod';
import { LOCATION_VISIBILITY } from '../../../enums/user';
import { Types } from 'mongoose';
import { emailSchema, newPasswordSchema } from '../auth/auth.validation';

// multipart forms send arrays as JSON strings ('["a","b"]'), comma lists
// ("a,b") or repeated fields; normalise all of them to string[]
const stringArrayFromForm = (label: string) =>
  z.preprocess(
    value => {
      if (Array.isArray(value)) return value;
      if (typeof value === 'string') {
        const trimmed = value.trim();
        if (!trimmed) return [];
        if (trimmed.startsWith('[')) {
          try {
            return JSON.parse(trimmed);
          } catch {
            return value;
          }
        }
        return trimmed.split(',').map(v => v.trim()).filter(Boolean);
      }
      return value;
    },
    z
      .array(z.string({ invalid_type_error: `${label} must be a list of strings` }), {
        required_error: `${label} is required`,
        invalid_type_error: `${label} must be a list of strings`,
      })
      .min(1, `At least one ${label.toLowerCase()} is required`)
  );

const createUserZodSchema = z.object({
  body: z.object(
    {
      name: z.string().trim().max(100).optional(),
      email: emailSchema,
      password: newPasswordSchema('Password'),
      contact: z.string().trim().optional(),
    },
    { required_error: 'Email is required' }
  ),
});

const deleteGalleryPhotoZodSchema = z.object({
  body: z.object({
    image: z
      .string({ required_error: 'image is required (the gallery path, e.g. "/gallery/a.jpg")' })
      .trim()
      .min(1, 'image is required'),
  }),
});

const updateUserZodSchema = z.object({
  name: z.string().optional(),
  contact: z.string().optional(),
  city: z.string().optional(),
  country: z.string().optional(),
  bio: z.string().optional(),
  date_of_birth: z.coerce.date().optional(),
  // `image` is only set by uploading a file (multipart part "image")
  location_visibility: z.nativeEnum(LOCATION_VISIBILITY).optional(),
  show_my_age: z.boolean().optional(),
  show_up_coming_trips: z.boolean().optional(),
  interests: z.array(z.string()).optional(),
  languages: z.array(z.string()).optional(),
  // Seluna is women-only (enforced by the Veriff ID check)
  gender: z
    .enum(['female'], { errorMap: () => ({ message: 'Seluna is for women only' }) })
    .optional(),
  // optional "keep" list: photos already in your gallery to keep, in order.
  // Uploaded "gallery" files are added after them. Without this list, uploaded
  // gallery files replace the whole gallery.
  gallery: z.array(z.string()).max(6, 'A gallery can have at most 6 photos').optional(),
  allow_match_suggestions: z.boolean().optional(),
  allow_all_events_invitations: z.boolean().optional(),
  // only the keys sent are changed (others keep their saved value)
  notifications_settings: z
    .object({
      all_notifications: z.boolean().optional(),
      matches: z.boolean().optional(),
      messages: z.boolean().optional(),
      events: z.boolean().optional(),
      offer_and_updates: z.boolean().optional(),
      email_notifications: z.boolean().optional(),
    })
    .optional(),
});



const completeOnboardingZodSchema = z.object({
  body: z.object(
    {
      name: z
        .string({ required_error: 'Name is required' })
        .trim()
        .min(1, 'Name is required'),
      interests: stringArrayFromForm('Interests'),
    },
    { required_error: 'Name is required' }
  ),
  params: z.object({
    id: z
      .string({ required_error: 'Id is required' })
      .refine(val => Types.ObjectId.isValid(val), { message: 'Invalid id' }),
  }),
});

export const matchUsersQuerySchema = z
  .object({
    minAge: z.coerce
      .number()
      .int()
      .min(18, "Minimum age must be at least 18")
      .optional(),

    maxAge: z.coerce
      .number()
      .int()
      .max(100, "Maximum age cannot exceed 100")
      .optional(),

    interests: z
      .union([
        z.string(),
        z.array(z.string()),
      ])
      .optional(),

    languages: z
      .union([
        z.string(),
        z.array(z.string()),
      ])
      .optional(),

    startDate: z.coerce
      .date()
      .optional(),

    endDate: z.coerce
      .date()
      .optional(),

    traveling_address: z
      .string()
      .trim()
      .min(1, "Traveling address cannot be empty")
      .optional(),

    living_address: z
      .string()
      .trim()
      .min(1, "Living address cannot be empty")
      .optional(),
  })
  .refine(
    (data) => {
      if (data.minAge !== undefined && data.maxAge !== undefined) {
        return data.minAge <= data.maxAge;
      }

      return true;
    },
    {
      message: "Minimum age cannot be greater than maximum age",
      path: ["minAge"],
    }
  )
  .refine(
    (data) => {
      if (data.startDate !== undefined && data.endDate !== undefined) {
        return data.startDate <= data.endDate;
      }

      return true;
    },
    {
      message: "Start date cannot be greater than end date",
      path: ["startDate"],
    }
  );

const matchUserQueryZodValidation = z.object({
  query: matchUsersQuerySchema,
})

const createMatchActionZodSchema = z.object({
  body: z.object({
    type: z.enum(["Connect", "Pass"]),
  }),
  params: z.object({
    id: z.string({ required_error: "Id is required" }).refine((val) => Types.ObjectId.isValid(val), { message: "Invalid id" }),
  }),
})


const acceptOrRejectConnectionRequestsZodSchema = z.object({
  body: z.object({
    status: z.enum(["accepted", "rejected"]),
  }),
  params: z.object({
    id: z.string({ required_error: "Id is required" }).refine((val) => Types.ObjectId.isValid(val), { message: "Invalid id" }),
  }),
})





const updateNotificationSettingsZodSchema = z.object({
  body: z
    .object({
      all_notifications: z.boolean().optional(),
      matches: z.boolean().optional(),
      messages: z.boolean().optional(),
      events: z.boolean().optional(),
      offer_and_updates: z.boolean().optional(),
      email_notifications: z.boolean().optional(),
      // client aliases
      push_notifications: z.boolean().optional(),
      match_alerts: z.boolean().optional(),
    })
    .refine(data => Object.values(data).some(v => v !== undefined), {
      message: 'At least one notification setting is required',
    }),
});

const objectIdParamZodSchema = z.object({
  params: z.object({
    id: z.string({ required_error: "Id is required" }).refine((val) => Types.ObjectId.isValid(val), { message: "Invalid id" }),
  }),
});

const homeFeedQueryZodSchema = z.object({
  query: z.object({
    page: z.coerce.number().min(1).optional(),
    limit: z.coerce.number().min(1).max(50).optional(),
  }),
});

export const UserValidation = {
  createUserZodSchema,
  updateUserZodSchema,
  completeOnboardingZodSchema,
  matchUserQueryZodValidation,
  createMatchActionZodSchema,
  acceptOrRejectConnectionRequestsZodSchema,
  homeFeedQueryZodSchema,
  updateNotificationSettingsZodSchema,
  objectIdParamZodSchema,
  deleteGalleryPhotoZodSchema,
};
