const SHARED_NAV_ITEMS = [
  { id: "citizenship", href: "citizenship-interview-prep.html", label: "🇺🇸 US Citizenship Interview Prep" },
  { id: "english", href: "learning-english.html", label: "📘 Learning English" },
  { id: "time-analysis", href: "time-analysis.html", label: "⏰ Time Analysis" },
  { id: "kpi", href: "kpi-dashboard.html", label: "📊 KPI Life Tracker" },
  { id: "life", href: "life-events.html", label: "🗓️ Life Events" },
  { id: "books", href: "books.html", label: "📚 Books in Practice" },
  { id: "gardening", href: "gardening-journal.html", label: "🌱 Gardening Journal" },
  { id: "traveling", href: "traveling.html", label: "Traveling" },
  { id: "utility-bills", href: "utility-bills.html", label: "Utility Bills" },
  { id: "smart-shopping", href: "smart-shopping.html", label: "🛒 Grocery" },
  { id: "logic", href: "logic.html", label: "Logic Practice" }
];

class SiteNav extends HTMLElement {
  connectedCallback() {
    const activePage = this.getAttribute("active-page") || "home";
    const sharedLinks = SHARED_NAV_ITEMS.map((item) => {
      const isActive = item.id === activePage;
      const activeClass = isActive ? " class=\"active\"" : "";
      const currentAttr = isActive ? " aria-current=\"page\"" : "";
      return `<a${activeClass} href="${item.href}"${currentAttr}>${item.label}</a>`;
    }).join("");

    this.innerHTML = `
      <nav class="site-nav" aria-label="Site navigation">
        <div class="site-nav-inner">
          <a class="site-brand" href="index.html">Home</a>
          <div class="site-nav-menu">
            <div class="site-links site-shared-links">${sharedLinks}</div>
          </div>
        </div>
      </nav>
    `;
    this.scrollActiveLinkIntoView();
  }

  scrollActiveLinkIntoView() {
    const menu = this.querySelector(".site-nav-menu");
    const activeLink = menu?.querySelector(".site-links a.active");
    if (!menu || !activeLink || menu.scrollWidth <= menu.clientWidth) return;

    const scrollActiveLink = () => {
      const alignActiveToStart = window.matchMedia("(max-width: 640px)").matches;
      const menuRect = menu.getBoundingClientRect();
      const activeRect = activeLink.getBoundingClientRect();
      const targetLeft = alignActiveToStart
        ? menu.scrollLeft + activeRect.left - menuRect.left
        : menu.scrollLeft + activeRect.left - menuRect.left - ((menu.clientWidth - activeRect.width) / 2);
      const maxScrollLeft = Math.max(0, menu.scrollWidth - menu.clientWidth);
      menu.scrollLeft = Math.max(0, Math.min(targetLeft, maxScrollLeft));
    };

    if (typeof window.requestAnimationFrame === "function") {
      window.requestAnimationFrame(scrollActiveLink);
    } else {
      window.setTimeout(scrollActiveLink, 0);
    }
  }
}

customElements.define("site-nav", SiteNav);
