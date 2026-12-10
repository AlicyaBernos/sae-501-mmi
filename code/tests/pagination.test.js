import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import vm from "node:vm";

const source = await readFile(
    new URL("../src/scripts/back-end/pagination-select.js", import.meta.url),
    "utf8"
);

test("changing page preserves filters, path and fragment", () => {
    let changeHandler;
    let destination;
    const select = {
        value: "3",
        addEventListener(event, handler) {
            assert.equal(event, "change");
            changeHandler = handler;
        },
    };
    vm.runInNewContext(source, {
        URL,
        document: { querySelectorAll: () => [select] },
        window: {
            location: {
                href: "http://localhost:3900/admin/auteurs?page=1&per_page=7&sorting=asc#list",
                assign: url => { destination = url; },
            },
        },
    });
    changeHandler();
    const url = new URL(destination);
    assert.equal(url.pathname, "/admin/auteurs");
    assert.equal(url.searchParams.get("page"), "3");
    assert.equal(url.searchParams.getAll("page").length, 1);
    assert.equal(url.searchParams.get("per_page"), "7");
    assert.equal(url.searchParams.get("sorting"), "asc");
    assert.equal(url.hash, "#list");
});

test("pages without a paginator do not throw", () => {
    assert.doesNotThrow(() => vm.runInNewContext(source, {
        document: { querySelectorAll: () => [] },
    }));
});
