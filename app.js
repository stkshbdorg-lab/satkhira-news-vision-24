"use strict";

const $ = (id) => document.getElementById(id);
const esc = (value) => String(value).replace(/[&<>"']/g, (character) => ({
  "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
}[character]));
const bnNumber = (value) => new Intl.NumberFormat("bn-BD", { useGrouping: false }).format(value);
const baseTitle = document.title;
const themePreference = window.matchMedia("(prefers-color-scheme: dark)");
let allArticles = [];
let allCategories = [];
let activeCategory = "সব";
let currentArticle = null;
let returnFocus = null;
let previousHash = location.hash.startsWith("#") ? location.hash : "";
let loadState = "loading";
let searchTimer;
let explicitTheme = false;

function setTheme(dark) {
  document.documentElement.dataset.theme = dark ? "dark" : "light";
  $("themeToggle").setAttribute("aria-pressed", String(dark));
  $("themeToggle").textContent = "রাতের মোড";
  $("themeToggle").setAttribute("aria-label", "রাতের মোড");
}

// Storage may be unavailable in a private or restricted browser.
try {
  const saved = localStorage.getItem("snv24-theme");
  explicitTheme = saved === "dark" || saved === "light";
  setTheme(explicitTheme ? saved === "dark" : themePreference.matches);
} catch {
  setTheme(themePreference.matches);
}
themePreference.addEventListener("change", (event) => {
  if (!explicitTheme) setTheme(event.matches);
});
$("themeToggle").addEventListener("click", () => {
  const dark = document.documentElement.dataset.theme !== "dark";
  explicitTheme = true;
  setTheme(dark);
  try { localStorage.setItem("snv24-theme", dark ? "dark" : "light"); } catch { /* Keep the in-memory preference. */ }
});

const dateFormatter = new Intl.DateTimeFormat("bn-BD", {
  timeZone: "Asia/Dhaka", weekday: "long", day: "numeric", month: "long", year: "numeric"
});
const clockFormatter = new Intl.DateTimeFormat("bn-BD", {
  timeZone: "Asia/Dhaka", hour: "2-digit", minute: "2-digit", second: "2-digit", hour12: false
});
function updateDhakaTime() {
  const now = new Date();
  $("todayDate").textContent = dateFormatter.format(now);
  $("todayDate").dateTime = now.toISOString();
  $("liveClock").textContent = clockFormatter.format(now);
  $("liveClock").dateTime = now.toISOString();
  $("year").textContent = new Intl.DateTimeFormat("bn-BD", { timeZone: "Asia/Dhaka", year: "numeric" }).format(now);
}
updateDhakaTime();
setInterval(updateDhakaTime, 1000);

function dateHtml(value) {
  const ascii = value.replace(/[০-৯]/g, (digit) => String("০১২৩৪৫৬৭৮৯".indexOf(digit)));
  const hasTime = ascii.includes("T");
  const date = new Date(hasTime ? ascii : ascii + "T00:00:00+06:00");
  if (Number.isNaN(date.getTime())) return esc(value);
  const label = new Intl.DateTimeFormat("bn-BD", {
    timeZone: "Asia/Dhaka", day: "numeric", month: "long", year: "numeric",
    ...(hasTime ? { hour: "2-digit", minute: "2-digit", hour12: false } : {})
  }).format(date);
  return '<time datetime="' + esc(ascii) + '">' + esc(label) + '</time>';
}

function titleFor(article) {
  return article.sample && !article.title.includes("নমুনা সংবাদ") ? "নমুনা সংবাদ: " + article.title : article.title;
}

function storyLink(article) {
  return '<a class="story-link" href="#সংবাদ/' + esc(encodeURIComponent(article.id)) + '">' + esc(titleFor(article)) + '</a>';
}

function categoryHtml(article) {
  return '<p class="card-cat">' + esc(article.category) +
    (article.sample ? '<span class="sample-badge">নমুনা সংবাদ</span>' : "") + '</p>';
}

function validImagePath(path) {
  return typeof path === "string" && /\.(?:jpe?g|png|webp|gif|avif|svg)$/i.test(path) &&
    path.split("/").every((part) => part && part !== "." && part !== ".." && /^[\p{L}\p{M}\p{N}_.-]+$/u.test(part));
}

function mediaHtml(article) {
  if (article.image || article.kind === "photo") {
    const image = validImagePath(article.image) ? article.image : "assets/cover.jpg";
    const sample = article.sample || !article.image;
    const alt = sample ? "পোর্টালের পরিচিতিচিত্র; নমুনা ছবির স্থান, ঘটনার ছবি নয়" : article.title;
    return '<figure class="sample-photo"><img src="' + esc(image) + '" alt="' + esc(alt) + '" width="820" height="462" loading="lazy"><figcaption>' + (sample ? 'নমুনা ছবি · পোর্টালের পরিচিতিচিত্র' : 'সংবাদের ছবি') + '</figcaption></figure>';
  }
  if (article.kind === "video") return '<div class="sample-video"><svg aria-hidden="true" viewBox="0 0 48 40" width="48" height="40" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="7" width="27" height="26" rx="3"/><path d="m30 15 14-7v24l-14-7z"/></svg><strong>নমুনা ভিডিও</strong><span>কোনো ভিডিও যুক্ত হয়নি</span></div>';
  if (article.kind === "opinion") return '<div class="opinion-author"><span aria-hidden="true">ম</span><p>নমুনা মতামত<br><strong>' + esc(article.author) + '</strong></p></div>';
  return "";
}

function cardHtml(article, level = 3) {
  return '<article class="story card">' + mediaHtml(article) + '<div class="card-top">' + categoryHtml(article) + '</div>' +
    '<h' + level + '>' + storyLink(article) + '</h' + level + '><p class="excerpt">' + esc(article.excerpt) + '</p>' +
    '<p class="meta">' + esc(article.author) + ' · ' + dateHtml(article.publishedAt || article.date) + '</p></article>';
}

function renderCategories() {
  $("categorySections").innerHTML = allCategories.map((category, index) => {
    const articles = allArticles.filter((article) => article.category === category);
    if (!articles.length) return "";
    const heading = category === "ছবি" ? "ছবির খবর" : category;
    return '<section class="category-section' + (category === "ভিডিও" ? ' video-section' : '') + '" aria-labelledby="categoryHeading' + index + '"><div class="category-heading"><h3 id="categoryHeading' + index + '">' + esc(heading) + '</h3><button class="text-btn" type="button" data-category="' + esc(category) + '" aria-label="' + esc(heading) + ' বিভাগের সব সংবাদ দেখুন">সব দেখুন <span aria-hidden="true">→</span></button></div>' +
      ((category === "ছবি" || category === "ভিডিও" || category === "মতামত") ? '<p class="section-note">সব উপকরণ নমুনা · ' + (category === "ভিডিও" ? 'কোনো ভিডিও যুক্ত করা হয়নি' : category === "ছবি" ? 'পরিচিতিচিত্র ব্যবহৃত; ঘটনার সংবাদচিত্র নয়' : 'নকশা প্রদর্শনের লেখা') + '</p>' : '') +
      '<div class="category-grid">' + articles.slice(0, 3).map((article) => cardHtml(article, 4)).join("") + '</div></section>';
  }).join("");
}

function publishedValue(article) {
  return Date.parse(article.publishedAt || article.date.replace(/[০-৯]/g, (digit) => "০১২৩৪৫৬৭৮৯".indexOf(digit))) || 0;
}

function renderSidebars() {
  const latest = [...allArticles].sort((a, b) => publishedValue(b) - publishedValue(a));
  const popular = [...allArticles].sort((a, b) => (a.sampleRank || 999) - (b.sampleRank || 999));
  $("latestList").innerHTML = latest.slice(0, 5).map((article) => '<li class="story"><p class="meta">' + dateHtml(article.publishedAt || article.date) + '</p><h3>' + storyLink(article) + '</h3></li>').join("");
  $("mostReadList").innerHTML = popular.slice(0, 5).map((article, index) => '<li class="story"><span class="rank-number" aria-hidden="true">' + bnNumber(index + 1) + '</span><h3>' + storyLink(article) + '</h3></li>').join("");
  $("newsSidebar").hidden = !allArticles.length;
}

function renderHero() {
  const featured = allArticles.find((article) => article.featured) || allArticles[0];
  if (!featured) { $("heroSection").innerHTML = ""; return; }
  const side = allArticles.filter((article) => article.id !== featured.id).slice(0, 3);
  const image = validImagePath(featured.image) ? featured.image : "assets/cover.jpg";
  $("heroSection").innerHTML = '<div class="hero"><article class="story featured">' +
    '<figure class="featured-figure"><img src="' + esc(image) + '" alt="' + esc(featured.image && !featured.sample ? featured.title : "সাতক্ষীরা নিউজ ভিশন ২৪-এর পরিচিতিচিত্র") + '" width="1640" height="924" fetchpriority="high">' +
    '<figcaption>' + (featured.image && !featured.sample ? 'সংবাদের ছবি' : 'পোর্টালের পরিচিতিচিত্র') + (featured.sample ? ' · নমুনা সংবাদ' : '') + '</figcaption></figure>' +
    categoryHtml(featured) + '<h2>' + storyLink(featured) + '</h2><p class="excerpt">' + esc(featured.excerpt) + '</p>' +
    '<p class="meta">' + esc(featured.author) + ' · ' + dateHtml(featured.publishedAt || featured.date) + '</p></article>' +
    '<aside class="hero-sidebar" aria-label="আরও সংবাদ"><h2 class="sidebar-title">এক নজরে <span>বিভাগের নির্বাচিত লেখা</span></h2>' +
    side.map((article, index) => '<article class="story brief"><span class="brief-number" aria-hidden="true">' + bnNumber(index + 1).padStart(2, "০") +
      '</span><div>' + categoryHtml(article) + '<h3>' + storyLink(article) + '</h3><p class="meta">' + dateHtml(article.publishedAt || article.date) + '</p></div></article>').join("") +
    '<div class="sidebar-note"><strong>আপনার সঙ্গে, আপনার এলাকায়</strong>স্থানীয় মানুষের কথা পৌঁছে দিতে প্রস্তুত হচ্ছি। এখন প্রতিটি লেখা নমুনা সংবাদ।</div></aside></div>';
}

function closeMenu(restoreFocus = false) {
  if (restoreFocus && $("navList").contains(document.activeElement)) $("navToggle").focus();
  $("navList").classList.remove("open");
  $("navToggle").setAttribute("aria-expanded", "false");
}

function normalise(value) {
  return value.normalize("NFKC").toLocaleLowerCase("bn-BD").replace(/\s+/g, " ").trim();
}

function applyFilters() {
  if (loadState !== "ready") return;
  const query = $("searchInput").value.trim();
  const words = normalise(query).split(" ").filter(Boolean);
  const list = allArticles.filter((article) => {
    const haystack = normalise([article.title, article.excerpt, article.category, article.author, ...article.body, ...(article.tags || [])].join(" "));
    return (activeCategory === "সব" || article.category === activeCategory) && words.every((word) => haystack.includes(word));
  });
  document.querySelectorAll("#navList button[data-cat]").forEach((button) => {
    const active = button.dataset.cat === activeCategory;
    button.classList.toggle("active", active);
    button.setAttribute("aria-pressed", String(active));
  });
  const filtered = Boolean(query) || activeCategory !== "সব";
  const allSample = allArticles.length > 0 && allArticles.every((article) => article.sample);
  $("listTitle").textContent = query ? "খোঁজার ফলাফল" : activeCategory === "সব" ? (allSample ? "সকল নমুনা সংবাদ" : "সকল সংবাদ") : activeCategory + " বিভাগের সংবাদ";
  $("filterSummary").hidden = !filtered;
  $("filterDescription").textContent = (activeCategory === "সব" ? "সব বিভাগ" : "বিভাগ: " + activeCategory) + (query ? ' · খোঁজা হচ্ছে: “' + query + '”' : "");
  $("heroSection").hidden = filtered || allArticles.length === 0;
  $("newsGrid").hidden = !filtered;
  $("categorySections").hidden = filtered;
  $("newsGrid").innerHTML = filtered ? list.map((article) => cardHtml(article)).join("") : "";
  $("resultCount").textContent = bnNumber(list.length) + "টি সংবাদ";
  $("emptyMsg").hidden = list.length > 0;
  $("emptyTitle").textContent = "কোনো সংবাদ পাওয়া যায়নি";
  $("emptyDetail").textContent = allArticles.length ? "অন্য শব্দ লিখে খুঁজুন অথবা সব সংবাদ দেখুন।" : "এখনো কোনো সংবাদ যোগ করা হয়নি। পরে আবার দেখুন।";
  $("emptyAction").textContent = "সব সংবাদ দেখুন";
  $("emptyAction").hidden = allArticles.length === 0;
}

function resetFilters() {
  clearTimeout(searchTimer);
  activeCategory = "সব";
  $("searchInput").value = "";
  applyFilters();
  $("searchInput").focus({ preventScroll: true });
}

$("navToggle").addEventListener("click", () => {
  const open = $("navList").classList.toggle("open");
  $("navToggle").setAttribute("aria-expanded", String(open));
});
$("navList").addEventListener("click", (event) => {
  const button = event.target.closest("button[data-cat]");
  if (!button) return;
  activeCategory = button.dataset.cat;
  applyFilters();
  closeMenu($("navToggle").getClientRects().length > 0);
  $("newsSection").scrollIntoView({ block: "start" });
});
$("categorySections").addEventListener("click", (event) => {
  const button = event.target.closest("button[data-category]");
  if (!button) return;
  activeCategory = button.dataset.category;
  applyFilters();
  $("newsSection").scrollIntoView({ block: "start" });
  $("searchInput").focus({ preventScroll: true });
});
document.addEventListener("keydown", (event) => {
  if (event.key === "Escape" && $("navList").classList.contains("open")) closeMenu(true);
});
document.addEventListener("click", (event) => {
  if (!event.target.closest(".mainnav")) closeMenu();
});
$("searchForm").addEventListener("submit", (event) => {
  event.preventDefault();
  clearTimeout(searchTimer);
  applyFilters();
});
$("searchInput").addEventListener("input", () => {
  clearTimeout(searchTimer);
  searchTimer = setTimeout(applyFilters, 180);
});
$("resetFilters").addEventListener("click", resetFilters);
$("emptyAction").addEventListener("click", () => loadState === "error" ? loadNews() : resetFilters());

const motionPreference = window.matchMedia("(prefers-reduced-motion: reduce)");
let tickerPaused = motionPreference.matches;
function updateTicker() {
  $("tickerMove").closest(".ticker").classList.toggle("paused", tickerPaused);
  $("tickerToggle").textContent = tickerPaused ? "চালান" : "থামান";
  $("tickerToggle").setAttribute("aria-label", tickerPaused ? "শিরোনামের চলাচল চালু করুন" : "শিরোনামের চলাচল থামান");
  // Reduced-motion readers get a manually scrollable, static ticker.
  $("tickerToggle").hidden = motionPreference.matches;
}
$("tickerToggle").addEventListener("click", () => { tickerPaused = !tickerPaused; updateTicker(); });
motionPreference.addEventListener("change", () => { tickerPaused = motionPreference.matches; updateTicker(); });
updateTicker();

function openArticle(article) {
  const modal = $("articleModal");
  if (!modal.open) returnFocus = document.activeElement;
  currentArticle = article;
  $("modalCat").textContent = article.category + (article.sample ? " · নমুনা সংবাদ" : "");
  $("modalTitle").textContent = titleFor(article);
  $("modalMeta").innerHTML = esc(article.author) + ' · প্রকাশ: ' + dateHtml(article.publishedAt || article.date) + ' · বাংলাদেশ সময়';
  $("readerCategory").textContent = article.category;
  $("modalNotice").hidden = !article.sample;
  $("modalBody").innerHTML = article.body.map((paragraph) => '<p>' + esc(paragraph) + '</p>').join("");
  $("modalMedia").innerHTML = mediaHtml(article);
  $("articleTags").innerHTML = '<strong>ট্যাগ:</strong> ' + (article.tags || [article.category]).map((tag) => '<button type="button" class="tag" data-tag="' + esc(tag) + '">' + esc(tag) + '</button>').join(" ");
  const related = allArticles.filter((item) => item.id !== article.id).map((item) => ({
    item,
    score: (item.category === article.category ? 10 : 0) + (item.tags || []).filter((tag) => tag !== "নমুনা" && (article.tags || []).includes(tag)).length
  })).sort((a, b) => b.score - a.score).slice(0, 3);
  $("relatedNews").innerHTML = related.map(({ item }) => '<article class="story"><p class="card-cat">' + esc(item.category) + '</p><h4>' + storyLink(item) + '</h4></article>').join("");
  $("relatedNews").closest(".related-section").hidden = !related.length;
  $("readingTime").textContent = "পড়তে প্রায় " + bnNumber(Math.max(1, Math.ceil(article.body.join(" ").split(/\s+/).length / 160))) + " মিনিট";
  $("shareStatus").textContent = "";
  $("shareFallback").hidden = true;
  $("shareBtn").disabled = false;
  $("copyLink").disabled = false;
  $("shareUrl").value = location.href;
  $("facebookShare").href = "https://www.facebook.com/sharer/sharer.php?u=" + encodeURIComponent(location.href);
  $("whatsappShare").href = "https://wa.me/?text=" + encodeURIComponent(titleFor(article) + " " + location.href);
  document.title = titleFor(article) + " — সাতক্ষীরা নিউজ ভিশন ২৪";
  if (!modal.open) modal.showModal();
  document.body.classList.add("reader-open");
  modal.scrollTop = 0;
  $("modalTitle").focus({ preventScroll: true });
}

function closeArticle(clearHash = true) {
  if (!$("articleModal").open) return;
  $("articleModal").close();
  document.body.classList.remove("reader-open");
  currentArticle = null;
  document.title = baseTitle;
  if (clearHash) history.replaceState(null, "", location.pathname + location.search + previousHash);
  if (returnFocus && returnFocus.isConnected && returnFocus !== document.body) returnFocus.focus({ preventScroll: true });
  else $("mainContent").focus({ preventScroll: true });
}

function routeArticle() {
  let hash;
  try { hash = decodeURIComponent(location.hash); } catch { closeArticle(false); return; }
  const match = hash.match(/^#সংবাদ\/(.+)$/);
  if (!match) {
    previousHash = location.hash;
    closeArticle(false);
    return;
  }
  if (loadState !== "ready") return;
  const article = allArticles.find((item) => item.id === match[1]);
  if (article) openArticle(article);
  else {
    closeArticle(false);
    $("resultCount").textContent = "এই লিংকের সংবাদটি পাওয়া যায়নি। নিচের তালিকা থেকে পড়ুন।";
  }
}
// Native links keep opening in a new tab and browser Back/Forward working.
window.addEventListener("hashchange", routeArticle);
$("modalClose").addEventListener("click", () => closeArticle());
$("articleModal").addEventListener("cancel", (event) => { event.preventDefault(); closeArticle(); });
let backdropPointer = false;
$("articleModal").addEventListener("pointerdown", (event) => {
  const bounds = $("articleModal").getBoundingClientRect();
  backdropPointer = event.target === $("articleModal") && (event.clientX < bounds.left || event.clientX > bounds.right || event.clientY < bounds.top || event.clientY > bounds.bottom);
});
$("articleModal").addEventListener("click", (event) => {
  if (backdropPointer && event.target === $("articleModal")) closeArticle();
  backdropPointer = false;
});
let fontStep = 1;
const fontSizes = [16, 18, 20, 22, 24, 26];
function updateReaderFont() {
  $("readerContent").style.setProperty("--reader-font-size", fontSizes[fontStep] + "px");
  $("fontSizeLabel").textContent = bnNumber(fontSizes[fontStep]) + " পিক্সেল";
  $("fontDecrease").disabled = fontStep === 0;
  $("fontIncrease").disabled = fontStep === fontSizes.length - 1;
}
$("fontDecrease").addEventListener("click", () => { fontStep = Math.max(0, fontStep - 1); updateReaderFont(); });
$("fontIncrease").addEventListener("click", () => { fontStep = Math.min(fontSizes.length - 1, fontStep + 1); updateReaderFont(); });
updateReaderFont();
$("printBtn").addEventListener("click", () => { if (currentArticle) window.print(); });
$("readerHome").addEventListener("click", (event) => {
  event.preventDefault();
  closeArticle();
  resetFilters();
  $("mainContent").scrollIntoView({ block: "start" });
});
$("readerCategory").addEventListener("click", () => {
  if (!currentArticle) return;
  activeCategory = currentArticle.category;
  $("searchInput").value = "";
  closeArticle();
  applyFilters();
  $("newsSection").scrollIntoView({ block: "start" });
  $("searchInput").focus({ preventScroll: true });
});
$("articleTags").addEventListener("click", (event) => {
  const button = event.target.closest("button[data-tag]");
  if (!button) return;
  activeCategory = "সব";
  $("searchInput").value = button.dataset.tag;
  closeArticle();
  applyFilters();
  $("newsSection").scrollIntoView({ block: "start" });
  $("searchInput").focus({ preventScroll: true });
});

async function copyArticleLink(article, url) {
  try {
    await navigator.clipboard.writeText(url);
    if (currentArticle === article) $("shareStatus").textContent = (article.sample ? "নমুনা সংবাদের" : "সংবাদের") + " লিংক কপি হয়েছে।";
  } catch {
    if (currentArticle !== article) return;
    $("shareStatus").textContent = "স্বয়ংক্রিয়ভাবে কপি করা যায়নি। নিচের লিংকটি কপি করুন।";
    $("shareFallback").hidden = false;
    $("shareUrl").value = url;
    $("shareUrl").focus();
    $("shareUrl").select();
  }
}
$("copyLink").addEventListener("click", async () => {
  if (!currentArticle) return;
  const article = currentArticle;
  $("copyLink").disabled = true;
  $("shareStatus").textContent = "";
  await copyArticleLink(article, location.href);
  if (currentArticle === article) $("copyLink").disabled = false;
});
$("shareBtn").addEventListener("click", async () => {
  if (!currentArticle) return;
  const article = currentArticle;
  const payload = { title: titleFor(article), text: titleFor(article) + " — সাতক্ষীরা নিউজ ভিশন ২৪", url: location.href };
  $("shareBtn").disabled = true;
  $("shareStatus").textContent = "";
  try {
    if (navigator.share) {
      try { await navigator.share(payload); return; }
      catch (error) { if (error.name === "AbortError") return; }
    }
    await copyArticleLink(article, payload.url);
  } finally {
    if (currentArticle === article) $("shareBtn").disabled = false;
  }
});

function validateData(data) {
  if (!data || !Array.isArray(data.articles)) throw new Error("Missing article list");
  const seen = new Set();
  for (const article of data.articles) {
    if (!article || !["id", "title", "category", "excerpt", "author", "date"].every((field) => typeof article[field] === "string" && article[field].trim()) ||
        !Array.isArray(article.body) || !article.body.every((paragraph) => typeof paragraph === "string") ||
        ["sample", "featured"].some((field) => article[field] !== undefined && typeof article[field] !== "boolean") || seen.has(article.id) ||
        (article.tags !== undefined && (!Array.isArray(article.tags) || !article.tags.every((tag) => typeof tag === "string" && tag.trim()))) ||
        (article.publishedAt !== undefined && (typeof article.publishedAt !== "string" || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:Z|[+-]\d{2}:\d{2})$/.test(article.publishedAt) || !Number.isFinite(Date.parse(article.publishedAt)))) ||
        (article.kind !== undefined && !["photo", "video", "opinion"].includes(article.kind)) ||
        (article.image !== undefined && !validImagePath(article.image)) ||
        (article.sampleRank !== undefined && (!Number.isInteger(article.sampleRank) || article.sampleRank < 1))) throw new Error("Invalid article data");
    seen.add(article.id);
  }
}

async function loadNews() {
  loadState = "loading";
  $("newsSection").setAttribute("aria-busy", "true");
  $("resultCount").textContent = "সংবাদ লোড হচ্ছে…";
  $("emptyMsg").hidden = true;
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 12000);
  try {
    const response = await fetch("data/news.json", { signal: controller.signal });
    if (!response.ok) throw new Error("HTTP " + response.status);
    const data = await response.json();
    validateData(data);
    allArticles = data.articles;
    allCategories = [...new Set([
      ...(Array.isArray(data.categories) ? data.categories.filter((category) => typeof category === "string" && category.trim() && category !== "সব") : []),
      ...allArticles.map((article) => article.category)
    ])];
    const categories = ["সব", ...allCategories];
    $("navList").innerHTML = categories.map((category) => '<li><button type="button" data-cat="' + esc(category) + '" aria-pressed="false">' + (category === "সব" ? "প্রচ্ছদ" : esc(category)) + '</button></li>').join("");
    const ticker = Array.isArray(data.ticker) ? data.ticker.filter((item) => typeof item === "string" && item.trim()) : [];
    const headlines = ticker.length ? ticker : allArticles.slice(0, 4).map(titleFor);
    if (headlines.length) $("tickerMove").innerHTML = [false, true].map((duplicate) => headlines.map((headline) => '<span' + (duplicate ? ' aria-hidden="true"' : '') + '>' + esc(headline) + '</span>').join("")).join("");
    loadState = "ready";
    renderHero();
    renderCategories();
    renderSidebars();
    applyFilters();
    routeArticle();
  } catch {
    loadState = "error";
    $("heroSection").hidden = true;
    $("categorySections").innerHTML = "";
    $("newsSidebar").hidden = true;
    $("newsGrid").innerHTML = "";
    $("resultCount").textContent = "সংবাদ লোড করা যায়নি";
    $("emptyTitle").textContent = "সংবাদ লোড করা যায়নি";
    $("emptyDetail").textContent = "ইন্টারনেট সংযোগ পরীক্ষা করে আবার চেষ্টা করুন। স্থানীয়ভাবে দেখতে সার্ভার চালু রাখুন।";
    $("emptyAction").textContent = "আবার চেষ্টা করুন";
    $("emptyAction").hidden = false;
    $("emptyMsg").hidden = false;
  } finally {
    clearTimeout(timeout);
    $("newsSection").setAttribute("aria-busy", "false");
  }
}

function updateBackToTop() { $("backToTop").hidden = window.scrollY < 600; }
window.addEventListener("scroll", updateBackToTop, { passive: true });
$("backToTop").addEventListener("click", () => {
  window.scrollTo({ top: 0, behavior: motionPreference.matches ? "instant" : "smooth" });
  document.querySelector(".brand").focus({ preventScroll: true });
});
updateBackToTop();

// A direct article link has no preceding in-page destination to return to.
try { if (decodeURIComponent(previousHash).startsWith("#সংবাদ/")) previousHash = ""; } catch { previousHash = ""; }
loadNews();

// Live Satkhira weather from Open-Meteo (free, no key). Fetched on every visit
// and refreshed every 30 minutes, so it updates itself daily with no manual work.
const WEATHER_BN = {
  0: "পরিষ্কার আকাশ", 1: "প্রায় পরিষ্কার", 2: "আংশিক মেঘলা", 3: "মেঘলা",
  45: "কুয়াশা", 48: "ঘন কুয়াশা", 51: "হালকা গুঁড়ি বৃষ্টি", 53: "গুঁড়ি বৃষ্টি", 55: "ঘন গুঁড়ি বৃষ্টি",
  61: "হালকা বৃষ্টি", 63: "বৃষ্টি", 65: "ভারী বৃষ্টি", 80: "হালকা বৃষ্টির ঝাপটা", 81: "বৃষ্টির ঝাপটা", 82: "ভারী বৃষ্টির ঝাপটা",
  95: "বজ্রসহ বৃষ্টি", 96: "শিলাবৃষ্টিসহ বজ্রবৃষ্টি", 99: "ভারী শিলাবৃষ্টিসহ বজ্রবৃষ্টি"
};
function bnNum(value) {
  return String(value).replace(/[0-9]/g, (digit) => "০১২৩৪৫৬৭৮৯"[Number(digit)]);
}
async function loadWeather() {
  const strip = $("weatherStrip"), nowBox = $("weatherNow"), daysBox = $("weatherDays"), updated = $("weatherUpdated");
  if (!strip || !nowBox) return;
  try {
    const url = "https://api.open-meteo.com/v1/forecast?latitude=22.7185&longitude=89.0705" +
      "&current=temperature_2m,relative_humidity_2m,apparent_temperature,weather_code,wind_speed_10m" +
      "&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max" +
      "&timezone=Asia%2FDhaka&forecast_days=4";
    const response = await fetch(url);
    if (!response.ok) throw new Error("HTTP " + response.status);
    const data = await response.json();
    const cur = data.current, daily = data.daily;
    const cond = WEATHER_BN[cur.weather_code] || "আবহাওয়া";
    const temp = bnNum(Math.round(cur.temperature_2m));
    strip.innerHTML = "সাতক্ষীরার আবহাওয়া: <strong>" + temp + "°সে.</strong> · " + esc(cond);
    nowBox.innerHTML =
      '<div class="weather-temp">' + temp + "°সে.</div>" +
      '<div><p class="weather-cond">' + esc(cond) + "</p>" +
      '<p class="weather-meta">অনুভূত তাপমাত্রা ' + bnNum(Math.round(cur.apparent_temperature)) + "°সে. · আর্দ্রতা " +
      bnNum(cur.relative_humidity_2m) + "% · বাতাস " + bnNum(Math.round(cur.wind_speed_10m)) + " কিমি/ঘণ্টা</p></div>";
    const dayNames = ["আজ", "আগামীকাল", "পরশু"];
    daysBox.innerHTML = daily.time.slice(0, 3).map((date, i) => {
      const label = dayNames[i] || new Intl.DateTimeFormat("bn-BD", { timeZone: "Asia/Dhaka", weekday: "long" }).format(new Date(date + "T00:00:00+06:00"));
      return '<div class="weather-day"><strong>' + esc(label) + "</strong><span>" + esc(WEATHER_BN[daily.weather_code[i]] || "") + "</span>" +
        "<span>সর্বোচ্চ " + bnNum(Math.round(daily.temperature_2m_max[i])) + "° · সর্বনিম্ন " + bnNum(Math.round(daily.temperature_2m_min[i])) + "°সে.</span>" +
        "<span>বৃষ্টির সম্ভাবনা " + bnNum(daily.precipitation_probability_max[i] ?? 0) + "%</span></div>";
    }).join("");
    updated.textContent = "সর্বশেষ হালনাগাদ: " + new Intl.DateTimeFormat("bn-BD", { timeZone: "Asia/Dhaka", hour: "2-digit", minute: "2-digit", hour12: false }).format(new Date()) + " · প্রতি ৩০ মিনিটে স্বয়ংক্রিয় হালনাগাদ";
  } catch {
    strip.textContent = "সাতক্ষীরার আবহাওয়া: তথ্য পাওয়া যায়নি";
    nowBox.innerHTML = "<p>এই মুহূর্তে আবহাওয়ার তথ্য পাওয়া যাচ্ছে না। ইন্টারনেট সংযোগ পরীক্ষা করে আবার দেখুন।</p>";
  }
}
loadWeather();
setInterval(loadWeather, 30 * 60 * 1000);
