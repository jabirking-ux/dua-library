(() => {
  const root = document.documentElement;
  const themeToggle = document.getElementById("theme-toggle");
  const savedTheme = localStorage.getItem("dua-library-theme");
  const prefersDark =
    window.matchMedia &&
    window.matchMedia("(prefers-color-scheme: dark)").matches;

  const applyTheme = (theme) => {
    root.setAttribute("data-theme", theme);
    localStorage.setItem("dua-library-theme", theme);
  };

  applyTheme(savedTheme || (prefersDark ? "dark" : "light"));

  if (themeToggle) {
    themeToggle.addEventListener("click", () => {
      const next =
        root.getAttribute("data-theme") === "dark" ? "light" : "dark";
      applyTheme(next);
    });
  }

  const sectionData = {
    dua: {
      badge: "1. The Dua — Images Only",
      html: `
        <div class="preview-image-box">
          <span class="preview-arabic">رَبَّنَا آتِنَا فِي الدُّنْيَا حَسَنَةً</span>
          <span class="preview-caption">Calligraphy &amp; Script Image Canvas</span>
        </div>
      `,
    },
    meaning: {
      badge: "2. The Meaning — Images + Text",
      html: `
        <div class="preview-split">
          <div class="preview-image-box">
            <span class="preview-caption">Reference &amp; Context Image</span>
          </div>
          <div class="preview-text-box">
            <h4>Translation &amp; Notes</h4>
            <p>"Our Lord, grant us good in this world and good in the Hereafter, and protect us from the torment of the Fire."</p>
          </div>
        </div>
      `,
    },
    benefits: {
      badge: "3. The Benefits — Images + Text",
      html: `
        <div class="preview-split">
          <div class="preview-image-box">
            <span class="preview-caption">Virtue &amp; Narration Card</span>
          </div>
          <div class="preview-text-box">
            <h4>Virtues &amp; Reflections</h4>
            <p>A comprehensive supplication encompassing well-being in both worlds, frequently recited for balance and protection.</p>
          </div>
        </div>
      `,
    },
  };

  const cards = document.querySelectorAll(".model-card");
  const previewBadge = document.getElementById("preview-badge");
  const previewBody = document.getElementById("preview-body");

  cards.forEach((card) => {
    card.addEventListener("click", () => {
      const key = card.getAttribute("data-section");
      const data = sectionData[key];
      if (!data) return;

      cards.forEach((c) => {
        c.classList.remove("is-active");
        c.setAttribute("aria-selected", "false");
      });
      card.classList.add("is-active");
      card.setAttribute("aria-selected", "true");

      if (previewBadge) previewBadge.textContent = data.badge;
      if (previewBody) previewBody.innerHTML = data.html;
    });
  });
})();
