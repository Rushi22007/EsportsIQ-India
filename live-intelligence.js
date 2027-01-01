let activeSessionId = null;
let eventSource = null;
const renderedFrames = new Set();

function appendLiveEvent(text, isWarn = false) {
  const feed = document.getElementById("liveEventsFeed");
  if (!feed) return;
  if (feed.children.length === 1 && feed.firstElementChild?.textContent.includes("Waiting")) {
    feed.innerHTML = "";
  }
  const el = document.createElement("div");
  el.className = "mem-item";
  if (isWarn) el.style.borderLeftColor = "#7f8693";
  el.textContent = text;
  feed.prepend(el);
}

function renderFrameEntry(data) {
  if (renderedFrames.has(data.frameIndex)) return;
  renderedFrames.add(data.frameIndex);
  appendLiveEvent(`Frame #${data.frameIndex}: ${data.detail}`, !data.reliable);
}

function renderReportBox(data) {
  const box = document.getElementById("postMatchReportBox");
  if (!box || !data?.summary) return;
  box.innerHTML = `
    <div class="mem-item"><strong>Report Generated:</strong> ${escapeHtml(data.reportPath)}</div>
    <div class="mem-item">Verified Events: <strong>${data.summary.verifiedEvents}</strong> · Insufficient Data Frames: <strong>${data.summary.insufficientDataFrames}</strong></div>
  `;
}

function connectStream(sessionId) {
  if (eventSource) eventSource.close();
  renderedFrames.clear();
  eventSource = new EventSource(`/api/v1/live/sessions/${encodeURIComponent(sessionId)}/stream`);
  eventSource.addEventListener("frame_processed", (e) => {
    renderFrameEntry(JSON.parse(e.data));
  });
  eventSource.addEventListener("session_stopped", (e) => {
    renderReportBox(JSON.parse(e.data));
  });
}

document.addEventListener("DOMContentLoaded", () => {
  const sessionBadge = document.getElementById("liveSessionBadge");
  const consentBadge = document.getElementById("liveConsentBadge");
  const grantBtn = document.getElementById("grantConsentBtn");
  const denyBtn = document.getElementById("denyConsentBtn");
  const stopBtn = document.getElementById("stopSessionBtn");
  const okFrameBtn = document.getElementById("sendReliableFrameBtn");
  const lowFrameBtn = document.getElementById("sendLowConfFrameBtn");
  const permBox = document.getElementById("permissionInstructions");

  document.getElementById("quickDemoAuthBtn")?.addEventListener("click", async () => {
    const res = await apiFetch("/api/v1/auth/login", {
      method: "POST",
      body: JSON.stringify({ email: "slayer@esportsiq.in", password: "SlayerPass#2027" }),
    });
    const data = await res.json();
    if (res.ok) {
      sessionStorage.setItem("esportsiq_has_session", "1");
      window.EsportsIQ.accessToken = data.accessToken;
      window.EsportsIQ.user = data;
      syncAuthUI();
      document.getElementById("linkedBgmiStatus").textContent = "Signed in as IND_Slayer. Ready to link BGMI ID or start live capture.";
      showToast("Signed in as IND_Slayer!", "info");
    }
  });

  document.getElementById("linkBgmiForm")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    if (!window.EsportsIQ.accessToken) {
      showToast("Click Quick Sign In first!", "warn");
      return;
    }
    const game_player_id = document.getElementById("bgmiUidInput").value.trim();
    const in_game_name = document.getElementById("bgmiIgnInput").value.trim();
    const res = await apiFetch("/api/v1/game-accounts/link", {
      method: "POST",
      headers: { "Idempotency-Key": createIdempotencyKey("bgmi") },
      body: JSON.stringify({ game: "bgmi", game_player_id, in_game_name }),
    });
    const data = await res.json();
    if (!res.ok) {
      showToast(data.error?.message || "Failed to link BGMI ID", "error");
      return;
    }
    document.getElementById("linkedBgmiStatus").innerHTML = `<strong>BGMI Linked:</strong> ${escapeHtml(data.account.in_game_name)} (UID: ${escapeHtml(data.account.game_player_id)})`;
    showToast("BGMI Player ID linked!", "info");
  });

  document.getElementById("startSessionBtn")?.addEventListener("click", async () => {
    if (!window.EsportsIQ.accessToken) {
      showToast("Sign in first (use Quick Sign In).", "warn");
      return;
    }
    const capture_source = document.getElementById("captureSourceSelect").value;
    const res = await apiFetch("/api/v1/live/sessions", {
      method: "POST",
      headers: { "Idempotency-Key": createIdempotencyKey("live") },
      body: JSON.stringify({ capture_source }),
    });
    const data = await res.json();
    if (!res.ok) return showToast(data.error?.message || "Error", "error");

    activeSessionId = data.sessionId;
    sessionBadge.textContent = `Session: ${data.status}`;
    consentBadge.textContent = "Consent: Pending";
    grantBtn.disabled = false;
    denyBtn.disabled = false;
    stopBtn.disabled = false;
    permBox.hidden = true;
    connectStream(activeSessionId);
    appendLiveEvent(`Session created (${data.permissionMethod}) — awaiting user consent.`);
  });

  grantBtn?.addEventListener("click", async () => {
    if (!activeSessionId) return;
    const res = await apiFetch(`/api/v1/live/sessions/${activeSessionId}/consent`, {
      method: "POST",
      body: JSON.stringify({ approved: true }),
    });
    const data = await res.json();
    if (res.ok && data.approved) {
      sessionBadge.textContent = "Session: capturing";
      sessionBadge.className = "telemetry-pill hit";
      consentBadge.textContent = "Consent: Approved";
      consentBadge.className = "telemetry-pill hit";
      okFrameBtn.disabled = false;
      lowFrameBtn.disabled = false;
      permBox.hidden = true;
      appendLiveEvent("User-approved screen capture granted. Streaming HUD frames…");
    }
  });

  denyBtn?.addEventListener("click", async () => {
    if (!activeSessionId) return;
    const res = await apiFetch(`/api/v1/live/sessions/${activeSessionId}/consent`, {
      method: "POST",
      body: JSON.stringify({ approved: false }),
    });
    const data = await res.json();
    sessionBadge.textContent = `Session: ${data.status}`;
    consentBadge.textContent = "Consent: Denied";
    permBox.hidden = false;
    permBox.innerHTML = `<strong>Permission Required:</strong> ${escapeHtml(data.instructions)}`;
  });

  okFrameBtn?.addEventListener("click", async () => {
    if (!activeSessionId) return;
    const kills = Math.floor(Math.random() * 6) + 3;
    const health = Math.floor(Math.random() * 30) + 70;
    const res = await apiFetch(`/api/v1/live/sessions/${activeSessionId}/frames`, {
      method: "POST",
      body: JSON.stringify({ confidence: 0.91, kills, health, aliveCount: 16 }),
    });
    if (res.ok) {
      const data = await res.json();
      document.getElementById("liveKillsVal").textContent = String(kills);
      document.getElementById("liveHpVal").textContent = `${health}%`;
      renderFrameEntry(data);
    }
  });

  lowFrameBtn?.addEventListener("click", async () => {
    if (!activeSessionId) return;
    const res = await apiFetch(`/api/v1/live/sessions/${activeSessionId}/frames`, {
      method: "POST",
      body: JSON.stringify({ confidence: 0.42 }),
    });
    if (res.ok) {
      renderFrameEntry(await res.json());
    }
  });

  stopBtn?.addEventListener("click", async () => {
    if (!activeSessionId) return;
    const res = await apiFetch(`/api/v1/live/sessions/${activeSessionId}/stop`, { method: "POST" });
    if (res.ok) {
      const data = await res.json();
      sessionBadge.textContent = "Session: completed";
      consentBadge.textContent = "Consent: Revoked";
      consentBadge.className = "telemetry-pill miss";
      okFrameBtn.disabled = true;
      lowFrameBtn.disabled = true;
      stopBtn.disabled = true;
      renderReportBox(data);
      showToast("Capture stopped, consent revoked & post-match report generated!", "info");
    }
  });
});
