import { StatusCodes } from 'http-status-codes';
import config from '../config';
import ApiError from '../errors/ApiError';

const PLACES_BASE_URL = 'https://places.googleapis.com/v1';

const LIST_FIELD_MASK = [
  'places.id',
  'places.displayName',
  'places.formattedAddress',
  'places.shortFormattedAddress',
  'places.location',
  'places.rating',
  'places.userRatingCount',
  'places.photos',
  'places.priceLevel',
  'places.types',
  'places.primaryType',
  'places.googleMapsUri',
  'places.outdoorSeating',
  'places.allowsDogs',
  'places.accessibilityOptions',
  'places.servesVegetarianFood',
  'places.regularOpeningHours',
  'places.editorialSummary',
  'nextPageToken',
].join(',');

const DETAILS_FIELD_MASK = [
  'id',
  'displayName',
  'formattedAddress',
  'shortFormattedAddress',
  'addressComponents',
  'location',
  'rating',
  'userRatingCount',
  'photos',
  'priceLevel',
  'types',
  'primaryType',
  'googleMapsUri',
  'outdoorSeating',
  'allowsDogs',
  'accessibilityOptions',
  'servesVegetarianFood',
  'regularOpeningHours',
  'currentOpeningHours',
  'internationalPhoneNumber',
  'nationalPhoneNumber',
  'websiteUri',
  'editorialSummary',
  'reviews',
  'businessStatus',
  'utcOffsetMinutes',
  'goodForChildren',
  'goodForGroups',
  'liveMusic',
  'restroom',
  'reservable',
  'dineIn',
  'takeout',
  'delivery',
].join(',');

export type GooglePlace = {
  id?: string;
  displayName?: { text?: string; languageCode?: string };
  formattedAddress?: string;
  shortFormattedAddress?: string;
  addressComponents?: Array<{
    longText?: string;
    shortText?: string;
    types?: string[];
  }>;
  location?: { latitude?: number; longitude?: number };
  rating?: number;
  userRatingCount?: number;
  photos?: Array<{
    name?: string;
    widthPx?: number;
    heightPx?: number;
  }>;
  priceLevel?: string;
  types?: string[];
  primaryType?: string;
  googleMapsUri?: string;
  outdoorSeating?: boolean;
  allowsDogs?: boolean;
  accessibilityOptions?: {
    wheelchairAccessibleParking?: boolean;
    wheelchairAccessibleEntrance?: boolean;
    wheelchairAccessibleRestroom?: boolean;
    wheelchairAccessibleSeating?: boolean;
  };
  servesVegetarianFood?: boolean;
  regularOpeningHours?: {
    openNow?: boolean;
    weekdayDescriptions?: string[];
    periods?: Array<{
      open?: { day?: number; hour?: number; minute?: number };
      close?: { day?: number; hour?: number; minute?: number };
    }>;
  };
  currentOpeningHours?: {
    openNow?: boolean;
    weekdayDescriptions?: string[];
  };
  internationalPhoneNumber?: string;
  nationalPhoneNumber?: string;
  websiteUri?: string;
  editorialSummary?: { text?: string; languageCode?: string };
  reviews?: Array<{
    name?: string;
    relativePublishTimeDescription?: string;
    rating?: number;
    text?: { text?: string; languageCode?: string };
    originalText?: { text?: string; languageCode?: string };
    authorAttribution?: {
      displayName?: string;
      uri?: string;
      photoUri?: string;
    };
    publishTime?: string;
  }>;
  businessStatus?: string;
  utcOffsetMinutes?: number;
  goodForChildren?: boolean;
  goodForGroups?: boolean;
  liveMusic?: boolean;
  restroom?: boolean;
  reservable?: boolean;
  dineIn?: boolean;
  takeout?: boolean;
  delivery?: boolean;
};

export type GoogleSearchResult = {
  places: GooglePlace[];
  nextPageToken?: string;
};

type SearchPlacesPayload = {
  textQuery: string;
  includedType?: string;
  pageSize?: number;
  pageToken?: string;
  minRating?: number;
  priceLevels?: string[];
  rankPreference?: 'DISTANCE' | 'RELEVANCE';
  location?: { lat: number; lng: number };
  radius?: number;
};

class GooglePlacesHelper {
  private apiKey: string = config.google.map_api_key || '';

  private ensureApiKey() {
    if (!this.apiKey) {
      throw new ApiError(
        StatusCodes.INTERNAL_SERVER_ERROR,
        'Google Maps API key is not configured'
      );
    }
  }

  private async request<T>(
    path: string,
    options: {
      method?: 'GET' | 'POST';
      fieldMask?: string;
      body?: Record<string, unknown>;
    } = {}
  ): Promise<T> {
    this.ensureApiKey();
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 15000);

    try {
      const response = await fetch(`${PLACES_BASE_URL}${path}`, {
        method: options.method || 'GET',
        signal: controller.signal,
        headers: {
          'Content-Type': 'application/json',
          'X-Goog-Api-Key': this.apiKey,
          ...(options.fieldMask
            ? { 'X-Goog-FieldMask': options.fieldMask }
            : {}),
        },
        body: options.body ? JSON.stringify(options.body) : undefined,
      });

      const data = (await response.json()) as T & {
        error?: { message?: string; status?: string; code?: number };
      };

      if (!response.ok || data?.error) {
        // a missing place is the client's 404; anything else (bad request
        // built by us, quota, key problems) is an upstream failure
        const notFound = response.status === 404;
        throw new ApiError(
          notFound ? StatusCodes.NOT_FOUND : StatusCodes.BAD_GATEWAY,
          notFound
            ? 'Place not found'
            : `Google Places error: ${data?.error?.message || 'request failed'}`,
          notFound ? 'NOT_FOUND' : 'UPSTREAM_ERROR'
        );
      }

      return data;
    } catch (error) {
      if (error instanceof ApiError) {
        throw error;
      }
      if ((error as Error)?.name === 'AbortError') {
        throw new ApiError(
          StatusCodes.GATEWAY_TIMEOUT,
          'Google Places request timed out'
        );
      }
      throw new ApiError(
        StatusCodes.BAD_GATEWAY,
        'Failed to reach Google Places API'
      );
    } finally {
      clearTimeout(timeout);
    }
  }

  async searchPlaces(payload: SearchPlacesPayload): Promise<GoogleSearchResult> {
    const body: Record<string, unknown> = {
      textQuery: payload.textQuery,
      pageSize: payload.pageSize || 20,
      languageCode: 'en',
      strictTypeFiltering: true,
    };

    if (payload.includedType) {
      body.includedType = payload.includedType;
    }
    if (payload.pageToken) {
      body.pageToken = payload.pageToken;
    }
    if (payload.minRating) {
      body.minRating = payload.minRating;
    }
    if (payload.priceLevels?.length) {
      body.priceLevels = payload.priceLevels;
    }

    if (payload.location) {
      const circle = {
        circle: {
          center: {
            latitude: payload.location.lat,
            longitude: payload.location.lng,
          },
          radius: payload.radius || 5000,
        },
      };

      if (payload.rankPreference === 'DISTANCE') {
        // Text Search (New) only accepts a *rectangle* as locationRestriction
        // (a circle is rejected with 400), so use the circle's bounding box.
        const radius = payload.radius || 5000;
        const { lat, lng } = payload.location;
        const dLat = radius / 111320;
        const dLng = radius / (111320 * Math.max(Math.cos((lat * Math.PI) / 180), 0.01));
        body.rankPreference = 'DISTANCE';
        body.locationRestriction = {
          rectangle: {
            low: { latitude: Math.max(lat - dLat, -90), longitude: Math.max(lng - dLng, -180) },
            high: { latitude: Math.min(lat + dLat, 90), longitude: Math.min(lng + dLng, 180) },
          },
        };
      } else {
        body.rankPreference = payload.rankPreference || 'RELEVANCE';
        body.locationBias = circle;
      }
    } else if (payload.rankPreference) {
      body.rankPreference = payload.rankPreference;
    }

    const data = await this.request<GoogleSearchResult>('/places:searchText', {
      method: 'POST',
      fieldMask: LIST_FIELD_MASK,
      body,
    });


    return {
      places: data.places || [],
      nextPageToken: data.nextPageToken,
    };
  }

  async getPlaceDetails(placeId: string): Promise<GooglePlace> {
    const encodedId = encodeURIComponent(placeId);
    return this.request<GooglePlace>(`/places/${encodedId}`, {
      method: 'GET',
      fieldMask: DETAILS_FIELD_MASK,
    });
  }

  async getPhotoUri(
    photoName: string,
    maxWidthPx = 800,
    maxHeightPx?: number
  ): Promise<string> {
    this.ensureApiKey();
    const params = new URLSearchParams({
      skipHttpRedirect: 'true',
      maxWidthPx: String(maxWidthPx),
    });
    if (maxHeightPx) {
      params.set('maxHeightPx', String(maxHeightPx));
    }

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 15000);

    try {
      const response = await fetch(
        `${PLACES_BASE_URL}/${photoName}/media?${params.toString()}`,
        {
          method: 'GET',
          signal: controller.signal,
          headers: {
            'X-Goog-Api-Key': this.apiKey,
          },
        }
      );

      const data = (await response.json()) as {
        photoUri?: string;
        error?: { message?: string };
      };

      if (!response.ok || !data?.photoUri) {
        throw new ApiError(
          response.status || StatusCodes.BAD_GATEWAY,
          data?.error?.message || 'Failed to fetch place photo'
        );
      }

      return data.photoUri;
    } catch (error) {
      if (error instanceof ApiError) {
        throw error;
      }
      if ((error as Error)?.name === 'AbortError') {
        throw new ApiError(
          StatusCodes.GATEWAY_TIMEOUT,
          'Google Places photo request timed out'
        );
      }
      throw new ApiError(
        StatusCodes.BAD_GATEWAY,
        'Failed to reach Google Places photo API'
      );
    } finally {
      clearTimeout(timeout);
    }
  }
}

export const googlePlacesHelper = new GooglePlacesHelper();
