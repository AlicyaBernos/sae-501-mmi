import assert from "node:assert/strict";
import test from "node:test";

import { AuthorZodSchema } from "../utils/author-schema.js";

const validAuthor = {
    firstname: "Camille",
    lastname: "Martin",
    email: "camille@example.com",
    image: "portrait.png",
};

test("author validation trims fields and applies optional defaults", () => {
    const result = AuthorZodSchema.parse({
        ...validAuthor,
        firstname: " Camille ",
        email: " camille@example.com ",
    });
    assert.equal(result.firstname, "Camille");
    assert.equal(result.email, "camille@example.com");
    assert.equal(result.bio, "");
    assert.equal(result.color, "#ff0000");
});

test("required author fields reject invalid input", () => {
    for (const [field, value] of [
        ["firstname", " "],
        ["lastname", ""],
        ["email", "invalid"],
        ["image", ""],
        ["color", "red"],
    ]) {
        const result = AuthorZodSchema.safeParse({ ...validAuthor, [field]: value });
        assert.equal(result.success, false, field);
        assert.ok(result.error.issues.some(issue => issue.path[0] === field));
    }
});

test("biography accepts 300 characters but rejects 301", () => {
    assert.equal(AuthorZodSchema.safeParse({ ...validAuthor, bio: "a".repeat(300) }).success, true);
    assert.equal(AuthorZodSchema.safeParse({ ...validAuthor, bio: "a".repeat(301) }).success, false);
});

test("supported hexadecimal colours are retained", () => {
    for (const color of ["#abc", "#abcd", "#AABBCC", "#AABBCCDD"]) {
        assert.equal(AuthorZodSchema.parse({ ...validAuthor, color }).color, color);
    }
});
