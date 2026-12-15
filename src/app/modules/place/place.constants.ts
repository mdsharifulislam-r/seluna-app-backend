export const PLACE_TYPES = ['cafe', 'restaurant', 'hotel'] as const;
export type PlaceType = (typeof PLACE_TYPES)[number];

export const PLACE_AMENITIES = [
  'wifi',
  'work_spot',
  'outdoor',
  'seaview',
  'vegan',
  'solo',
  'accessible',
  'pet_friendly',
] as const;
export type PlaceAmenity = (typeof PLACE_AMENITIES)[number];

export const PLACE_SORT = ['nearest', 'top_rated'] as const;
export type PlaceSort = (typeof PLACE_SORT)[number];

export const GOOGLE_PLACE_TYPE_MAP: Record<PlaceType, string> = {
  cafe: 'cafe',
  restaurant: 'restaurant',
  hotel: 'lodging',
};

export const PLACE_TYPE_QUERY: Record<PlaceType, string> = {
  cafe: 'cafes',
  restaurant: 'restaurants',
  hotel: 'hotels',
};

export const AMENITY_KEYWORDS: Record<PlaceAmenity, string> = {
  wifi: 'wifi',
  work_spot: 'laptop friendly',
  outdoor: 'outdoor seating',
  seaview: 'sea view',
  vegan: 'vegan',
  solo: 'quiet',
  accessible: 'wheelchair accessible',
  pet_friendly: 'pet friendly',
};

export const AMENITY_LABELS: Record<PlaceAmenity, string> = {
  wifi: 'Wi-Fi',
  work_spot: 'Work spot',
  outdoor: 'Outdoor',
  seaview: 'Seaview',
  vegan: 'Vegan',
  solo: 'Solo',
  accessible: 'Accessible',
  pet_friendly: 'Pet friendly',
};

export const PRICE_LEVEL_MAP: Record<string, string> = {
  '1': 'PRICE_LEVEL_INEXPENSIVE',
  inexpensive: 'PRICE_LEVEL_INEXPENSIVE',
  PRICE_LEVEL_INEXPENSIVE: 'PRICE_LEVEL_INEXPENSIVE',
  '2': 'PRICE_LEVEL_MODERATE',
  moderate: 'PRICE_LEVEL_MODERATE',
  PRICE_LEVEL_MODERATE: 'PRICE_LEVEL_MODERATE',
  '3': 'PRICE_LEVEL_EXPENSIVE',
  expensive: 'PRICE_LEVEL_EXPENSIVE',
  PRICE_LEVEL_EXPENSIVE: 'PRICE_LEVEL_EXPENSIVE',
  '4': 'PRICE_LEVEL_VERY_EXPENSIVE',
  very_expensive: 'PRICE_LEVEL_VERY_EXPENSIVE',
  PRICE_LEVEL_VERY_EXPENSIVE: 'PRICE_LEVEL_VERY_EXPENSIVE',
};

export const PRICE_LEVEL_LABELS: Record<string, string> = {
  PRICE_LEVEL_FREE: 'Free',
  PRICE_LEVEL_INEXPENSIVE: '$',
  PRICE_LEVEL_MODERATE: '$$',
  PRICE_LEVEL_EXPENSIVE: '$$$',
  PRICE_LEVEL_VERY_EXPENSIVE: '$$$$',
};

export const PLACE_CACHE_TTL = {
  search: 30 * 60,
  details: 60 * 60,
  photo: 60 * 60,
};

export const DEFAULT_RADIUS_METERS = 5000;

/** Used when a place search has no coordinates, no saved user location and no place name. */
export const DEFAULT_LOCATION = { lat: 40.7128, lng: -74.006, name: 'New York, NY, USA' };
export const MAX_RADIUS_METERS = 50000;
export const DEFAULT_PAGE_SIZE = 10;
export const GOOGLE_PAGE_SIZE = 20;
