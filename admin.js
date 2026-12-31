"use strict";

(() => {
  // Public client-side convenience only; this is not access control.
  const EXPECTED_PASSWORD_HASH = "4b3176b60f339dfb5a8d50a1a4dbb0c966bd3f5daef3e81e14ae6ae7292f08c3";
  const SESSION_KEY = "snv24-admin-session";
  const DRAFT_KEY = "snv24-admin-draft-v1";
  const PASSWORD_OVERRIDE_KEY = "snv24-admin-password-override-v1";
  const $ = (id) => document.getElementById(id);
  const clone = (value) => JSON.parse(JSON.stringify(value));
  const esc = (value) => String(value).replace(/[&<>"']/g, (character) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  }[character]));
  const bn = (value) => new Intl.NumberFormat("bn-BD", { useGrouping: false }).format(value);
  const dirtyForms = new Set();
  let signedIn = false;
  let state = null;
  let editingId = null;
  let editingCategory = null;
  let busy = false;
  let memoryOnly = false;
  let sessionNotice = "";


  async function sha256Hex(text) {
    if (!globalThis.crypto?.subtle) throw new Error("এই ব্রাউজারে নিরাপদ হ্যাশ সুবিধা নেই। HTTPS অথবা localhost-এর সার্ভারে খুলুন।");
    const bytes = new TextEncoder().encode(text);
    try {
      const digest = await crypto.subtle.digest("SHA-256", bytes);
      return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
    } finally { bytes.fill(0); }
  }

  // A password changed in this panel is stored only in this browser until the
  // downloaded admin.js replaces the repo file. The override is tied to the
  // repo hash it replaced: once the repo file changes, the override is ignored.
  function passwordOverride() {
    try {
      const raw = localStorage.getItem(PASSWORD_OVERRIDE_KEY);
      if (!raw) return null;
      const saved = JSON.parse(raw);
      if (saved && /^[0-9a-f]{64}$/.test(saved.hash || "") && saved.baseHash === EXPECTED_PASSWORD_HASH && saved.hash !== EXPECTED_PASSWORD_HASH) return saved;
    } catch { /* Ignore unreadable local override. */ }
    return null;
  }

  function effectivePasswordHash() {
    const override = passwordOverride();
    return override ? override.hash : EXPECTED_PASSWORD_HASH;
  }

  function renderPasswordStatus() {
    const override = passwordOverride();
    $("passwordOverrideStatus").textContent = override
      ? "এই ব্রাউজারে অস্থায়ী নতুন পাসওয়ার্ড চালু আছে, কিন্তু রিপোর admin.js এখনো বদলানো হয়নি — অন্য ডিভাইসে পুরনো পাসওয়ার্ডই চলছে। স্থায়ী করতে নতুন admin.js ডাউনলোড করে রিপোতে প্রতিস্থাপন করুন।"
      : "";
    $("clearPasswordOverrideButton").hidden = !override;
  }

  function passwordProblems(password, currentPassword) {
    const problems = [];
    if (password.length < 12) problems.push("কমপক্ষে ১২ অক্ষর");
    const classes = [/[A-Z]/, /[a-z]/, /[0-9]/, /[^A-Za-z0-9]/].filter((pattern) => pattern.test(password)).length;
    if (classes < 3) problems.push("বড় হাতের, ছোট হাতের, সংখ্যা ও চিহ্নের মধ্যে অন্তত তিন ধরনের অক্ষর");
    if (currentPassword && password === currentPassword) problems.push("বর্তমান পাসওয়ার্ডের থেকে আলাদা পাসওয়ার্ড");
    return problems;
  }

  function message(text, error = false) {
    $("dashboardStatus").textContent = text;
    $("dashboardStatus").dataset.error = String(error);
  }

  function validImagePath(path) {
    return typeof path === "string" && /\.(?:jpe?g|png|webp|gif|avif|svg)$/i.test(path) &&
      path.split("/").every((part) => part && part !== "." && part !== ".." && /^[\p{L}\p{M}\p{N}_.-]+$/u.test(part));
  }

  // Keep site metadata, optional article fields and future extension fields intact.
  function validateData(input) {
    if (!input || typeof input !== "object" || Array.isArray(input) || !Array.isArray(input.articles)) {
      throw new Error("সঠিক news.json দিন: articles তালিকা পাওয়া যায়নি।");
    }
    const seen = new Set();
    for (const article of input.articles) {
      if (!article || !["id", "title", "category", "excerpt", "author", "date"].every((field) => typeof article[field] === "string" && article[field].trim()) ||
          !Array.isArray(article.body) || !article.body.every((paragraph) => typeof paragraph === "string") || seen.has(article.id) ||
          ["sample", "featured"].some((field) => article[field] !== undefined && typeof article[field] !== "boolean") ||
          (article.tags !== undefined && (!Array.isArray(article.tags) || !article.tags.every((tag) => typeof tag === "string" && tag.trim()))) ||
          (article.publishedAt !== undefined && (typeof article.publishedAt !== "string" || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:Z|[+-]\d{2}:\d{2})$/.test(article.publishedAt) || !Number.isFinite(Date.parse(article.publishedAt)))) ||
          (article.kind !== undefined && !["photo", "video", "opinion"].includes(article.kind)) ||
          (article.image !== undefined && !validImagePath(article.image)) ||
          (article.sampleRank !== undefined && (!Number.isInteger(article.sampleRank) || article.sampleRank < 1)) || article.category === "সব") {
        throw new Error("সংবাদের তথ্য অসম্পূর্ণ বা ভুল; পরিচয় অনন্য, মূল লেখা ও ট্যাগ তালিকা এবং ছবির পথ নিরাপদ হতে হবে।");
      }
      seen.add(article.id);
    }
    for (const key of ["categories", "ticker"]) {
      if (input[key] !== undefined && (!Array.isArray(input[key]) || !input[key].every((item) => typeof item === "string" && item.trim()))) {
        throw new Error(key + " অবশ্যই খালি নয় এমন লেখার তালিকা হতে হবে।");
      }
    }
    if ((input.categories || []).some((name) => name !== name.trim() || name === "সব") || new Set(input.categories || []).size !== (input.categories || []).length) {
      throw new Error("বিভাগের নাম অনন্য রাখুন; ‘সব’ সংরক্ষিত নাম এবং নামের শুরু ও শেষে ফাঁক গ্রহণযোগ্য নয়।");
    }
    const data = clone(input);
    data.categories = [...new Set([...(data.categories || []), ...data.articles.map((article) => article.category)])];
    if (data.ticker === undefined) data.ticker = [];
    return data;
  }

  function setDataEnabled() {
    for (const id of ["articleFields", "categoryFields", "tickerFields", "exportButton", "newArticleButton"]) $(id).disabled = !state || busy;
    $("importFile").disabled = busy;
    $("resetButton").disabled = busy;
    $("logoutButton").disabled = busy;
  }

  function persist(successText) {
    const savedAt = new Date().toISOString();
    try {
      localStorage.setItem(DRAFT_KEY, JSON.stringify({ data: state, savedAt }));
      memoryOnly = false;
      $("draftStatus").textContent = "এই ব্রাউজারে খসড়া সংরক্ষিত · " + new Intl.DateTimeFormat("bn-BD", { timeZone: "Asia/Dhaka", hour: "2-digit", minute: "2-digit", second: "2-digit" }).format(new Date(savedAt));
      message(successText + (sessionNotice ? " " + sessionNotice : ""));
    } catch {
      memoryOnly = true;
      $("draftStatus").textContent = "খসড়া শুধু এই খোলা পাতায় আছে";
      message(successText + " ব্রাউজারের সংরক্ষণ বন্ধ বা পূর্ণ; পাতা বন্ধের আগে অবশ্যই এক্সপোর্ট করুন।", true);
    }
  }

  function allowDiscard(formId) {
    return !(formId ? dirtyForms.has(formId) : dirtyForms.size) || window.confirm("ফর্মে সংরক্ষণ না করা লেখা আছে। এই লেখা বাদ দেবেন?");
  }

  function dhakaInput(value) {
    const date = new Date(value);
    if (!Number.isFinite(date.getTime())) return "";
    return new Date(date.getTime() + 6 * 60 * 60 * 1000).toISOString().slice(0, 19);
  }

  function renderCategoryOptions(selected = $("articleCategory").value) {
    $("articleCategory").innerHTML = state.categories.map((name) => '<option value="' + esc(name) + '">' + esc(name) + '</option>').join("");
    if (state.categories.includes(selected)) $("articleCategory").value = selected;
  }

  function clearEditor() {
    editingId = null;
    $("articleForm").reset();
    $("articleSample").disabled = false;
    $("editorTitle").textContent = "নতুন সংবাদ লিখুন";
    $("editingId").textContent = "সংরক্ষণ করলে একটি অনন্য পরিচয় তৈরি হবে।";
    $("articlePublished").value = dhakaInput(new Date().toISOString());
    if (state) renderCategoryOptions();
    dirtyForms.delete("articleForm");
  }

  function clearCategoryEditor() {
    editingCategory = null;
    $("categoryForm").reset();
    $("saveCategoryButton").textContent = "বিভাগ যোগ করুন";
    $("cancelCategoryButton").textContent = "ফর্ম খালি করুন";
    dirtyForms.delete("categoryForm");
  }

  function renderNews() {
    const query = $("newsSearch").value.trim().toLocaleLowerCase("bn-BD");
    const articles = state.articles.filter((article) => [article.title, article.category, article.id].join(" ").toLocaleLowerCase("bn-BD").includes(query));
    $("newsCount").textContent = "(" + bn(articles.length) + " / " + bn(state.articles.length) + ")";
    $("newsList").innerHTML = articles.length ? articles.map((article) => '<li><div><h3>' + esc(article.title) + '</h3><p class="admin-help">' + esc(article.category) + ' · ' + esc(article.id) + (article.featured ? ' · প্রধান সংবাদ' : '') + (article.sample ? ' · নমুনা' : '') + '</p></div><div class="admin-actions"><button class="admin-btn" type="button" data-action="edit" data-id="' + esc(article.id) + '" aria-label="সম্পাদনা: ' + esc(article.title) + '">সম্পাদনা</button><button class="admin-btn danger" type="button" data-action="delete" data-id="' + esc(article.id) + '" aria-label="মুছুন: ' + esc(article.title) + '">মুছুন</button></div></li>').join("") : '<li class="empty-list">কোনো সংবাদ পাওয়া যায়নি। নতুন সংবাদ যোগ করুন অথবা খোঁজ বদলান।</li>';
  }

  function renderCategories() {
    $("categoryList").innerHTML = state.categories.map((name, index) => '<li><span>' + esc(name) + ' <small>(' + bn(state.articles.filter((article) => article.category === name).length) + ')</small></span><div class="admin-actions"><button class="admin-btn" type="button" data-action="rename" data-index="' + index + '" aria-label="নাম বদলান: ' + esc(name) + '">নাম বদলান</button><button class="admin-btn danger" type="button" data-action="delete" data-index="' + index + '" aria-label="বিভাগ মুছুন: ' + esc(name) + '">মুছুন</button></div></li>').join("");
    renderCategoryOptions();
  }

  function installData(data) {
    state = data;
    dirtyForms.clear();
    $("newsSearch").value = "";
    clearEditor();
    clearCategoryEditor();
    $("tickerItems").value = state.ticker.join("\n");
    renderNews();
    renderCategories();
    setDataEnabled();
  }

  async function fetchPublished() {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 12000);
    try {
      const response = await fetch("data/news.json", { cache: "no-store", signal: controller.signal });
      if (!response.ok) throw new Error("HTTP " + response.status);
      return validateData(await response.json());
    } finally { clearTimeout(timeout); }
  }

  async function loadInitialData() {
    busy = true;
    setDataEnabled();
    let draftWarning = "";
    try {
      const raw = localStorage.getItem(DRAFT_KEY);
      if (raw) {
        installData(validateData(JSON.parse(raw).data));
        $("draftStatus").textContent = "এই ব্রাউজারের সংরক্ষিত খসড়া পুনরুদ্ধার করা হয়েছে";
        message("খসড়া প্রস্তুত। প্রকাশিত ফাইলে পরিবর্তন হয়নি। " + sessionNotice);
        busy = false;
        setDataEnabled();
        return;
      }
    } catch { draftWarning = "স্থানীয় খসড়া পড়া যায়নি। "; }
    try {
      installData(await fetchPublished());
      $("draftStatus").textContent = "প্রকাশিত ফাইল থেকে পড়া হয়েছে";
      message(draftWarning + "সম্পাদনা শুরু করুন। " + sessionNotice);
    } catch {
      message(draftWarning + "প্রকাশিত ডেটা আনা যায়নি। স্থানীয় সার্ভার বা সংযোগ পরীক্ষা করে ‘প্রকাশিত ডেটায় ফিরুন’ চাপুন, অথবা news.json ইমপোর্ট করুন।", true);
    } finally { busy = false; setDataEnabled(); }
  }

  async function showDashboard() {
    signedIn = true;
    $("loginScreen").hidden = true;
    $("dashboard").hidden = false;
    $("logoutButton").hidden = false;
    renderPasswordStatus();
    $("dashboardTitle").focus();
    if (!state) await loadInitialData();
  }

  $("loginForm").addEventListener("submit", async (event) => {
    event.preventDefault();
    $("loginButton").disabled = true;
    $("loginStatus").textContent = "যাচাই করা হচ্ছে…";
    try {
      const hash = await sha256Hex($("password").value);
      if ($("username").value !== "snv24-admin" || hash !== effectivePasswordHash()) {
        $("loginStatus").textContent = "ব্যবহারকারীর নাম অথবা পাসওয়ার্ড সঠিক নয়।";
        return;
      }
      try { sessionStorage.setItem(SESSION_KEY, "1"); }
      catch { sessionNotice = "সেশন সংরক্ষণ বন্ধ; পাতা আবার খুললে লগইন করতে হবে।"; }
      $("loginStatus").textContent = "";
      await showDashboard();
    } catch (error) { $("loginStatus").textContent = error.message; }
    finally { $("password").value = ""; $("loginButton").disabled = false; }
  });

  $("logoutButton").addEventListener("click", () => {
    if (!allowDiscard()) return;
    if (memoryOnly && !window.confirm("খসড়া ব্রাউজারে সংরক্ষিত হয়নি। আগে এক্সপোর্ট করা ভালো। তবুও লগআউট করবেন?")) return;
    try { sessionStorage.removeItem(SESSION_KEY); } catch { /* In-memory logout still works. */ }
    signedIn = false;
    dirtyForms.clear();
    clearEditor();
    clearCategoryEditor();
    if (state) $("tickerItems").value = state.ticker.join("\n");
    $("dashboard").hidden = true;
    $("logoutButton").hidden = true;
    $("loginScreen").hidden = false;
    $("loginForm").reset();
    $("loginStatus").textContent = memoryOnly ? "লগআউট হয়েছে। খসড়া শুধু এই খোলা পাতায় আছে; পাতা বন্ধের আগে আবার লগইন করে এক্সপোর্ট করুন।" : "লগআউট হয়েছে। সংরক্ষিত খসড়া এই ব্রাউজারে রয়ে গেছে।";
    $("username").focus();
  });

  $("newsSearch").addEventListener("input", () => { if (signedIn && state) renderNews(); });
  $("newArticleButton").addEventListener("click", () => {
    if (!signedIn || !state || busy || !allowDiscard("articleForm")) return;
    clearEditor();
    $("articleTitle").focus();
  });
  $("cancelEditButton").addEventListener("click", () => {
    if (!signedIn || !allowDiscard("articleForm")) return;
    clearEditor();
  });

  $("newsList").addEventListener("click", (event) => {
    const button = event.target.closest("button[data-id]");
    if (!signedIn || !state || busy || !button) return;
    const article = state.articles.find((item) => item.id === button.dataset.id);
    if (!article) return;
    if (button.dataset.action === "delete") {
      if (editingId === article.id && !allowDiscard("articleForm")) return;
      if (!window.confirm("এই সংবাদ খসড়া থেকে মুছবেন?\n" + article.title)) return;
      state.articles = state.articles.filter((item) => item.id !== article.id);
      if (editingId === article.id) clearEditor();
      renderNews();
      renderCategories();
      persist("সংবাদ খসড়া থেকে মুছে ফেলা হয়েছে।");
      $("newArticleButton").focus();
      return;
    }
    if (!allowDiscard("articleForm")) return;
    clearEditor();
    editingId = article.id;
    $("editorTitle").textContent = "সংবাদ সম্পাদনা করুন";
    $("editingId").textContent = "সংবাদের স্থায়ী পরিচয়: " + article.id;
    for (const [id, key] of [["articleTitle", "title"], ["articleCategory", "category"], ["articleExcerpt", "excerpt"], ["articleImage", "image"], ["articleKind", "kind"], ["articleCaption", "imageCaption"], ["articleCredit", "imageCredit"], ["articleUpdated", "updatedAt"], ["articleVideo", "videoId"], ["articleTitleEn", "titleEn"], ["articleExcerptEn", "excerptEn"]]) $(id).value = article[key] || "";
    $("articleBodyEn").value = (article.bodyEn || []).join("\n\n");
    const authorRoles = ["নিজস্ব প্রতিনিধি", "স্টাফ রিপোর্টার", "নিজস্ব প্রতিবেদক", "সাতক্ষীরা প্রতিনিধি"];
    const matchedRole = authorRoles.find((role) => (article.author || "").startsWith(role + " "));
    $("articleAuthorRole").value = matchedRole || "";
    $("articleAuthor").value = matchedRole ? article.author.slice(matchedRole.length + 1) : (article.author || "");
    $("articleBody").value = article.body.join("\n\n");
    $("articleTags").value = (article.tags || []).join(", ");
    $("articleFeatured").checked = !!article.featured;
    $("articleSample").checked = !!article.sample;
    $("articleSample").disabled = !!article.sample;
    const legacyDate = article.date.replace(/[০-৯]/g, (digit) => String("০১২৩৪৫৬৭৮৯".indexOf(digit)));
    $("articlePublished").value = dhakaInput(article.publishedAt || legacyDate + "T00:00:00+06:00");
    $("editorTitle").focus();
  });

  $("articleForm").addEventListener("submit", (event) => {
    event.preventDefault();
    if (!signedIn || !state || busy || !$("articleForm").reportValidity()) return;
    try {
      const old = state.articles.find((article) => article.id === editingId);
      const article = old ? clone(old) : { id: "news-" + crypto.randomUUID() };
      for (const [id, key] of [["articleTitle", "title"], ["articleCategory", "category"], ["articleExcerpt", "excerpt"]]) article[key] = $(id).value.trim();
      article.author = [$("articleAuthorRole").value, $("articleAuthor").value.trim()].filter(Boolean).join(" ");
      if (!old || $("articleBody").value !== old.body.join("\n\n")) article.body = $("articleBody").value.trim().split(/\n\s*\n/).map((paragraph) => paragraph.trim()).filter(Boolean);
      if (!article.body.length || !article.body.some((paragraph) => paragraph.trim())) throw new Error("মূল সংবাদ লিখুন।");
      if (!old || $("articleTags").value !== (old.tags || []).join(", ")) article.tags = [...new Set($("articleTags").value.split(/[,،，]/).map((tag) => tag.trim()).filter(Boolean))];
      const image = $("articleImage").value.trim();
      if (image && !validImagePath(image)) throw new Error("ছবির নিরাপদ আপেক্ষিক পথ দিন, যেমন assets/news-photo.jpg।");
      if (image) article.image = image; else delete article.image;
      for (const [id, key] of [["articleTitleEn", "titleEn"], ["articleExcerptEn", "excerptEn"], ["articleCaption", "imageCaption"], ["articleCredit", "imageCredit"], ["articleUpdated", "updatedAt"], ["articleVideo", "videoId"]]) { const v = $(id).value.trim(); if (v) article[key] = v; else delete article[key]; }
      const bodyEn = $("articleBodyEn").value.trim().split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean);
      if (bodyEn.length) article.bodyEn = bodyEn; else delete article.bodyEn;
      const kind = $("articleKind").value;
      if (kind) article.kind = kind; else delete article.kind;
      const localTime = $("articlePublished").value;
      const date = new Date((localTime.length === 16 ? localTime + ":00" : localTime) + "+06:00");
      if (!Number.isFinite(date.getTime())) throw new Error("প্রকাশের সঠিক তারিখ ও সময় দিন।");
      if (!old || date.getTime() !== Date.parse(old.publishedAt)) {
        article.publishedAt = date.toISOString().replace(".000Z", "Z");
        article.date = localTime.slice(0, 10).replace(/\d/g, (digit) => "০১২৩৪৫৬৭৮৯"[Number(digit)]);
      }
      article.featured = $("articleFeatured").checked;
      article.sample = !!old?.sample || $("articleSample").checked;
      const next = clone(state);
      if (article.featured) next.articles.forEach((item) => { if (item.featured) item.featured = false; });
      const index = next.articles.findIndex((item) => item.id === editingId);
      if (index < 0) next.articles.unshift(article); else next.articles[index] = article;
      state = validateData(next);
      clearEditor();
      renderNews();
      renderCategories();
      persist("সংবাদ খসড়ায় সংরক্ষণ করা হয়েছে। লাইভ করতে এক্সপোর্ট করে রিপোতে কমিট করুন।");
      $("dashboardStatus").scrollIntoView({ block: "center" });
    } catch (error) { message(error.message, true); $("dashboardStatus").scrollIntoView({ block: "center" }); }
  });

  $("categoryList").addEventListener("click", (event) => {
    const button = event.target.closest("button[data-index]");
    if (!signedIn || !state || busy || !button) return;
    const category = state.categories[Number(button.dataset.index)];
    if (!category) return;
    if (button.dataset.action === "rename") {
      if (!allowDiscard("categoryForm")) return;
      editingCategory = category;
      $("categoryName").value = category;
      $("saveCategoryButton").textContent = "নতুন নাম সংরক্ষণ করুন";
      $("cancelCategoryButton").textContent = "বাতিল করুন";
      dirtyForms.delete("categoryForm");
      $("categoryName").focus();
      return;
    }
    if (state.articles.some((article) => article.category === category)) { message("এই বিভাগে সংবাদ আছে। আগে সংবাদগুলো অন্য বিভাগে নিন।", true); return; }
    if ($("articleCategory").value === category && !allowDiscard("articleForm")) return;
    if (!window.confirm("বিভাগটি মুছবেন? " + category)) return;
    state.categories = state.categories.filter((name) => name !== category);
    if (editingCategory === category) clearCategoryEditor();
    renderCategories();
    persist("বিভাগ মুছে ফেলা হয়েছে।");
    $("categoryName").focus();
  });

  $("categoryForm").addEventListener("submit", (event) => {
    event.preventDefault();
    if (!signedIn || !state || busy) return;
    const name = $("categoryName").value.trim();
    if (!name || name === "সব" || state.categories.some((category) => category === name && category !== editingCategory)) { message("বিভাগের অনন্য নাম লিখুন। ‘সব’ সংরক্ষিত নাম।", true); return; }
    const selected = $("articleCategory").value;
    if (editingCategory !== null) {
      state.categories = state.categories.map((category) => category === editingCategory ? name : category);
      state.articles.forEach((article) => { if (article.category === editingCategory) article.category = name; });
    } else state.categories.push(name);
    renderCategories();
    renderCategoryOptions(selected === editingCategory ? name : selected);
    clearCategoryEditor();
    renderNews();
    persist("বিভাগের তালিকা সংরক্ষণ করা হয়েছে।");
  });
  $("cancelCategoryButton").addEventListener("click", () => { if (signedIn && allowDiscard("categoryForm")) clearCategoryEditor(); });
  $("tickerForm").addEventListener("submit", (event) => {
    event.preventDefault();
    if (!signedIn || !state || busy) return;
    state.ticker = $("tickerItems").value.split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
    $("tickerItems").value = state.ticker.join("\n");
    dirtyForms.delete("tickerForm");
    persist("টিকারের শিরোনাম ও ক্রম সংরক্ষণ করা হয়েছে।");
  });

  $("exportButton").addEventListener("click", () => {
    if (!signedIn || !state || busy) return;
    if (dirtyForms.size) { message("ফর্মে সংরক্ষণ না করা লেখা আছে। আগে সংশ্লিষ্ট সংরক্ষণ বোতাম চাপুন বা ফর্ম খালি করুন, তারপর এক্সপোর্ট করুন।", true); return; }
    try {
      const data = validateData(state);
      const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2) + "\n"], { type: "application/json;charset=utf-8" }));
      const link = document.createElement("a");
      link.href = url;
      link.download = "news.json";
      document.body.appendChild(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 10000);
      message("news.json ডাউনলোডের অনুরোধ করা হয়েছে। রিপোর data/news.json প্রতিস্থাপন করে কমিট করলে পরিবর্তন প্রকাশ হবে।");
    } catch (error) { message("এক্সপোর্ট করা যায়নি। " + error.message, true); }
  });

  $("importFile").addEventListener("change", async () => {
    const file = $("importFile").files[0];
    if (!signedIn || busy || !file) return;
    busy = true;
    setDataEnabled();
    try {
      if (file.size > 5 * 1024 * 1024) throw new Error("সর্বোচ্চ ৫ মেগাবাইটের JSON ফাইল দিন।");
      const data = validateData(JSON.parse((await file.text()).replace(/^\uFEFF/, "")));
      if (!allowDiscard() || (state && !window.confirm("ইমপোর্ট করা ফাইল দিয়ে বর্তমান খসড়া প্রতিস্থাপন করবেন?"))) return;
      installData(data);
      persist("ফাইল যাচাই করে খসড়ায় ইমপোর্ট করা হয়েছে।");
    } catch (error) { message("ইমপোর্ট করা যায়নি; বর্তমান খসড়া বদলানো হয়নি। " + error.message, true); }
    finally { $("importFile").value = ""; busy = false; setDataEnabled(); }
  });

  $("resetButton").addEventListener("click", async () => {
    if (!signedIn || busy || !allowDiscard()) return;
    if (state && !window.confirm("স্থানীয় খসড়া বাদ দিয়ে প্রকাশিত data/news.json আবার আনবেন? প্রয়োজনে আগে এক্সপোর্ট করুন।")) return;
    busy = true;
    setDataEnabled();
    try {
      const data = await fetchPublished();
      installData(data);
      persist("প্রকাশিত ডেটায় ফিরে আসা হয়েছে।");
    } catch { message("প্রকাশিত ডেটা আনা যায়নি; বর্তমান খসড়া বদলানো হয়নি। সংযোগ বা স্থানীয় সার্ভার পরীক্ষা করুন।", true); }
    finally { busy = false; setDataEnabled(); }
  });


  let updatedAdminJsUrl = null;

  $("newPassword").addEventListener("input", () => {
    const value = $("newPassword").value;
    if (!value) { $("passwordStrength").textContent = ""; return; }
    const problems = passwordProblems(value, $("currentPassword").value);
    $("passwordStrength").textContent = problems.length
      ? "আরও লাগবে: " + problems.join(", ") + "।"
      : "পাসওয়ার্ডের শক্তি ঠিক আছে (" + bn(value.length) + " অক্ষর)।";
  });

  $("passwordForm").addEventListener("submit", async (event) => {
    event.preventDefault();
    if (!signedIn) return;
    const status = $("passwordStatus");
    const setStatus = (text, error = false) => { status.textContent = text; status.dataset.error = String(error); };
    $("changePasswordButton").disabled = true;
    setStatus("যাচাই করা হচ্ছে…");
    try {
      const current = $("currentPassword").value;
      const next = $("newPassword").value;
      if (next !== $("confirmPassword").value) throw new Error("নতুন পাসওয়ার্ড দুইবার একই হয়নি। আবার লিখুন।");
      const problems = passwordProblems(next, current);
      if (problems.length) throw new Error("নতুন পাসওয়ার্ডে আরও লাগবে: " + problems.join(", ") + "।");
      if (await sha256Hex(current) !== effectivePasswordHash()) throw new Error("বর্তমান পাসওয়ার্ড সঠিক নয়।");
      const newHash = await sha256Hex(next);
      // Build the replacement admin.js from the currently published file so no
      // other change is lost; only the hash constant is swapped.
      let downloadReady = false;
      try {
        const response = await fetch("admin.js", { cache: "no-store" });
        if (!response.ok) throw new Error("HTTP " + response.status);
        const source = await response.text();
        if (!/EXPECTED_PASSWORD_HASH\s*=\s*"[0-9a-f]{64}"/.test(source)) throw new Error("হ্যাশের জায়গা পাওয়া যায়নি");
        const updated = source.replace(/(EXPECTED_PASSWORD_HASH\s*=\s*")[0-9a-f]{64}(")/, "$1" + newHash + "$2");
        if (updatedAdminJsUrl) URL.revokeObjectURL(updatedAdminJsUrl);
        updatedAdminJsUrl = URL.createObjectURL(new Blob([updated], { type: "text/javascript;charset=utf-8" }));
        downloadReady = true;
      } catch { downloadReady = false; }
      try {
        localStorage.setItem(PASSWORD_OVERRIDE_KEY, JSON.stringify({ hash: newHash, baseHash: EXPECTED_PASSWORD_HASH, changedAt: new Date().toISOString() }));
      } catch { /* Download/hash below still allow the permanent change. */ }
      $("newPasswordHash").value = newHash;
      $("downloadAdminJsButton").disabled = !downloadReady;
      $("passwordResult").hidden = false;
      renderPasswordStatus();
      setStatus(downloadReady
        ? "নতুন পাসওয়ার্ড এই ব্রাউজারে চালু হয়েছে। স্থায়ী করতে নিচের ধাপে নতুন admin.js রিপোতে প্রতিস্থাপন করুন — ততক্ষণ অন্য ডিভাইসে পুরনো পাসওয়ার্ড চলবে।"
        : "নতুন পাসওয়ার্ড এই ব্রাউজারে চালু হয়েছে, কিন্তু admin.js ফাইলটি তৈরি করা যায়নি। নিচের হ্যাশটি কপি করে রিপোর admin.js-এর EXPECTED_PASSWORD_HASH-এ বসিয়ে কমিট করুন — ততক্ষণ অন্য ডিভাইসে পুরনো পাসওয়ার্ড চলবে।");
      $("passwordResult").scrollIntoView({ block: "center" });
    } catch (error) { setStatus(error.message, true); }
    finally {
      $("currentPassword").value = "";
      $("newPassword").value = "";
      $("confirmPassword").value = "";
      $("passwordStrength").textContent = "";
      $("changePasswordButton").disabled = false;
    }
  });

  $("downloadAdminJsButton").addEventListener("click", () => {
    if (!signedIn || !updatedAdminJsUrl) return;
    const link = document.createElement("a");
    link.href = updatedAdminJsUrl;
    link.download = "admin.js";
    document.body.appendChild(link);
    link.click();
    link.remove();
  });

  $("copyHashButton").addEventListener("click", async () => {
    const field = $("newPasswordHash");
    if (!field.value) return;
    try { await navigator.clipboard.writeText(field.value); $("passwordStatus").textContent = "হ্যাশ কপি হয়েছে।"; }
    catch { field.select(); $("passwordStatus").textContent = "হ্যাশটি নির্বাচন করা হয়েছে; কপি করে নিন।"; }
  });

  $("clearPasswordOverrideButton").addEventListener("click", () => {
    if (!signedIn) return;
    if (!window.confirm("এই ব্রাউজারের অস্থায়ী নতুন পাসওয়ার্ড মুছে ফেলবেন? এরপর এই ব্রাউজারেও রিপোর বর্তমান (পুরনো) পাসওয়ার্ড লাগবে।")) return;
    try { localStorage.removeItem(PASSWORD_OVERRIDE_KEY); } catch { /* Nothing else to clear. */ }
    renderPasswordStatus();
    $("passwordStatus").textContent = "অস্থায়ী পাসওয়ার্ড মোছা হয়েছে। এখন এই ব্রাউজারেও রিপোর বর্তমান পাসওয়ার্ড চলবে।";
    $("passwordStatus").dataset.error = "false";
  });

  for (const id of ["articleForm", "categoryForm", "tickerForm"]) {
    for (const type of ["input", "change"]) $(id).addEventListener(type, () => { if (signedIn) dirtyForms.add(id); });
  }
  window.addEventListener("beforeunload", (event) => {
    if ((signedIn && dirtyForms.size) || memoryOnly) { event.preventDefault(); event.returnValue = ""; }
  });
  clearEditor();
  try { if (sessionStorage.getItem(SESSION_KEY) === "1") void showDashboard(); } catch { /* Login remains available. */ }
})();

