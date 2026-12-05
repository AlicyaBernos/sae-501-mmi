import * as z from "zod";

const required = (text) => z.string().trim().min(1, { error: text });

const schema = z.object({
    firstname: required("Veuillez saisir un prénom"),
    lastname: required("Veuillez saisir un nom"),
    email: z.email({ error: "Veuillez saisir une adresse e-mail valide" }),
    message: required("Veuillez saisir un message"),
    identity: z.enum(["none", "student", "parent", "other"]),
});

const form = document.querySelector("#contact-form");

form?.addEventListener("submit", async (event) => {
    event.preventDefault(); // empêche le rechargement de la page

    const status = document.querySelector("#contact-status");
    const data = Object.fromEntries(new FormData(form));
    const check = schema.safeParse(data);

    if (!check.success) {
        status.textContent = check.error.issues.map((issue) => issue.message).join("\n");
        return;
    }

    try {
        const response = await fetch("/api/messages", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(check.data),
        });

        if (!response.ok) {
            const result = await response.json();
            status.textContent = result.list_errors.join("\n");
            return;
        }

        form.reset();
        status.textContent = "Merci, votre message a bien été envoyé !";
    } catch (_error) {
        status.textContent = "Impossible d'envoyer le message. Réessayez plus tard.";
    }
});
