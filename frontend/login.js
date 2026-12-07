(() => {
  "use strict";
  const form = document.getElementById("loginForm");
  const input = document.getElementById("password");
  const error = document.getElementById("error");
  const submit = document.getElementById("submit");
  const label = document.getElementById("submitLabel");

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    error.textContent = "";
    if (!input.value) {
      error.textContent = "Type the password first.";
      input.focus();
      return;
    }
    submit.disabled = true;
    label.textContent = "Checking…";
    try {
      const res = await fetch("/api/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password: input.value }),
      });
      if (res.ok) {
        // back to the page that sent us here; only paths on this site
        const next = new URLSearchParams(location.search).get("next") || "/";
        location.replace(next.startsWith("/") && !next.startsWith("//") && !next.startsWith("/\\") ? next : "/");
        return;
      }
      const data = await res.json().catch(() => ({}));
      error.textContent = typeof data.detail === "string" ? data.detail : `Could not log in (error ${res.status}).`;
      input.select();
    } catch {
      error.textContent = "Can't reach the server. Check your connection and try again.";
    } finally {
      submit.disabled = false;
      label.textContent = "Come in";
    }
  });
})();
