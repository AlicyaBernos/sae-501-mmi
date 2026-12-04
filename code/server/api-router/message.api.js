import express from "express";
import mongoose from "mongoose";
import { ZodError } from "zod";

import Message, { MessageZodSchema } from "#models/message.js";
import routeName from "#server/utils/name-route.middleware.js";
import { mapZodErrors } from "#database/error-messages.js";

const router = express.Router();
const base = "messages";

// Envoyer un message (formulaire de contact)
router.post(`/${base}`, routeName("message_api"), async (req, res) => {
    try {
        const payload = MessageZodSchema.parse(req.body);
        const ressource = await Message.create(payload);

        return res.status(201).json(ressource);
    } catch (error) {
        const isZod = error instanceof ZodError;
        const errors = isZod ? mapZodErrors(error.issues) : [];

        return res.status(isZod ? 400 : 500).json({
            list_errors: isZod
                ? errors.map((e) => e.message)
                : ["Quelque chose s'est mal passé"],
            error_fields: errors.map((e) => e.field),
            ressource: req.body,
        });
    }
});

// Lister les messages, du plus récent au plus ancien (admin)
router.get(`/${base}`, async (req, res) => {
    try {
        const limit = Number(req.query.per_page) || 0; // 0 = tous
        const messages = await Message.find()
            .sort({ createdAt: -1 })
            .limit(limit);

        return res.json(messages);
    } catch (_error) {
        return res.status(500).json({ list_errors: ["Impossible de lire les messages"] });
    }
});

// Lire un seul message (page de détail)
router.get(`/${base}/:id`, async (req, res) => {
    if (!mongoose.isValidObjectId(req.params.id)) {
        return res.status(404).json({ list_errors: ["Message introuvable"] });
    }

    try {
        const message = await Message.findById(req.params.id);

        if (!message) {
            return res.status(404).json({ list_errors: ["Message introuvable"] });
        }

        return res.json(message);
    } catch (_error) {
        return res.status(500).json({ list_errors: ["Impossible de lire le message"] });
    }
});

export default router;


 