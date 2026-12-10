import * as z from "zod";

import { errorRequiredMessage } from "../database/error-messages.js";

export const defaultAuthorColor = "#ff0000";
export const authorColorPattern = /^#([0-9]{6}|[0-9]{3}|[0-9]{8}|[0-9]{4})$/i;

export const AuthorZodSchema = z.object({
    lastname: z.string({ error: errorRequiredMessage("un nom de famille") })
        .trim()
        .min(1, { error: errorRequiredMessage("un nom de famille") }),
    firstname: z.string({ error: errorRequiredMessage("un prénom") })
        .trim()
        .min(1, { error: errorRequiredMessage("un prénom") }),
    email: z.string({ error: "Veuillez mettre un email valide" })
        .trim()
        .pipe(z.email({ error: "Veuillez mettre un email valide" })),
    image: z.string({ error: "Image obligatoire" })
        .trim()
        .min(1, { error: "Image obligatoire" }),
    bio: z.string()
        .trim()
        .max(300, 'Le champ "bio" ne peut pas dépasser 300 caractères')
        .default(""),
    color: z.string()
        .trim()
        .regex(authorColorPattern, { error: "Veuillez saisir une couleur hexadécimale valide" })
        .default(defaultAuthorColor),
});
