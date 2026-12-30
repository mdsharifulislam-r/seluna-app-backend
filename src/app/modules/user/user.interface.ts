import { Model, Types } from 'mongoose';
import {
  LOCATION_VISIBILITY,
  USER_ROLES,
  VERIFICATION_DECLINE_REASON,
  VERIFICATION_STATUS,
} from '../../../enums/user';

export type IUser = {
  name: string;
  role: USER_ROLES;
  contact: string;
  email: string;
  password: string;
  image?: string;
  gallery?: string[];
  is_onboarding_completed: boolean;
  bio?: string;
  date_of_birth?: Date;
  age?: number;
  city?: string;
  country?: string;
  interests?: string[];
  languages?: string[];
  gender?: 'female' | 'male' | 'non-binary' | 'other' | null;

  // privecy fields
  location_visibility?: LOCATION_VISIBILITY;
  show_my_age?: boolean;
  show_up_coming_trips?: boolean;
  allow_match_suggestions?: boolean,
  allow_all_events_invitations?: boolean

  notifications_settings?: {
    all_notifications?: boolean,
    matches?: boolean,
    messages?: boolean,
    events?: boolean,
    offer_and_updates?: boolean,
    email_notifications?: boolean,
  }

  location?: {
    type: string;
    coordinates: number[];
  }
  subscription?: Types.ObjectId;
  status: 'active' | 'delete';
  /** email verified (OTP) */
  verified: boolean;

  // identity + age (18+) verification through Veriff
  identity_verified?: boolean;
  age_verified?: boolean;
  verification_status?: VERIFICATION_STATUS;
  verification_provider?: string | null;
  verification_session_id?: string | null;
  verified_at?: Date | null;
  verification_decline_reason?: VERIFICATION_DECLINE_REASON | null;
  /** Plain-language reason shown to the user after a decline or resubmission. */
  verification_decline_detail?: string | null;

  authentication?: {
    isResetPassword: boolean;
    oneTimeCode: number;
    expireAt: Date;
  };
};

export type UserModal = {
  isExistUserById(id: string): any;
  isExistUserByEmail(email: string): any;
  isMatchPassword(password: string, hashPassword: string): boolean;
} & Model<IUser>;


export interface ICompleteOnboarding {
  name: string;
  gallery: string[];
  interests: string[];
}


export type IMatchAction = {
  user: Types.ObjectId,
  match_user: Types.ObjectId,
  type: "Connect" | "Pass",
  status: "pending" | "accepted" | "rejected"
}

export type MatchActionModal = Model<IMatchAction>


export type IFriends = {
  user: Types.ObjectId;
  friend: Types.ObjectId;
}

export type FriendsModal = Model<IFriends>
