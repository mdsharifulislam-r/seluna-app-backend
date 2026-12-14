export enum USER_ROLES {
  SUPER_ADMIN = 'SUPER_ADMIN',
  ADMIN = 'ADMIN',
  USER = 'USER',
}

export enum LOCATION_VISIBILITY {
  SHOW_EXECT_CITY = 'Show exact city',
  SHOW_APPROXIMATE_LOCATION = 'Show approximate location only',
  HIDE_CURRENT_LOCATION = 'Hide current location',
}


/** Identity + age verification state (Veriff), same values as the web app. */
export enum VERIFICATION_STATUS {
  NONE = 'none',
  PENDING = 'pending',
  APPROVED = 'approved',
  DECLINED = 'declined',
  EXPIRED = 'expired',
  ABANDONED = 'abandoned',
  RESUBMISSION_REQUESTED = 'resubmission_requested',
  REVIEW = 'review',
  MANUAL_REVIEW_REQUESTED = 'manual_review_requested',
}

/** Why the last verification did not grant access. */
export enum VERIFICATION_DECLINE_REASON {
  /** Veriff itself declined the ID / selfie */
  VERIFF_DECLINED = 'veriff_declined',
  /** ID is valid but the person is under 18 (or no date of birth) */
  UNDER_AGE = 'under_age',
  /** ID gender is not F (or missing): Seluna is for women only */
  GENDER_NOT_ELIGIBLE = 'gender_not_eligible',
}
