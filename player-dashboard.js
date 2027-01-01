const pdState = {
  page: 1,
  pageSize: 6,
  q: "",
  tier: "All",
  map: "All",
  items: [],
  debounceTimer: null,
};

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
        <td><div class="player-cell"><div class="skeleton-bar skeleton-avatar"></div><div style="width:120px"><div class="skeleton-bar" style="width:88%;margin-bottom:6px"></div><div class="skeleton-bar" style="width:55%;height:10px"></div></div></div></td>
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
    emptyText.textContent = pdState.q
      ? `No players matched "${pdState.q}". Reset filters to browse all registered Indian squads.`
      : "No players matched the active filter.";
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
        <td><div style="font-weight:600">${escapeHtml(p.team_name)}</div><div class="player-sub">${escapeHtml(p.role_label)}</div></td>
        <td><span class="tier-chip ${tierClass(p.tier)}">${escapeHtml(p.tier)}</span></td>
        <td>${escapeHtml(p.map_specialty)}</td>
        <td class="num-col kd-strong">${Number(p.kd_ratio).toFixed(2)}</td>
        <td class="num-col">${Number(p.finish_contrib).toFixed(1)}%</td>
        <td class="num-col" style="font-weight:700">${Number(p.points).toLocaleString()}</td>
        <td class="action-col">
          <button type="button" class="bookmark-btn ${p.bookmarked ? "active" : ""}" data-bookmark-id="${escapeHtml(p.id)}">${p.bookmarked ? "★" : "☆"}</button>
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

  const btns = [`<button type="button" class="page-btn" data-page="${pagination.page - 1}" ${!pagination.hasPrev ? "disabled" : ""}>Prev</button>`];
  for (let i = 1; i <= pagination.totalPages; i++) {
    btns.push(`<button type="button" class="page-btn ${i === pagination.page ? "active" : ""}" data-page="${i}">${i}</button>`);
  }
  btns.push(`<button type="button" class="page-btn" data-page="${pagination.page + 1}" ${!pagination.hasNext ? "disabled" : ""}>Next</button>`);
  controls.innerHTML = btns.join("");

  controls.querySelectorAll("[data-page]").forEach((b) => {
    b.addEventListener("click", () => {
      const target = Number(b.dataset.page);
      if (target >= 1 && target <= pagination.totalPages && target !== pdState.page) {
        pdState.page = target;
        loadLeaderboard();
      }
    });
  });
}

async function loadLeaderboard(demoDelay = false) {
  renderSkeletons(pdState.pageSize);
  const params = new URLSearchParams({
    page: String(pdState.page),
    page_size: String(pdState.pageSize),
    q: pdState.q,
    tier: pdState.tier,
    map: pdState.map,
  });
  if (demoDelay) params.set("demo_delay", "1");

  const t0 = performance.now();
  try {
    const res = await apiFetch(`/api/v1/leaderboards/bgmi?${params.toString()}`);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    const ms = Math.round(performance.now() - t0);

    pdState.items = data.items || [];
    renderLeaderboardRows(pdState.items);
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
    showToast(`Leaderboard error: ${err.message}`, "error");
  }
}

async function handleOptimisticBookmark(playerId) {
  const item = pdState.items.find((p) => p.id === playerId);
  if (!item) return;
  const previous = Boolean(item.bookmarked);
  item.bookmarked = !previous;
  renderLeaderboardRows(pdState.items);

  try {
    const res = await apiFetch(`/api/v1/players/${encodeURIComponent(playerId)}/bookmark`, {
      method: "POST",
      headers: { "Idempotency-Key": createIdempotencyKey("bm") },
    });
    if (!res.ok) {
      item.bookmarked = previous;
      renderLeaderboardRows(pdState.items);
      showToast(res.status === 401 ? "Sign in at /login to save tracked players." : "Failed to save; rolled back.", "warn");
      return;
    }
    const data = await res.json();
    item.bookmarked = data.bookmarked;
    renderLeaderboardRows(pdState.items);
    showToast(data.bookmarked ? `Tracking ${item.ign}` : `Removed ${item.ign}`, "info");
  } catch {
    item.bookmarked = previous;
    renderLeaderboardRows(pdState.items);
    showToast("Network error. Rolled back.", "error");
  }
}

async function loadSystemStatus() {
  try {
    const res = await apiFetch("/api/v1/system/status");
    if (!res.ok) return;
    const data = await res.json();
    document.getElementById("sysCache").textContent = `${data.cache.backend} (${data.cache.stats.hits} hits / ${data.cache.stats.misses} misses)`;
    document.getElementById("sysBreaker").textContent = data.circuitBreakers?.aiCoach?.state || "CLOSED";
    document.getElementById("sysQueue").textContent = `${data.queue.depth} pending / ${data.queue.stats.completed} done`;
    document.getElementById("sysTimeout").textContent = `${data.resilience.apiTimeoutMs}ms`;
  } catch {
    // Ignore
  }
}

async function pollJob(jobId) {
  const pill = document.getElementById("jobStatusPill");
  const resultText = document.getElementById("jobResultText");
  for (let i = 0; i < 12; i++) {
    await new Promise((r) => setTimeout(r, 350));
    const res = await apiFetch(`/api/v1/jobs/${encodeURIComponent(jobId)}`);
    if (!res.ok) return;
    const job = await res.json();
    pill.textContent = job.status;
    pill.className = `job-pill ${job.status === "completed" ? "completed" : ""}`;
    if (job.status === "completed") {
      const s = job.result?.extractedStats || {};
      resultText.textContent = `Processed ${s.map} match (${s.kills} kills, #${s.placement}, ${s.damage} dmg).`;
      loadSystemStatus();
      return;
    }
  }
}

document.addEventListener("DOMContentLoaded", () => {
  // Map selector inside Player Dashboard
  const mapLabels = {
    Erangel: "Pochinki / School Ridge · Drop Survivability: 83%",
    Miramar: "Hacienda / Pecado Ridge · Rotation Efficiency: 89%",
    Sanhok: "Bootcamp / Paradise · Early Combat Survival: 77%",
  };
  document.querySelectorAll("[data-pd-map]").forEach((btn) => {
    btn.addEventListener("click", () => {
      document.querySelectorAll("[data-pd-map]").forEach((b) => b.classList.toggle("active", b === btn));
      const lbl = document.getElementById("mapZoneLabel");
      if (lbl) lbl.textContent = mapLabels[btn.dataset.pdMap] || mapLabels.Erangel;
    });
  });

  const searchInput = document.getElementById("playerSearch");
  const clearBtn = document.getElementById("searchClear");
  const debounceBadge = document.getElementById("debounceIndicator");
  searchInput?.addEventListener("input", () => {
    const val = searchInput.value.trim();
    clearBtn.hidden = val.length === 0;
    debounceBadge.hidden = false;
    clearTimeout(pdState.debounceTimer);
    pdState.debounceTimer = setTimeout(() => {
      debounceBadge.hidden = true;
      pdState.q = val;
      pdState.page = 1;
      loadLeaderboard();
    }, 300);
  });

  clearBtn?.addEventListener("click", () => {
    searchInput.value = "";
    clearBtn.hidden = true;
    pdState.q = "";
    pdState.page = 1;
    loadLeaderboard();
  });

  document.getElementById("tierFilter")?.addEventListener("change", (e) => {
    pdState.tier = e.target.value;
    pdState.page = 1;
    loadLeaderboard();
  });
  document.getElementById("mapFilter")?.addEventListener("change", (e) => {
    pdState.map = e.target.value;
    pdState.page = 1;
    loadLeaderboard();
  });
  document.getElementById("reloadSkeletonBtn")?.addEventListener("click", () => loadLeaderboard(true));
  document.getElementById("resetFiltersBtn")?.addEventListener("click", () => {
    pdState.q = "";
    pdState.tier = "All";
    pdState.map = "All";
    pdState.page = 1;
    searchInput.value = "";
    clearBtn.hidden = true;
    document.getElementById("tierFilter").value = "All";
    document.getElementById("mapFilter").value = "All";
    loadLeaderboard();
  });

  document.getElementById("ingestForm")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    if (!window.EsportsIQ.accessToken) {
      showToast("Sign in at /login first to queue a match ingestion job.", "warn");
      return;
    }
    const res = await apiFetch("/api/v1/matches/ingest", {
      method: "POST",
      headers: { "Idempotency-Key": createIdempotencyKey("ingest") },
      body: JSON.stringify({
        matchId: "match-uc-7",
        source: "screenshot",
        map: document.getElementById("ingestMap").value,
        kills: Number(document.getElementById("ingestKills").value || 0),
        placement: Number(document.getElementById("ingestPlacement").value || 1),
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      showToast(data.error?.message || "Queue failed", "error");
      return;
    }
    document.getElementById("jobStatusBox").hidden = false;
    document.getElementById("jobStatusPill").textContent = data.status;
    document.getElementById("jobIdText").textContent = `Job ${data.jobId.slice(0, 8)}…`;
    document.getElementById("jobResultText").textContent = "Queued on worker — polling…";
    pollJob(data.jobId);
  });

  document.getElementById("refreshStatusBtn")?.addEventListener("click", loadSystemStatus);

  loadLeaderboard();
  loadSystemStatus();
});
