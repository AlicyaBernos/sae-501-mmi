import express from "express";
import fs from "node:fs/promises";
import mongoose from "mongoose";
import { ZodError } from "zod";

import Author, { AuthorZodSchema } from "#models/author.js";
import upload, { uploadImage } from "#server/utils/uploader.js";
import { mapZodErrors } from "#database/error-messages.js";

const router = express.Router();

const base = "authors";

const removeImage = async (targetPath) => {
    if (!targetPath) return [];
    try {
        await fs.unlink(targetPath);
        return [];
    } catch (error) {
        if (error.code === "ENOENT") return [];
        console.error("Impossible de supprimer une image d’auteur", error);
        return ["Impossible de supprimer le fichier image"];
    }
};

/**
 * @openapi
 * /authors:
 *   get:
 *     tags:
 *      - Authors
 *     summary: Get all authors
 *     parameters:
 *      - in: query
 *        name: page
 *        schema:
 *          type: integer
 *          example: 1
 *        description: Page's number
 *      - in: query
 *        name: per_page
 *        required: false
 *        schema:
 *          type: integer
 *          example: 7
 *        description: Number of items per page.
 *      - in: query
 *        name: id
 *        required: false
 *        schema:
 *          type: array
 *          items:
 *            type: string
 *            pattern: '([0-9a-f]{24})'
 *        description: List of authors' _id. **Invalid ids will be skipped.**
 *     responses:
 *      200:
 *         description: Get all authors
 *         content:
 *          application/json:
 *            schema:
 *              $ref: '#/components/schemas/ListAuthors'
 *      400:
 *         description: Something went wrong
 *         content:
 *          application/json:
 *            schema:
 *              $ref: '#/components/schemas/Error'
 */
router.get(`/${base}`, async (req, res) => {
    const page = Math.max(1, Number(req.query.page) || 1);
    const perPage = Number(req.query.per_page);

    let listIds = req.query?.id;
    if (req.query.id && !Array.isArray(req.query.id)) {
        listIds = [listIds];
    }

    listIds = (listIds || [])
        .filter(mongoose.Types.ObjectId.isValid)
        .map((item) => mongoose.Types.ObjectId.createFromHexString(item));

    try {
        const listRessources = await Author.aggregate([
            ...(listIds.length ? [{ $match: { _id: { $in: listIds } } }] : []),
            { $sort: { lastname: 1 } },
            ...(perPage
                ? [{ $skip: Math.max(page - 1, 0) * Number(perPage) }]
                : []),
            ...(perPage ? [{ $limit: Number(perPage) }] : []),
            {
                $project: {
                    _id: 1,
                    lastname: 1,
                    firstname: 1,
                    image: 1,
                    bio: 1,
                    email: 1,
                    nb_articles: { $size: "$list_articles" },
                },
            },
        ]);

        const count = await Author.countDocuments(
            listIds.length ? { _id: { $in: listIds } } : null
        );
        const total_pages = Math.ceil(count / perPage);

        const queryParam = { ...req.query };
        delete queryParam.page;

        res.status(200).json({
            data: listRessources,
            total_pages: isFinite(total_pages) ? total_pages : 1,
            count,
            page,
            query_params: new URLSearchParams(queryParam).toString(),
        });
    } catch (e) {
        res.status(400).json({
            list_errors: [
                ...Object.values(
                    e?.errors || [
                        { message: e?.message || "Il y a eu un problème" },
                    ]
                ).map((val) => val.message),
            ],
        });
    }
});

/**
 * @openapi
 * /authors/{id}:
 *   get:
 *     tags:
 *      - Authors
 *     summary: Get an author
 *     parameters:
 *      - name: id
 *        in: path
 *        description: author's _id
 *        required: true
 *        schema:
 *          type: string
 *          pattern: '([0-9a-f]{24})'
 *      - in: query
 *        name: page
 *        schema:
 *          type: integer
 *          example: 1
 *        description: Page's number for author's articles
 *      - in: query
 *        name: per_page
 *        required: false
 *        schema:
 *          type: integer
 *          example: 7
 *        description: Number of items per page for author's articles. Max 20
 *     responses:
 *       200:
 *         description: Returns a specific author
 *         content:
 *          application/json:
 *            schema:
 *              $ref: '#/components/schemas/Author'
 *       400:
 *         description: Something went wrong
 *         content:
 *          application/json:
 *            schema:
 *              $ref: '#/components/schemas/Error'
 *       404:
 *         description: Ressource not found
 *         content:
 *          application/json:
 *            schema:
 *              $ref: '#/components/schemas/Error'
 */
router.get(`/${base}/:id([a-f0-9]{24})`, async (req, res) => {
    const page = Math.max(1, Number(req.query.page) || 1);
    let perPage = Number(req.query.per_page) || 7;
    perPage = Math.min(Math.max(perPage, 1), 20);

    try {
        const ressource = await Author.aggregate([
            {
                $match: {
                    _id: mongoose.Types.ObjectId.createFromHexString(
                        req.params.id
                    ),
                },
            },
            {
                $addFields: {
                    nb_articles: { $size: "$list_articles" },
                    page: Number(page),
                    total_pages: {
                        $ceil: {
                            $divide: [{ $size: "$list_articles" }, perPage],
                        },
                    },
                },
            },
            {
                $lookup: {
                    from: "articles",
                    localField: "list_articles",
                    foreignField: "_id",
                    as: "list_articles",
                    pipeline: [
                        { $sort: { created_at: -1 } },
                        { $skip: Math.max(page - 1, 0) * perPage },
                        { $limit: perPage },
                    ],
                },
            },
            {
                $addFields: {
                    list_articles: {
                        $map: {
                            input: "$list_articles",
                            as: "article",
                            in: {
                                $mergeObjects: [
                                    "$$article",
                                    {
                                        nb_comments: {
                                            $size: "$$article.list_comments",
                                        },
                                    },
                                ],
                            },
                        },
                    },
                },
            },
            { $unset: ["list_articles.list_comments"] },
        ]);

        if (!ressource.length) {
            return res.status(404).json({
                list_errors: [`L'auteur "${req.params.id}" n'existe pas`],
            });
        }

        return res.status(200).json(ressource[0]);
    } catch (err) {
        if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
            return res.status(400).json({
                list_errors: [`"${req.params.id}" n'est pas un id valide`],
            });
        }

        return res.status(400).json({
            list_errors: [
                ...Object.values(
                    err?.errors || [
                        { message: "Quelque chose s'est mal passé" },
                    ]
                ).map((val) => val.message),
            ],
        });
    }
});

/**
 * @openapi
 * /authors:
 *   post:
 *     tags:
 *      - Authors
 *     summary: Create an author
 *     requestBody:
 *      content:
 *        multipart/form-data:
 *          schema:
 *            type: object
 *            required: ["lastname", "firstname", "email", "image"]
 *            properties:
 *              lastname:
 *                type: string
 *                required: true
 *              firstname:
 *                type: string
 *              email:
 *                type: string
 *                format: email
 *              image:
 *                type: file
 *              bio:
 *                type: string
 *              color:
 *                type: string
 *                description: Author's **hexadecimal** color used on his page for the bubble in the front.
 *                default: "#ff0000"
 *     responses:
 *       201:
 *         description: Creates an author
 *         content:
 *          application/json:
 *            schema:
 *              $ref: '#/components/schemas/Author'
 *       400:
 *         description: Something went wrong
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 */
router.post(`/${base}`, upload.single("image"), async (req, res) => {
    let imagePayload = {};
    let listErrors = [];
    let targetPath = undefined;

    const uploadedImage = req.body.file || req.file;

    if (uploadedImage) {
        let imageName;
        ({
            image_path: targetPath,
            list_errors: listErrors,
            image_name: imageName,
        } = await uploadImage(uploadedImage, res.locals.upload_path));
        imagePayload = { image: imageName };
    }

    if (listErrors.length) {
        return res.status(400).json({
            list_errors: listErrors,
            ressource: req.body,
        });
    }

    try {
        const payloadValidated = AuthorZodSchema.parse({
            ...req.body,
            ...imagePayload,
        });

        const ressource = new Author(payloadValidated);
        await ressource.save();

        return res.status(201).json(ressource);
    } catch (error) {
        const isValidationError = error instanceof ZodError;
        listErrors = isValidationError
            ? mapZodErrors(error.issues)
            : [{ message: "Impossible de créer l’auteur" }];
        if (!isValidationError) console.error("Création d’auteur impossible", error);

        return res.status(isValidationError ? 400 : 500).json({
            list_errors: [
                ...listErrors.map((val) => val.message),
                ...await removeImage(targetPath),
            ],
            error_fields: listErrors.map((val) => val.field),
            ressource: req.body,
        });
    }
});

/**
 * @openapi
 * /authors/{id}:
 *   put:
 *     tags:
 *      - Authors
 *     summary: Update an author
 *     parameters:
 *      - name: id
 *        in: path
 *        description: author's _id
 *        required: true
 *        schema:
 *          type: string
 *          pattern: '([0-9a-f]{24})'
 *     requestBody:
 *      content:
 *        multipart/form-data:
 *          schema:
 *            type: object
 *            required: ["lastname", "firstname", "email", "image"]
 *            properties:
 *              lastname:
 *                type: string
 *                required: true
 *              firstname:
 *                type: string
 *              email:
 *                type: string
 *              image:
 *                type: file
 *              bio:
 *                type: string
 *              color:
 *                type: string
 *                description: Author's **hexadecimal** color used on his page for the bubble in the front.
 *                default: "#ff0000"
 *     responses:
 *       200:
 *         description: Updates a specific author
 *         content:
 *          application/json:
 *            schema:
 *              $ref: '#/components/schemas/Author'
 *       400:
 *         description: Something went wrong
 *         content:
 *          application/json:
 *            schema:
 *              $ref: '#/components/schemas/Error'
 */
router.put(
    `/${base}/:id([a-f0-9]{24})`,
    upload.single("image"),
    async (req, res) => {
        let imagePayload = {};
        let listErrors = [];
        let targetPath = undefined;

        const uploadedImage = req.body.file || req.file;

        if (uploadedImage) {
            let imageName;
            ({
                image_path: targetPath,
                list_errors: listErrors,
                image_name: imageName,
            } = await uploadImage(uploadedImage, res.locals.upload_path));
            imagePayload = { image: imageName };
        }

        let oldRessource;
        try {
            oldRessource = await Author.findById(req.params.id).lean();
        } catch (error) {
            console.error("Lecture d’auteur impossible avant modification", error);
            return res.status(500).json({
                list_errors: ["Impossible de lire l’auteur", ...await removeImage(targetPath)],
                ressource: req.body,
            });
        }

        if (!oldRessource) {
            return res.status(404).json({
                list_errors: [`L'auteur "${req.params.id}" n'existe pas`, ...await removeImage(targetPath)],
                ressource: req.body,
            });
        }

        if (listErrors.length) {
            return res.status(400).json({
                list_errors: listErrors,
                ressource: { ...oldRessource, ...req.body },
            });
        }

        try {
            const payloadValidated = AuthorZodSchema.parse({
                ...oldRessource,
                ...req.body,
                ...(req.body.delete_file_image ? { image: "" } : {}),
                ...imagePayload,
            });
            const ressource = await Author.findOneAndUpdate(
                { _id: req.params.id },
                payloadValidated,
                { new: true }
            );

            if (!ressource) {
                throw new mongoose.Error.DocumentNotFoundError();
            }

            const cleanupErrors = targetPath && oldRessource.image !== ressource.image
                ? await removeImage(`${res.locals.upload_path}${oldRessource.image}`)
                : [];
            if (cleanupErrors.length) {
                return res.status(500).json({
                    list_errors: ["L’auteur a été mis à jour, mais son ancienne image n’a pas pu être supprimée"],
                    ressource,
                });
            }
            return res.status(200).json(ressource);
        } catch (error) {
            if (error instanceof mongoose.Error.DocumentNotFoundError) {
                return res.status(404).json({
                    list_errors: [`L'auteur "${req.params.id}" n'existe pas`, ...await removeImage(targetPath)],
                    ressource: { ...oldRessource, ...req.body },
                });
            } else {
                listErrors.push(...(await removeImage(targetPath)).map(message => ({ message })));
                if (error instanceof ZodError) {
                    listErrors.push(...mapZodErrors(error.issues));
                } else if (error instanceof mongoose.Error.CastError) {
                    listErrors.push({ message: "Élément non trouvé" });
                } else {
                    console.error("Modification d’auteur impossible", error);
                    listErrors.push({ message: "Il y a eu un problème" });
                }
            }
            
            return res.status(error instanceof ZodError || error instanceof mongoose.Error.CastError ? 400 : 500).json({
                list_errors: listErrors.map((val) => val.message),
                error_fields: listErrors.map((val) => val.field),
                ressource: { ...oldRessource, ...req.body },
            });
        }
    }
);

/**
 * @openapi
 * /authors/{id}:
 *   delete:
 *     summary: Delete an author
 *     description: |
 *      On deletion all articles related to the author deleted lose their author, **they are not deleted**
 *     tags:
 *      - Authors
 *     parameters:
 *      - name: id
 *        in: path
 *        description: author's _id
 *        required: true
 *        schema:
 *          type: string
 *          pattern: '([0-9a-f]{24})'
 *     responses:
 *       200:
 *         description: Deletes a specific author
 *         content:
 *          application/json:
 *            schema:
 *              $ref: '#/components/schemas/Author'
 *       400:
 *         description: Something went wrong
 *         content:
 *          application/json:
 *            schema:
 *              $ref: '#/components/schemas/Error'
 *       404:
 *         description: Ressource not found
 *         content:
 *          application/json:
 *            schema:
 *              $ref: '#/components/schemas/Error'
 */
router.delete(`/${base}/:id([a-f0-9]{24})`, async (req, res) => {
    try {
        const ressource = await Author.findByIdAndDelete(req.params.id);

        if (ressource?.image) {
            const targetPath = `${res.locals.upload_path}${ressource.image}`;
            const cleanupErrors = await removeImage(targetPath);
            if (cleanupErrors.length) {
                return res.status(500).json({
                    list_errors: ["L’auteur a été supprimé, mais son image n’a pas pu être supprimée"],
                });
            }
        }

        if (ressource) {
            req.flash("success", "Element supprimé");
            return res.status(200).json(ressource);
        }
        return res.status(404).json({
            list_errors: [`L'auteur "${req.params.id}" n'existe pas`],
        });
    } catch (error) {
        console.error("Suppression d’auteur impossible", error);
        return res.status(500).json({
            list_errors: ["Impossible de supprimer l’auteur, veuillez recommencer"],
        });
    }
});

export default router;
