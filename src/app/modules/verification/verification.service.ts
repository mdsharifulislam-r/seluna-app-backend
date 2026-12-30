import { StatusCodes } from 'http-status-codes';
import { JwtPayload } from 'jsonwebtoken';
import { Types } from 'mongoose';
import config from '../../../config';
import { VERIFICATION_DECLINE_REASON, VERIFICATION_STATUS } from '../../../enums/user';
import ApiError from '../../../errors/ApiError';
import { sendNotifications } from '../../../helpers/notificationHelper';
import { errorLogger, logger } from '../../../shared/logger';
import { User } from '../user/user.model';

const PROVIDER = 'Veriff';

/** After one of these the user may try again or ask for a manual review. */
export const REVIEWABLE_STATUSES: VERIFICATION_STATUS[] = [
  VERIFICATION_STATUS.DECLINED,
  VERIFICATION_STATUS.EXPIRED,
  VERIFICATION_STATUS.ABANDONED,
  VERIFICATION_STATUS.RESUBMISSION_REQUESTED,
];

/** Veriff decision statuses we act on, mapped to our status. */
const DECISION_MAP: Record<string, VERIFICATION_STATUS> = {
  approved: VERIFICATION_STATUS.APPROVED,
  declined: VERIFICATION_STATUS.DECLINED,
  resubmission_requested: VERIFICATION_STATUS.RESUBMISSION_REQUESTED,
  resubmitted: VERIFICATION_STATUS.RESUBMISSION_REQUESTED,
  expired: VERIFICATION_STATUS.EXPIRED,
  abandoned: VERIFICATION_STATUS.ABANDONED,
  review: VERIFICATION_STATUS.REVIEW,
};

const ageFromDob = (dob?: string | Date | null): number | null => {
  if (!dob) return null;
  const d = new Date(dob);
  if (Number.isNaN(d.getTime())) return null;
  const t = new Date();
  let age = t.getFullYear() - d.getFullYear();
  const m = t.getMonth() - d.getMonth();
  if (m < 0 || (m === 0 && t.getDate() < d.getDate())) age--;
  return age >= 0 ? age : null;
};

/** Veriff returns the document gender as "M" / "F" (null when unreadable). */
const isFemaleOnDocument = (gender?: string | null) =>
  ['f', 'female'].includes(String(gender ?? '').trim().toLowerCase());

const statusView = (u: any) => {
  const identityVerified = !!u?.identity_verified;
  const ageVerified = !!u?.age_verified;
  const status: VERIFICATION_STATUS = u?.verification_status || VERIFICATION_STATUS.NONE;
  return {
    verified: identityVerified && ageVerified,
    identity_verified: identityVerified,
    age_verified: ageVerified,
    verification_status: status,
    verification_provider: u?.verification_provider || null,
    verified_at: u?.verified_at || null,
    verification_decline_reason: u?.verification_decline_reason || null,
    verification_decline_detail: u?.verification_decline_detail || null,
    can_retry: !(identityVerified && ageVerified),
    // a women-only (gender) decline is final: no manual review
    can_request_manual_review:
      REVIEWABLE_STATUSES.includes(status) &&
      u?.verification_decline_reason !== VERIFICATION_DECLINE_REASON.GENDER_NOT_ELIGIBLE,
  };
};

const findActiveUser = async (id: string, select = '') => {
  const user = await User.findById(id).select(select);
  if (!user || user.status === 'delete') {
    throw new ApiError(StatusCodes.NOT_FOUND, "User doesn't exist!", 'USER_NOT_FOUND');
  }
  return user;
};

const notify = (userId: Types.ObjectId | string, title: string, message: string) =>
  sendNotifications({
    receiver: [new Types.ObjectId(String(userId))],
    title,
    message,
    isRead: false,
    filePath: 'system',
    type: 'system',
    data: { kind: 'identity_verification' },
  }).catch(err => errorLogger.error('veriff notification', err));

/* ------------------------------------------------------------------ */
/* User endpoints                                                      */
/* ------------------------------------------------------------------ */

/** Starts a Veriff session and returns the hosted verification URL. */
const createSession = async (
  authUser: JwtPayload,
  opts: { returnUrl?: string; fallbackUrl?: string }
) => {
  const { api_key, base_url, redirect_url } = config.veriff;
  if (!api_key || !base_url) {
    errorLogger.error('veriff-session: VERIFF_API_KEY / VERIFF_BASE_URL not configured');
    throw new ApiError(
      StatusCodes.SERVICE_UNAVAILABLE,
      'Identity verification is not configured.',
      'UPSTREAM_ERROR'
    );
  }

  const user = await findActiveUser(authUser.id);
  if (user.identity_verified && user.age_verified) {
    throw new ApiError(
      StatusCodes.CONFLICT,
      'Your identity is already verified.',
      'IDENTITY_ALREADY_VERIFIED'
    );
  }

  const [first, ...rest] = (user.name || '').trim().split(/\s+/).filter(Boolean);
  // Veriff API: only `verification` is required. `callback` is where the
  // END USER is redirected after the flow (it overrides the portal default);
  // the decision webhook URL is set in the Veriff portal, not here.
  const verification: Record<string, unknown> = {
    person: {
      firstName: first || 'Seluna',
      lastName: rest.join(' ') || 'Member',
    },
    vendorData: String(user._id),
  };
  // A phone cannot open a localhost URL: the user would be stuck on an
  // error page after finishing Veriff. Use our own "done" page instead.
  const isLocal = (u?: string) => !!u && /^https?:\/\/(localhost|127\.0\.0\.1|0\.0\.0\.0)([:/]|$)/i.test(u);
  const callback =
    opts.returnUrl || (redirect_url && !isLocal(redirect_url) ? redirect_url : opts.fallbackUrl);
  if (callback) verification.callback = callback;

  let data: any = {};
  let httpStatus = 0;
  try {
    const res = await fetch(`${base_url}/v1/sessions`, {
      method: 'POST',
      headers: { 'X-AUTH-CLIENT': api_key, 'Content-Type': 'application/json' },
      body: JSON.stringify({ verification }),
    });
    httpStatus = res.status;
    data = await res.json().catch(() => ({}));
  } catch (err) {
    errorLogger.error('veriff-session: request failed', err);
  }

  if (data?.status !== 'success' || !data?.verification?.url || !data?.verification?.id) {
    errorLogger.error(`veriff-session: Veriff error ${httpStatus} ${JSON.stringify(data)}`);
    throw new ApiError(
      StatusCodes.BAD_GATEWAY,
      'Could not start identity verification. Please try again.',
      'UPSTREAM_ERROR'
    );
  }

  await User.updateOne(
    { _id: user._id },
    {
      $set: {
        verification_status: VERIFICATION_STATUS.PENDING,
        verification_decline_reason: null,
        verification_decline_detail: null,
        verification_provider: PROVIDER,
        verification_session_id: data.verification.id,
      },
    }
  );

  return { url: data.verification.url as string, session_id: data.verification.id as string };
};

const getStatus = async (authUser: JwtPayload) => {
  const user = await findActiveUser(authUser.id);
  return statusView(user);
};

/** After a declined / expired / abandoned / resubmission attempt. */
const requestManualReview = async (authUser: JwtPayload) => {
  const user = await findActiveUser(authUser.id);
  const status = (user.verification_status || VERIFICATION_STATUS.NONE) as VERIFICATION_STATUS;
  if (user.verification_decline_reason === VERIFICATION_DECLINE_REASON.GENDER_NOT_ELIGIBLE) {
    throw new ApiError(
      StatusCodes.FORBIDDEN,
      'Seluna is a community for women only. This decision cannot be reviewed.',
      'MANUAL_REVIEW_NOT_ALLOWED',
      { verification_status: status, verification_decline_reason: user.verification_decline_reason }
    );
  }
  if (!REVIEWABLE_STATUSES.includes(status)) {
    throw new ApiError(
      StatusCodes.BAD_REQUEST,
      'Manual review can only be requested after a declined, expired, abandoned or resubmission-requested verification.',
      'MANUAL_REVIEW_NOT_ALLOWED',
      { verification_status: status }
    );
  }

  user.verification_status = VERIFICATION_STATUS.MANUAL_REVIEW_REQUESTED;
  await user.save({ validateBeforeSave: false });

  // tell the admins (receiver omitted -> every admin)
  sendNotifications({
    title: 'Manual identity review requested',
    message: `${user.name || user.email} asked for a manual review of their identity verification.`,
    isRead: false,
    filePath: 'system',
    referenceId: user._id as Types.ObjectId,
    data: { kind: 'identity_manual_review', userId: String(user._id) },
  }).catch(err => errorLogger.error('veriff manual review notification', err));

  return statusView(user);
};

/* ------------------------------------------------------------------ */
/* Veriff decision webhook                                             */
/* ------------------------------------------------------------------ */

type VeriffDecision = {
  verification?: {
    id?: string;
    status?: string;
    vendorData?: string;
    /** "YYYY-MM-DD" */
    person?: { dateOfBirth?: string | null; gender?: string | null };
    /** Veriff's decline / resubmission reason, e.g. 207 "Document expired". */
    reason?: string | null;
    reasonCode?: number | null;
  };
};

/**
 * Veriff reason codes in words a member can act on. Fraud-related codes get a
 * neutral message on purpose. Unknown codes fall back to a general message.
 */
const VERIFF_REASON_MESSAGES: Record<number, string> = {
  102: 'The document could not be accepted. Please use your original ID, not a copy or an edited photo.',
  103: 'The selfie did not match the photo on your ID. Please try again in good light, facing the camera.',
  105: 'We could not complete the check. Please try again or contact support.',
  106: 'We could not complete the check. Please contact support.',
  108: 'This verification matches another account. Please contact support.',
  109: 'This verification matches another account. Please contact support.',
  110: 'This ID is already used by another account. Please contact support.',
  112: 'Verification is not available from your current location or network.',
  201: 'Some photos or the video were missing. Please take every photo the steps ask for.',
  204: 'The photos were not clear enough. Please retake them in good light without glare or blur.',
  205: 'The document looks damaged. Please use an undamaged ID.',
  206: 'This type of document is not supported. Please use a passport, ID card or driving licence.',
  207: 'The document has expired. Please use a valid ID.',
};

const declineDetailFor = (
  status: VERIFICATION_STATUS,
  declineReason: VERIFICATION_DECLINE_REASON | null,
  reasonCode?: number | null
): string | null => {
  if (declineReason === VERIFICATION_DECLINE_REASON.UNDER_AGE) {
    return 'Seluna is for members aged 18 and over, and your ID shows you are younger.';
  }
  if (declineReason === VERIFICATION_DECLINE_REASON.GENDER_NOT_ELIGIBLE) {
    return 'Seluna is a community for women only, and your ID does not show female.';
  }
  if (status === VERIFICATION_STATUS.EXPIRED || status === VERIFICATION_STATUS.ABANDONED) {
    return 'The verification was not finished in time. Please start again.';
  }
  if (status !== VERIFICATION_STATUS.DECLINED && status !== VERIFICATION_STATUS.RESUBMISSION_REQUESTED) {
    return null;
  }
  const known = reasonCode != null ? VERIFF_REASON_MESSAGES[Number(reasonCode)] : undefined;
  return known || 'We could not verify your ID. Please try again with a valid ID in good light.';
};

/**
 * Applies a signature-checked Veriff decision webhook. Never throws for bad
 * payloads. Event webhooks (started / submitted, no `verification` object)
 * are ignored. Delivery is at-least-once and unordered, so this is idempotent.
 */
const applyDecision = async (event: VeriffDecision) => {
  const v = event?.verification || {};
  const status = v.status ? DECISION_MAP[v.status] : undefined;
  const sessionId = v.id;
  const userId = v.vendorData || '';

  if (!status || !sessionId || !Types.ObjectId.isValid(userId)) {
    return { handled: false, reason: 'ignored event' };
  }

  const user = await User.findById(userId).select('+verification_session_id');
  if (!user) return { handled: false, reason: 'user not found' };

  // ignore late decisions for an older session once a new one was started
  if (user.verification_session_id && user.verification_session_id !== sessionId) {
    logger.info(`veriff-webhook: stale session ${sessionId} for user ${userId}`);
    return { handled: false, reason: 'stale session' };
  }

  const veriffDob = v.person?.dateOfBirth || '';
  const dobUpdate = veriffDob && !Number.isNaN(new Date(veriffDob).getTime())
    ? { date_of_birth: new Date(veriffDob), age: ageFromDob(veriffDob) }
    : {};

  // work out the outcome first: Veriff "approved" only grants access when the
  // person is 18+ AND the ID says female (Seluna is women-only)
  let finalStatus: VERIFICATION_STATUS = status;
  let declineReason: VERIFICATION_DECLINE_REASON | null = null;
  if (status === VERIFICATION_STATUS.APPROVED) {
    const age = ageFromDob(veriffDob) ?? ageFromDob(user.date_of_birth);
    if (age == null || age < 18) {
      finalStatus = VERIFICATION_STATUS.DECLINED;
      declineReason = VERIFICATION_DECLINE_REASON.UNDER_AGE;
    } else if (!isFemaleOnDocument(v.person?.gender)) {
      finalStatus = VERIFICATION_STATUS.DECLINED;
      declineReason = VERIFICATION_DECLINE_REASON.GENDER_NOT_ELIGIBLE;
    }
  } else if (status === VERIFICATION_STATUS.DECLINED) {
    declineReason = VERIFICATION_DECLINE_REASON.VERIFF_DECLINED;
  }

  const declineDetail = declineDetailFor(finalStatus, declineReason, v.reasonCode);

  // duplicate delivery of the same decision, or an out-of-order one for a
  // session that is already approved (admins can still change it manually)
  if (
    user.verification_session_id === sessionId &&
    ((user.verification_status === finalStatus &&
      (user.verification_decline_reason ?? null) === declineReason) ||
      user.verification_status === VERIFICATION_STATUS.APPROVED)
  ) {
    return { handled: false, reason: 'duplicate decision' };
  }

  if (finalStatus === VERIFICATION_STATUS.APPROVED) {
    // No ID / selfie images are stored, only the outcome.
    await User.updateOne(
      { _id: user._id },
      {
        $set: {
          identity_verified: true,
          age_verified: true,
          verification_status: VERIFICATION_STATUS.APPROVED,
          verification_decline_reason: null,
          verification_decline_detail: null,
          verification_provider: PROVIDER,
          verified_at: new Date(),
          gender: 'female',
          ...dobUpdate,
        },
      }
    );
    notify(user._id, 'You are verified', 'Your identity and age are confirmed. Welcome to Seluna!');
  } else {
    // declined (by Veriff, under 18, or not female), expired, abandoned,
    // resubmission, review: never grant access
    await User.updateOne(
      { _id: user._id },
      {
        $set: {
          identity_verified: false,
          age_verified: false,
          verification_status: finalStatus,
          verification_decline_reason: declineReason,
          verification_decline_detail: declineDetail,
          ...(status === VERIFICATION_STATUS.APPROVED ? dobUpdate : {}),
        },
      }
    );
    if (declineReason === VERIFICATION_DECLINE_REASON.GENDER_NOT_ELIGIBLE) {
      notify(user._id, 'Verification declined', 'Seluna is a community for women only, so we could not verify this account.');
    } else if (declineReason === VERIFICATION_DECLINE_REASON.UNDER_AGE) {
      notify(user._id, 'Verification declined', 'We could not confirm that you are 18 or older.');
    } else if (finalStatus !== VERIFICATION_STATUS.REVIEW) {
      notify(
        user._id,
        finalStatus === VERIFICATION_STATUS.RESUBMISSION_REQUESTED
          ? 'Please resubmit your verification'
          : 'Verification not completed',
        declineDetail
          ? `${declineDetail} Open the app to try again or request a manual review.`
          : 'Open your profile to try again or request a manual review.'
      );
    }
  }

  logger.info(
    `veriff-webhook processed user=${userId} status=${finalStatus} reason=${declineReason} code=${v.reasonCode ?? '-'}`
  );
  return { handled: true, status: finalStatus, decline_reason: declineReason };
};

/* ------------------------------------------------------------------ */
/* Admin manual review                                                 */
/* ------------------------------------------------------------------ */

const adminSetDecision = async (userId: string, decision: 'approved' | 'declined') => {
  const user = await findActiveUser(userId);

  if (decision === 'approved') {
    await User.updateOne(
      { _id: user._id },
      {
        $set: {
          identity_verified: true,
          age_verified: true,
          verification_status: VERIFICATION_STATUS.APPROVED,
          verification_decline_reason: null,
          verification_decline_detail: null,
          verification_provider: user.verification_provider || 'Manual review',
          verified_at: new Date(),
        },
      }
    );
    notify(user._id, 'You are verified', 'Our team confirmed your identity. Your profile now shows the verified badge.');
  } else {
    await User.updateOne(
      { _id: user._id },
      {
        $set: {
          identity_verified: false,
          age_verified: false,
          verification_status: VERIFICATION_STATUS.DECLINED,
          verification_decline_reason: VERIFICATION_DECLINE_REASON.VERIFF_DECLINED,
          verification_decline_detail: 'Our team could not confirm your identity. You can try again.',
          verified_at: null,
        },
      }
    );
    notify(user._id, 'Verification declined', 'Our team could not confirm your identity. You can try again from your profile.');
  }

  return statusView(await User.findById(user._id).lean());
};

export const VerificationService = {
  createSession,
  getStatus,
  requestManualReview,
  applyDecision,
  adminSetDecision,
};
