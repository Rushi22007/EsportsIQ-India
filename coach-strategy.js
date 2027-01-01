document.addEventListener("DOMContentLoaded", async () => {
  const phaseNotes = {
    "Phase 1 (0:00)": "Phase 1 (0:00): Loot Pochinki Ridge & stage vehicles",
    "Phase 2 (3:40)": "Phase 2 (3:40): Secondary flank path past Rozhok bridge",
    "Phase 3 (7:10)": "Phase 3 (7:10): Hold Compound 3A (2-2 Split)",
    "Phase 4 (11:00)": "Phase 4 (11:00): East ridge edge control + smoke wall",
    "Phase 5 (14:30)": "Phase 5 (14:30): Final circle utility trade & revive cover",
  };

  document.querySelectorAll("[data-strat-phase]").forEach((btn) => {
    btn.addEventListener("click", () => {
      document.querySelectorAll("[data-strat-phase]").forEach((b) => b.classList.toggle("active", b === btn));
      const tag = document.getElementById("phaseOverlayTag");
      if (tag) tag.textContent = phaseNotes[btn.dataset.stratPhase] || "";
    });
  });

  document.getElementById("saveStratBtn")?.addEventListener("click", () => {
    showToast("Strategy 'Phase 3 Compound Split' saved to Team Hub.", "info");
  });
  document.getElementById("shareStratBtn")?.addEventListener("click", () => {
    showToast("Strategy link shared with squad members.", "info");
  });

  try {
    const res = await apiFetch("/api/v1/coach/team-chemistry/team-elite");
    if (res.ok) {
      const data = await res.json();
      const scoreEl = document.getElementById("stratChemScore");
      if (scoreEl) scoreEl.textContent = `${data.chemistryIndex}/100`;
      const mini = document.getElementById("stratRosterMini");
      if (mini) {
        mini.innerHTML = (data.members || [])
          .slice(0, 4)
          .map(
            (m) => `
            <div class="scrim-row">
              <div><strong>${escapeHtml(m.ign)}</strong><div class="player-sub">${escapeHtml(m.suggested_role)}</div></div>
              <strong class="cherry-text">${Number(m.kd_ratio).toFixed(2)} K/D</strong>
            </div>`
          )
          .join("");
      }
    }
  } catch {
    // Non-fatal
  }
});
