import { StatusCodes } from 'http-status-codes';
import ApiError from '../../../errors/ApiError';
import {
  GooglePlace,
  googlePlacesHelper,
} from '../../../helpers/googlePlacesHelper';
import { RedisHelper } from '../../../tools/redis/redis.helper';
import { User } from '../user/user.model';
import {
  AMENITY_KEYWORDS,
  AMENITY_LABELS,
  DEFAULT_PAGE_SIZE,
  DEFAULT_LOCATION,
  DEFAULT_RADIUS_METERS,
  GOOGLE_PAGE_SIZE,
  GOOGLE_PLACE_TYPE_MAP,
  PLACE_AMENITIES,
  PLACE_CACHE_TTL,
  PLACE_TYPE_QUERY,
  PRICE_LEVEL_LABELS,
  PRICE_LEVEL_MAP,
  PlaceAmenity,
  PlaceType,
} from './place.constants';
import {
  IPlaceAmenities,
  IPlaceDetails,
  IPlaceListItem,
  IPlaceListQuery,
  IPlaceListResult,
  IPlacePhoto,
} from './place.interface';

const PHOTO_BASE_PATH = '/api/v1/place/photo';

const toNumber = (value: unknown): number | undefined => {
  if (value === undefined || value === null || value === '') return undefined;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : undefined;
};

const parseAmenities = (amenities?: PlaceAmenity[] | string): PlaceAmenity[] => {
  if (!amenities) return [];
  const items = Array.isArray(amenities) ? amenities : amenities.split(',');
  return items
    .map(item => item.trim().toLowerCase())
    .filter((item): item is PlaceAmenity =>
      PLACE_AMENITIES.includes(item as PlaceAmenity)
    );
};

const roundCoord = (value?: number) =>
  value === undefined ? undefined : Number(value.toFixed(4));

const haversineKm = (
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number
) => {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const earthRadiusKm = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) *
      Math.cos(toRad(lat2)) *
      Math.sin(dLng / 2) *
      Math.sin(dLng / 2);
  return earthRadiusKm * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
};

const buildPhotoUrl = (name: string, maxWidthPx: number) =>
  `${PHOTO_BASE_PATH}?name=${encodeURIComponent(name)}&maxWidthPx=${maxWidthPx}`;

const mapPhotos = (photos?: GooglePlace['photos']): IPlacePhoto[] =>
  (photos || [])
    .filter(photo => photo.name)
    .map(photo => ({
      name: photo.name as string,
      url: buildPhotoUrl(photo.name as string, 1200),
      thumbnail: buildPhotoUrl(photo.name as string, 400),
      width: photo.widthPx,
      height: photo.heightPx,
    }));

const extractCity = (place: GooglePlace): string | undefined => {
  const city = place.addressComponents?.find(component =>
    component.types?.includes('locality')
  )?.longText;
  if (city) return city;

  const area = place.addressComponents?.find(component =>
    component.types?.includes('administrative_area_level_1')
  )?.longText;
  if (area) return area;

  const shortAddress = place.shortFormattedAddress;
  if (!shortAddress) return undefined;
  const parts = shortAddress.split(',').map(part => part.trim());
  return parts[parts.length - 1];
};

const inferAmenitiesFromText = (place: GooglePlace): Partial<IPlaceAmenities> => {
  const blob = [
    place.editorialSummary?.text,
    place.displayName?.text,
    ...(place.reviews || []).map(review => review.text?.text),
  ]
    .filter(Boolean)
    .join(' ')
    .toLowerCase();

  if (!blob) return {};

  return {
    wifi: /wifi|wi-fi|wi fi|wireless/.test(blob) ? true : null,
    work_spot: /laptop|cowork|co-work|work.?friendly|remote work/.test(blob)
      ? true
      : null,
    seaview: /sea view|seaview|ocean view|waterfront|harbour view|harbor view/.test(
      blob
    )
      ? true
      : null,
    solo: /\bsolo\b|quiet|peaceful/.test(blob) ? true : null,
  };
};

const mapAmenities = (place: GooglePlace): IPlaceAmenities => {
  const inferred = inferAmenitiesFromText(place);
  return {
    wifi: inferred.wifi ?? null,
    work_spot: inferred.work_spot ?? null,
    outdoor: place.outdoorSeating ?? null,
    seaview: inferred.seaview ?? null,
    vegan: place.servesVegetarianFood ?? null,
    solo: inferred.solo ?? null,
    accessible:
      place.accessibilityOptions?.wheelchairAccessibleEntrance ??
      place.accessibilityOptions?.wheelchairAccessibleSeating ??
      null,
    pet_friendly: place.allowsDogs ?? null,
  };
};

const mapFacilities = (place: GooglePlace): string[] => {
  const amenities = mapAmenities(place);
  const facilities = PLACE_AMENITIES.filter(
    amenity => amenities[amenity] === true
  ).map(amenity => AMENITY_LABELS[amenity]);

  if (place.goodForChildren) facilities.push('Good for children');
  if (place.liveMusic) facilities.push('Live music');
  if (place.restroom) facilities.push('Restroom');
  if (place.reservable) facilities.push('Reservable');
  if (place.dineIn) facilities.push('Dine-in');
  if (place.takeout) facilities.push('Takeout');
  if (place.delivery) facilities.push('Delivery');

  return [...new Set(facilities)];
};

const resolvePriceLevels = (price?: string | number): string[] | undefined => {
  if (price === undefined || price === null || price === '' || price === 'any') {
    return undefined;
  }
  const values = String(price)
    .split(',')
    .map(value => PRICE_LEVEL_MAP[value.trim().toLowerCase()] || PRICE_LEVEL_MAP[value.trim()])
    .filter(Boolean);
  return values.length ? [...new Set(values)] : undefined;
};

const buildTextQuery = (
  type: PlaceType,
  search?: string,
  amenities: PlaceAmenity[] = []
) => {
  const parts = [
    search?.trim() || PLACE_TYPE_QUERY[type],
    ...amenities.map(amenity => AMENITY_KEYWORDS[amenity]),
  ];
  return parts.filter(Boolean).join(' ');
};

const matchesAmenityFilters = (place: GooglePlace, amenities: PlaceAmenity[]) => {
  const mapped = mapAmenities(place);
  return amenities.every(amenity => {
    const value = mapped[amenity];
    return value !== false;
  });
};

const mapListItem = (
  place: GooglePlace,
  type: PlaceType,
  origin?: { lat: number; lng: number }
): IPlaceListItem | null => {
  if (!place.id || !place.location?.latitude || !place.location?.longitude) {
    return null;
  }

  const photos = mapPhotos(place.photos);
  const distanceKm = origin
    ? Number(
        haversineKm(
          origin.lat,
          origin.lng,
          place.location.latitude,
          place.location.longitude
        ).toFixed(1)
      )
    : null;

  return {
    _id: place.id,
    id: place.id,
    name: place.displayName?.text || 'Unknown place',
    type,
    primary_type: place.primaryType,
    address: place.formattedAddress || place.shortFormattedAddress,
    city: extractCity(place),
    location: {
      lat: place.location.latitude,
      lng: place.location.longitude,
    },
    distance_km: distanceKm,
    rating: place.rating ?? null,
    review_count: place.userRatingCount || 0,
    price_level: place.priceLevel || null,
    price_label: place.priceLevel
      ? PRICE_LEVEL_LABELS[place.priceLevel] || null
      : null,
    image: photos[0]?.url || null,
    photos,
    amenities: mapAmenities(place),
    facilities: mapFacilities(place),
    open_now:
      place.currentOpeningHours?.openNow ??
      place.regularOpeningHours?.openNow ??
      null,
    google_maps_uri: place.googleMapsUri,
  };
};

const mapDetails = (
  place: GooglePlace,
  type: PlaceType,
  origin?: { lat: number; lng: number }
): IPlaceDetails => {
  const item = mapListItem(place, type, origin);
  if (!item) {
    throw new ApiError(StatusCodes.NOT_FOUND, 'Place not found');
  }

  const weekdayText =
    place.currentOpeningHours?.weekdayDescriptions ||
    place.regularOpeningHours?.weekdayDescriptions ||
    [];

  return {
    ...item,
    description: place.editorialSummary?.text,
    phone: place.internationalPhoneNumber || place.nationalPhoneNumber,
    website: place.websiteUri,
    opening_hours: {
      open_now:
        place.currentOpeningHours?.openNow ??
        place.regularOpeningHours?.openNow ??
        null,
      weekday_text: weekdayText,
      summary: weekdayText[0] || null,
    },
    reviews: (place.reviews || []).map(review => ({
      author: review.authorAttribution?.displayName || 'Anonymous',
      author_photo: review.authorAttribution?.photoUri,
      rating: review.rating,
      text: review.text?.text || review.originalText?.text,
      time: review.publishTime,
      relative_time: review.relativePublishTimeDescription,
    })),
  };
};

const cacheGet = async (key: string, query: Record<string, any>) => {
  try {
    return await RedisHelper.redisGet(key, query);
  } catch {
    return null;
  }
};

const cacheSet = async (
  key: string,
  value: unknown,
  query: Record<string, any>,
  ttl: number
) => {
  try {
    await RedisHelper.redisSet(key, value, query, ttl);
  } catch {
    // cache is optional; Google response should still be returned
  }
};

const resolveUserLocation = async (
  userId?: string
): Promise<{ lat: number; lng: number } | undefined> => {
  if (!userId) return undefined;
  const user = await User.findById(userId).select('location').lean();
  const coordinates = user?.location?.coordinates;
  if (!coordinates || coordinates.length < 2) return undefined;
  return { lng: coordinates[0], lat: coordinates[1] };
};

const inferTypeFromGooglePlace = (place: GooglePlace): PlaceType => {
  const types = place.types || [];
  if (types.includes('cafe') || types.includes('coffee_shop')) return 'cafe';
  if (types.includes('restaurant')) return 'restaurant';
  if (
    types.includes('lodging') ||
    types.includes('hotel') ||
    types.includes('motel') ||
    types.includes('resort_hotel')
  ) {
    return 'hotel';
  }
  return 'restaurant';
};

const getPlaces = async (
  query: IPlaceListQuery,
  userId?: string
): Promise<IPlaceListResult> => {
  const type = query.type;
  const search = query.search?.trim();
  const amenities = parseAmenities(query.amenities);
  const rating = toNumber(query.rating);
  const page = toNumber(query.page) || 1;
  const limit = toNumber(query.limit) || DEFAULT_PAGE_SIZE;
  const radius = toNumber(query.radius) || DEFAULT_RADIUS_METERS;
  const sort = query.sort || (query.lat && query.lng ? 'nearest' : 'top_rated');
  const priceLevels = resolvePriceLevels(query.price);

  let lat = toNumber(query.lat);
  let lng = toNumber(query.lng);

  if ((lat === undefined || lng === undefined) && userId) {
    const userLocation = await resolveUserLocation(userId);
    if (userLocation) {
      lat = userLocation.lat;
      lng = userLocation.lng;
    }
  }

  // no coordinates (from the query or the user's saved location) and no place
  // name: fall back to New York instead of failing
  if ((lat === undefined || lng === undefined) && !search) {
    lat = DEFAULT_LOCATION.lat;
    lng = DEFAULT_LOCATION.lng;
  }

  const origin =
    lat !== undefined && lng !== undefined ? { lat, lng } : undefined;

  const cacheQuery = {
    type,
    lat: roundCoord(lat),
    lng: roundCoord(lng),
    search: search?.toLowerCase() || '',
    radius,
    amenities: amenities.slice().sort().join(','),
    price: priceLevels?.join(',') || '',
    rating: rating || '',
    sort,
    pageToken: query.pageToken || '',
  };

  const cached = await cacheGet('places:search', cacheQuery);
  let googlePlaces: GooglePlace[] = cached?.places || [];
  let nextPageToken: string | undefined = cached?.nextPageToken;

  if (!cached) {
    const result = await googlePlacesHelper.searchPlaces({
      textQuery: buildTextQuery(type, search, amenities),
      includedType: GOOGLE_PLACE_TYPE_MAP[type],
      pageSize: GOOGLE_PAGE_SIZE,
      pageToken: query.pageToken,
      minRating: rating,
      priceLevels,
      rankPreference: sort === 'nearest' && origin ? 'DISTANCE' : 'RELEVANCE',
      location: origin,
      radius,
    });

    googlePlaces = result.places;
    nextPageToken = result.nextPageToken;
    await cacheSet(
      'places:search',
      { places: googlePlaces, nextPageToken },
      cacheQuery,
      PLACE_CACHE_TTL.search
    );
  }

  let places = googlePlaces
    .filter(place => matchesAmenityFilters(place, amenities))
    .map(place => mapListItem(place, type, origin))
    .filter((place): place is IPlaceListItem => Boolean(place));

  if (rating) {
    places = places.filter(place => (place.rating || 0) >= rating);
  }
  if (priceLevels?.length) {
    places = places.filter(
      place => !place.price_level || priceLevels.includes(place.price_level)
    );
  }

  if (sort === 'top_rated') {
    places.sort((a, b) => (b.rating || 0) - (a.rating || 0));
  } else if (origin) {
    places.sort((a, b) => (a.distance_km || 0) - (b.distance_km || 0));
  }

  const start = (page - 1) * limit;
  const paged = places.slice(start, start + limit);
  const total = places.length;
  const totalPage = Math.max(1, Math.ceil(total / limit));

  return {
    places: paged,
    nextPageToken,
    pagination: {
      page,
      limit,
      total,
      totalPage,
    },
  };
};

const getPlaceById = async (
  placeId: string,
  query: { lat?: number; lng?: number },
  userId?: string
): Promise<IPlaceDetails> => {
  let lat = toNumber(query.lat);
  let lng = toNumber(query.lng);

  if ((lat === undefined || lng === undefined) && userId) {
    const userLocation = await resolveUserLocation(userId);
    if (userLocation) {
      lat = userLocation.lat;
      lng = userLocation.lng;
    }
  }

  const origin =
    lat !== undefined && lng !== undefined ? { lat, lng } : undefined;

  const cacheQuery = { id: placeId };
  const cached = await cacheGet('places:details', cacheQuery);
  const place: GooglePlace =
    cached || (await googlePlacesHelper.getPlaceDetails(placeId));

  if (!cached) {
    await cacheSet(
      'places:details',
      place,
      cacheQuery,
      PLACE_CACHE_TTL.details
    );
  }

  if (!place?.id) {
    throw new ApiError(StatusCodes.NOT_FOUND, 'Place not found');
  }

  return mapDetails(place, inferTypeFromGooglePlace(place), origin);
};

const getPlacePhoto = async (
  name: string,
  maxWidthPx?: number,
  maxHeightPx?: number
) => {
  const cacheQuery = {
    name,
    maxWidthPx: maxWidthPx || 800,
    maxHeightPx: maxHeightPx || '',
  };
  const cached = await cacheGet('places:photo', cacheQuery);
  if (cached?.photoUri) {
    return cached.photoUri as string;
  }

  const photoUri = await googlePlacesHelper.getPhotoUri(
    name,
    maxWidthPx,
    maxHeightPx
  );
  await cacheSet(
    'places:photo',
    { photoUri },
    cacheQuery,
    PLACE_CACHE_TTL.photo
  );
  return photoUri;
};

const getPlaceFilters = () => ({
  types: [
    { key: 'cafe', label: 'Cafes' },
    { key: 'restaurant', label: 'Restaurants' },
    { key: 'hotel', label: 'Hotels' },
  ],
  amenities: PLACE_AMENITIES.map(key => ({
    key,
    label: AMENITY_LABELS[key],
  })),
  price_levels: [
    { key: 'any', label: 'Price Any' },
    { key: '1', label: '$' },
    { key: '2', label: '$$' },
    { key: '3', label: '$$$' },
    { key: '4', label: '$$$$' },
  ],
  ratings: [3, 3.5, 4, 4.5],
  sort: [
    { key: 'nearest', label: 'Nearest' },
    { key: 'top_rated', label: 'Top-rated' },
  ],
});

export const PlaceServices = {
  getPlaces,
  getPlaceById,
  getPlacePhoto,
  getPlaceFilters,
};
