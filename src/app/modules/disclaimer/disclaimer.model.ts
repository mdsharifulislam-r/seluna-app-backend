import { model, Schema } from "mongoose";
import { DISCLAIMER_TYPES, DisclaimerModel, IDisclaimer } from "./disclaimer.interface";

const disclaimerSchema = new Schema<IDisclaimer, DisclaimerModel>({
    content: {
        type: String,
        required: true
    },
    type: {
        type: String,
        enum: DISCLAIMER_TYPES as unknown as string[],
        required: true
    }
}, {
    timestamps: true
})


// marks demo data created by `npm run seed` (removed by `npm run seed -- --reset`)
disclaimerSchema.add({ isSeed: { type: Boolean, select: false } } as any);

export const Disclaimer = model<IDisclaimer, DisclaimerModel>("Disclaimer", disclaimerSchema);