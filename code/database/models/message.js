import mongoose, { Schema } from "mongoose";
import * as z from "zod";

import { errorRequiredMessage } from "#database/error-messages.js";

const IDENTITIES = ["none", "student", "parent", "other"];

const requiredString = (label) =>
    z
        .string({ error: errorRequiredMessage(label) })
        .trim()
        .min(1, { error: errorRequiredMessage(label) });

export const MessageZodSchema = z.object({
    firstname: requiredString("un prénom"),
    lastname: requiredString("un nom"),
    email: z.email({ error: "Veuillez saisir une adresse e-mail valide" }),
    message: requiredString("un message"),
    identity: z.enum(IDENTITIES).default("none"),
});

const messageSchema = new Schema(
    {
        firstname: { type: String, required: true, trim: true },
        lastname: { type: String, required: true, trim: true },
        email: { type: String, required: true, trim: true },
        message: { type: String, required: true, trim: true },
        identity: { type: String, enum: IDENTITIES, default: "none" },
    },
    { timestamps: true },
);

export default mongoose.model("Message", messageSchema);

