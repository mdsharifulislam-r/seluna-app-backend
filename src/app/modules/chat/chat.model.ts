import { model, Schema } from 'mongoose';
import { BlockModel, ChatModel, IBlock, IChat } from './chat.interface';

const chatSchema = new Schema<IChat, ChatModel>(
    {
        participants: [
            {
                type: Schema.Types.ObjectId,
                ref: 'User'
            }
        ],
        status: {
            type: String,
            enum: ['active', 'block'],
            default: 'active'
        },
        isAdminChat: {
            type: Boolean,
            default: false
        },
        delete_form: [
            {
                type: Schema.Types.ObjectId,
                ref: 'User'
            }
        ],
        blockedBy: [
            {
                type: Schema.Types.ObjectId,
                ref: 'User'
            }
        ]
    },{
        timestamps: true
    }
)

// marks demo data created by `npm run seed` (removed by `npm run seed -- --reset`)
chatSchema.add({ isSeed: { type: Boolean, select: false } } as any);

export const Chat = model<IChat, ChatModel>('Chat', chatSchema);


const blockSchema = new Schema<IBlock,BlockModel>({
    chatId: {
        type: Schema.Types.ObjectId,
        required: true,
        ref: 'Chat'
    },
    blockedBy: {
        type: Schema.Types.ObjectId,
        required: true,
        ref: 'User'
    },
    blocked: {
        type: Schema.Types.ObjectId,
        required: true,
        ref: 'User'
    }
}, {
    timestamps: true
})


// marks demo data created by `npm run seed` (removed by `npm run seed -- --reset`)
blockSchema.add({ isSeed: { type: Boolean, select: false } } as any);

export const Block = model<IBlock, BlockModel>('Block', blockSchema);