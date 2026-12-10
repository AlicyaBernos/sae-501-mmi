document.querySelectorAll("select[data-paginator]").forEach(select => {
    select.addEventListener("change", () => {
        const url = new URL(window.location.href);
        url.searchParams.set("page", select.value);
        window.location.assign(url.href);
    });
});
