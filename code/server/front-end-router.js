import express from "express";

import routeName from "#server/utils/name-route.middleware.js";
import parseManifest from "#server/utils/parse-manifest.js";

const router = express.Router();

router.use(async (req, res, next) => {
    res.locals.current_path = req.path.replace(".html", "");

    const originalRender = res.render;
    res.render = async function (view, local, callback) {
        const manifest = {
            manifest: await parseManifest("frontend.manifest.json"),
        };

        const args = [view, { ...local, ...manifest }, callback];
        originalRender.apply(this, args);
    };

    next();
});

router.get("/", routeName("homepage"), async (req, res) => {
    const queryParams = new URLSearchParams(req.query).toString();
    let result = {};
    try {
        result = await fetch(`${res.locals.base_url}/api/articles?${queryParams}&is_active=true`);
    } catch (_error) {}

    res.render("pages/front-end/index.njk", {
        list_articles: result.data,
        bubble_color: "rose",
    });
});

// "(.html)?" makes ".html" optional in the url
router.get("/a-propos(.html)?", routeName("about"), async (_req, res) => {
    let result = {};
    try {
        result = await fetch(`${res.locals.base_url}/api/saes?per_page=9`);
    } catch (_error) {}

    res.render("pages/front-end/about.njk", {
        list_saes: result.data,
        bubble_color: "bleu",
    });
});

router.get("/contact(.html)?", routeName("contact"), async (_req, res) => {
    res.render("pages/front-end/contact.njk", {
        bubble_color: "jaune",
    });
});

export default router;

