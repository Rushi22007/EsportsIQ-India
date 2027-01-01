document.addEventListener("DOMContentLoaded", () => {
  const params = new URLSearchParams(window.location.search);
  let mode = params.get("mode") === "register" ? "register" : "login";

  const tabs = document.querySelectorAll("[data-auth-mode]");
  const titleEl = document.getElementById("authTitle");
  const ignGroup = document.getElementById("ignFieldGroup");
  const ignInput = document.getElementById("authIgn");
  const emailInput = document.getElementById("authEmail");
  const pwInput = document.getElementById("authPassword");
  const submitBtn = document.getElementById("authSubmitBtn");
  const errEl = document.getElementById("authError");
  const form = document.getElementById("authForm");
  const pwToggle = document.getElementById("pwToggle");

  function renderMode() {
    errEl.hidden = true;
    tabs.forEach((t) => t.classList.toggle("active", t.dataset.authMode === mode));
    if (mode === "register") {
      titleEl.textContent = "Create Your Player Profile";
      ignGroup.hidden = false;
      ignInput.required = true;
      submitBtn.textContent = "CREATE PROFILE & ENTER →";
    } else {
      titleEl.textContent = "Login to Your Profile";
      ignGroup.hidden = true;
      ignInput.required = false;
      submitBtn.textContent = "ACCESS DASHBOARD →";
    }
  }

  tabs.forEach((t) => {
    t.addEventListener("click", () => {
      mode = t.dataset.authMode;
      renderMode();
    });
  });

  pwToggle?.addEventListener("click", () => {
    const isPw = pwInput.type === "password";
    pwInput.type = isPw ? "text" : "password";
    pwToggle.textContent = isPw ? "🙈" : "👁";
  });

  document.getElementById("demoPlayerFillBtn")?.addEventListener("click", () => {
    mode = "login";
    renderMode();
    emailInput.value = "slayer@esportsiq.in";
    pwInput.value = "SlayerPass#2027";
    showToast("Demo Player credentials filled.", "info");
  });

  document.getElementById("demoAdminFillBtn")?.addEventListener("click", () => {
    mode = "login";
    renderMode();
    emailInput.value = "admin@esportsiq.in";
    pwInput.value = "AdminGuard#2027";
    showToast("Demo Admin credentials filled.", "info");
  });

  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    errEl.hidden = true;
    const email = emailInput.value.trim();
    const password = pwInput.value;
    const display_name = ignInput.value.trim();

    if (mode === "register" && !validatePasswordPolicy(password).valid) {
      errEl.textContent = "Please enter a stronger password.";
      errEl.hidden = false;
      return;
    }

    const endpoint = mode === "register" ? "/api/v1/auth/register" : "/api/v1/auth/login";
    const body = mode === "register" ? { email, password, display_name } : { email, password };

    try {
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
      sessionStorage.setItem("esportsiq_has_session", "1");
      window.EsportsIQ.accessToken = data.accessToken;
      window.EsportsIQ.user = data;
      showToast(`Welcome ${data.display_name}! Redirecting to Player Dashboard…`, "info");
      setTimeout(() => {
        window.location.href = "/player-dashboard";
      }, 450);
    } catch (err) {
      errEl.textContent = err.message || "Network error";
      errEl.hidden = false;
    }
  });

  renderMode();
});
