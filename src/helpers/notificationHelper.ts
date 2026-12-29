
import { INotification } from "../app/modules/notification/notification.interface";
import { Notification } from "../app/modules/notification/notification.model";
import { User } from "../app/modules/user/user.model";
import { USER_ROLES } from "../enums/user";

/**
 * Which user setting (notifications_settings.*) a notification belongs to.
 * null = account / safety / payment notices, always delivered.
 */
const settingFor = (data: INotification): string | null => {
  const kind = String(data.type || data.filePath || '').toLowerCase();
  if (kind === 'system' || kind === 'payment' || kind === 'general') return null;
  if (kind === 'match' || kind === 'connect') return 'matches';
  if (kind === 'message') return 'messages';
  if (kind === 'event') return 'events';
  if (['deal', 'newssletter', 'imagebanner', 'referral', 'other'].includes(kind)) return 'offer_and_updates';
  return 'all_notifications'; // trips and anything else: only the master switch
};

/** Drops receivers who turned this kind of notification off. */
const filterBySettings = async (data: INotification) => {
  const setting = settingFor(data);
  if (!setting || !data.receiver?.length) return data.receiver || [];
  const users = await User.find({ _id: { $in: data.receiver } }).select('notifications_settings').lean();
  const muted = new Set(
    users
      .filter(u => {
        const s: Record<string, unknown> = (u as any).notifications_settings || {};
        return s.all_notifications === false || s[setting] === false;
      })
      .map(u => String(u._id))
  );
  return data.receiver.filter(id => !muted.has(String(id)));
};

export const sendNotifications = async (
  data: INotification,
  session?: any
): Promise<INotification> => {
  if(!data?.receiver) {
    return await sendNotificationsAdmin(data);
  }
  // respect each receiver's notification settings
  const receivers = await filterBySettings(data);
  if (!receivers.length) return data;
  data = { ...data, receiver: receivers };
  const result = await Notification.create([data], { session });


  const socketIo = global.socketServer;

  if (socketIo) {
    const raw: any = result[0];
    const doc: any = typeof raw?.toObject === "function" ? raw.toObject() : raw;
    const payload = {
      ...doc,
      body: doc.message,
      type: doc.type || ({ connect: 'match', event: 'event', message: 'message' } as Record<string, string>)[doc.filePath] || 'system',
      data: { ...(doc.data || {}), ...(doc.referenceId ? { referenceId: doc.referenceId } : {}) },
    };
    for (const receiver of data?.receiver || []) {
      socketIo.emit(`get-notification::${receiver}`, payload);
    }
  }

  return result[0];
};
export const sendNotificationsAdmin = async (
  data: INotification
): Promise<INotification> => {
  


  const socketIo = global.socketServer;

  const users = await User.find({ role: { $in: [USER_ROLES.ADMIN,USER_ROLES.SUPER_ADMIN] } });
  data.receiver = users.map((user) => user._id);
  const result = await Notification.create(data);

  if (socketIo) {
   users.forEach((user) => {
      socketIo.emit(`get-notification::${user._id}`, result);
    });
  }

  return result;
};




