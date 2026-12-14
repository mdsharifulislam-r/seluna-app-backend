import { Model, Types } from 'mongoose';

export type IChat = {
    participants: [Types.ObjectId];
    status: "active" | "block";
    isAdminChat?: Boolean;
    delete_form?: [Types.ObjectId];
    blockedBy?: [Types.ObjectId];
}

export type ChatModel = Model<IChat, Record<string, unknown>>;


export type IBlock ={
    chatId: Types.ObjectId;
    blockedBy: Types.ObjectId;
    blocked: Types.ObjectId;
}

export type BlockModel = Model<IBlock, Record<string, unknown>>;