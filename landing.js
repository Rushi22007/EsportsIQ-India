// ============================================================
// EsportsIQ India — Exact 3D Isometric Model + Hover Info Cards
// Preserves the exact 3D model unchanged while mapping all 7 rooms
// to interactive SVG hotspots, GSAP tilt, and cursor info cards.
// ============================================================

const ZONE_DETAILS = {
  "01": {
    badge: "01 | PLAYER PERFORMANCE LAB",
    title: "Player Performance Lab",
    href: "/player-dashboard",
    bullets: [
      "BGMI on mobile and PCs",
      "Biometric tracking wristbands",
      "Reaction-time testing & individual skill metric screens",
    ],
  },
  "02": {
    badge: "02 | TEAM MANAGEMENT HUB",
    title: "Team Management Hub",
    href: "/ai-coach",
    bullets: [
      "Manager's Room · Tactical boards & schedule displays",
      "AI-recommended role allocation (Manager + Player approved)",
      "Contract files & roster synergy tracking",
    ],
  },
  "03": {
    badge: "03 | COACH & STRATEGY WAR ROOM",
    title: "Coach & Strategy War Room",
    href: "/coach-strategy",
    bullets: [
      "Coaches and Captains · Rotation paths",
      "Zone circle telemetry & holographic Erangel table",
      "VOD review playback & Weighted Team Chemistry Index",
    ],
  },
  "04": {
    badge: "04 | TOURNAMENT OPERATIONS COMMAND",
    title: "Tournament Operations Command",
    href: "/player-dashboard#leaderboards",
    bullets: [
      "Broadcast Studio & admin deck",
      "Bracket trees, lobby status screens & point tables",
      "Production Switcher & verified match approvals",
    ],
  },
  "05": {
    badge: "05 | TALENT SCOUTING & RECRUITMENT DECK",
    title: "Talent Scouting & Recruitment Deck",
    href: "/player-dashboard#leaderboards",
    bullets: [
      "Live streams & Underdog scrim feeds",
      "Player data charts & Redis-cached leaderboards",
      "Opt-in verified scout shortlist",
    ],
  },
  "06": {
    badge: "06 | PLATFORM ADMIN & TELEMETRY CORE",
    title: "Platform Admin & Telemetry Core",
    href: "/player-dashboard#system-ops",
    bullets: [
      "Network performance charts & telemetry racks",
      "Verification queues for scrim submissions",
      "Role moderation, Argon2id auth & circuit breakers",
    ],
  },
  "07": {
    badge: "07 | COMMUNITY ENGAGEMENT ARENA & CAFE",
    title: "Community Engagement Arena & Cafe",
    href: "/login",
    bullets: [
      "Local Indian gaming motifs & mobile gaming areas",
      "Social hub with fans & creators",
      "45,000+ Indian Pros & Underdog Teams connected",
    ],
  },
};

document.addEventListener("DOMContentLoaded", () => {
  if (window.gsap) {
    window.gsap.from(".hero-badge, .hero-headline .headline-line, .hero-description, .hero-ctas, .social-proof", {
      y: 14,
      opacity: 0,
      duration: 0.52,
      stagger: 0.05,
      ease: "power2.out",
      clearProps: "transform,opacity",
    });
    window.gsap.from(".feature-card", {
      y: 14,
      opacity: 0,
      duration: 0.48,
      stagger: 0.06,
      delay: 0.14,
      ease: "power2.out",
      clearProps: "transform,opacity",
    });
  }

  const frame = document.getElementById("model3dFrame");
  const polys = document.querySelectorAll(".hotspot-poly[data-zone]");
  const hoverCard = document.getElementById("model3dHoverCard");
  const hoverBadge = document.getElementById("hoverCardBadge");
  const hoverTitle = document.getElementById("hoverCardTitle");
  const hoverList = document.getElementById("hoverCardList");

  const hudBadge = document.getElementById("isoHudNum");
  const hudTitle = document.getElementById("isoHudTitle");
  const hudLink = document.getElementById("isoHudLink");
  const hudBullets = document.getElementById("isoHudBullets");

  let activeZone = "03";

  function selectZone(zoneId) {
    const info = ZONE_DETAILS[zoneId];
    if (!info) return;
    activeZone = zoneId;
    polys.forEach((p) => p.classList.toggle("active", p.dataset.zone === zoneId));

    if (hudBadge) hudBadge.textContent = info.badge;
    if (hudTitle) hudTitle.textContent = info.title;
    if (hudLink) hudLink.href = info.href;
    if (hudBullets) {
      hudBullets.innerHTML = info.bullets.map((b) => `<li>${b}</li>`).join("");
    }
    if (hoverBadge) hoverBadge.textContent = info.badge;
    if (hoverTitle) hoverTitle.textContent = info.title;
    if (hoverList) {
      hoverList.innerHTML = info.bullets.map((b) => `<li>${b}</li>`).join("");
    }
  }

  function positionHoverCard(e) {
    if (!frame || !hoverCard) return;
    const rect = frame.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    const cardW = 248;
    const left = x + cardW + 20 > rect.width ? Math.max(8, x - cardW - 14) : x + 16;
    const top = Math.min(Math.max(8, y - 38), Math.max(8, rect.height - 145));
    hoverCard.style.left = `${left}px`;
    hoverCard.style.top = `${top}px`;
  }

  polys.forEach((poly) => {
    poly.addEventListener("mouseenter", (e) => {
      selectZone(poly.dataset.zone);
      if (hoverCard) {
        hoverCard.hidden = false;
        positionHoverCard(e);
      }
    });
    poly.addEventListener("mousemove", (e) => {
      positionHoverCard(e);
    });
    poly.addEventListener("mouseleave", () => {
      if (hoverCard) hoverCard.hidden = true;
    });
    poly.addEventListener("click", () => {
      const info = ZONE_DETAILS[poly.dataset.zone];
      if (info?.href) window.location.href = info.href;
    });
  });

  // Subtle GSAP 3D perspective tilt on mouse move over the model frame
  if (frame && window.matchMedia("(min-width: 981px)").matches) {
    frame.addEventListener("mousemove", (e) => {
      const rect = frame.getBoundingClientRect();
      const px = (e.clientX - rect.left) / rect.width - 0.5;
      const py = (e.clientY - rect.top) / rect.height - 0.5;
      if (window.gsap) {
        window.gsap.to(frame, {
          rotateY: px * 4.5,
          rotateX: -py * 3.5,
          duration: 0.35,
          ease: "power2.out",
          transformPerspective: 1000,
        });
      }
    });
    frame.addEventListener("mouseleave", () => {
      if (hoverCard) hoverCard.hidden = true;
      if (window.gsap) {
        window.gsap.to(frame, {
          rotateY: 0,
          rotateX: 0,
          duration: 0.45,
          ease: "power2.out",
        });
      }
    });
  }

  selectZone("03");

  // Book Team Demo modal
  const bookBtn = document.getElementById("bookDemoBtn");
  const backdrop = document.getElementById("modalBackdrop");
  const closeBtn = document.getElementById("modalClose");
  const demoForm = document.getElementById("demoForm");
  const demoSuccess = document.getElementById("demoSuccess");
  const demoErr = document.getElementById("demoError");

  if (bookBtn && backdrop) {
    bookBtn.addEventListener("click", () => {
      demoForm.hidden = false;
      demoSuccess.hidden = true;
      demoErr.hidden = true;
      backdrop.classList.add("open");
      backdrop.setAttribute("aria-hidden", "false");
    });
  }
  const closeModal = () => {
    backdrop?.classList.remove("open");
    backdrop?.setAttribute("aria-hidden", "true");
  };
  closeBtn?.addEventListener("click", closeModal);
  backdrop?.addEventListener("click", (e) => {
    if (e.target === backdrop) closeModal();
  });

  demoForm?.addEventListener("submit", async (e) => {
    e.preventDefault();
    demoErr.hidden = true;
    const ign = document.getElementById("demoIgn").value.trim();
    const email = document.getElementById("demoEmail").value.trim();
    try {
      const res = await apiFetch("/api/v1/partnership-enquiries", {
        method: "POST",
        headers: { "Idempotency-Key": createIdempotencyKey("demo") },
        body: JSON.stringify({ ign, email, type: "demo" }),
      });
      const data = await res.json();
      if (!res.ok) {
        demoErr.textContent = data.error?.message || "Could not submit demo request";
        demoErr.hidden = false;
        return;
      }
      demoForm.hidden = true;
      demoSuccess.hidden = false;
    } catch (err) {
      demoErr.textContent = err.message;
      demoErr.hidden = false;
    }
  });
});
