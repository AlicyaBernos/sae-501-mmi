import { AuthorZodSchema } from "../../../utils/author-schema.js";

const form = document.querySelector("[data-author-form]");

form?.addEventListener("reset", () => {
    const errorBox = form.querySelector("[data-author-errors]");
    errorBox.hidden = true;
    errorBox.replaceChildren();
    form.querySelectorAll("[aria-invalid]").forEach(field => {
        field.setAttribute("aria-invalid", "false");
    });
});

form?.addEventListener("submit", event => {
    const values = Object.fromEntries(new FormData(form));
    const image = values.image;
    const existingImage = form.dataset.authorImage;
    values.image = image.size > 0
        ? image.name
        : (values.delete_file_image ? "" : existingImage);
    const result = AuthorZodSchema.safeParse(values);
    const errorBox = form.querySelector("[data-author-errors]");
    errorBox.replaceChildren();
    form.querySelectorAll("[aria-invalid]").forEach(field => {
        field.setAttribute("aria-invalid", "false");
    });

    errorBox.hidden = result.success;
    if (result.success) return;

    event.preventDefault();
    result.error.issues.forEach(issue => {
        const message = document.createElement("p");
        message.textContent = issue.message;
        errorBox.append(message);
        const field = form.elements.namedItem(issue.path[0]);
        field?.setAttribute("aria-invalid", "true");
    });
    errorBox.focus();
});
