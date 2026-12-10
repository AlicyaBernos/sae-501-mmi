import express from "express";
import mongoose from "mongoose";

import { ressourceNameInApi } from "./utils.js";

import upload from "#server/utils/uploader.js";
import { buildPayload } from "#server/utils/build-payload.js";
import routeName from "#server/utils/name-route.middleware.js";

const base = "auteurs";
const router = express.Router();

router.get(`/${base}`, routeName("author_list"), async (req, res, next) => {
    try {
        const queryParams = new URLSearchParams({ per_page: 7, ...req.query });
        const response = await fetch(
            `${res.locals.base_url}/api/${ressourceNameInApi.authors}?${queryParams}`
        );
        const data = await response.json();

        res.status(response.status).render("pages/back-end/authors/list.njk", {
            list_authors: response.ok ? data : {},
            list_errors: response.ok ? [] : data.list_errors,
        });
    } catch (error) {
        next(error);
    }
});

router.route([`/${base}/:id([a-f0-9]{24})`, `/${base}/add`])
    .get(routeName("author_form"), async (req, res, next) => {
        try {
            const isEdit = mongoose.Types.ObjectId.isValid(req.params.id);
            let author = {};
            let listErrors = [];

            if (isEdit) {
                const response = await fetch(
                    `${res.locals.base_url}/api/${ressourceNameInApi.authors}/${req.params.id}`
                );
                const data = await response.json();
                res.status(response.status);
                if (response.ok) {
                    author = data;
                } else {
                    listErrors = data.list_errors;
                }
            }

            res.render("pages/back-end/authors/add-edit.njk", {
                author,
                list_errors: listErrors,
                is_edit: isEdit,
            });
        } catch (error) {
            next(error);
        }
    })
    .post(routeName("author_form"), upload.single("image"), async (req, res, next) => {
        try {
            const isEdit = mongoose.Types.ObjectId.isValid(req.params.id);
            const url = `${res.locals.base_url}/api/${ressourceNameInApi.authors}`
                + (isEdit ? `/${req.params.id}` : "");
            const response = await fetch(url, {
                method: isEdit ? "PUT" : "POST",
                body: buildPayload(req.body, req.file),
                ...(!req.file ? { headers: { "Content-Type": "application/json" } } : {}),
            });
            const data = await response.json();

            if (response.ok) {
                req.flash("success", isEdit ? "Auteur mis à jour" : "Auteur créé");
                return res.redirect(`${res.locals.admin_url}/${base}`);
            }

            return res.status(response.status).render("pages/back-end/authors/add-edit.njk", {
                author: { ...data.ressource, ...(isEdit ? { _id: req.params.id } : {}) },
                list_errors: data.list_errors,
                error_fields: data.error_fields,
                is_edit: isEdit,
            });
        } catch (error) {
            return next(error);
        }
    });

export default router;
