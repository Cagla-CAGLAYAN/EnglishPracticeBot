// Shows the latest Windows release from the public GitHub repo: version, size, date.
// The button already links to ".../releases/latest/download/EnglishPractice-Setup.exe",
// so it works even if this lookup fails (GitHub allows 60 lookups an hour per visitor).
(() => {
  "use strict";
  const REPO = "Cagla-CAGLAYAN/EnglishPracticeBot";
  const ASSET = "EnglishPractice-Setup.exe";
  const button = document.getElementById("dlButton");
  const meta = document.getElementById("dlMeta");

  fetch(`https://api.github.com/repos/${REPO}/releases/latest`, { headers: { Accept: "application/vnd.github+json" } })
    .then(async (res) => {
      if (res.status === 404) {
        // no release published yet
        button.classList.add("is-off");
        button.setAttribute("aria-disabled", "true");
        button.removeAttribute("href");
        meta.textContent = "The first Windows version is being prepared. Check back soon.";
        return;
      }
      if (!res.ok) return;
      const release = await res.json();
      const asset = (release.assets || []).find((a) => a.name === ASSET);
      if (!asset) return;
      button.href = asset.browser_download_url;
      const version = String(release.tag_name || "").replace(/^v/, "");
      const size = `${Math.round(asset.size / 1e6)} MB`;
      const date = new Date(release.published_at).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" });
      meta.textContent = `Version ${version} · ${size} · ${date} · Windows 10 or 11, 64-bit`;
    })
    .catch(() => { /* keep the plain link */ });
})();
