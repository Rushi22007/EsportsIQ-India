async function loadAcTraining() {
  const listEl = document.getElementById("acTrainingList");
  if (!listEl) return;
  try {
    const res = await apiFetch("/api/v1/coach/training-progress/plr-1");
    if (!res.ok) return;
    const data = await res.json();
    listEl.innerHTML = (data.activities || [])
      .slice(0, 5)
      .map(
        (a) => `
        <div class="drill-item ${a.completed ? "done" : ""}" data-drill-id="${escapeHtml(a.id)}">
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
        const resToggle = await apiFetch(`/api/v1/coach/training/${encodeURIComponent(row.dataset.drillId)}/toggle`, {
          method: "PATCH",
        });
        if (resToggle.ok) {
          loadAcTraining();
          showToast("Training progress updated.", "info");
        }
      });
    });
  } catch {
    // Ignore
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

    const obsHtml = (data.observations || []).map((o) => `<li>${escapeHtml(o)}</li>`).join("");
    const recHtml = (data.recommendations || []).map((r) => `<li>${escapeHtml(r)}</li>`).join("");
    thinkingDiv.innerHTML = `
      <div class="chat-msg-head">
        <span class="agent-badge">${escapeHtml((data.agentsInvoked || []).join(" · "))}</span>
        <span class="evidence-badge">${escapeHtml(data.evidence?.validatedBy || "Evidence Engine")}</span>
        ${data.needsVideoConfirmation ? `<span class="video-warn-badge">Needs video confirmation</span>` : ""}
      </div>
      <p><strong>${escapeHtml(data.headline || "Coach Response")}</strong></p>
      <p style="margin-top:4px">${escapeHtml(data.answer).replace(/\*\*(.*?)\*\*/g, "<strong>$1</strong>")}</p>
      ${obsHtml ? `<ul class="replay-list" style="margin-top:8px">${obsHtml}</ul>` : ""}
      ${recHtml ? `<div class="replay-subhead" style="margin:8px 0 4px">Next Actions</div><ul class="replay-list">${recHtml}</ul>` : ""}
    `;
  } catch (err) {
    thinkingDiv.innerHTML = `<p style="color:#ff8c9c">${escapeHtml(err.message)}</p>`;
  }
  container.scrollTop = container.scrollHeight;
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
      <div class="whatif-metric"><span>Baseline (${escapeHtml(data.ign)})</span><strong>${data.baseline.points.toLocaleString()} pts</strong></div>
      <div class="whatif-metric highlight"><span>Estimated Projection</span><strong class="cherry-text">${data.projected.points.toLocaleString()} pts (${deltaSign}${data.projected.pointsDelta})</strong></div>
      <div class="whatif-metric"><span>Historical Basis</span><strong style="font-size:15px">${escapeHtml(data.label)}</strong><div class="player-sub" style="margin-top:4px">${escapeHtml(data.rationale)}</div></div>
    `;
  } catch {
    // Ignore
  }
}

document.addEventListener("DOMContentLoaded", () => {
  loadAcTraining();
  runWhatIf();

  document.querySelectorAll("[data-ac-tab]").forEach((tab) => {
    tab.addEventListener("click", () => {
      const target = tab.dataset.acTab;
      document.querySelectorAll("[data-ac-tab]").forEach((t) => t.classList.toggle("active", t === tab));
      document.querySelectorAll(".coach-panel").forEach((p) => p.classList.toggle("active", p.id === `ac-panel-${target}`));
    });
  });

  document.getElementById("coachChatForm")?.addEventListener("submit", (e) => {
    e.preventDefault();
    const inp = document.getElementById("coachChatInput");
    const msg = inp.value.trim();
    if (!msg) return;
    inp.value = "";
    sendCoachMessage(msg);
  });

  document.querySelectorAll("[data-prompt]").forEach((btn) => {
    btn.addEventListener("click", () => sendCoachMessage(btn.dataset.prompt));
  });

  document.getElementById("whatIfRotation")?.addEventListener("input", (e) => {
    document.getElementById("rotationValLabel").textContent = `${e.target.value}s`;
  });
  document.getElementById("whatIfForm")?.addEventListener("submit", (e) => {
    e.preventDefault();
    runWhatIf();
  });

  document.getElementById("shareCardBtn")?.addEventListener("click", () => {
    showToast("Verified Scout Card link copied to clipboard!", "info");
  });
  document.getElementById("runScrimReviewBtn")?.addEventListener("click", () => {
    sendCoachMessage("Analyze replay timestamps and positioning mistakes in our latest Erangel scrim");
  });
});
