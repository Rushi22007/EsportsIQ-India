// ============================================================
// EsportsIQ India — Shared Utilities, Liquid UI, Vanta, GSAP & Auth
// ============================================================

window.EsportsIQ = window.EsportsIQ || {
  accessToken: null, // Kept in memory only — NEVER localStorage
  user: null,
};

function createIdempotencyKey(prefix = "req") {
  if (window.crypto && typeof window.crypto.randomUUID === "function") {
    return `${prefix}-${window.crypto.randomUUID()}`;
  }
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

function escapeHtml(str) {
  return String(str ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function validatePasswordPolicy(password) {
  const pw = String(password || "");
  return {
    minLength: pw.length >= 8,
    uppercase: /[A-Z]/.test(pw),
    lowercase: /[a-z]/.test(pw),
    number: /\d/.test(pw),
    symbol: /[^A-Za-z0-9]/.test(pw),
    get valid() {
      return this.minLength && this.uppercase && this.lowercase && this.number && this.symbol;
    },
  };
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

async function apiFetch(url, options = {}, timeoutMs = 8000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  const headers = { ...(options.headers || {}) };
  if (window.EsportsIQ.accessToken) {
    headers.Authorization = `Bearer ${window.EsportsIQ.accessToken}`;
  }
  if (options.body && !headers["Content-Type"]) {
    headers["Content-Type"] = "application/json";
  }
  try {
    return await fetch(url, { ...options, headers, signal: controller.signal, credentials: "include" });
  } finally {
    clearTimeout(timer);
  }
}

async function restoreSessionFromCookie() {
  if (sessionStorage.getItem("esportsiq_has_session") !== "1") {
    syncAuthUI();
    return;
  }
  try {
    const res = await apiFetch("/api/v1/auth/refresh", { method: "POST" });
    if (res.ok) {
      const data = await res.json();
      window.EsportsIQ.accessToken = data.accessToken;
      window.EsportsIQ.user = data;
    } else {
      sessionStorage.removeItem("esportsiq_has_session");
    }
  } catch {
    // No active session cookie
  }
  syncAuthUI();
}

function syncAuthUI() {
  const pill = document.getElementById("userPill");
  const loginBtn = document.getElementById("loginNavBtn");
  document.querySelectorAll(".feature-card, .pd-panel, .ops-card, .level-card").forEach((card) => {
    card.addEventListener("mousemove", (e) => {
      const rect = card.getBoundingClientRect();
      card.style.setProperty("--hx", `${(e.clientX - rect.left).toFixed(1)}px`);
      card.style.setProperty("--hy", `${(e.clientY - rect.top).toFixed(1)}px`);
    });
  });

  const logoutBtn = document.getElementById("logoutBtn");
  const user = window.EsportsIQ.user;
  if (user && pill) {
    pill.hidden = false;
    pill.textContent = `${user.display_name || user.email} (${(user.roles || []).join(", ")})`;
    if (loginBtn) loginBtn.hidden = true;
    if (logoutBtn) logoutBtn.hidden = false;
  } else {
    if (pill) pill.hidden = true;
    if (loginBtn) loginBtn.hidden = false;
    if (logoutBtn) logoutBtn.hidden = true;
  }
}

function createMandalaSVG(rings = 5, size = 480) {
  const cx = size / 2;
  const cy = size / 2;
  const parts = [];
  const stroke = "#6e737e";

  [0.14, 0.23, 0.34, 0.45, 0.56, 0.67, 0.78, 0.9, 0.98].forEach((ratio, idx) => {
    const r = (size / 2) * ratio;
    parts.push(`<circle cx="${cx}" cy="${cy}" r="${r.toFixed(1)}" fill="none" stroke="${stroke}" stroke-width="${idx % 2 === 0 ? 1.1 : 0.75}" />`);
  });

  for (let i = 0; i < 12; i++) {
    const angle = (360 / 12) * i;
    parts.push(`<path d="M ${cx} ${cy - size * 0.08} Q ${cx + size * 0.04} ${cy - size * 0.14} ${cx} ${cy - size * 0.18} Q ${cx - size * 0.04} ${cy - size * 0.14} ${cx} ${cy - size * 0.08} Z" fill="none" stroke="${stroke}" stroke-width="0.9" transform="rotate(${angle} ${cx} ${cy})" />`);
  }
  for (let i = 0; i < 16; i++) {
    const angle = (360 / 16) * i;
    parts.push(`<g transform="rotate(${angle} ${cx} ${cy})"><path d="M ${cx} ${cy - size * 0.17} C ${cx + size * 0.045} ${cy - size * 0.22}, ${cx + size * 0.042} ${cy - size * 0.275}, ${cx} ${cy - size * 0.315} C ${cx - size * 0.042} ${cy - size * 0.275}, ${cx - size * 0.045} ${cy - size * 0.22}, ${cx} ${cy - size * 0.17} Z" fill="none" stroke="${stroke}" stroke-width="1" /></g>`);
  }
  for (let i = 0; i < 24; i++) {
    const angle = (360 / 24) * i;
    parts.push(`<g transform="rotate(${angle} ${cx} ${cy})"><path d="M ${cx - size * 0.024} ${cy - size * 0.34} Q ${cx} ${cy - size * 0.415} ${cx + size * 0.024} ${cy - size * 0.34}" fill="none" stroke="${stroke}" stroke-width="0.95" /></g>`);
  }
  return `<svg viewBox="0 0 ${size} ${size}" xmlns="http://www.w3.org/2000/svg">${parts.join("")}</svg>`;
}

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
    // WebGL unavailable in headless/software environments
  }
}

function initLiquidUI() {
  const header = document.getElementById("siteHeader");
  const navShell = document.querySelector(".liquid-nav-shell");
  const nav = document.getElementById("liquidNav");
  const pill = document.getElementById("navLiquidPill");

  if (header) {
    const onScroll = () => header.classList.toggle("scrolled", window.scrollY > 20);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
  }

  if (navShell) {
    navShell.addEventListener("mousemove", (e) => {
      const rect = navShell.getBoundingClientRect();
      navShell.style.setProperty("--nav-lx", `${(e.clientX - rect.left).toFixed(1)}px`);
      navShell.style.setProperty("--nav-ly", `${(e.clientY - rect.top).toFixed(1)}px`);
    });
  }

  if (nav && pill) {
    const links = Array.from(nav.querySelectorAll("a"));
    const movePill = (el) => {
      if (!el) return;
      const navRect = nav.getBoundingClientRect();
      const elRect = el.getBoundingClientRect();
      pill.style.width = `${elRect.width.toFixed(1)}px`;
      pill.style.transform = `translateX(${(elRect.left - navRect.left - 5).toFixed(1)}px)`;
      pill.style.opacity = "1";
    };

    const active = links.find((l) => l.classList.contains("active"));
    if (active) setTimeout(() => movePill(active), 40);

    links.forEach((link) => {
      link.addEventListener("mouseenter", () => movePill(link));
    });

    nav.addEventListener("mouseleave", () => {
      const current = links.find((l) => l.classList.contains("active"));
      if (current) movePill(current);
      else pill.style.opacity = "0";
    });

    window.addEventListener("resize", () => {
      const current = links.find((l) => l.classList.contains("active"));
      if (current) movePill(current);
    });
  }

  document.querySelectorAll(".btn-claim, .btn-primary-gradient, .btn-secondary-glass, .btn-skeleton-demo").forEach((btn) => {
    btn.addEventListener("mousemove", (e) => {
      const rect = btn.getBoundingClientRect();
      btn.style.setProperty("--lx", `${(((e.clientX - rect.left) / rect.width) * 100).toFixed(1)}%`);
      btn.style.setProperty("--ly", `${(((e.clientY - rect.top) / rect.height) * 100).toFixed(1)}%`);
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

  document.querySelectorAll(".feature-card, .pd-panel, .ops-card, .level-card").forEach((card) => {
    card.addEventListener("mousemove", (e) => {
      const rect = card.getBoundingClientRect();
      card.style.setProperty("--hx", `${(e.clientX - rect.left).toFixed(1)}px`);
      card.style.setProperty("--hy", `${(e.clientY - rect.top).toFixed(1)}px`);
    });
  });

  const logoutBtn = document.getElementById("logoutBtn");
  if (logoutBtn) {
    logoutBtn.addEventListener("click", async () => {
      await apiFetch("/api/v1/auth/logout", { method: "POST" });
      sessionStorage.removeItem("esportsiq_has_session");
      window.EsportsIQ.accessToken = null;
      window.EsportsIQ.user = null;
      syncAuthUI();
      showToast("Signed out safely.", "info");
    });
  }
}

document.addEventListener("DOMContentLoaded", () => {
  const tr = document.getElementById("mandala-top-right");
  const bl = document.getElementById("mandala-bottom-left");
  const ml = document.getElementById("mandala-mid-left");
  if (tr) tr.innerHTML = createMandalaSVG(5, 500);
  if (bl) bl.innerHTML = createMandalaSVG(5, 420);
  if (ml) ml.innerHTML = createMandalaSVG(4, 300);

  initVanta();
  initLiquidUI();
  restoreSessionFromCookie();
  initCookieBanner();
});

function initCookieBanner() {
  const banner = document.getElementById("cookieBanner");
  if (!banner) return;
  if (localStorage.getItem("esportsiq_cookie_consent") === "1") return;
  banner.hidden = false;

  const dismiss = () => {
    localStorage.setItem("esportsiq_cookie_consent", "1");
    banner.hidden = true;
  };
  document.getElementById("cookieAcceptBtn")?.addEventListener("click", dismiss);
  document.getElementById("cookieDismissBtn")?.addEventListener("click", dismiss);
}
