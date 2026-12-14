
import { INotification } from "../app/modules/notification/notification.interface";
import { Notification } from "../app/modules/notification/notification.model";
import { User } from "../app/modules/user/user.model";
import { USER_ROLES } from "../enums/user";

export const sendNotifications = async (
  data: INotification,
  session?: any
): Promise<INotification> => {
  if(!data?.receiver) {
    return await sendNotificationsAdmin(data);
  }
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




