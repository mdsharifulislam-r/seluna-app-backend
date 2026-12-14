import {
  PlaceAmenity,
  PlaceSort,
  PlaceType,
} from './place.constants';

export type IPlaceListQuery = {
  type: PlaceType;
  lat?: number;
  lng?: number;
  search?: string;
  radius?: number;
  amenities?: PlaceAmenity[] | string;
  price?: string | number;
  rating?: number;
  sort?: PlaceSort;
  page?: number;
  limit?: number;
  pageToken?: string;
};

export type IPlacePhoto = {
  name: string;
  url: string;
  thumbnail: string;
  width?: number;
  height?: number;
};

export type IPlaceReview = {
  author: string;
  author_photo?: string;
  rating?: number;
  text?: string;
  time?: string;
  relative_time?: string;
};

export type IPlaceAmenities = Record<PlaceAmenity, boolean | null>;

export type IPlaceListItem = {
  _id: string;
  id: string;
  name: string;
  type: PlaceType;
  primary_type?: string;
  address?: string;
  city?: string;
  location: {
    lat: number;
    lng: number;
  };
  distance_km: number | null;
  rating: number | null;
  review_count: number;
  price_level: string | null;
  price_label: string | null;
  image: string | null;
  photos: IPlacePhoto[];
  amenities: IPlaceAmenities;
  facilities: string[];
  open_now: boolean | null;
  google_maps_uri?: string;
};

export type IPlaceDetails = IPlaceListItem & {
  description?: string;
  phone?: string;
  website?: string;
  opening_hours: {
    open_now: boolean | null;
    weekday_text: string[];
    summary: string | null;
  };
  reviews: IPlaceReview[];
};

export type IPlaceListResult = {
  places: IPlaceListItem[];
  nextPageToken?: string;
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPage: number;
  };
};
