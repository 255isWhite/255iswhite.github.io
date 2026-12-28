(() => {
  const root = document.documentElement;
  try {
    if (localStorage.getItem("theme") === "dark") root.dataset.theme = "dark";
  } catch { /* The toggle also works when storage is disabled. */ }

  document.addEventListener("DOMContentLoaded", () => {
    const toggle = document.getElementById("theme-toggle");
    const sync = () => toggle.setAttribute("aria-pressed", root.dataset.theme === "dark");
    sync();
    toggle.addEventListener("click", () => {
      root.dataset.theme = root.dataset.theme === "dark" ? "light" : "dark";
      sync();
      try { localStorage.setItem("theme", root.dataset.theme); } catch {}
    });
    window.addEventListener("storage", event => {
      if (event.key !== "theme") return;
      root.dataset.theme = event.newValue === "dark" ? "dark" : "light";
      sync();
    });

    const social = document.querySelector(".social");
    if (social) {
      document.addEventListener("click", event => {
        if (!social.contains(event.target)) social.open = false;
      });
      document.addEventListener("keydown", event => {
        if (event.key !== "Escape" || !social.open) return;
        social.open = false;
        social.querySelector("summary").focus();
      });
      social.addEventListener("focusout", event => {
        if (event.relatedTarget && !social.contains(event.relatedTarget)) social.open = false;
      });
    }

    const nav = Array.from(document.querySelectorAll(".masthead nav a"));
    const sections = nav.map(link => document.querySelector(link.hash));
    const header = document.querySelector(".masthead");
    let current;
    function updateNav() {
      const edge = header.offsetHeight + 45;
      let index = -1;
      sections.forEach((section, i) => {
        if (section.getBoundingClientRect().top <= edge) index = i;
      });
      if (window.scrollY + window.innerHeight >= root.scrollHeight - 2) index = nav.length - 1;
      if (index === current) return;
      nav[current]?.removeAttribute("aria-current");
      current = index;
      nav[current]?.setAttribute("aria-current", "location");
    }
    window.addEventListener("scroll", updateNav, { passive: true });
    window.addEventListener("resize", updateNav);
    updateNav();

    const news = document.getElementById("load-more-container");
    if (news) {
      function expand(show) {
        document.querySelectorAll("#news-list li:nth-child(n+4)").forEach(item => item.hidden = !show);
        news.setAttribute("aria-expanded", show);
        news.textContent = show ? "Show less" : "View all";
      }
      news.hidden = false;
      expand(false);
      news.addEventListener("click", () => expand(news.getAttribute("aria-expanded") !== "true"));
    }

    document.querySelectorAll(".thumb video").forEach(video => {
      const thumb = video.closest(".thumb");
      thumb.addEventListener("pointerenter", () => {
        if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
        if (!video.src) video.src = video.querySelector("source").dataset.src;
        video.play().catch(() => {});
      });
      thumb.addEventListener("pointerleave", () => video.pause());
    });

    const year = document.getElementById("year");
    if (year) year.textContent = new Date().getFullYear();
    const details = document.getElementById("video-details");
    details?.addEventListener("toggle", () => {
      if (!details.open) details.querySelector("video").pause();
    });
    const copy = document.getElementById("copy");
    if (copy && navigator.clipboard) {
      copy.hidden = false;
      copy.addEventListener("click", async () => {
        const citation = document.querySelector(".bibtex");
        try {
          await navigator.clipboard.writeText(citation.textContent);
          copy.textContent = "Copied ✓";
        } catch {
          window.getSelection().selectAllChildren(citation);
          copy.textContent = "Selected for copying";
        }
        setTimeout(() => copy.textContent = "Copy BibTeX", 2000);
      });
    }

    const viewer = document.getElementById("figure-viewer");
    if (!viewer?.showModal) return;
    document.querySelectorAll(".zoom").forEach(link => {
      link.addEventListener("click", event => {
        if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
        event.preventDefault();
        const image = viewer.querySelector("img");
        image.alt = link.querySelector("img")?.alt || link.getAttribute("aria-label");
        image.src = link.href;
        viewer.showModal();
        image.parentElement.scrollLeft = 0;
      });
    });
    viewer.addEventListener("click", event => {
      if (event.target === viewer) viewer.close();
    });
  });
})();
