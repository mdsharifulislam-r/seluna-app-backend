import bcrypt from 'bcrypt';
import { StatusCodes } from 'http-status-codes';
import { model, Schema } from 'mongoose';
import config from '../../../config';
import {
  LOCATION_VISIBILITY,
  USER_ROLES,
  VERIFICATION_DECLINE_REASON,
  VERIFICATION_STATUS,
} from '../../../enums/user';
import ApiError from '../../../errors/ApiError';
import { FriendsModal, IFriends, IMatchAction, IUser, MatchActionModal, UserModal } from './user.interface';

const userSchema = new Schema<IUser, UserModal>(
  {
    name: {
      type: String,
      required: false,
    },
    role: {
      type: String,
      enum: Object.values(USER_ROLES),
      required: true,
    },
    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
    },
    password: {
      type: String,
      required: true,
      select: 0,
      minlength: 8,
    },
    gallery: {
      type: [String],
      default: [],
    },
    interests: {
      type: [String],
      default: [],
    },
    image: {
      type: String,
      default: 'https://i.ibb.co/z5YHLV9/profile.png',
    },
    status: {
      type: String,
      enum: ['active', 'delete'],
      default: 'active',
    },
    verified: {
      type: Boolean,
      default: false,
    },
    // identity + age (18+) verification through Veriff; only the Veriff
    // webhook and admins write these (never the profile update endpoint)
    identity_verified: {
      type: Boolean,
      default: false,
    },
    age_verified: {
      type: Boolean,
      default: false,
    },
    verification_status: {
      type: String,
      enum: Object.values(VERIFICATION_STATUS),
      default: VERIFICATION_STATUS.NONE,
    },
    verification_provider: {
      type: String,
      default: null,
    },
    verification_session_id: {
      type: String,
      default: null,
      select: 0,
    },
    verified_at: {
      type: Date,
      default: null,
    },
    verification_decline_reason: {
      type: String,
      enum: [...Object.values(VERIFICATION_DECLINE_REASON), null],
      default: null,
    },
    verification_decline_detail: {
      type: String,
      default: null,
    },
    authentication: {
      type: {
        isResetPassword: {
          type: Boolean,
          default: false,
        },
        oneTimeCode: {
          type: Number,
          default: null,
        },
        expireAt: {
          type: Date,
          default: null,
        },
      },
      select: 0,
    },
    age: {
      type: Number,
      default: null,
    },
    date_of_birth: {
      type: Date,
      default: null,
    },
    bio: {
      type: String,
      default: null,
    },
    city: {
      type: String,
      default: null,
    },
    country: {
      type: String,
      default: null,
    },
    contact: {
      type: String,
      default: null,
    },
    is_onboarding_completed: {
      type: Boolean,
      default: false,
    },
    location_visibility: {
      type: String,
      enum: Object.values(LOCATION_VISIBILITY),
      default: LOCATION_VISIBILITY.SHOW_EXECT_CITY,
    },
    show_my_age: {
      type: Boolean,
      default: true,
    },
    show_up_coming_trips: {
      type: Boolean,
      default: true,
    },
    allow_match_suggestions: {
      type: Boolean,
      default: true,
    },
    allow_all_events_invitations: {
      type: Boolean,
      default: true,
    },
    notifications_settings: {
      type: Object,
      default: {
        all_notifications: true,
        matches: true,
        messages: true,
        events: true,
        offer_and_updates: true,
        email_notifications: true,
      },
    },
    languages: {
      type: [String],
      default: [],
    },
    gender: {
      type: String,
      enum: ['female', 'male', 'non-binary', 'other', null],
      default: null,
    },
    location: {
      // No defaults: a 2dsphere index rejects { type: 'Point' } without valid
      // coordinates, so users without a location must have no `location` field.
      type: {
        type: String,
        enum: ['Point'],
      },
      coordinates: {
        type: [Number],
        default: undefined,
      },
    },
    subscription: {
      type: Schema.Types.ObjectId,
      ref: 'Subscription',
      required: false,
    },
  },
  { timestamps: true }
);

//exist user check
// marks demo data created by `npm run seed` (removed by `npm run seed -- --reset`)
userSchema.add({ isSeed: { type: Boolean, select: false } } as any);

userSchema.statics.isExistUserById = async (id: string) => {
  const isExist = await User.findById(id);
  return isExist;
};

userSchema.statics.isExistUserByEmail = async (email: string) => {
  const isExist = await User.findOne({ email });
  return isExist;
};

//is match password
userSchema.statics.isMatchPassword = async (
  password: string,
  hashPassword: string
): Promise<boolean> => {
  return await bcrypt.compare(password, hashPassword);
};

//check user
userSchema.pre('save', async function (next) {
  //check user
  const isExist = await User.findOne({ email: this.email });
  if (isExist) {
    throw new ApiError(StatusCodes.CONFLICT, 'Email already exists', 'EMAIL_ALREADY_EXISTS');
  }

  //password hash
  this.password = await bcrypt.hash(
    this.password,
    Number(config.bcrypt_salt_rounds)
  );
  next();
});

userSchema.index({ location: '2dsphere' });



export const User = model<IUser, UserModal>('User', userSchema);


const matchActionSchema = new Schema<IMatchAction, MatchActionModal>(
  {
    user: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    match_user: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    type: {
      type: String,
      enum: ['Connect', 'Pass'],
      required: true,
    },
    status: {
      type: String,
      enum: ["pending", "accepted", "rejected"],
      default: "pending"
    }
  },
  { timestamps: true }
);
// marks demo data created by `npm run seed` (removed by `npm run seed -- --reset`)
matchActionSchema.add({ isSeed: { type: Boolean, select: false } } as any);

export const MatchAction = model<IMatchAction, MatchActionModal>('MatchAction', matchActionSchema);


const friendsSchema = new Schema<IFriends, FriendsModal>(
  {
    user: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    friend: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
  },
  { timestamps: true }
);
// marks demo data created by `npm run seed` (removed by `npm run seed -- --reset`)
friendsSchema.add({ isSeed: { type: Boolean, select: false } } as any);

export const Friends = model<IFriends, FriendsModal>('Friends', friendsSchema);