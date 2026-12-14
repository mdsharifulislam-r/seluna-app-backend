import { JwtPayload } from 'jsonwebtoken';

import { IMessage } from './message.interface';
import { Message } from './message.model';
import { Chat } from '../chat/chat.model';
import { MessageHelper } from './message.helper';
import QueryBuilder from '../../builder/QueryBuilder';
import { User } from '../user/user.model';
import { StatusCodes } from 'http-status-codes';
import ApiError from '../../../errors/ApiError';
import { Block } from '../chat/chat.model';
import { ChatService } from '../chat/chat.service';

const sendMessageToDB = async (
  payload: Partial<IMessage> & { isCustom?: boolean },
): Promise<IMessage> => {
  const chat = await ChatService.getParticipantChatOrThrow(String(payload.chatId), {
    id: String(payload.sender),
  } as JwtPayload);
  const blocked = await Block.findOne({ chatId: chat._id });
  if (blocked) {
    throw new ApiError(StatusCodes.FORBIDDEN, 'You can no longer send messages in this chat', 'FORBIDDEN');
  }
  const hasContent =
    (payload.text && String(payload.text).trim()) ||
    (payload.image && payload.image.length) ||
    (payload.docs && payload.docs.length);
  if (!hasContent) {
    throw new ApiError(StatusCodes.BAD_REQUEST, 'Message text or a file is required', 'VALIDATION_ERROR');
  }

  // save to DB (the sender has obviously seen their own message)
  let response = await Message.create({ ...payload, seenBy: [payload.sender] });
  const receiver = chat.participants.filter(
    participant => (participant?.toString() as any) != payload?.sender!,
  )[0];
  // un-hide the chat for anyone who had deleted it
  await Chat.updateOne({ _id: chat._id }, { $set: { delete_form: [] } });



  //@ts-ignore
  const io = global.socketServer;
  if (io) {
    response = await Message.findById(response._id) as any;
    io.emit(`getMessage::${payload?.chatId}`, response);
    if (!receiver) {
      io.emit(`chatList::${payload?.sender}`, response);
      MessageHelper.sendSocketMessageToAdmins(response);
    } else {
      io.emit(`chatList::${payload?.sender}`, response);
      io.emit(`chatList::${receiver}`, response);
      const unread = await Message.countDocuments({
        chatId: { $in: await Chat.find({ participants: receiver }).distinct('_id') },
        seenBy: { $nin: [receiver] },
        sender: { $ne: receiver },
      });
      io.emit(`unreadCount::${receiver}`, { total: unread });
    }
  }

  await Chat.findOneAndUpdate({ _id: payload.chatId }, {});

  return response;
};

const getMessageFromDB = async (
  id: any,
  query: Record<string, any>,
  user: JwtPayload,
) => {
  const chat = await ChatService.getParticipantChatOrThrow(String(id), user);
  const seenAllMessage = await Message.updateMany(
    { chatId: id, seenBy: { $nin: [user?.id] } },
    { $push: { seenBy: user?.id } },
  );
  const anotherParticipant = chat.participants.filter(
    participant => participant.toString() !== user?.id,
  )[0];
  //@ts-ignore
  const io = global.socketServer;
  if (io && seenAllMessage.modifiedCount > 0) {
    io.emit(`messageSeen::${id}`, { chatId: id, seenBy: user.id, at: new Date() });
  }

  const MessageQuery = new QueryBuilder(Message.find({ chatId: id }), query)
    .paginate()
    .sort();
  const [messages, pagination] = await Promise.all([
    MessageQuery.modelQuery.lean(),
    MessageQuery.getPaginationInfo(),
  ]);

  return {
    pagination,
    messages: messages.map((message: any) => {
      return {
        ...message,
        seen: message.seenBy
          .map((id: string) => id.toString())
          .includes(anotherParticipant?.toString()),
      };
    }),
  };
};

export const MessageService = { sendMessageToDB, getMessageFromDB };
