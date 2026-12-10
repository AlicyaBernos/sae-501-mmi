import assert from "node:assert/strict";
import { once } from "node:events";
import { after, afterEach, before, mock, test } from "node:test";
import express from "express";

import Author from "../database/models/author.js";
import authorApi from "../server/api-router/author.api.js";
import authorRouter from "../server/back-end-router/author.js";

const id = "507f1f77bcf86cd799439011";
const author = {
    _id: id,
    firstname: "Camille",
    lastname: "Martin",
    email: "camille@example.com",
    image: "portrait.png",
    bio: "",
    color: "#123456",
    list_articles: [],
};
let server;
let baseUrl;

before(async () => {
    const app = express();
    app.use(express.json());
    app.use((req, res, next) => {
        res.locals.base_url = baseUrl;
        res.locals.admin_url = `${baseUrl}/admin`;
        req.flash = () => {};
        res.render = (view, locals) => res.json({ view, ...locals });
        next();
    });
    app.use("/api", authorApi);
    app.use("/admin", authorRouter);
    server = app.listen(0, "127.0.0.1");
    await once(server, "listening");
    baseUrl = `http://127.0.0.1:${server.address().port}`;
});

after(() => new Promise((resolve, reject) => {
    server.closeAllConnections();
    server.close(error => error ? reject(error) : resolve());
}));
afterEach(() => mock.restoreAll());

test("updating an author without an upload retains their image and colour", async () => {
    mock.method(Author, "findById", () => ({ lean: async () => author }));
    let updatedPayload;
    mock.method(Author, "findOneAndUpdate", async (_query, payload) => {
        updatedPayload = payload;
        return { ...author, ...payload };
    });
    const response = await fetch(`${baseUrl}/api/authors/${id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ firstname: "Alex" }),
    });
    assert.equal(response.status, 200);
    assert.equal(updatedPayload.image, author.image);
    assert.equal(updatedPayload.color, author.color);
    assert.equal(updatedPayload.firstname, "Alex");
});

test("invalid creation returns field errors and the submitted values", async () => {
    const payload = { ...author, firstname: " ", email: "invalid" };
    const response = await fetch(`${baseUrl}/api/authors`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
    });
    assert.equal(response.status, 400);
    const result = await response.json();
    assert.ok(result.error_fields.includes("firstname"));
    assert.ok(result.error_fields.includes("email"));
    assert.deepEqual(result.ressource, payload);
});

test("updating an unknown author returns 404", async () => {
    mock.method(Author, "findById", () => ({ lean: async () => null }));
    const response = await fetch(`${baseUrl}/api/authors/${id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(author),
    });
    assert.equal(response.status, 404);
    assert.ok((await response.json()).list_errors.length > 0);
});

test("admin re-renders invalid submissions with their values and correct template", async () => {
    const payload = { ...author, lastname: "" };
    const response = await fetch(`${baseUrl}/admin/auteurs/add`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
    });
    assert.equal(response.status, 400);
    const result = await response.json();
    assert.equal(result.view, "pages/back-end/authors/add-edit.njk");
    assert.equal(result.author.firstname, author.firstname);
    assert.equal(result.author.lastname, "");
    assert.ok(result.error_fields.includes("lastname"));
});
