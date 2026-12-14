import { Jwt, JwtPayload } from 'jsonwebtoken';
import { IMessage } from '../message/message.interface';
import { Message } from '../message/message.model';
import { IChat } from './chat.interface';
import { Block, Chat } from './chat.model';
import { USER_ROLES } from '../../../enums/user';
import QueryBuilder from '../../builder/QueryBuilder';
import { StatusCodes } from 'http-status-codes';
import { Types } from 'mongoose';
import ApiError from '../../../errors/ApiError';
import { User } from '../user/user.model';

const chatNotFound = () => new ApiError(StatusCodes.NOT_FOUND, 'Chat not found', 'NOT_FOUND');

/** Loads a chat and ensures the user is one of its participants. */
const getParticipantChatOrThrow = async (chatId: string, user: JwtPayload) => {
    const chat = await Chat.findById(chatId);
    if (!chat) throw chatNotFound();
    const isParticipant = chat.participants.some(p => p?.toString() === String(user.id));
    const isAdmin = [USER_ROLES.ADMIN, USER_ROLES.SUPER_ADMIN].includes(user.role);
    if (!isParticipant && !(isAdmin && chat.isAdminChat)) throw chatNotFound();
    return chat;
};


const createChatToDB = async (payload: any): Promise<IChat> => {
    if (payload.length === 2) {
        if (String(payload[0]) === String(payload[1])) {
            throw new ApiError(StatusCodes.BAD_REQUEST, "You can't start a chat with yourself", 'VALIDATION_ERROR');
        }
        const other = await User.findById(payload[1], { status: 1 }).lean();
        if (!other || other.status === 'delete') {
            throw new ApiError(StatusCodes.NOT_FOUND, "User doesn't exist!", 'USER_NOT_FOUND');
        }
    }
    if (payload.length === 1) {
        const isAdminChat: IChat | null = await Chat.findOne({
            participants: { $all: payload },
            isAdminChat: true
        });
        if (isAdminChat) {
            return isAdminChat;
        }
        const adminChat: IChat = await Chat.create({ participants: payload, isAdminChat: true });
        return adminChat;
    }
    const isExistChat: IChat | null = await Chat.findOne({
        participants: { $all: payload, $size: payload.length },
        isAdminChat: { $ne: true },
    });

    if (isExistChat) {
        // a chat hidden with DELETE /chat/:id becomes visible again when a new message is sent
        return isExistChat;
    }
    const chat: IChat = await Chat.create({ participants: payload });
    return chat;
}

const getChatFromDB = async (user: any, query: Record<string, unknown>) => {
    const chatQuery = new QueryBuilder(Chat.find({ participants: { $in: [user.id] },delete_form: { $nin: [user.id] } }), query)
        .search(['name'])
        .filter()
        .sort()
        .paginate()

    const [chats, pagination] = await Promise.all([
        chatQuery.modelQuery.populate({
            path: 'participants',
            select: '_id name image contact is_online last_seen',
            match: {
                _id: { $ne: user.id }, // Exclude user.id in the populated participants
                // ...(search && { name: { $regex: search, $options: 'i' } }), // Apply $regex only if search is valid
            }
        })
            .select('participants status').sort({ updatedAt: -1 }).lean(),
        chatQuery.getPaginationInfo()
    ])

    // Filter out chats where no participants match the search (empty participants)
    const filteredChats = chats?.filter(
        (chat: any) => chat?.participants?.length > 0 && (!query?.searchTerm || chat?.participants[0]?.name?.toLowerCase().includes((query as any)?.searchTerm?.toLowerCase()))
    );

    //Use Promise.all to handle the asynchronous operations inside the map
    const chatList: IChat[] = await Promise.all(
        filteredChats?.map(async (chat: any) => {
            const data = chat
            const lastMessage: IMessage | null = await Message.findOne({ chatId: chat?._id })
                .sort({ createdAt: -1 })
                .select('text offer createdAt sender');
            const unreadMessageCount = await Message.countDocuments({
                chatId: chat?._id,
                seenBy: { $nin: [user.id] },
                sender: { $ne: user.id },
            });

            const isBlocked = await Block.findOne({ chatId: chat?._id });
            const is_blocked_by_you = isBlocked?.blockedBy?.toString() === user.id;
            return {
                ...data,
                participants: data.participants[0],
                lastMessage: lastMessage || null,
                unreadMessageCount,
                is_blocked:!!isBlocked,
                is_blocked_by_you
            };
        })
    );

    return {
        chatList,
        pagination,
    };
};


const singleChatDetails = async (chatId: string, user: JwtPayload) => {
    await getParticipantChatOrThrow(chatId, user);
    const chat = await Chat.findById(chatId).populate([{
        path: 'participants',
        select: '_id name image contact is_online last_seen',
        match: {
            _id: { $ne: user.id }, // Exclude user.id in the populated participants
            // ...(search && { name: { $regex: search, $options: 'i' } }), // Apply $regex only if search is valid
        }
    }]).select('participants status');
    if (!chat) {
        throw chatNotFound();
    }
    const lastMessage: IMessage | null = await Message.findOne({ chatId: chat?._id })
        .sort({ createdAt: -1 })
        .select('text offer createdAt sender');
    
    const isBlocked = await Block.findOne({ chatId: chat?._id });
    const is_blocked_by_you = isBlocked?.blockedBy?.toString() === user.id;
    const unreadMessageCount = await Message.countDocuments({
        chatId: chat?._id,
        seenBy: { $nin: [user.id] },
        sender: { $ne: user.id },
    });


    return {
        ...chat.toObject(),
        participants: chat?.participants[0],
        lastMessage: lastMessage || null,
        unreadMessageCount,
        is_blocked:!!isBlocked,
        is_blocked_by_you
    };
}

const unreadCountsOfUsers = async (user: JwtPayload) => {
    const chatList = await Chat.find({ participants: { $in: [user.id] }, delete_form: { $nin: [user.id] } }).distinct('_id')

    const perChat = await Message.aggregate([
        {
            $match: {
                chatId: { $in: chatList },
                seenBy: { $nin: [new Types.ObjectId(user.id)] },
                sender: { $ne: new Types.ObjectId(user.id) },
            },
        },
        { $group: { _id: '$chatId', count: { $sum: 1 } } },
    ]);
    const total = perChat.reduce((sum, c) => sum + c.count, 0);
    return {
        total,
        chats: perChat.filter(c => c.count > 0).length,
        perChat: perChat.map(c => ({ chatId: c._id, count: c.count })),
    };
}


const deleteChat = async (chatId: string, user: JwtPayload) => {
    await getParticipantChatOrThrow(chatId, user);
    await Chat.updateOne({ _id: chatId }, { $addToSet: { delete_form: user.id } });
    return { message: 'Chat deleted successfully' };
}


const blockAndUnblockUser = async (chatId: string, user: JwtPayload, userId: string) => {
    const existBlock = await Block.findOne({ chatId, blockedBy: user.id, blocked: userId });
    if (existBlock) {
        await Block.deleteOne({ _id: existBlock._id });
        return { message: 'User unblocked successfully' };
    }

    const block = await Block.create({ chatId, blockedBy: user.id, blocked: userId });
    return { message: 'User blocked successfully', block };
}

export const ChatService = { getParticipantChatOrThrow, createChatToDB, getChatFromDB, singleChatDetails, unreadCountsOfUsers, deleteChat, blockAndUnblockUser };