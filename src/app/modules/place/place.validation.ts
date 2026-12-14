import { z } from 'zod';
import { PLACE_AMENITIES, PLACE_SORT, PLACE_TYPES } from './place.constants';

const amenitiesSchema = z
  .union([z.string(), z.array(z.string())])
  .optional()
  .transform(value => {
    if (!value) return [] as string[];
    const items = Array.isArray(value) ? value : value.split(',');
    return items
      .map(item => item.trim().toLowerCase())
      .filter(item =>
        PLACE_AMENITIES.includes(item as (typeof PLACE_AMENITIES)[number])
      );
  });

const listPlacesZodSchema = z.object({
  query: z.object({
    type: z.enum(PLACE_TYPES, {
      required_error: 'type is required (cafe, restaurant, hotel)',
    }),
    lat: z.coerce.number().min(-90).max(90).optional(),
    lng: z.coerce.number().min(-180).max(180).optional(),
    search: z.string().optional(),
    radius: z.coerce.number().min(100).max(50000).optional(),
    amenities: amenitiesSchema,
    price: z.union([z.coerce.number(), z.string()]).optional(),
    rating: z.coerce.number().min(0).max(5).optional(),
    sort: z.enum(PLACE_SORT).optional(),
    page: z.coerce.number().min(1).optional(),
    limit: z.coerce.number().min(1).max(20).optional(),
    pageToken: z.string().optional(),
  }),
});

const getPlaceDetailsZodSchema = z.object({
  params: z.object({
    id: z.string({ required_error: 'Place id is required' }),
  }),
  query: z.object({
    lat: z.coerce.number().min(-90).max(90).optional(),
    lng: z.coerce.number().min(-180).max(180).optional(),
  }),
});

const getPlacePhotoZodSchema = z.object({
  query: z.object({
    name: z.string({ required_error: 'Photo name is required' }),
    maxWidthPx: z.coerce.number().min(1).max(4800).optional(),
    maxHeightPx: z.coerce.number().min(1).max(4800).optional(),
  }),
});

export const PlaceValidations = {
  listPlacesZodSchema,
  getPlaceDetailsZodSchema,
  getPlacePhotoZodSchema,
};
