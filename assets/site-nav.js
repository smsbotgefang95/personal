const SHARED_NAV_ITEMS = [
  { id: "home", href: "index.html", label: "Home" },
  { id: "citizenship", href: "citizenship-interview-prep.html", label: "🇺🇸 Citizenship" },
  { id: "english", href: "learning-english.html", label: "📘 Learning English" },
  { id: "time-analysis", href: "time-analysis.html", label: "⏰ Time Analysis" },
  { id: "kpi", href: "kpi-dashboard.html", label: "📊 KPI Life Tracker" },
  { id: "life", href: "life-events.html", label: "🗓️ Life Events" },
  { id: "books", href: "books.html", label: "📚 Books in Practice" },
  { id: "gardening", href: "gardening-journal.html", label: "🌱 Gardening Journal" },
  { id: "traveling", href: "traveling.html", label: "✈️ Traveling" },
  { id: "utility-bills", href: "utility-bills.html", label: "💡 Utility Bills" },
  { id: "smart-shopping", href: "smart-shopping.html", label: "🛒 Grocery" },
  { id: "logic", href: "logic.html", label: "🧠 Logic Practice" }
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
      <div role="navigation" class="site-nav" aria-label="Site navigation">
        <div class="site-nav-inner site-links site-shared-links">${sharedLinks}</div>
      </div>
    `;
  }
}

customElements.define("site-nav", SiteNav);
