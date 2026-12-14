import { Model } from "mongoose";

export const DISCLAIMER_TYPES = ["disclaimer", "terms", "privacy", "community-guideline", "help"] as const;
export type DisclaimerType = (typeof DISCLAIMER_TYPES)[number];

export type IDisclaimer = {
    content: string;
    type: DisclaimerType;
    isSeed?: boolean;
}

export type DisclaimerModel = Model<IDisclaimer>
