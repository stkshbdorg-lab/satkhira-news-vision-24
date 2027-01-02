"use strict";
try { if (localStorage.getItem("snv24-lang") === "en") document.documentElement.lang = "en"; } catch { /* keep Bangla */ }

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
let tickerItems = [];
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
  const en = document.documentElement.lang === "en";
  $("todayDate").textContent = en ? new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Dhaka", weekday: "long", day: "numeric", month: "long", year: "numeric" }).format(now) : dateFormatter.format(now);
  $("todayDate").dateTime = now.toISOString();
  if (!en) {
    // Bengali (revised BD) calendar conversion
    const dhaka = new Date(now.toLocaleString("en-US", { timeZone: "Asia/Dhaka" }));
    const months = ["বৈশাখ","জ্যৈষ্ঠ","আষাঢ়","শ্রাবণ","ভাদ্র","আশ্বিন","কার্তিক","অগ্রহায়ণ","পৌষ","মাঘ","ফাল্গুন","চৈত্র"];
    const lengths = [31,31,31,31,31,31,30,30,30,30,29,30]; // Bangla Academy revised 2019: first six months 31 days
    let year = dhaka.getFullYear() - 593;
    let start = new Date(dhaka.getFullYear(), 3, 14);
    if (dhaka < start) { year -= 1; start = new Date(dhaka.getFullYear() - 1, 3, 14); }
    if ((year + 594) % 4 === 0 && (year + 594) % 100 !== 0 || (year + 594) % 400 === 0) lengths[10] = 30; // Falgun 30 in Gregorian leap years
    let days = Math.floor((dhaka - start) / 86400000), m = 0;
    while (days >= lengths[m]) { days -= lengths[m]; m++; }
    const bn = (n) => String(n).replace(/\d/g, (d) => "০১২৩৪৫৬৭৮৯"[d]);
    $("todayDate").textContent += " · " + bn(days + 1) + " " + months[m] + " " + bn(year) + " বঙ্গাব্দ";
  }
  $("liveClock").textContent = en ? new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Dhaka", hour: "2-digit", minute: "2-digit", second: "2-digit", hour12: false }).format(now) : clockFormatter.format(now);
  $("liveClock").dateTime = now.toISOString();
  $("year").textContent = new Intl.DateTimeFormat(en ? "en-GB" : "bn-BD", { timeZone: "Asia/Dhaka", year: "numeric" }).format(now);
}
updateDhakaTime();
setInterval(updateDhakaTime, 1000);

function dateHtml(value) {
  const ascii = value.replace(/[০-৯]/g, (digit) => String("০১২৩৪৫৬৭৮৯".indexOf(digit)));
  const hasTime = ascii.includes("T");
  const date = new Date(hasTime ? ascii : ascii + "T00:00:00+06:00");
  if (Number.isNaN(date.getTime())) return esc(value);
  const label = new Intl.DateTimeFormat(langNow() === "en" ? "en-GB" : "bn-BD", {
    timeZone: "Asia/Dhaka", day: "numeric", month: "long", year: "numeric",
    ...(hasTime ? { hour: "2-digit", minute: "2-digit", hour12: false } : {})
  }).format(date);
  return '<time datetime="' + esc(ascii) + '">' + esc(label) + '</time>';
}

function langNow() { try { return localStorage.getItem("snv24-lang") === "en" ? "en" : "bn"; } catch { return "bn"; } }
function titleFor(article) {
  if (langNow() === "en" && article.titleEn) return article.titleEn;
  return article.sample && !article.title.includes("নমুনা সংবাদ") ? "নমুনা সংবাদ: " + article.title : article.title;
}
function excerptFor(article) {
  return langNow() === "en" && article.excerptEn ? article.excerptEn : article.excerpt;
}

function storyLink(article) {
  const suffix = langNow() === "en" && article.bodyEn ? "-en" : "";
  return '<a class="story-link" href="news/' + esc(encodeURIComponent(article.id)) + suffix + '.html">' + esc(titleFor(article)) + '</a>';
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
    const alt = sample ? "পোর্টালের পরিচিতিচিত্র; নমুনা ছবির স্থান, ঘটনার ছবি নয়" : titleFor(article);
    return '<figure class="sample-photo"><img src="' + esc(image) + '" alt="' + esc(alt) + '" width="820" height="462" loading="lazy"><figcaption>' + (sample ? 'নমুনা ছবি · পোর্টালের পরিচিতিচিত্র' : 'সংবাদের ছবি') + '</figcaption></figure>';
  }
  if (article.kind === "video") return '<div class="sample-video"><svg aria-hidden="true" viewBox="0 0 48 40" width="48" height="40" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="7" width="27" height="26" rx="3"/><path d="m30 15 14-7v24l-14-7z"/></svg><strong>নমুনা ভিডিও</strong><span>কোনো ভিডিও যুক্ত হয়নি</span></div>';
  if (article.kind === "opinion") return '<div class="opinion-author"><span aria-hidden="true">ম</span><p>নমুনা মতামত<br><strong>' + esc(article.author) + '</strong></p></div>';
  return "";
}

function cardHtml(article, level = 3) {
  return '<article class="story card">' + mediaHtml(article) + '<div class="card-top">' + categoryHtml(article) + '</div>' +
    '<h' + level + '>' + storyLink(article) + '</h' + level + '><p class="excerpt">' + esc(excerptFor(article)) + '</p>' +
    '<p class="meta">' + esc(article.author) + ' · ' + dateHtml(article.publishedAt || article.date) + '</p></article>';
}

function renderCategories() {
  $("categorySections").innerHTML = allCategories.map((category, index) => {
    const articles = allArticles.filter((article) => article.category === category);
    if (!articles.length) return "";
    const heading = category === "ছবি" ? "ছবির খবর" : category;
    return '<section class="category-section' + (category === "ভিডিও" ? ' video-section' : '') + '" aria-labelledby="categoryHeading' + index + '"><div class="category-heading"><h3 id="categoryHeading' + index + '">' + esc(heading) + '</h3><button class="text-btn" type="button" data-category="' + esc(category) + '" aria-label="' + esc(heading) + ' বিভাগের সব সংবাদ দেখুন">সব দেখুন <span aria-hidden="true">→</span></button></div>' +
      '' +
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
    '<figure class="featured-figure"><img src="' + esc(image) + '" alt="' + esc(featured.image && !featured.sample ? titleFor(featured) : "সাতক্ষীরা নিউজ ভিশন ২৪-এর পরিচিতিচিত্র") + '" width="1640" height="924" fetchpriority="high">' +
    '<figcaption>' + esc(featured.imageCaption || 'সংবাদের ছবি') + (featured.imageCredit ? ' · ছবি: ' + esc(featured.imageCredit) : '') + '</figcaption></figure>' +
    categoryHtml(featured) + '<h2>' + storyLink(featured) + '</h2><p class="excerpt">' + esc(excerptFor(featured)) + '</p>' +
    '<p class="meta">' + esc(featured.author) + ' · ' + dateHtml(featured.publishedAt || featured.date) + '</p></article>' +
    '<aside class="hero-sidebar" aria-label="আরও সংবাদ"><h2 class="sidebar-title">এক নজরে <span>বিভাগের নির্বাচিত লেখা</span></h2>' +
    side.map((article) => '<article class="story brief brief-thumb"><img src="' + esc(validImagePath(article.image) ? article.image : "assets/cover.jpg") + '" alt="" loading="lazy"><div>' + categoryHtml(article) + '<h3>' + storyLink(article) + '</h3><p class="meta">' + dateHtml(article.publishedAt || article.date) + '</p></div></article>').join("") +
    '<div class="sidebar-note"><strong>আপনার সঙ্গে, আপনার এলাকায়</strong>সাতক্ষীরার মাটি ও মানুষের কথা, সবার আগে সবার কাছে।</div></aside></div>' +
    '<div class="photo-strip" aria-label="ছবিতে সংবাদ">' + allArticles.slice(0, 4).map((article) => '<a class="strip-item" href="news/' + esc(encodeURIComponent(article.id)) + (langNow() === "en" && article.bodyEn ? "-en" : "") + '.html"><img src="' + esc(validImagePath(article.image) ? article.image : "assets/cover.jpg") + '" alt="" loading="lazy"><span>' + esc(titleFor(article)) + '</span></a>').join("") + '</div>';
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

function renderTicker() {
  const headlines = langNow() === "en" ? allArticles.slice(0, 5).map(titleFor) : (tickerItems.length ? tickerItems : allArticles.slice(0, 4).map(titleFor));
  if (headlines.length) $("tickerMove").innerHTML = [false, true].map((duplicate) => headlines.map((headline) => '<span' + (duplicate ? ' aria-hidden="true"' : '') + '>' + esc(headline) + '</span>').join("")).join("");
}

async function loadNews() {
  loadState = "loading";
  $("newsSection").setAttribute("aria-busy", "true");
  $("resultCount").textContent = "সংবাদ লোড হচ্ছে…";
  $("emptyMsg").hidden = true;
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 12000);
  try {
    const response = await fetch("data/news.json", { cache: "no-store", signal: controller.signal });
    if (!response.ok) throw new Error("HTTP " + response.status);
    const data = await response.json();
    validateData(data);
    allArticles = data.articles;
    allCategories = [...new Set([
      ...(Array.isArray(data.categories) ? data.categories.filter((category) => typeof category === "string" && category.trim() && category !== "সব") : []),
      ...allArticles.map((article) => article.category)
    ])];
    const categories = ["সব", ...allCategories];
    $("navList").innerHTML = categories.filter((c)=>c==="সব"||allArticles.some((a)=>a.category===c)).map((category) => '<li><button type="button" data-cat="' + esc(category) + '" aria-pressed="false">' + (category === "সব" ? "প্রচ্ছদ" : esc(category)) + '</button></li>').join("");
    tickerItems = Array.isArray(data.ticker) ? data.ticker.filter((item) => typeof item === "string" && item.trim()) : [];
    renderTicker();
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
      "&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max,sunrise,sunset,uv_index_max" +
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

    const extraBox = $("weatherExtra");
    if (extraBox) {
      const fmtTime = (iso) => new Intl.DateTimeFormat("bn-BD", { timeZone: "Asia/Dhaka", hour: "numeric", minute: "2-digit", hour12: true }).format(new Date(iso + "+06:00")); // Open-Meteo returns Dhaka local time without offset
      const synodic = 29.53058867;
      const age = ((Date.now() / 86400000 - Date.UTC(2000, 0, 6, 18, 14) / 86400000) % synodic + synodic) % synodic;
      const illum = Math.round((1 - Math.cos(2 * Math.PI * age / synodic)) / 2 * 100);
      const phases = [[1.8,"অমাবস্যা","🌑"],[5.5,"বর্ধমান চন্দ্রকলা","🌒"],[9.2,"প্রথম চতুর্থাংশ","🌓"],[12.9,"বর্ধমান পূর্ণকলা","🌔"],[16.6,"পূর্ণিমা","🌕"],[20.3,"ক্ষয়মান পূর্ণকলা","🌖"],[24,"শেষ চতুর্থাংশ","🌗"],[27.7,"ক্ষয়মান চন্দ্রকলা","🌘"],[29.6,"অমাবস্যা","🌑"]];
      const phase = phases.find(([limit]) => age < limit) || phases[0];
      const uv = daily.uv_index_max ? daily.uv_index_max[0] : null;
      const rain = daily.precipitation_probability_max[0] ?? 0;
      const tips = [];
      if (uv !== null) tips.push(uv >= 8 ? "☀️ UV রশ্মি খুব বেশি — রোদে সতর্ক থাকুন" : uv >= 5 ? "☀️ UV রশ্মি মাঝারি" : "☀️ UV রশ্মি কম");
      tips.push(rain >= 50 ? "🚗 গাড়ি ধোয়ার জন্য উপযুক্ত নয়" : "🚗 গাড়ি ধোয়ার জন্য উপযুক্ত");
      tips.push(cur.temperature_2m >= 34 || rain >= 60 ? "🏃 ঘরের ভেতরে ব্যায়াম ভালো" : "🏃 বাইরে ব্যায়ামের জন্য উপযুক্ত");
      tips.push(rain >= 70 ? "🚦 যান চলাচলে সতর্কতা দরকার" : "🚦 যান চলাচলের অবস্থা ভালো");
      tips.push(rain >= 60 ? "🌴 ভ্রমণের জন্য উপযুক্ত নয়" : "🌴 ভ্রমণের জন্য উপযুক্ত");
      tips.push(cur.relative_humidity_2m >= 75 && cur.temperature_2m >= 24 ? "🦟 মশা থাকতে পারে" : "🦟 মশা কম থাকার সম্ভাবনা");
      extraBox.innerHTML =
        '<div class="weather-sun"><div><span>🌅 সূর্যোদয়</span><strong>' + esc(fmtTime(daily.sunrise[0])) + '</strong></div>' +
        '<div><span>🌇 সূর্যাস্ত</span><strong>' + esc(fmtTime(daily.sunset[0])) + '</strong></div></div>' +
        '<div class="weather-moon"><div><strong>' + esc(phase[1]) + '</strong><br><span>চাঁদের আলোকিত অংশ ' + bnNum(illum) + '%</span></div>' +
        '<div class="moon-icon" aria-hidden="true">' + phase[2] + '</div></div>' +
        '<div class="weather-tips"><h3>জীবনযাপনের পরামর্শ</h3><ul>' + tips.map((tip) => "<li>" + esc(tip) + "</li>").join("") + "</ul></div>";
    }
    const enLang = document.documentElement.lang === "en";
    updated.textContent = (enLang ? "Last updated: " : "সর্বশেষ হালনাগাদ: ") + new Intl.DateTimeFormat(enLang ? "en-GB" : "bn-BD", { timeZone: "Asia/Dhaka", hour: "2-digit", minute: "2-digit", hour12: false }).format(new Date()) + (enLang ? " · auto-updates every 30 minutes" : " · প্রতি ৩০ মিনিটে স্বয়ংক্রিয় হালনাগাদ");
  } catch {
    strip.textContent = "সাতক্ষীরার আবহাওয়া: তথ্য পাওয়া যায়নি";
    nowBox.innerHTML = "<p>এই মুহূর্তে আবহাওয়ার তথ্য পাওয়া যাচ্ছে না। ইন্টারনেট সংযোগ পরীক্ষা করে আবার দেখুন।</p>";
  }
}
loadWeather();
setInterval(loadWeather, 30 * 60 * 1000);

// Bangla / English language toggle. Translates the site interface; article
// content stays in the language it was published in.
const I18N_EN = {
  "সাতক্ষীরা নিউজ": "Satkhira News", "ভিশন ২৪": "Vision 24",
  "সাতক্ষীরা নিউজ ভিশন ২৪": "Satkhira News Vision 24",
  "সত্যের সন্ধানে সবসময়।": "Always in search of the truth.",
  "সাতক্ষীরার মাটি, মানুষের কথা": "Satkhira's soil, people's voice",
  "অনলাইন সংস্করণ": "Online edition", "আমাদের সম্পর্কে": "About us", "যোগাযোগ": "Contact",
  "রাতের মোড": "Night mode", "দিনের মোড": "Day mode", "ঢাকা": "Dhaka",
  "সংবাদ বিভাগ": "News sections", "খুঁজুন": "Search", "সর্বশেষ": "Latest",
  "থামান": "Pause", "চালান": "Play", "পাঠকের অবগতির জন্য": "For our readers",
  "সাতক্ষীরা নিউজ ভিশন ২৪-এর অনলাইন পোর্টাল": "The Satkhira News Vision 24 online portal",
  "চালু হয়েছে": "is now live",
  "। এখন থেকে এখানেই নিয়মিত সংবাদ পড়তে পারবেন।": ". You can now read regular news updates right here.",
  "বিভাগ থেকে বেছে পড়ুন": "Browse by section", "সকল সংবাদ": "All news",
  "সকল নমুনা সংবাদ": "All sample news", "সংবাদ লোড হচ্ছে…": "Loading news…",
  "শিরোনাম, বিভাগ বা বিষয় লিখুন…": "Type a headline, section or topic…",
  "শিরোনাম, বিভাগ বা বিষয় লিখুন": "Type a headline, section or topic",
  "সব সংবাদ দেখুন": "See all news", "কোনো সংবাদ পাওয়া যায়নি": "No news found",
  "অন্য শব্দ লিখে খুঁজুন অথবা সব সংবাদ দেখুন।": "Try another word, or see all news.",
  "এখনো কোনো সংবাদ যোগ করা হয়নি। পরে আবার দেখুন।": "No news has been added yet. Please check back later.",
  "সংবাদ লোড করা যায়নি": "News could not be loaded", "আবার চেষ্টা করুন": "Try again",
  "খোঁজার ফলাফল": "Search results", "সর্বাধিক পঠিত": "Most read",
  "প্রকাশের সময় অনুযায়ী": "By publication time", "পাঠকের আগ্রহ অনুযায়ী": "By reader interest",
  "সংবাদ পাঠাতে চান?": "Want to send news?",
  "আপনার এলাকার তথ্য, ছবি ও পরামর্শ পাঠান।": "Send information, photos and suggestions from your area.",
  "যোগাযোগের তথ্য": "Contact details", "আবহাওয়া": "Weather",
  "সাতক্ষীরার আবহাওয়া": "Satkhira weather",
  "ইন্টারনেট থেকে স্বয়ংক্রিয়ভাবে হালনাগাদ হয়": "Updated automatically from the internet",
  "আবহাওয়ার তথ্য লোড হচ্ছে…": "Loading weather…",
  "সাতক্ষীরার আবহাওয়া: তথ্য লোড হচ্ছে…": "Satkhira weather: loading…",
  "সাতক্ষীরার আবহাওয়া: তথ্য পাওয়া যায়নি": "Satkhira weather: unavailable",
  "পাঠকের সঙ্গে প্রতিদিন": "With our readers, every day",
  "সংবাদবার্তার সঙ্গে থাকুন": "Stay with our newsletter",
  "স্বয়ংক্রিয় নিবন্ধন বা সংবাদবার্তা পাঠানো এখনো চালু হয়নি। আগ্রহ জানাতে ইমেইল লিখুন।": "Automatic signup and newsletter delivery are not live yet. Email us to register your interest.",
  "ইমেইলে আগ্রহ জানান": "Register interest by email",
  "আমাদের অঙ্গীকার": "Our commitment", "শিকড়ে সাতক্ষীরা,": "Rooted in Satkhira,",
  "দৃষ্টিতে বাংলাদেশ।": "eyes on Bangladesh.",
  "সত্যের সন্ধানে সবসময়। স্থানীয় মানুষের কথা, জনজীবন ও জনস্বার্থের সংবাদ পাঠকের কাছে পৌঁছে দেওয়ার লক্ষ্য নিয়ে কাজ করছে সাতক্ষীরা নিউজ ভিশন ২৪।": "Always in search of the truth. Satkhira News Vision 24 works to bring local voices, public life and public-interest news to its readers.",
  "অনলাইন পোর্টালটি এখন চালু।": "The online portal is now live.",
  "পাঠকের সঙ্গে সংযোগ": "Connect with readers", "আপনার এলাকার কথা জানান": "Tell us about your area",
  "সংবাদ, ছবি বা পরামর্শ পাঠাতে যোগাযোগ করুন। প্রাপ্ত তথ্য যাচাই ও সম্পাদকীয় পর্যালোচনা সাপেক্ষে বিবেচিত হবে।": "Contact us to send news, photos or suggestions. Information received is subject to verification and editorial review.",
  "অফিস: বিডিএফ প্রেসক্লাব, ব্রহ্মরাজপুর বাজার, সদর, সাতক্ষীরা": "Office: BDF Press Club, Brahmarajpur Bazar, Sadar, Satkhira",
  "সংবাদবার্তা": "Newsletter", "অ্যাডমিন লগইন": "Admin login",
  "সম্পাদক ও প্রকাশক:": "Editor & Publisher:", "অনলাইন সম্পাদক ও ডিজিটাল মিডিয়া ম্যানেজার:": "Online Editor & Digital Media Manager:", "সাব্বির হোসেন": "Sabbir Hossen", "জি এম আমিনুল হক": "GM Aminul Haque",
  "মোবাইল:": "Mobile:", "ইমেইল:": "Email:", "সর্বস্বত্ব সংরক্ষিত ©": "All rights reserved ©",
  "উপরে ফিরুন": "Back to top", "মূল সংবাদে যান": "Skip to main news",
  "বন্ধ করুন": "Close", "প্রচ্ছদ": "Home", "সংবাদ": "News",
  "স্বাভাবিক অক্ষর": "Normal text", "মুদ্রণ করুন": "Print",
  "সংবাদটি শেয়ার করুন": "Share this news", "ফেসবুক": "Facebook", "হোয়াটসঅ্যাপ": "WhatsApp",
  "লিংক কপি করুন": "Copy link", "আরও শেয়ার": "More share options",
  "লিংকটি নির্বাচন করে কপি করুন": "Select and copy the link",
  "সম্পর্কিত সংবাদ": "Related news", "এক নজরে": "At a glance",
  "বিভাগের নির্বাচিত লেখা": "Selected stories", "সব দেখুন": "See all",
  "আপনার সঙ্গে, আপনার এলাকায়": "With you, in your area",
  "সাতক্ষীরার মাটি ও মানুষের কথা, সবার আগে সবার কাছে।": "We are preparing to bring local voices to you.",
  "নমুনা সংবাদ": "Sample news", "সংবাদের ছবি": "News photo",
  "পোর্টালের পরিচিতিচিত্র": "Portal cover image",
  "আজ": "Today", "আগামীকাল": "Tomorrow", "পরশু": "Day after tomorrow",
  "পরিষ্কার আকাশ": "Clear sky", "প্রায় পরিষ্কার": "Mostly clear", "আংশিক মেঘলা": "Partly cloudy",
  "মেঘলা": "Cloudy", "কুয়াশা": "Fog", "ঘন কুয়াশা": "Dense fog",
  "হালকা গুঁড়ি বৃষ্টি": "Light drizzle", "গুঁড়ি বৃষ্টি": "Drizzle", "ঘন গুঁড়ি বৃষ্টি": "Heavy drizzle",
  "হালকা বৃষ্টি": "Light rain", "বৃষ্টি": "Rain", "ভারী বৃষ্টি": "Heavy rain",
  "হালকা বৃষ্টির ঝাপটা": "Light showers", "বৃষ্টির ঝাপটা": "Showers", "ভারী বৃষ্টির ঝাপটা": "Heavy showers",
  "বজ্রসহ বৃষ্টি": "Thunderstorms", "শিলাবৃষ্টিসহ বজ্রবৃষ্টি": "Thunderstorms with hail",
  "ভারী শিলাবৃষ্টিসহ বজ্রবৃষ্টি": "Severe thunderstorms with hail",
  // Sections
  "সাতক্ষীরা": "Satkhira", "জাতীয়": "National", "আন্তর্জাতিক": "International",
  "সংবাদ খুঁজুন": "Search news", "সংবাদ খোঁজার ঘরে যান": "Go to the news search box",
  "নববর্ষ ২০২৭": "New Year 2027", "শুভেচ্ছা": "Greetings", "ব্রহ্মরাজপুর": "Brahmarajpur",
  "চাঁদা": "Extortion", "গ্রেফতার": "Arrest", "বছর পর্যালোচনা": "Year in review",
  "প্রত্যাশা": "Expectations", "সম্পাদকের বাণী": "Editor's message", "ধুলিহর": "Dhulihar",
  "এক নজরে ২০২৬": "2026 at a glance", "বছর ফিরে দেখা": "Year in review", "বাংলাদেশ": "Bangladesh",
  "পদ্মা ব্যাংক": "Padma Bank", "বাংলাদেশ ব্যাংক": "Bangladesh Bank", "ব্যাংক অবসায়ন": "Bank liquidation",
  "আমানতকারী": "Depositors", "অর্থনীতি": "Economy", "জামায়াতে ইসলামী": "Jamaat-e-Islami",
  "জুলাই সনদ": "July Charter", "গণভোট": "Referendum", "জাতীয় সমাবেশ": "National rally",
  "সোহরাওয়ার্দী উদ্যান": "Suhrawardy Udyan", "গোপালগঞ্জ": "Gopalganj", "ট্রেন চলাচল": "Train services",
  "বাংলাদেশ রেলওয়ে": "Bangladesh Railway", "সড়ক যোগাযোগ": "Road links", "দক্ষিণাঞ্চল": "Southern region",
  "কাশ্মীর": "Kashmir", "তুষারধস": "Avalanche", "গুরেজ": "Gurez", "উদ্ধার অভিযান": "Rescue operation",
  "কিউবা": "Cuba", "হাভানা": "Havana", "ডোনাল্ড ট্রাম্প": "Donald Trump", "কাস্ত্রো": "Castro",
  "রাশিয়া": "Russia", "ইউক্রেন": "Ukraine", "যুদ্ধবিরতি": "Ceasefire", "বন্দিবিনিময়": "Prisoner swap", "রাজনীতি": "Politics", "সমাজ": "Society",
  "শিক্ষা": "Education", "খেলাধুলা": "Sports", "কৃষি": "Agriculture", "মতামত": "Opinion",
  "ছবি": "Photos", "ভিডিও": "Video", "ছবির খবর": "Photo news",
  "আলোচিত বিষয়": "Trending topics", "বিজ্ঞাপন": "Advertisement",
  "এই জায়গায় বিজ্ঞাপন দিতে যোগাযোগ করুন:": "To advertise here, contact:",
  "সম্পাদকের পছন্দ": "Editor's choice", "সম্পাদকীয় বাছাই": "Editorial selection",
  "নামাজের সময়": "Prayer times", "সাতক্ষীরা, আজ": "Satkhira, today",
  "ফজর": "Fajr", "জোহর": "Dhuhr", "আসর": "Asr", "মাগরিব": "Maghrib", "এশা": "Isha",
  "সময় লোড হচ্ছে…": "Loading times…", "নামাজের সময় এখন লোড করা যাচ্ছে না।": "Prayer times are unavailable right now.",
  "আমার উপজেলার খবর": "News from my upazila", "উপজেলা বেছে খবর খুঁজুন": "Choose an upazila to find news",
  "উপজেলা বাছুন": "Choose upazila", "বাছাই করলে ওই উপজেলার নামে খবর খোঁজা হবে।": "Choosing one searches news by that upazila's name.",
  "জরুরি নম্বর": "Emergency numbers", "সারা দেশে": "Nationwide",
  "জাতীয় জরুরি সেবা": "National emergency service", "ফায়ার সার্ভিস": "Fire service",
  "স্বাস্থ্য বাতায়ন": "Health helpline", "নারী ও শিশু নির্যাতন প্রতিরোধ": "Women & child abuse prevention",
  "দুদক হটলাইন": "Anti-corruption hotline",
  "গোপনীয়তা নীতি": "Privacy policy", "সংশোধনী নীতি": "Correction policy",
  "আমাদের টিম": "Our team", "ইমেইল": "Email", "আর্কাইভ": "Archive", "ই-পেপার": "E-paper",
  "ছবিতে সংবাদ": "News in photos", "সদর": "Sadar", "দেবহাটা": "Debhata", "কালীগঞ্জ": "Kaliganj",
  "শ্যামনগর": "Shyamnagar", "আশাশুনি": "Assasuni", "তালা": "Tala", "কলারোয়া": "Kalaroa",
  "সাতক্ষীরা সদর": "Satkhira Sadar", "মিজানুর রহমান শিমুল": "Mizanur Rahman Shimul",
  "তাকদীর আহসান রুবেল": "Takdir Ahsan Rubel", "রুহুল আমিন": "Ruhul Amin",
  "সর্বশেষ শিরোনাম": "Latest headlines", "শিরোনামের চলাচল থামান": "Pause headline ticker",
  "উপকারী তথ্য": "Useful information", "মোবাইল নেভিগেশন": "Mobile navigation",
  "ঢাকার বর্তমান সময়": "Current time in Dhaka", "সাতক্ষীরা নিউজ ভিশন ২৪ — প্রচ্ছদ": "Satkhira News Vision 24 — Home",
  "ঘোষণা": "Announcement", "প্রধান সংবাদ": "Main news", "আরও সংবাদ": "More news",
  "সংবাদের আরও তালিকা": "More news lists", "পরিচিতি ও যোগাযোগ": "About and contact",
  "প্রতিষ্ঠানের তথ্য": "Organisation information", "অক্ষর ছোট করুন": "Make text smaller",
  "অক্ষর বড় করুন": "Make text bigger", "আপনি যেখানে আছেন": "Breadcrumb",
  "পড়ার অক্ষরের মাপ": "Reading text size", "পাতার উপরে ফিরুন": "Back to top of page",
  "সংবাদ পড়ার জানালা বন্ধ করুন": "Close news reader", "সংবাদ শেয়ার": "Share news",
  "সংবাদের ট্যাগ": "News tags",
  "ফেসবুকে শেয়ার করুন, নতুন ট্যাবে খুলবে": "Share on Facebook, opens in a new tab",
  "হোয়াটসঅ্যাপে শেয়ার করুন, নতুন ট্যাবে খুলবে": "Share on WhatsApp, opens in a new tab"
};
const I18N_PATTERNS = [
  [/সাতক্ষীরার আবহাওয়া:/g, "Satkhira weather:"], [/°সে\./g, "°C"],
  [/অনুভূত তাপমাত্রা/g, "Feels like"], [/আর্দ্রতা/g, "Humidity"], [/বাতাস/g, "Wind"], [/কিমি\/ঘণ্টা/g, "km/h"],
  [/সর্বোচ্চ/g, "High"], [/সর্বনিম্ন/g, "Low"], [/বৃষ্টির সম্ভাবনা/g, "Chance of rain"],
  [/সর্বশেষ হালনাগাদ:/g, "Last updated:"], [/প্রতি ৩০ মিনিটে স্বয়ংক্রিয় হালনাগাদ/g, "auto-updates every 30 minutes"],
  [/এই মুহূর্তে আবহাওয়ার তথ্য পাওয়া যাচ্ছে না। ইন্টারনেট সংযোগ পরীক্ষা করে আবার দেখুন।/g, "Weather data is unavailable right now. Check your connection and try again."],
  [/টি সংবাদ/g, " news items"], [/বিভাগের সংবাদ/g, " news"], [/বিভাগ:/g, "Section:"], [/সব বিভাগ/g, "All sections"],
  [/খোঁজা হচ্ছে:/g, "Searching:"],
  [/সাতক্ষীরা নিউজ ভিশন ২৪ — সত্যের সন্ধানে সবসময়/g, "Satkhira News Vision 24 — Always in search of the truth"],
  [/পরিষ্কার আকাশ/g, "Clear sky"], [/আংশিক মেঘলা/g, "Partly cloudy"], [/মেঘলা/g, "Cloudy"],
  [/বজ্রসহ বৃষ্টি/g, "Thunderstorms"], [/ভারী বৃষ্টি/g, "Heavy rain"], [/হালকা বৃষ্টি/g, "Light rain"], [/কুয়াশা/g, "Fog"], [/সূর্যোদয়/g, "Sunrise"], [/সূর্যাস্ত/g, "Sunset"], [/চাঁদের আলোকিত অংশ/g, "Moon illumination"], [/জীবনযাপনের পরামর্শ/g, "Lifestyle tips"], [/অমাবস্যা/g, "New moon"], [/পূর্ণিমা/g, "Full moon"], [/প্রথম চতুর্থাংশ/g, "First quarter"], [/শেষ চতুর্থাংশ/g, "Last quarter"], [/নিজস্ব প্রতিনিধি/g, "Own Correspondent"], [/স্টাফ রিপোর্টার/g, "Staff Reporter"],
  [/UV রশ্মি খুব বেশি — রোদে সতর্ক থাকুন/g, "Very high UV — take care in the sun"], [/UV রশ্মি মাঝারি/g, "Moderate UV index"], [/UV রশ্মি কম/g, "Low UV index"],
  [/গাড়ি ধোয়ার জন্য উপযুক্ত নয়/g, "Not suitable for car washing"], [/গাড়ি ধোয়ার জন্য উপযুক্ত/g, "Suitable for car washing"],
  [/ঘরের ভেতরে ব্যায়াম ভালো/g, "Indoor workout is better"], [/বাইরে ব্যায়ামের জন্য উপযুক্ত/g, "Suitable for outdoor workout"],
  [/যান চলাচলে সতর্কতা দরকার/g, "Caution needed in traffic"], [/যান চলাচলের অবস্থা ভালো/g, "Good traffic conditions"],
  [/ভ্রমণের জন্য উপযুক্ত নয়/g, "Not suitable for a trip"], [/ভ্রমণের জন্য উপযুক্ত/g, "Suitable for a trip"],
  [/মশা থাকতে পারে/g, "Some mosquitoes"], [/মশা কম থাকার সম্ভাবনা/g, "Few mosquitoes expected"],
  [/(?<![\u0980-\u09FF])ডিসেম্বর(?![\u0980-\u09FF])/g, "December"], [/(?<![\u0980-\u09FF])জানুয়ারি(?![\u0980-\u09FF])/g, "January"], [/(?<![\u0980-\u09FF])ফেব্রুয়ারি(?![\u0980-\u09FF])/g, "February"], [/(?<![\u0980-\u09FF])মার্চ(?![\u0980-\u09FF])/g, "March"], [/(?<![\u0980-\u09FF])এপ্রিল(?![\u0980-\u09FF])/g, "April"], [/(?<![\u0980-\u09FF])মে(?![\u0980-\u09FF])/g, "May"], [/(?<![\u0980-\u09FF])জুন(?![\u0980-\u09FF])/g, "June"], [/(?<![\u0980-\u09FF])জুলাই(?![\u0980-\u09FF])/g, "July"], [/(?<![\u0980-\u09FF])আগস্ট(?![\u0980-\u09FF])/g, "August"], [/(?<![\u0980-\u09FF])সেপ্টেম্বর(?![\u0980-\u09FF])/g, "September"], [/(?<![\u0980-\u09FF])অক্টোবর(?![\u0980-\u09FF])/g, "October"], [/(?<![\u0980-\u09FF])নভেম্বর(?![\u0980-\u09FF])/g, "November"],
  [/,\s*এ\s+([0-9০-৯])/g, ", at $1"], [/সর্বস্বত্ব সংরক্ষিত/g, "All rights reserved"], [/সাব্বির হোসেন/g, "Sabbir Hossen"], [/জি এম আমিনুল হক/g, "GM Aminul Haque"], [/তাকদীর আহসান রুবেল/g, "Takdir Ahsan Rubel"], [/আন্তর্জাতিক/g, "International"], [/বিভাগের সব সংবাদ দেখুন/g, "— see all news in this section"], [/সাতক্ষীরা/g, "Satkhira"], [/জাতীয়/g, "National"], [/মিজানুর রহমান শিমুল/g, "Mizanur Rahman Shimul"], [/প্রকাশ:/g, "Published:"], [/বাংলাদেশ সময়/g, "Bangladesh time"]
];
let snvLang = "bn";
try { snvLang = localStorage.getItem("snv24-lang") === "en" ? "en" : "bn"; } catch { /* keep Bangla */ }
const snvOriginals = new WeakMap();
let snvApplying = false;
function snvTranslateText(text) {
  const trimmed = text.trim();
  if (!trimmed) return text;
  if (I18N_EN[trimmed]) return text.replace(trimmed, I18N_EN[trimmed]);
  let out = text;
  for (const [pattern, replacement] of I18N_PATTERNS) out = out.replace(pattern, replacement);
  out = out.replace(/[০-৯]/g, (digit) => String("০১২৩৪৫৬৭৮৯".indexOf(digit)));
  return out;
}
function snvApplyLang() {
  snvApplying = true;
  if (typeof snvObserver !== "undefined") snvObserver.disconnect();
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT, {
    acceptNode: (node) => node.parentElement && !["SCRIPT", "STYLE"].includes(node.parentElement.tagName)
      ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_REJECT
  });
  const nodes = [];
  while (walker.nextNode()) nodes.push(walker.currentNode);
  for (const node of nodes) {
    if (!snvOriginals.has(node)) snvOriginals.set(node, node.nodeValue);
    let original = snvOriginals.get(node);
    // Content updated from outside (clock, weather, headings): adopt the new text.
    if (node.nodeValue !== original && node.nodeValue !== snvTranslateText(original)) {
      original = node.nodeValue;
      snvOriginals.set(node, original);
    }
    const next = snvLang === "en" ? snvTranslateText(original) : original;
    if (node.nodeValue !== next) node.nodeValue = next;
  }
  document.querySelectorAll("[placeholder], [aria-label], [title]").forEach((el) => {
    for (const attr of ["placeholder", "aria-label", "title"]) {
      const value = el.getAttribute(attr);
      if (!value) continue;
      const key = "snvOrig" + attr.replace("-", "");
      if (!el.dataset[key]) el.dataset[key] = value;
      el.setAttribute(attr, snvLang === "en" ? snvTranslateText(el.dataset[key]) : el.dataset[key]);
    }
  });
  document.documentElement.lang = snvLang;
  document.title = snvLang === "en" ? "Satkhira News Vision 24 — Always in search of the truth." : "সাতক্ষীরা নিউজ ভিশন ২৪ — সত্যের সন্ধানে সবসময়।";
  const toggle = $("langToggle");
  const toggleLabel = snvLang === "en" ? "বাংলা" : "EN";
  if (toggle && toggle.textContent !== toggleLabel) toggle.textContent = toggleLabel;
  snvApplying = false;
  if (typeof snvObserver !== "undefined") snvObserver.observe(document.body, { childList: true, subtree: true, characterData: true });
}
const snvObserver = new MutationObserver(() => { if (!snvApplying && snvLang === "en") snvApplyLang(); });
snvObserver.observe(document.body, { childList: true, subtree: true, characterData: true });
const snvLangToggle = $("langToggle");
if (snvLangToggle) snvLangToggle.addEventListener("click", () => {
  snvLang = snvLang === "en" ? "bn" : "en";
  try { localStorage.setItem("snv24-lang", snvLang); } catch { /* keep in-memory */ }
  snvApplyLang();
  updateDhakaTime();
  if (typeof allArticles !== "undefined" && allArticles.length) { renderTicker(); renderHero(); renderCategories(); renderSidebars(); applyFilters(); snvApplyLang(); }
  if (typeof loadWeather === "function") loadWeather();
});
if (snvLang === "en") { snvApplyLang(); updateDhakaTime(); }


// Phase 1: trending topics, prayer times, upazila finder
(function(){
  function renderTrending(){
    var wrap=document.getElementById('trendingWrap'), box=document.getElementById('trendingChips');
    if(!wrap||!box||typeof allArticles==='undefined'||!allArticles.length) return;
    var counts={};
    allArticles.forEach(function(a){(a.tags||[]).forEach(function(t){counts[t]=(counts[t]||0)+1;});});
    var tags=Object.keys(counts).sort(function(x,y){return counts[y]-counts[x];}).slice(0,8);
    if(!tags.length) return;
    box.innerHTML=tags.map(function(t){return '<button type="button" class="trend-chip" data-tag="'+t.replace(/"/g,'&quot;')+'">'+t+'</button>';}).join('');
    wrap.hidden=false;
    box.addEventListener('click',function(e){
      var b=e.target.closest('[data-tag]'); if(!b) return;
      var input=document.getElementById('searchInput');
      if(input){input.value=b.dataset.tag; input.dispatchEvent(new Event('input',{bubbles:true})); document.getElementById('newsSection').scrollIntoView({behavior:'smooth'});}
    });
  }
  var tries=0, iv=setInterval(function(){ tries++; renderTrending(); if(!document.getElementById('trendingWrap').hidden||tries>20) clearInterval(iv); },500);
  var sel=document.getElementById('upazilaSelect');
  if(sel) sel.addEventListener('change',function(){
    if(!sel.value) return;
    var input=document.getElementById('searchInput');
    if(input){input.value=sel.value.replace('সাতক্ষীরা সদর','সদর'); input.dispatchEvent(new Event('input',{bubbles:true})); document.getElementById('newsSection').scrollIntoView({behavior:'smooth'});}
  });
  var pt=document.getElementById('prayerTimes');
  function loadPrayer(){ if(!pt) return;
    fetch('https://api.aladhan.com/v1/timingsByCity?city=Satkhira&country=Bangladesh&method=1')
      .then(function(r){return r.json();})
      .then(function(j){
        var t=j.data.timings, names={Fajr:'ফজর',Sunrise:'সূর্যোদয়',Dhuhr:'জোহর',Asr:'আসর',Maghrib:'মাগরিব',Isha:'এশা'};
        var bn=function(s){return s.replace(/\d/g,function(d){return '০১২৩৪৫৬৭৮৯'[d];});};
        pt.innerHTML='<ul class="prayer-list">'+Object.keys(names).map(function(k){
          var parts=t[k].split(':'), h=+parts[0], ap=h>=12?'PM':'AM'; h=h%12||12;
          return '<li><span>'+names[k]+'</span><strong>'+bn(h+':'+parts[1])+' '+ap+'</strong></li>';
        }).join('')+'</ul>';
      })
      .catch(function(){ pt.innerHTML='<p>নামাজের সময় এখন লোড করা যাচ্ছে না।</p>'; });
  }
  loadPrayer();
  // Daily rollover: if the page stays open past midnight, refresh date-bound data
  var lastDay=new Date().toDateString();
  setInterval(function(){ var today=new Date().toDateString(); if(today!==lastDay){ lastDay=today; loadPrayer(); if(typeof loadWeather==='function') loadWeather(); if(typeof updateDhakaTime==='function') updateDhakaTime(); } },60000);
})();

if('serviceWorker' in navigator){window.addEventListener('load',function(){navigator.serviceWorker.register('sw.js').catch(function(){});});}
