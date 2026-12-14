import colors from 'colors';
import { Secret } from 'jsonwebtoken';
import { Types } from 'mongoose';
import { Server, Socket } from 'socket.io';
import config from '../config';
import { Chat } from '../app/modules/chat/chat.model';
import { Message } from '../app/modules/message/message.model';
import { logger } from '../shared/logger';
import { jwtHelper } from './jwtHelper';

/**
 * Socket.IO
 *
 * Handshake (optional but required for client→server events):
 *   io(HOST, { auth: { token: '<accessToken>' } })      // or ?token=<accessToken>
 *
 * Server → client (event names embed the id the client listens for):
 *   getMessage::<chatId>        new message in a chat (full message document)
 *   chatList::<userId>          a chat of this user got a new message (message document)
 *   unreadCount::<userId>       { total }
 *   messageSeen::<chatId>       { chatId, seenBy, at }
 *   typing::<chatId>            { chatId, userId, isTyping }
 *   get-notification::<userId>  notification document (+ body, type, data)
 *
 * Client → server (authenticated sockets only):
 *   typing        { chatId, isTyping }
 *   message-seen  { chatId }
 */
const socketUserId = (socket: Socket): string | undefined => {
  const raw =
    (socket.handshake.auth as any)?.token ||
    (socket.handshake.query as any)?.token ||
    socket.handshake.headers?.authorization;
  if (!raw || typeof raw !== 'string') return undefined;
  const token = raw.replace(/^Bearer\s+/i, '').trim();
  try {
    const decoded = jwtHelper.verifyToken(token, config.jwt.jwt_secret as Secret);
    if (decoded?.type === 'refresh' || !decoded?.id) return undefined;
    return String(decoded.id);
  } catch {
    return undefined;
  }
};

const isParticipant = async (chatId: unknown, userId: string) => {
  if (typeof chatId !== 'string' || !Types.ObjectId.isValid(chatId)) return false;
  return !!(await Chat.exists({ _id: chatId, participants: userId }));
};

const socket = (io: Server) => {
  io.on('connection', socket => {
    const userId = socketUserId(socket);
    socket.data.userId = userId;
    if (userId) socket.join(`user::${userId}`);
    logger.info(colors.blue(`A user connected${userId ? ` (${userId})` : ''}`));

    socket.on('typing', async (payload: { chatId?: string; isTyping?: boolean } = {}) => {
      try {
        if (!userId || !(await isParticipant(payload?.chatId, userId))) return;
        socket.broadcast.emit(`typing::${payload.chatId}`, {
          chatId: payload.chatId,
          userId,
          isTyping: payload.isTyping !== false,
        });
      } catch {
        /* ignore */
      }
    });

    socket.on('message-seen', async (payload: { chatId?: string } = {}) => {
      try {
        if (!userId || !(await isParticipant(payload?.chatId, userId))) return;
        const result = await Message.updateMany(
          { chatId: payload.chatId, seenBy: { $nin: [userId] } },
          { $addToSet: { seenBy: userId } }
        );
        if (result.modifiedCount > 0) {
          io.emit(`messageSeen::${payload.chatId}`, {
            chatId: payload.chatId,
            seenBy: userId,
            at: new Date(),
          });
        }
      } catch {
        /* ignore */
      }
    });

    //disconnect
    socket.on('disconnect', () => {
      logger.info(colors.red('A user disconnect'));
    });
  });
};

export const socketHelper = { socket };
