// ============================================================
// EsportsIQ India — Frontend Application
// Includes: Vanta.js NET, GSAP animations, procedural mandalas,
// debounced search, skeleton loaders, pagination, empty states,
// optimistic UI bookmarks, Idempotency-Key headers, Argon2id auth
// (JWT kept strictly in memory), async job queue polling, and
// live infrastructure status.
// ============================================================

const state = {
  accessToken: null, // Kept strictly in memory — NEVER localStorage
  user: null,
  page: 1,
  pageSize: 6,
  q: "",
  tier: "All",
  map: "All",
  items: [],
  authTab: "login",
  modalMode: "claim",
  debounceTimer: null,
};

function createIdempotencyKey(prefix = "req") {
  if (window.crypto && typeof window.crypto.randomUUID === "function") {
    return `${prefix}-${window.crypto.randomUUID()}`;
  }
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

function showToast(message, type = "info") {
  const stack = document.getElementById("toastStack");
  if (!stack) return;
  const el = document.createElement("div");
  el.className = `toast ${type}`;
  el.textContent = message;
  stack.appendChild(el);
  setTimeout(() => {
    el.style.opacity = "0";
    el.style.transition = "opacity 0.25s ease";
    setTimeout(() => el.remove(), 260);
  }, 3600);
}

// Fetch helper with client-side timeout budget
async function apiFetch(url, options = {}, timeoutMs = 8000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  const headers = {
    ...(options.headers || {}),
  };
  if (state.accessToken) {
    headers.Authorization = `Bearer ${state.accessToken}`;
  }
  if (options.body && !headers["Content-Type"]) {
    headers["Content-Type"] = "application/json";
  }
  try {
    const res = await fetch(url, { ...options, headers, signal: controller.signal, credentials: "include" });
    return res;
  } finally {
    clearTimeout(timer);
  }
}

// Procedural Vector Mandala Generator
function createMandalaSVG(rings = 5, size = 480) {
  const cx = size / 2;
  const cy = size / 2;
  const parts = [];
  const stroke = "#6e737e";

  [0.14, 0.23, 0.34, 0.45, 0.56, 0.67, 0.78, 0.9, 0.98].forEach((ratio, idx) => {
    const r = (size / 2) * ratio;
    parts.push(`<circle cx="${cx}" cy="${cy}" r="${r.toFixed(1)}" fill="none" stroke="${stroke}" stroke-width="${idx % 2 === 0 ? 1.1 : 0.75}" />`);
  });

  const lotus1Count = 12;
  for (let i = 0; i < lotus1Count; i++) {
    const angle = (360 / lotus1Count) * i;
    parts.push(`<path d="M ${cx} ${cy - size * 0.08} Q ${cx + size * 0.04} ${cy - size * 0.14} ${cx} ${cy - size * 0.18} Q ${cx - size * 0.04} ${cy - size * 0.14} ${cx} ${cy - size * 0.08} Z" fill="none" stroke="${stroke}" stroke-width="0.9" transform="rotate(${angle} ${cx} ${cy})" />`);
  }

  const lotus2Count = 16;
  for (let i = 0; i < lotus2Count; i++) {
    const angle = (360 / lotus2Count) * i;
    parts.push(`<g transform="rotate(${angle} ${cx} ${cy})"><path d="M ${cx} ${cy - size * 0.17} C ${cx + size * 0.045} ${cy - size * 0.22}, ${cx + size * 0.042} ${cy - size * 0.275}, ${cx} ${cy - size * 0.315} C ${cx - size * 0.042} ${cy - size * 0.275}, ${cx - size * 0.045} ${cy - size * 0.22}, ${cx} ${cy - size * 0.17} Z" fill="none" stroke="${stroke}" stroke-width="1" /><circle cx="${cx}" cy="${cy - size * 0.245}" r="${(size * 0.006).toFixed(1)}" fill="${stroke}" /></g>`);
  }

  const archCount = 24;
  for (let i = 0; i < archCount; i++) {
    const angle = (360 / archCount) * i;
    parts.push(`<g transform="rotate(${angle} ${cx} ${cy})"><path d="M ${cx - size * 0.024} ${cy - size * 0.34} Q ${cx} ${cy - size * 0.415} ${cx + size * 0.024} ${cy - size * 0.34}" fill="none" stroke="${stroke}" stroke-width="0.95" /><circle cx="${cx}" cy="${cy - size * 0.382}" r="${(size * 0.0055).toFixed(1)}" fill="none" stroke="${stroke}" stroke-width="0.8" /></g>`);
  }

  const outerCount = 16;
  for (let i = 0; i < outerCount; i++) {
    const angle = (360 / outerCount) * i;
    parts.push(`<g transform="rotate(${angle} ${cx} ${cy})"><path d="M ${cx - size * 0.042} ${cy - size * 0.39} C ${cx - size * 0.048} ${cy - size * 0.445}, ${cx - size * 0.015} ${cy - size * 0.468}, ${cx} ${cy - size * 0.49} C ${cx + size * 0.015} ${cy - size * 0.468}, ${cx + size * 0.048} ${cy - size * 0.445}, ${cx + size * 0.042} ${cy - size * 0.39}" fill="none" stroke="${stroke}" stroke-width="1" /></g>`);
  }

  parts.push(`<circle cx="${cx}" cy="${cy}" r="${(size * 0.025).toFixed(1)}" fill="none" stroke="${stroke}" stroke-width="1.2" />`);
  return `<svg viewBox="0 0 ${size} ${size}" xmlns="http://www.w3.org/2000/svg">${parts.join("")}</svg>`;
}

// Initialize Vanta.js NET background (graceful fallback if WebGL unavailable)
function initVanta() {
  const el = document.getElementById("vanta-bg");
  if (!el || !window.VANTA || !window.VANTA.NET || !window.THREE) return;
  try {
    window.VANTA.NET({
      el,
      THREE: window.THREE,
      mouseControls: true,
      touchControls: false,
      gyroControls: false,
      minHeight: 200.0,
      minWidth: 200.0,
      scale: 1.0,
      scaleMobile: 1.0,
      color: 0xd91e36,
      backgroundColor: 0x070709,
      points: 9.0,
      maxDistance: 21.0,
      spacing: 19.0,
      showDots: true,
    });
  } catch {
    // WebGL unavailable in headless/software environments; CSS glow fallback remains active
  }
}

// Initialize GSAP entrance animations (safe & non-blocking — keeps full visibility)
function initGsap() {
  if (!window.gsap) return;
  const gsap = window.gsap;
  gsap.from(".hero-badge, .hero-headline .headline-line, .hero-description, .hero-ctas, .social-proof", {
    y: 16,
    opacity: 0,
    duration: 0.55,
    stagger: 0.06,
    ease: "power2.out",
    clearProps: "transform,opacity",
  });
  gsap.from(".feature-card", {
    y: 18,
    opacity: 0,
    duration: 0.5,
    stagger: 0.07,
    delay: 0.15,
    ease: "power2.out",
    clearProps: "transform,opacity",
  });
  gsap.to(".bg-sparkle", {
    scale: 1.12,
    opacity: 0.95,
    duration: 2.4,
    repeat: -1,
    yoyo: true,
    ease: "sine.inOut",
  });
}

// Update Auth UI in header
function syncAuthUI() {
  const pill = document.getElementById("userPill");
  const loginBtn = document.getElementById("loginNavBtn");
  const logoutBtn = document.getElementById("logoutBtn");
  if (state.user) {
    pill.hidden = false;
    pill.textContent = `${state.user.display_name || state.user.email} (${(state.user.roles || []).join(", ")})`;
    loginBtn.hidden = true;
    logoutBtn.hidden = false;
  } else {
    pill.hidden = true;
    loginBtn.hidden = false;
    logoutBtn.hidden = true;
  }
}

// Render Skeleton Rows while fetching
function renderSkeletons(count = 6) {
  const body = document.getElementById("lbBody");
  const empty = document.getElementById("lbEmptyState");
  const table = document.getElementById("lbTable");
  if (!body) return;
  empty.hidden = true;
  table.hidden = false;

  body.innerHTML = Array.from({ length: count })
    .map(
      () => `
      <tr aria-hidden="true">
        <td><div class="skeleton-bar" style="width:28px;height:22px"></div></td>
        <td>
          <div class="player-cell">
            <div class="skeleton-bar skeleton-avatar"></div>
            <div style="width:120px">
              <div class="skeleton-bar" style="width:88%;margin-bottom:6px"></div>
              <div class="skeleton-bar" style="width:55%;height:10px"></div>
            </div>
          </div>
        </td>
        <td><div class="skeleton-bar" style="width:110px"></div></td>
        <td><div class="skeleton-bar" style="width:68px;height:22px"></div></td>
        <td><div class="skeleton-bar" style="width:56px"></div></td>
        <td class="num-col"><div class="skeleton-bar" style="width:42px;margin-left:auto"></div></td>
        <td class="num-col"><div class="skeleton-bar" style="width:48px;margin-left:auto"></div></td>
        <td class="num-col"><div class="skeleton-bar" style="width:52px;margin-left:auto"></div></td>
        <td class="action-col"><div class="skeleton-bar" style="width:32px;height:32px;margin:0 auto;border-radius:8px"></div></td>
      </tr>`
    )
    .join("");
}

function escapeHtml(str) {
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function tierClass(tier) {
  if (tier === "Tier 2") return "tier-2";
  if (tier === "Underdog") return "underdog";
  return "";
}

function renderLeaderboardRows(items) {
  const body = document.getElementById("lbBody");
  const empty = document.getElementById("lbEmptyState");
  const table = document.getElementById("lbTable");
  const emptyText = document.getElementById("lbEmptyText");
  if (!body) return;

  if (!items.length) {
    table.hidden = true;
    empty.hidden = false;
    const parts = [];
    if (state.q) parts.push(`"${state.q}"`);
    if (state.tier !== "All") parts.push(state.tier);
    if (state.map !== "All") parts.push(state.map);
    emptyText.textContent = parts.length
      ? `No players matched ${parts.join(" · ")}. Reset filters to browse all registered Indian squads.`
      : "No players are currently ranked for this game.";
    return;
  }

  table.hidden = false;
  empty.hidden = true;

  body.innerHTML = items
    .map(
      (p) => `
      <tr>
        <td><span class="rank-badge ${p.rank <= 3 ? "top" : ""}">#${p.rank}</span></td>
        <td>
          <div class="player-cell">
            <img src="${escapeHtml(p.avatar_url)}" alt="${escapeHtml(p.ign)}" loading="lazy" decoding="async" />
            <div>
              <div class="player-ign">${escapeHtml(p.ign)}</div>
              <div class="player-sub">${escapeHtml(p.display_name)} · ${escapeHtml(p.region)}</div>
            </div>
          </div>
        </td>
        <td>
          <div style="font-weight:600">${escapeHtml(p.team_name)}</div>
          <div class="player-sub">${escapeHtml(p.role_label)}</div>
        </td>
        <td><span class="tier-chip ${tierClass(p.tier)}">${escapeHtml(p.tier)}</span></td>
        <td>${escapeHtml(p.map_specialty)}</td>
        <td class="num-col kd-strong">${Number(p.kd_ratio).toFixed(2)}</td>
        <td class="num-col">${Number(p.finish_contrib).toFixed(1)}%</td>
        <td class="num-col" style="font-weight:700">${Number(p.points).toLocaleString()}</td>
        <td class="action-col">
          <button
            type="button"
            class="bookmark-btn ${p.bookmarked ? "active" : ""}"
            data-bookmark-id="${escapeHtml(p.id)}"
            title="${p.bookmarked ? "Tracked (click to remove)" : "Track player (Optimistic UI)"}"
            aria-pressed="${p.bookmarked ? "true" : "false"}"
          >${p.bookmarked ? "★" : "☆"}</button>
        </td>
      </tr>`
    )
    .join("");

  body.querySelectorAll("[data-bookmark-id]").forEach((btn) => {
    btn.addEventListener("click", () => handleOptimisticBookmark(btn.dataset.bookmarkId));
  });
}

function renderPagination(pagination) {
  const summary = document.getElementById("pageSummary");
  const controls = document.getElementById("pageControls");
  if (!summary || !controls) return;

  if (pagination.total === 0) {
    summary.textContent = "Showing 0 of 0 players";
    controls.innerHTML = "";
    return;
  }

  const start = (pagination.page - 1) * pagination.pageSize + 1;
  const end = Math.min(pagination.total, pagination.page * pagination.pageSize);
  summary.textContent = `Showing ${start}–${end} of ${pagination.total} players`;

  const btns = [];
  btns.push(`<button type="button" class="page-btn" data-page="${pagination.page - 1}" ${!pagination.hasPrev ? "disabled" : ""}>Prev</button>`);
  for (let i = 1; i <= pagination.totalPages; i++) {
    btns.push(`<button type="button" class="page-btn ${i === pagination.page ? "active" : ""}" data-page="${i}">${i}</button>`);
  }
  btns.push(`<button type="button" class="page-btn" data-page="${pagination.page + 1}" ${!pagination.hasNext ? "disabled" : ""}>Next</button>`);
  controls.innerHTML = btns.join("");

  controls.querySelectorAll("[data-page]").forEach((b) => {
    b.addEventListener("click", () => {
      const target = Number(b.dataset.page);
      if (target >= 1 && target <= pagination.totalPages && target !== state.page) {
        state.page = target;
        loadLeaderboard();
      }
    });
  });
}

async function loadLeaderboard(demoDelay = false) {
  renderSkeletons(state.pageSize);
  const params = new URLSearchParams({
    page: String(state.page),
    page_size: String(state.pageSize),
    q: state.q,
    tier: state.tier,
    map: state.map,
  });
  if (demoDelay) params.set("demo_delay", "1");

  const t0 = performance.now();
  try {
    const res = await apiFetch(`/api/v1/leaderboards/bgmi?${params.toString()}`);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    const ms = Math.round(performance.now() - t0);

    state.items = data.items || [];
    renderLeaderboardRows(state.items);
    renderPagination(data.pagination);

    const cacheBadge = document.getElementById("cacheBadge");
    const latencyBadge = document.getElementById("latencyBadge");
    const instanceBadge = document.getElementById("instanceBadge");
    if (cacheBadge) {
      cacheBadge.textContent = `Cache: ${data.cacheStatus} (${data.cacheBackend})`;
      cacheBadge.className = `telemetry-pill ${data.cacheStatus === "HIT" ? "hit" : "miss"}`;
    }
    if (latencyBadge) latencyBadge.textContent = `Latency: ${ms}ms`;
    if (instanceBadge) instanceBadge.textContent = `Node: ${res.headers.get("X-Instance-Id") || "api-1"}`;
  } catch (err) {
    renderLeaderboardRows([]);
    showToast(`Failed to load leaderboard: ${err.message}`, "error");
  }
}

// Optimistic UI bookmark toggle with automatic rollback on failure
async function handleOptimisticBookmark(playerId) {
  const item = state.items.find((p) => p.id === playerId);
  if (!item) return;

  const previous = Boolean(item.bookmarked);
  // 1. Update UI immediately (Optimistic)
  item.bookmarked = !previous;
  renderLeaderboardRows(state.items);

  try {
    const res = await apiFetch(`/api/v1/players/${encodeURIComponent(playerId)}/bookmark`, {
      method: "POST",
      headers: { "Idempotency-Key": createIdempotencyKey("bm") },
    });

    if (!res.ok) {
      // 2. Roll back instantly if server rejected (e.g. 401 not signed in)
      item.bookmarked = previous;
      renderLeaderboardRows(state.items);
      if (res.status === 401) {
        showToast("Sign in first to save tracked players (Optimistic UI rolled back).", "warn");
        openModal("login");
      } else {
        showToast("Could not update bookmark. Rolled back.", "error");
      }
      return;
    }

    const data = await res.json();
    item.bookmarked = data.bookmarked;
    renderLeaderboardRows(state.items);
    showToast(
      data.bookmarked ? `Tracking ${item.ign} (saved to server)` : `Removed ${item.ign} from tracked list`,
      "info"
    );
  } catch {
    item.bookmarked = previous;
    renderLeaderboardRows(state.items);
    showToast("Network error. Optimistic update rolled back.", "error");
  }
}

// Refresh Live Infrastructure Status Panel
async function loadSystemStatus() {
  try {
    const res = await apiFetch("/api/v1/system/status");
    if (!res.ok) return;
    const data = await res.json();
    const cacheEl = document.getElementById("sysCache");
    const breakerEl = document.getElementById("sysBreaker");
    const queueEl = document.getElementById("sysQueue");
    const timeoutEl = document.getElementById("sysTimeout");
    if (cacheEl) cacheEl.textContent = `${data.cache.backend} (${data.cache.stats.hits} hits / ${data.cache.stats.misses} misses)`;
    if (breakerEl) breakerEl.textContent = data.circuitBreakers?.aiCoach?.state || "CLOSED";
    if (queueEl) queueEl.textContent = `${data.queue.depth} pending / ${data.queue.stats.completed} done`;
    if (timeoutEl) timeoutEl.textContent = `${data.resilience.apiTimeoutMs}ms`;
  } catch {
    // Non-fatal
  }
}

// Async Queue Ingestion + Polling
async function pollJob(jobId) {
  const pill = document.getElementById("jobStatusPill");
  const resultText = document.getElementById("jobResultText");
  for (let i = 0; i < 12; i++) {
    await new Promise((r) => setTimeout(r, 350));
    const res = await apiFetch(`/api/v1/jobs/${encodeURIComponent(jobId)}`);
    if (!res.ok) return;
    const job = await res.json();
    if (pill) {
      pill.textContent = job.status;
      pill.className = `job-pill ${job.status === "completed" ? "completed" : ""}`;
    }
    if (job.status === "completed") {
      const s = job.result?.extractedStats || {};
      if (resultText) {
        resultText.textContent = `Processed ${s.map || "Erangel"} match (${s.kills} kills, #${s.placement}, ${s.damage} dmg). Status: pending admin verification.`;
      }
      showToast("Async ingestion job completed!", "info");
      loadSystemStatus();
      return;
    }
    if (job.status === "failed") {
      if (resultText) resultText.textContent = `Failed: ${job.error}`;
      return;
    }
  }
}

// ================================
// Modal & Auth Flow
// ================================
let openModal = () => {};

document.addEventListener("DOMContentLoaded", () => {
  // Mandalas
  const tr = document.getElementById("mandala-top-right");
  const bl = document.getElementById("mandala-bottom-left");
  const ml = document.getElementById("mandala-mid-left");
  if (tr) tr.innerHTML = createMandalaSVG(5, 500);
  if (bl) bl.innerHTML = createMandalaSVG(5, 420);
  if (ml) ml.innerHTML = createMandalaSVG(4, 300);

  // Vanta.js + GSAP
  initVanta();
  initGsap();

  // Ticker Dropdown Toggle + Live Refresh from Redis-cached API
  const tickerBtn = document.getElementById("tickerBtn");
  const tickerDropdown = document.getElementById("tickerDropdown");
  if (tickerBtn && tickerDropdown) {
    tickerBtn.addEventListener("click", async () => {
      const expanded = tickerBtn.getAttribute("aria-expanded") === "true";
      tickerBtn.setAttribute("aria-expanded", String(!expanded));
      tickerDropdown.classList.toggle("open", !expanded);
      if (!expanded) {
        try {
          const res = await apiFetch("/api/v1/scrims/live");
          if (res.ok) {
            const data = await res.json();
            tickerDropdown.innerHTML = (data.items || [])
              .slice(0, 4)
              .map((i) => `<div class="ticker-item"><span class="live-dot"></span><span>${escapeHtml(i.label)}</span></div>`)
              .join("");
          }
        } catch {
          // Keep default static ticker entries
        }
      }
    });
  }

  // Debounced Search (300ms)
  const searchInput = document.getElementById("playerSearch");
  const clearBtn = document.getElementById("searchClear");
  const debounceBadge = document.getElementById("debounceIndicator");
  if (searchInput) {
    searchInput.addEventListener("input", () => {
      const val = searchInput.value.trim();
      if (clearBtn) clearBtn.hidden = val.length === 0;
      if (debounceBadge) debounceBadge.hidden = false;
      clearTimeout(state.debounceTimer);
      state.debounceTimer = setTimeout(() => {
        if (debounceBadge) debounceBadge.hidden = true;
        state.q = val;
        state.page = 1;
        loadLeaderboard();
      }, 300);
    });
  }
  if (clearBtn) {
    clearBtn.addEventListener("click", () => {
      searchInput.value = "";
      clearBtn.hidden = true;
      if (debounceBadge) debounceBadge.hidden = true;
      state.q = "";
      state.page = 1;
      loadLeaderboard();
    });
  }

  // Tier & Map Filters
  const tierFilter = document.getElementById("tierFilter");
  const mapFilter = document.getElementById("mapFilter");
  if (tierFilter) {
    tierFilter.addEventListener("change", () => {
      state.tier = tierFilter.value;
      state.page = 1;
      loadLeaderboard();
    });
  }
  if (mapFilter) {
    mapFilter.addEventListener("change", () => {
      state.map = mapFilter.value;
      state.page = 1;
      loadLeaderboard();
    });
  }

  // Skeleton Preview button
  const skelBtn = document.getElementById("reloadSkeletonBtn");
  if (skelBtn) skelBtn.addEventListener("click", () => loadLeaderboard(true));

  // Empty State Reset Filters button
  const resetBtn = document.getElementById("resetFiltersBtn");
  if (resetBtn) {
    resetBtn.addEventListener("click", () => {
      state.q = "";
      state.tier = "All";
      state.map = "All";
      state.page = 1;
      if (searchInput) searchInput.value = "";
      if (clearBtn) clearBtn.hidden = true;
      if (tierFilter) tierFilter.value = "All";
      if (mapFilter) mapFilter.value = "All";
      loadLeaderboard();
    });
  }

  // Ingest Queue Form
  const ingestForm = document.getElementById("ingestForm");
  if (ingestForm) {
    ingestForm.addEventListener("submit", async (e) => {
      e.preventDefault();
      if (!state.accessToken) {
        showToast("Please sign in to queue a match ingestion job.", "warn");
        openModal("login");
        return;
      }
      const box = document.getElementById("jobStatusBox");
      const pill = document.getElementById("jobStatusPill");
      const idText = document.getElementById("jobIdText");
      const resultText = document.getElementById("jobResultText");
      const payload = {
        matchId: "match-uc-7",
        source: "screenshot",
        map: document.getElementById("ingestMap").value,
        kills: Number(document.getElementById("ingestKills").value || 0),
        placement: Number(document.getElementById("ingestPlacement").value || 1),
      };
      try {
        const res = await apiFetch("/api/v1/matches/ingest", {
          method: "POST",
          headers: { "Idempotency-Key": createIdempotencyKey("ingest") },
          body: JSON.stringify(payload),
        });
        const data = await res.json();
        if (!res.ok) {
          showToast(data.error?.message || "Queue failed", "error");
          return;
        }
        box.hidden = false;
        pill.textContent = data.status;
        pill.className = "job-pill";
        idText.textContent = `Job ${data.jobId.slice(0, 8)}…`;
        resultText.textContent = "Queued on background worker — polling status…";
        pollJob(data.jobId);
      } catch (err) {
        showToast(`Failed to enqueue: ${err.message}`, "error");
      }
    });
  }

  // Refresh Status button
  const refreshStatusBtn = document.getElementById("refreshStatusBtn");
  if (refreshStatusBtn) refreshStatusBtn.addEventListener("click", loadSystemStatus);

  // Logout
  const logoutBtn = document.getElementById("logoutBtn");
  if (logoutBtn) {
    logoutBtn.addEventListener("click", async () => {
      await apiFetch("/api/v1/auth/logout", { method: "POST" });
      state.accessToken = null;
      state.user = null;
      syncAuthUI();
      loadLeaderboard();
      showToast("Signed out safely (refresh token revoked).", "info");
    });
  }

  // Modal Setup
  const backdrop = document.getElementById("modalBackdrop");
  const closeBtn = document.getElementById("modalClose");
  const titleEl = document.getElementById("modalTitle");
  const subEl = document.getElementById("modalSubtitle");
  const tabsEl = document.getElementById("modalTabs");
  const ignGroup = document.getElementById("ignGroup");
  const passwordGroup = document.getElementById("passwordGroup");
  const hintEl = document.getElementById("demoCredHint");
  const errEl = document.getElementById("modalError");
  const submitBtn = document.getElementById("modalSubmit");
  const form = document.getElementById("modalForm");
  const successBox = document.getElementById("modalSuccess");
  const successMsg = document.getElementById("modalSuccessMsg");

  function renderModalMode() {
    errEl.hidden = true;
    form.hidden = false;
    successBox.hidden = true;
    const ignInput = document.getElementById("playerIgn");
    const pwInput = document.getElementById("playerPassword");

    if (state.modalMode === "login") {
      tabsEl.hidden = false;
      passwordGroup.hidden = false;
      pwInput.required = true;
      hintEl.hidden = state.authTab !== "login";
      if (state.authTab === "register") {
        titleEl.textContent = "Create EsportsIQ Account";
        subEl.textContent = "Passwords are hashed server-side with Argon2id.";
        ignGroup.style.display = "flex";
        ignInput.required = true;
        submitBtn.textContent = "Create Account →";
      } else {
        titleEl.textContent = "Sign In";
        subEl.textContent = "Access tokens stay in memory; refresh tokens use HttpOnly cookies.";
        ignGroup.style.display = "none";
        ignInput.required = false;
        submitBtn.textContent = "Sign In →";
      }
    } else if (state.modalMode === "demo") {
      tabsEl.hidden = true;
      passwordGroup.hidden = true;
      pwInput.required = false;
      hintEl.hidden = true;
      ignGroup.style.display = "flex";
      ignInput.required = true;
      titleEl.textContent = "Book a Team Demo";
      subEl.textContent = "Schedule a live walkthrough for your squad manager or tournament org.";
      submitBtn.textContent = "Request Demo →";
    } else {
      tabsEl.hidden = true;
      passwordGroup.hidden = true;
      pwInput.required = false;
      hintEl.hidden = true;
      ignGroup.style.display = "flex";
      ignInput.required = true;
      titleEl.textContent = "Claim Your Player Profile";
      subEl.textContent = "Reserve your verified BGMI analytics dashboard (idempotent request).";
      submitBtn.textContent = "Reserve Profile →";
    }
  }

  openModal = (mode) => {
    state.modalMode = mode;
    if (mode === "login") state.authTab = "login";
    renderModalMode();
    backdrop.classList.add("open");
    backdrop.setAttribute("aria-hidden", "false");
  };

  function closeModal() {
    backdrop.classList.remove("open");
    backdrop.setAttribute("aria-hidden", "true");
  }

  document.querySelectorAll("[data-modal]").forEach((btn) => {
    btn.addEventListener("click", () => openModal(btn.dataset.modal));
  });

  document.querySelectorAll("[data-auth-tab]").forEach((tab) => {
    tab.addEventListener("click", () => {
      state.authTab = tab.dataset.authTab;
      document.querySelectorAll("[data-auth-tab]").forEach((t) => t.classList.toggle("active", t === tab));
      renderModalMode();
    });
  });

  if (closeBtn) closeBtn.addEventListener("click", closeModal);
  if (backdrop) {
    backdrop.addEventListener("click", (e) => {
      if (e.target === backdrop) closeModal();
    });
  }
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") closeModal();
  });

  if (form) {
    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      errEl.hidden = true;
      const ign = document.getElementById("playerIgn").value.trim();
      const email = document.getElementById("playerEmail").value.trim();
      const password = document.getElementById("playerPassword").value;

      try {
        if (state.modalMode === "login") {
          const endpoint = state.authTab === "register" ? "/api/v1/auth/register" : "/api/v1/auth/login";
          const body = state.authTab === "register"
            ? { email, password, display_name: ign }
            : { email, password };
          const res = await apiFetch(endpoint, {
            method: "POST",
            headers: { "Idempotency-Key": createIdempotencyKey("auth") },
            body: JSON.stringify(body),
          });
          const data = await res.json();
          if (!res.ok) {
            errEl.textContent = data.error?.message || "Authentication failed";
            errEl.hidden = false;
            return;
          }
          state.accessToken = data.accessToken;
          state.user = data;
          syncAuthUI();
          closeModal();
          loadLeaderboard();
          showToast(`Signed in as ${data.display_name} (${data.roles.join(", ")})`, "info");
          return;
        }

        const res = await apiFetch("/api/v1/partnership-enquiries", {
          method: "POST",
          headers: { "Idempotency-Key": createIdempotencyKey("enq") },
          body: JSON.stringify({ ign, email, type: state.modalMode === "demo" ? "demo" : "claim" }),
        });
        const data = await res.json();
        if (!res.ok) {
          errEl.textContent = data.error?.message || "Submission failed";
          errEl.hidden = false;
          return;
        }
        form.hidden = true;
        successBox.hidden = false;
        successMsg.textContent =
          state.modalMode === "demo"
            ? `Demo request saved for ${ign}! Our team will reach out within 24 hours.`
            : `Profile reserved for ${ign}! Check ${email} for your invite.`;
      } catch (err) {
        errEl.textContent = err.message || "Network error";
        errEl.hidden = false;
      }
    });
  }

  // Ultra-subtle mouse parallax tilt on tablet (preserves exact base angle)
  const tablet = document.getElementById("dashboardTilt");
  const heroVisual = document.querySelector(".hero-visual");
  if (tablet && heroVisual && window.matchMedia("(min-width: 981px)").matches) {
    const baseY = -12.5;
    const baseX = 1.2;
    heroVisual.addEventListener("mousemove", (e) => {
      const rect = heroVisual.getBoundingClientRect();
      const px = (e.clientX - rect.left) / rect.width - 0.5;
      const py = (e.clientY - rect.top) / rect.height - 0.5;
      tablet.style.transform = `rotateY(${(baseY + px * 3.0).toFixed(2)}deg) rotateX(${(baseX - py * 2.4).toFixed(2)}deg) rotateZ(0.4deg)`;
    });
    heroVisual.addEventListener("mouseleave", () => {
      tablet.style.transform = `rotateY(${baseY}deg) rotateX(${baseX}deg) rotateZ(0.4deg)`;
    });
  }

  // Load initial data
  syncAuthUI();
  loadLeaderboard();
  loadSystemStatus();
  initAiCoachHub();
  initLiquidUI();
});

// ==========================================================
// Liquid Glass Navbar Sliding Pill + Button Specular Physics
// ==========================================================
function initLiquidUI() {
  const header = document.getElementById("siteHeader");
  const navShell = document.querySelector(".liquid-nav-shell");
  const nav = document.getElementById("liquidNav");
  const pill = document.getElementById("navLiquidPill");

  // Scroll-reactive floating liquid glass header
  if (header) {
    const onScroll = () => {
      header.classList.toggle("scrolled", window.scrollY > 24);
    };
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
  }

  // Navbar caustic spotlight following mouse
  if (navShell) {
    navShell.addEventListener("mousemove", (e) => {
      const rect = navShell.getBoundingClientRect();
      navShell.style.setProperty("--nav-lx", `${(e.clientX - rect.left).toFixed(1)}px`);
      navShell.style.setProperty("--nav-ly", `${(e.clientY - rect.top).toFixed(1)}px`);
    });
  }

  // Sliding liquid pill indicator inside nav
  if (nav && pill) {
    const links = Array.from(nav.querySelectorAll("a"));
    let activeLink = links[1] || links[0]; // Highlight AI Coach by default on hover/return

    const movePill = (el) => {
      if (!el) return;
      const navRect = nav.getBoundingClientRect();
      const elRect = el.getBoundingClientRect();
      pill.style.width = `${elRect.width.toFixed(1)}px`;
      pill.style.transform = `translateX(${(elRect.left - navRect.left - 5).toFixed(1)}px)`;
      pill.style.opacity = "1";
    };

    links.forEach((link) => {
      link.addEventListener("mouseenter", () => movePill(link));
      link.addEventListener("click", () => {
        activeLink = link;
        links.forEach((l) => l.classList.toggle("active", l === link));
        movePill(link);
      });
    });

    nav.addEventListener("mouseleave", () => {
      const current = links.find((l) => l.classList.contains("active"));
      if (current) {
        movePill(current);
      } else {
        pill.style.opacity = "0";
      }
    });

    // Subtle initial active marker when scrolled or resized
    window.addEventListener("resize", () => {
      if (activeLink && activeLink.classList.contains("active")) movePill(activeLink);
    });
  }

  // Molten liquid button specular spotlight + droplet click ripple
  const liquidButtons = document.querySelectorAll(
    ".btn-claim, .btn-primary-gradient, .btn-secondary-glass, .btn-skeleton-demo"
  );
  liquidButtons.forEach((btn) => {
    btn.addEventListener("mousemove", (e) => {
      const rect = btn.getBoundingClientRect();
      const x = ((e.clientX - rect.left) / rect.width) * 100;
      const y = ((e.clientY - rect.top) / rect.height) * 100;
      btn.style.setProperty("--lx", `${x.toFixed(1)}%`);
      btn.style.setProperty("--ly", `${y.toFixed(1)}%`);
    });

    btn.addEventListener("click", (e) => {
      const rect = btn.getBoundingClientRect();
      const ripple = document.createElement("span");
      const size = Math.max(rect.width, rect.height) * 0.65;
      ripple.className = "liquid-ripple";
      ripple.style.width = `${size}px`;
      ripple.style.height = `${size}px`;
      ripple.style.left = `${e.clientX - rect.left}px`;
      ripple.style.top = `${e.clientY - rect.top}px`;
      btn.appendChild(ripple);
      setTimeout(() => ripple.remove(), 650);
    });
  });
}

// ==========================================================
// EsportsIQ Multi-Agent AI Coach & Virtual Team Manager UI
// ==========================================================
function initAiCoachHub() {
  const tabs = document.querySelectorAll("[data-coach-tab]");
  const panels = document.querySelectorAll(".coach-panel");

  tabs.forEach((tab) => {
    tab.addEventListener("click", () => {
      const target = tab.dataset.coachTab;
      tabs.forEach((t) => t.classList.toggle("active", t === tab));
      panels.forEach((p) => p.classList.toggle("active", p.id === `coach-panel-${target}`));
      if (target === "replay") loadReplayReview();
      if (target === "training") loadTrainingCentre();
      if (target === "team") {
        // Ensure lazy-loaded avatars decode immediately once the tab is visible
        document.querySelectorAll("#teamRosterBody img").forEach((img) => {
          img.removeAttribute("loading");
        });
        loadTeamManager();
      }
      if (target === "whatif") runWhatIf();
    });
  });

  // Preload interactive modules so switching tabs feels instant
  loadReplayReview();
  loadTrainingCentre();
  loadTeamManager();
  runWhatIf();

  // Coach Chat form
  const chatForm = document.getElementById("coachChatForm");
  const chatInput = document.getElementById("coachChatInput");
  if (chatForm && chatInput) {
    chatForm.addEventListener("submit", async (e) => {
      e.preventDefault();
      const msg = chatInput.value.trim();
      if (!msg) return;
      chatInput.value = "";
      await sendCoachMessage(msg);
    });
  }

  document.querySelectorAll("[data-prompt]").forEach((btn) => {
    btn.addEventListener("click", () => {
      sendCoachMessage(btn.dataset.prompt);
    });
  });

  // What-If Simulator form
  const rotSlider = document.getElementById("whatIfRotation");
  const rotLabel = document.getElementById("rotationValLabel");
  if (rotSlider && rotLabel) {
    rotSlider.addEventListener("input", () => {
      rotLabel.textContent = `${rotSlider.value}s`;
    });
  }
  const whatIfForm = document.getElementById("whatIfForm");
  if (whatIfForm) {
    whatIfForm.addEventListener("submit", (e) => {
      e.preventDefault();
      runWhatIf();
    });
  }
}

async function sendCoachMessage(text) {
  const container = document.getElementById("coachChatMessages");
  if (!container) return;

  const userDiv = document.createElement("div");
  userDiv.className = "chat-msg user";
  userDiv.textContent = text;
  container.appendChild(userDiv);

  const thinkingDiv = document.createElement("div");
  thinkingDiv.className = "chat-msg assistant";
  thinkingDiv.innerHTML = `<div class="chat-msg-head"><span class="agent-badge">Master Coach</span><span class="evidence-badge">Routing agents…</span></div><div class="skeleton-bar" style="width:72%"></div>`;
  container.appendChild(thinkingDiv);
  container.scrollTop = container.scrollHeight;

  try {
    const res = await apiFetch("/api/v1/coach/chat", {
      method: "POST",
      body: JSON.stringify({ message: text, playerId: "plr-1", teamId: "team-elite", matchId: "match-uc-7" }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error?.message || "Coach error");

    const agentsText = (data.agentsInvoked || []).join(" · ");
    const toolsText = (data.toolsInvoked || []).slice(0, 3).join(", ");
    const obsHtml = (data.observations || []).map((o) => `<li>${escapeHtml(o)}</li>`).join("");
    const recHtml = (data.recommendations || []).map((r) => `<li>${escapeHtml(r)}</li>`).join("");

    thinkingDiv.innerHTML = `
      <div class="chat-msg-head">
        <span class="agent-badge">${escapeHtml(agentsText || "Master Coach")}</span>
        <span class="evidence-badge">${escapeHtml(data.evidence?.validatedBy || "Evidence Engine")}</span>
        ${data.needsVideoConfirmation ? `<span class="video-warn-badge">Needs video confirmation</span>` : ""}
      </div>
      <p><strong>${escapeHtml(data.headline || "Coach Response")}</strong></p>
      <p style="margin-top:4px">${escapeHtml(data.answer).replace(/\*\*(.*?)\*\*/g, "<strong>$1</strong>")}</p>
      ${obsHtml ? `<ul class="replay-list" style="margin-top:8px">${obsHtml}</ul>` : ""}
      ${recHtml ? `<div class="replay-subhead" style="margin:8px 0 4px">Next Actions</div><ul class="replay-list">${recHtml}</ul>` : ""}
      <div class="player-sub" style="margin-top:8px">Tools called: ${escapeHtml(toolsText)}</div>
      <div class="chat-feedback-row">
        <span>Rate advice:</span>
        ${[1, 2, 3, 4, 5].map((n) => `<button type="button" class="fb-star" data-fb-rating="${n}" data-fb-msg="${escapeHtml(data.messageId || "")}">${n}★</button>`).join("")}
      </div>
    `;

    thinkingDiv.querySelectorAll(".fb-star").forEach((b) => {
      b.addEventListener("click", async () => {
        const rating = Number(b.dataset.fbRating);
        const messageId = b.dataset.fbMsg || null;
        thinkingDiv.querySelectorAll(".fb-star").forEach((x) => x.classList.toggle("active", Number(x.dataset.fbRating) <= rating));
        await apiFetch("/api/v1/coach/feedback", {
          method: "POST",
          body: JSON.stringify({ messageId, rating, feedback: "Submitted from Coach Chat UI" }),
        });
        showToast(`Feedback (${rating}/5) saved to Player Memory loop.`, "info");
      });
    });
  } catch (err) {
    thinkingDiv.innerHTML = `<p style="color:#ff8c9c">Could not reach AI Coach: ${escapeHtml(err.message)}</p>`;
  }
  container.scrollTop = container.scrollHeight;
}

async function loadReplayReview() {
  try {
    const res = await apiFetch("/api/v1/coach/gameplay-review/match-uc-7");
    if (!res.ok) return;
    const data = await res.json();
    const ev = (data.events || [])[0];
    if (!ev) return;

    document.getElementById("replayTitle").textContent = `Detected situation: ${ev.situation_title}`;
    document.getElementById("replayTimestamp").textContent = ev.timestamp_label;
    document.getElementById("replayMeta").textContent = `Match: BGMI · Event: ${ev.stage} · Example timestamp: ${ev.timestamp_label}`;
    document.getElementById("replayWeakness").textContent = ev.weakness_tag;
    document.getElementById("replayObservations").innerHTML = ev.observations.map((o) => `<li>${escapeHtml(o)}</li>`).join("");
    document.getElementById("replayRecommendations").innerHTML = ev.recommendations.map((r) => `<li>${escapeHtml(r)}</li>`).join("");
  } catch {
    // Non-fatal
  }
}

async function loadTrainingCentre() {
  try {
    const res = await apiFetch("/api/v1/coach/training-progress/plr-1");
    if (!res.ok) return;
    const data = await res.json();

    const skillsEl = document.getElementById("skillBarsContainer");
    if (skillsEl) {
      skillsEl.innerHTML = (data.skills || [])
        .map((s) => {
          const isWeak = s.score < 50;
          return `
            <div class="skill-bar-row">
              <div class="skill-bar-head">
                <strong>${escapeHtml(s.skill_name)}</strong>
                <span>${Math.round(s.score)}/100 <small style="color:#8f95a0">(${Math.round(s.confidence * 100)}% conf.)</small></span>
              </div>
              <div class="skill-track">
                <div class="skill-fill ${isWeak ? "weak" : ""}" style="width:${Math.min(100, s.score)}%"></div>
              </div>
            </div>`;
        })
        .join("");
    }

    const pill = document.getElementById("trainingCompletionPill");
    if (pill) pill.textContent = `${data.completedCount}/${data.totalCount} Done (${data.completionPct}%)`;

    const listEl = document.getElementById("trainingChecklist");
    if (listEl) {
      listEl.innerHTML = (data.activities || [])
        .map(
          (a) => `
          <div class="drill-item ${a.completed ? "done" : ""}" data-drill-id="${escapeHtml(a.id)}" role="button" tabindex="0">
            <div class="drill-left">
              <span class="drill-check">${a.completed ? "✓" : ""}</span>
              <div>
                <div class="drill-day">${escapeHtml(a.day_label)} · ${escapeHtml(a.target_skill)}</div>
                <div class="drill-name">${escapeHtml(a.activity_name)}</div>
              </div>
            </div>
            <span class="drill-meta">${a.duration_minutes}m</span>
          </div>`
        )
        .join("");

      listEl.querySelectorAll("[data-drill-id]").forEach((row) => {
        row.addEventListener("click", async () => {
          const wasDone = row.classList.contains("done");
          row.classList.toggle("done", !wasDone);
          row.querySelector(".drill-check").textContent = !wasDone ? "✓" : "";
          try {
            const r = await apiFetch(`/api/v1/coach/training/${encodeURIComponent(row.dataset.drillId)}/toggle`, {
              method: "PATCH",
            });
            if (!r.ok) throw new Error("Update failed");
            loadTrainingCentre();
            showToast(!wasDone ? "Drill completed & saved to Player Memory!" : "Drill marked pending.", "info");
          } catch {
            row.classList.toggle("done", wasDone);
            row.querySelector(".drill-check").textContent = wasDone ? "✓" : "";
            showToast("Could not update drill. Rolled back.", "error");
          }
        });
      });
    }

    const memEl = document.getElementById("playerMemoryList");
    if (memEl) {
      memEl.innerHTML = (data.memory || [])
        .slice(0, 4)
        .map(
          (m) => `
          <div class="mem-item">
            <strong>${escapeHtml(m.week_label)} · ${escapeHtml(m.category)}:</strong> ${escapeHtml(m.summary)}
            ${m.delta_note ? `<span style="color:#ff6b80"> (${escapeHtml(m.delta_note)})</span>` : ""}
          </div>`
        )
        .join("");
    }
  } catch {
    // Non-fatal
  }
}

async function loadTeamManager() {
  try {
    const res = await apiFetch("/api/v1/coach/team-chemistry/team-elite");
    if (!res.ok) return;
    const data = await res.json();

    const scoreEl = document.getElementById("chemBigScore");
    if (scoreEl) scoreEl.textContent = `${data.chemistryIndex}/100`;

    const rosterEl = document.getElementById("teamRosterBody");
    if (rosterEl) {
      rosterEl.innerHTML = (data.members || [])
        .map(
          (m) => `
          <tr>
            <td>
              <div class="player-cell">
                <img src="${escapeHtml(m.avatar_url)}" alt="${escapeHtml(m.ign)}" loading="lazy" decoding="async" />
                <div>
                  <div class="player-ign">${escapeHtml(m.ign)}</div>
                  <div class="player-sub">${escapeHtml(m.display_name)}</div>
                </div>
              </div>
            </td>
            <td>${escapeHtml(m.strongest_area)}</td>
            <td><span class="tier-chip">${escapeHtml(m.suggested_role)}</span></td>
            <td class="kd-strong">${Number(m.kd_ratio).toFixed(2)}</td>
            <td><span class="evidence-badge">${m.approved ? "Approved" : "Pending"}</span></td>
          </tr>`
        )
        .join("");
    }

    const barsEl = document.getElementById("chemBreakdown");
    if (barsEl && data.breakdown) {
      barsEl.innerHTML = Object.values(data.breakdown)
        .map(
          (b) => `
          <div class="skill-bar-row">
            <div class="skill-bar-head">
              <strong>${escapeHtml(b.label)} <small style="color:#8f95a0">(${b.weight}%)</small></strong>
              <span>${b.score}/100</span>
            </div>
            <div class="skill-track"><div class="skill-fill" style="width:${b.score}%"></div></div>
          </div>`
        )
        .join("");
    }

    const pracEl = document.getElementById("practiceSessionsList");
    if (pracEl) {
      pracEl.innerHTML = (data.sessions || [])
        .map(
          (s) => `
          <div class="practice-item">
            <div>
              <strong style="color:#f5f6f8">${escapeHtml(s.session_title)}</strong>
              <div class="player-sub">${escapeHtml(s.session_type)} · ${s.duration_minutes} mins</div>
            </div>
            <span class="evidence-badge">${escapeHtml(s.status)}</span>
          </div>`
        )
        .join("");
    }
  } catch {
    // Non-fatal
  }
}

async function runWhatIf() {
  const scenario = document.getElementById("whatIfScenario")?.value || "earlier_rotation";
  const rotationDeltaSec = Number(document.getElementById("whatIfRotation")?.value || 45);
  const out = document.getElementById("whatIfResult");
  if (!out) return;

  try {
    const res = await apiFetch("/api/v1/coach/what-if", {
      method: "POST",
      body: JSON.stringify({ playerId: "plr-1", scenario, rotationDeltaSec }),
    });
    if (!res.ok) return;
    const data = await res.json();
    const deltaSign = data.projected.pointsDelta >= 0 ? "+" : "";
    out.innerHTML = `
      <div class="whatif-metric">
        <span>Current Baseline (${escapeHtml(data.ign)})</span>
        <strong>${data.baseline.points.toLocaleString()} pts</strong>
        <div class="player-sub" style="margin-top:4px">K/D ${data.baseline.kd} · Survival ${data.baseline.survivalComponent}</div>
      </div>
      <div class="whatif-metric highlight">
        <span>Estimated Projection</span>
        <strong class="cherry-text">${data.projected.points.toLocaleString()} pts (${deltaSign}${data.projected.pointsDelta})</strong>
        <div class="player-sub" style="margin-top:4px">Rank shift estimate: ${escapeHtml(data.projected.estimatedRankShift)}</div>
      </div>
      <div class="whatif-metric">
        <span>Historical Basis</span>
        <strong style="font-size:15px">${escapeHtml(data.label)}</strong>
        <div class="player-sub" style="margin-top:4px">${escapeHtml(data.rationale)}</div>
      </div>
    `;
  } catch {
    // Non-fatal
  }
}
