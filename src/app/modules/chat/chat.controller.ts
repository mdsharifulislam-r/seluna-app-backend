import { Request, Response } from "express";

import { StatusCodes } from "http-status-codes";
import { ChatService } from "./chat.service";
import catchAsync from "../../../shared/catchAsync";
import sendResponse from "../../../shared/sendResponse";

const createChat = catchAsync(async (req: Request, res: Response) => {
    const user = (req.user as any);
    const otherUser = req.params.id;



    let participants = [user?.id, otherUser];
    if (otherUser === 'admin-chat') {
        participants = [user?.id];
    }
    const chat = await ChatService.createChatToDB(participants);

    sendResponse(res, {
        statusCode: StatusCodes.OK,
        success: true,
        message: 'Create Chat Successfully',
        data: chat,
    });
})

const getChat = catchAsync(async (req: Request, res: Response) => {
    const user = (req.user as any);

    const chatList = await ChatService.getChatFromDB(user, req.query);

    sendResponse(res, {
        statusCode: StatusCodes.OK,
        success: true,
        message: 'Chat Retrieve Successfully',
        data: chatList.chatList,
        pagination: chatList.pagination
    });
});

const singleChatDetails = catchAsync(async (req: Request, res: Response) => {
    const { id } = req.params;
    const chat = await ChatService.singleChatDetails(id, (req.user as any));
    sendResponse(res, {
        statusCode: StatusCodes.OK,
        success: true,
        message: 'Chat Retrieve Successfully',
        data: chat
    });
})

const unreadCounts = catchAsync(async (req: Request, res: Response) => {
    const user = (req.user as any);
    const unread = await ChatService.unreadCountsOfUsers(user)
    sendResponse(res, {
        statusCode: StatusCodes.OK,
        success: true,
        message: 'Unread count Retrieve Successfully',
        // `data` stays a number (total unread messages) for compatibility
        data: unread.total,
        meta: { chats: unread.chats, perChat: unread.perChat },
    });
})

const deleteChat = catchAsync(async (req: Request, res: Response) => {
    const { id } = req.params;
    const user = (req.user as any);
    await ChatService.deleteChat(id, user);
    sendResponse(res, {
        statusCode: StatusCodes.OK,
        success: true,
        message: 'Chat Deleted Successfully',
    });
})
export const ChatController = {
    createChat,
    getChat,
    singleChatDetails,
    unreadCounts,
    deleteChat
};