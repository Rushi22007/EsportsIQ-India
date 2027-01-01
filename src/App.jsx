import { useEffect, useRef, useState } from "react";

const fallbackDashboard = {
  player: { name: "Aarav Sharma", handle: "NEXUS", rank: "Conqueror", level: 68, region: "India · Asia" },
  metrics: [
    { label: "Matches played", value: "248", change: "+12 this week", icon: "▦" },
    { label: "Win rate", value: "18.6%", change: "+2.4% vs last month", icon: "◉" },
    { label: "Avg. K/D ratio", value: "4.82", change: "+0.36 this month", icon: "⌁" },
    { label: "Avg. damage", value: "1,246", change: "+8.2% vs last month", icon: "↗" },
  ],
  performance: [45, 58, 52, 72, 64, 82, 68, 92, 77, 88, 73, 100],
  matches: [
    { map: "Erangel", result: "Winner Winner", place: "#1", kills: 12, damage: "2,418", time: "Today, 10:42 AM" },
    { map: "Miramar", result: "Top 10 finish", place: "#6", kills: 7, damage: "1,642", time: "Yesterday, 8:16 PM" },
    { map: "Sanhok", result: "Top 10 finish", place: "#3", kills: 9, damage: "1,884", time: "Yesterday, 6:38 PM" },
  ],
  roster: [
    { name: "Aarav Sharma", tag: "NEXUS", role: "IGL · Assaulter", score: 94, color: "green" },
    { name: "Rohan Mehta", tag: "VEX", role: "Entry fragger", score: 88, color: "blue" },
    { name: "Ishaan Kapoor", tag: "WRAITH", role: "Support · Scout", score: 82, color: "purple" },
    { name: "Kabir Rao", tag: "K4BIR", role: "Sniper", score: 79, color: "orange" },
  ],
  tournaments: [
    { name: "India Championship Series", type: "Qualifier · Group B", date: "18 JUN", status: "Registered" },
    { name: "BGMI Pro Scrims", type: "Weekly · Week 24", date: "21 JUN", status: "Upcoming" },
  ],
  leaderboard: [
    { rank: "01", name: "Aarav Sharma", tag: "NEXUS", score: "2,840", change: "↑ 3" },
    { rank: "02", name: "Rohan Mehta", tag: "VEX", score: "2,716", change: "↑ 1" },
    { rank: "03", name: "Dev Patel", tag: "DEVO", score: "2,654", change: "↓ 1" },
    { rank: "04", name: "Ishaan Kapoor", tag: "WRAITH", score: "2,598", change: "↑ 5" },
  ],
  coaching: {
    title: "Own the early game",
    text: "Your Erangel win rate is 24% higher when you land in the Pochinki–Rozhok corridor. Keep prioritising early rotations and avoid late drops into the south zone.",
    tag: "ROTATION PATTERN",
  },
};

const navigation = [
  { label: "Overview", icon: "◫" },
  { label: "Performance", icon: "⌁" },
  { label: "Matches", icon: "▤" },
  { label: "Team", icon: "♧" },
  { label: "Scouting", icon: "⌕" },
  { label: "Tournaments", icon: "♜" },
];

function Icon({ children, className = "" }) {
  return <span aria-hidden="true" className={`icon ${className}`}>{children}</span>;
}

function SectionTitle({ eyebrow, title, action }) {
  return (
    <div className="section-heading">
      <div>
        {eyebrow && <div className="eyebrow">{eyebrow}</div>}
        <h2>{title}</h2>
      </div>
      {action}
    </div>
  );
}

function TrendChart({ points }) {
  const coordinates = points.map((point, index) => `${24 + index * 49},${194 - point * 1.55}`).join(" ");
  const area = `24,194 ${coordinates} 563,194`;
  return (
    <div className="chart-wrap">
      <div className="chart-y-labels"><span>100</span><span>75</span><span>50</span><span>25</span><span>0</span></div>
      <svg className="trend-chart" viewBox="0 0 590 220" role="img" aria-label="Performance trend rising over the last twelve weeks">
        {[39, 77, 116, 155, 194].map((y) => <line key={y} x1="24" x2="563" y1={y} y2={y} className="chart-grid" />)}
        <polygon points={area} className="chart-area" />
        <polyline points={coordinates} className="chart-line" />
        {points.map((point, index) => <circle key={index} cx={24 + index * 49} cy={194 - point * 1.55} r="3" className="chart-dot" />)}
      </svg>
      <div className="chart-x-labels"><span>Wk 19</span><span>Wk 21</span><span>Wk 23</span><span>Wk 25</span><span>Wk 27</span><span>Wk 30</span></div>
    </div>
  );
}

function Avatar({ initials, color = "green", small = false }) {
  return <div className={`avatar avatar-${color}${small ? " avatar-small" : ""}`}>{initials}</div>;
}

function App() {
  const [dashboard, setDashboard] = useState(fallbackDashboard);
  const [active, setActive] = useState("Overview");
  const [query, setQuery] = useState("");
  const [consent, setConsent] = useState(false);
  const [liveOpen, setLiveOpen] = useState(false);
  const [sharing, setSharing] = useState(false);
  const [notice, setNotice] = useState("");
  const [sessionMessage, setSessionMessage] = useState("");
  const videoRef = useRef(null);
  const streamRef = useRef(null);
  const socketRef = useRef(null);

  useEffect(() => {
    fetch("/api/dashboard")
      .then((response) => response.ok ? response.json() : Promise.reject())
      .then((data) => setDashboard({ ...fallbackDashboard, ...data }))
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (videoRef.current && streamRef.current) videoRef.current.srcObject = streamRef.current;
  }, [sharing]);

  useEffect(() => () => {
    streamRef.current?.getTracks().forEach((track) => track.stop());
    socketRef.current?.close();
  }, []);

  const tellUser = (message) => {
    setNotice(message);
    window.setTimeout(() => setNotice(""), 3200);
  };

  async function startLiveSession() {
    if (!consent) {
      tellUser("Please review and accept the live-session consent first.");
      return;
    }
    if (!navigator.mediaDevices?.getDisplayMedia) {
      tellUser("Screen sharing is unavailable in this browser.");
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getDisplayMedia({ video: true, audio: false });
      streamRef.current = stream;
      stream.getVideoTracks()[0].addEventListener("ended", stopLiveSession, { once: true });
      setSharing(true);
      setSessionMessage("Screen shared locally. No video is uploaded in this demo.");
      const protocol = window.location.protocol === "https:" ? "wss:" : "ws:";
      const socket = new WebSocket(`${protocol}//${window.location.host}/ws/live?consent=true`);
      socketRef.current = socket;
      socket.addEventListener("message", (event) => {
        const message = JSON.parse(event.data);
        if (message.type === "session_ready") setSessionMessage("Live session connected · screen remains on this device.");
      });
      socket.addEventListener("error", () => setSessionMessage("Local screen share active · live analysis service unavailable."));
    } catch (error) {
      if (error.name !== "NotAllowedError") tellUser("Unable to start screen sharing. Please try again.");
    }
  }

  function stopLiveSession() {
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
    socketRef.current?.close();
    socketRef.current = null;
    setSharing(false);
    setSessionMessage("");
  }

  const filteredPlayers = dashboard.leaderboard.filter((player) =>
    `${player.name} ${player.tag}`.toLowerCase().includes(query.toLowerCase()),
  );

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <a className="brand" href="#" onClick={() => setActive("Overview")} aria-label="EsportsIQ India home">
          <span className="brand-mark">E<span>.</span></span>
          <span className="brand-name">esports<span>IQ</span><small>INDIA</small></span>
        </a>
        <div className="sidebar-label">WORKSPACE</div>
        <div className="workspace-switcher"><span className="team-emblem">T</span><span><strong>Team Inferno</strong><small>Pro squad</small></span><Icon className="switch-caret">⌄</Icon></div>
        <nav className="main-nav" aria-label="Main navigation">
          {navigation.map((item) => (
            <button key={item.label} aria-label={item.label} className={`nav-item${active === item.label ? " active" : ""}`} onClick={() => setActive(item.label)}>
              <Icon>{item.icon}</Icon><span>{item.label}</span>{item.label === "Matches" && <span className="nav-count">3</span>}
            </button>
          ))}
        </nav>
        <div className="sidebar-spacer" />
        <button className="live-sidebar-card" onClick={() => setLiveOpen(true)}>
          <span className="live-pulse" /><span><strong>Live analysis</strong><small>Start a consent-based session</small></span><Icon>↗</Icon>
        </button>
        <button className="nav-item settings-item" onClick={() => tellUser("Settings are coming soon.")}><Icon>⚙</Icon><span>Settings</span></button>
        <div className="sidebar-profile"><Avatar initials="AS" /><span><strong>{dashboard.player.name}</strong><small>Player account</small></span><Icon className="switch-caret">···</Icon></div>
      </aside>

      <main className="main-area">
        <header className="topbar">
          <div className="breadcrumb"><span>Workspace</span><Icon>›</Icon><strong>{active}</strong></div>
          <div className="topbar-right">
            <div className="season-pill"><span className="status-dot" /> BGMI · SEASON 30</div>
            <button className="icon-button" aria-label="Notifications" onClick={() => tellUser("You're all caught up.")}>♧<i /></button>
            <Avatar initials="AS" small />
          </div>
        </header>

        <div className="page-content">
          {active === "Overview" && (
            <>
              <section className="welcome-row">
                <div><div className="eyebrow">PLAYER DASHBOARD <span>·</span> SEASON 30</div><h1>Good morning, Aarav <span>✳</span></h1><p>Here’s what’s happening with your game today.</p></div>
                <button className="primary-button" onClick={() => setLiveOpen(true)}><span>＋</span> Start live analysis</button>
              </section>
              <section className="hero-card">
                <div className="hero-copy">
                  <div className="hero-kicker"><span className="hero-kicker-dot" /> PLAYER SPOTLIGHT</div>
                  <h2>Play smarter.<br />Rise <em>higher.</em></h2>
                  <p>Your instincts got you here. Your data will take you further.</p>
                  <button className="hero-button" onClick={() => setActive("Performance")}>Explore your performance <span>↗</span></button>
                </div>
                <div className="hero-art" aria-hidden="true">
                  <div className="orbit orbit-one" /><div className="orbit orbit-two" />
                  <div className="hero-rank">#<strong>08</strong><small>INDIA RANK</small></div>
                  <div className="hero-character"><span>◈</span></div>
                  <div className="hero-stat hero-stat-one"><small>RATING</small><strong>2,840</strong><span>↑ 12.8%</span></div>
                  <div className="hero-stat hero-stat-two"><span className="hero-stat-icon">✦</span><span><small>YOUR CURRENT RANK</small><strong>{dashboard.player.rank}</strong></span></div>
                </div>
                <div className="hero-grain" />
              </section>

              <section className="metrics-grid" aria-label="Player statistics">
                {dashboard.metrics.map((metric) => (
                  <article className="metric-card" key={metric.label}>
                    <div className="metric-top"><span>{metric.label}</span><span className="metric-icon">{metric.icon}</span></div>
                    <div className="metric-value">{metric.value}</div>
                    <div className="metric-change"><span>↗</span> {metric.change}</div>
                  </article>
                ))}
              </section>

              <div className="content-grid">
                <section className="panel performance-panel">
                  <SectionTitle eyebrow="YOUR PROGRESS" title="Performance overview" action={<button className="select-button">Last 12 weeks <span>⌄</span></button>} />
                  <div className="chart-key"><span /> Performance rating <strong>2,840</strong><small>+12.8%</small></div>
                  <TrendChart points={dashboard.performance} />
                  <div className="chart-footer"><span>Consistency is your superpower. Keep it up.</span><button onClick={() => setActive("Performance")}>View detailed analytics <span>→</span></button></div>
                </section>
                <section className="panel coach-panel">
                  <SectionTitle eyebrow="AI COACH" title="Your next edge" action={<span className="ai-badge">✦ AI INSIGHT</span>} />
                  <div className="coach-feature">
                    <div className="coach-icon">⌖</div>
                    <div className="coach-tag">{dashboard.coaching.tag}</div>
                    <h3>{dashboard.coaching.title}</h3>
                    <p>{dashboard.coaching.text}</p>
                  </div>
                  <button className="text-link" onClick={() => setActive("AI Coach")}>Explore all insights <span>→</span></button>
                </section>
              </div>

              <div className="content-grid lower-grid">
                <section className="panel matches-panel">
                  <SectionTitle eyebrow="RECENT ACTIVITY" title="Latest matches" action={<button className="text-link" onClick={() => setActive("Matches")}>All matches <span>→</span></button>} />
                  <div className="match-list">
                    {dashboard.matches.map((match) => (
                      <article className="match-row" key={`${match.map}-${match.time}`}>
                        <div className="map-icon">{match.map === "Erangel" ? "◈" : match.map === "Miramar" ? "⌁" : "❋"}</div>
                        <div className="match-main"><strong>{match.map}</strong><small>{match.result} <span>·</span> {match.time}</small></div>
                        <div className="match-stat"><strong>{match.place}</strong><small>PLACE</small></div>
                        <div className="match-stat"><strong>{match.kills}</strong><small>KILLS</small></div>
                        <div className="match-stat damage-stat"><strong>{match.damage}</strong><small>DAMAGE</small></div>
                        <button className="row-arrow" aria-label={`View ${match.map} match details`} onClick={() => tellUser(`${match.map} match report opened.`)}>↗</button>
                      </article>
                    ))}
                  </div>
                </section>
                <section className="panel roster-panel">
                  <SectionTitle eyebrow="SQUAD SNAPSHOT" title="Team Inferno" action={<button className="text-link" onClick={() => setActive("Team")}>Manage <span>→</span></button>} />
                  <div className="roster-list">
                    {dashboard.roster.map((player) => (
                      <div className="roster-row" key={player.tag}>
                        <Avatar initials={player.tag.slice(0, 2)} color={player.color} small />
                        <div className="roster-name"><strong>{player.name}</strong><small>{player.role}</small></div>
                        <div className="roster-rating"><strong>{player.score}</strong><small>IQ SCORE</small></div>
                      </div>
                    ))}
                  </div>
                  <button className="invite-button" onClick={() => tellUser("Invite link copied to clipboard.")}>＋ Invite player</button>
                </section>
              </div>
            </>
          )}

          {active === "Performance" && (
            <section className="view-section">
              <SectionTitle eyebrow="PLAYER INTELLIGENCE" title="Performance analytics" action={<span className="season-pill"><span className="status-dot" /> BGMI · SEASON 30</span>} />
              <div className="metrics-grid">{dashboard.metrics.map((metric) => <article className="metric-card" key={metric.label}><div className="metric-top"><span>{metric.label}</span><span className="metric-icon">{metric.icon}</span></div><div className="metric-value">{metric.value}</div><div className="metric-change"><span>↗</span> {metric.change}</div></article>)}</div>
              <section className="panel full-panel"><SectionTitle eyebrow="RATING TREND" title="Your performance over time" /><div className="chart-key"><span /> Performance rating <strong>2,840</strong><small>+12.8%</small></div><TrendChart points={dashboard.performance} /></section>
              <div className="content-grid"><section className="panel"><SectionTitle eyebrow="AI COACH" title="Focus area" /><CoachCard coaching={dashboard.coaching} /></section><section className="panel"><SectionTitle eyebrow="CONSISTENCY" title="Keep your streak alive" /><div className="streak-card"><strong>7 days</strong><p>You’ve played at least one focused session each day this week. Your average damage is up 8.2%.</p><span>● ● ● ● ● ● ●</span></div></section></div>
            </section>
          )}

          {active === "Matches" && (
            <section className="view-section">
              <SectionTitle eyebrow="MATCH INTELLIGENCE" title="Your match history" action={<button className="primary-button" onClick={() => tellUser("Match import is coming soon.")}>＋ Import match</button>} />
              <section className="panel full-panel"><div className="match-list expanded-list">{dashboard.matches.map((match) => <article className="match-row" key={`${match.map}-${match.time}`}><div className="map-icon">◈</div><div className="match-main"><strong>{match.map}</strong><small>{match.result} <span>·</span> {match.time}</small></div><div className="match-stat"><strong>{match.place}</strong><small>PLACE</small></div><div className="match-stat"><strong>{match.kills}</strong><small>KILLS</small></div><div className="match-stat damage-stat"><strong>{match.damage}</strong><small>DAMAGE</small></div><button className="row-arrow" aria-label={`View ${match.map} match details`} onClick={() => tellUser(`${match.map} match report opened.`)}>↗</button></article>)}</div></section>
              <section className="panel"><SectionTitle eyebrow="MATCH INSIGHT" title="What the numbers say" /><p className="body-copy">Your Erangel placement has improved over the last 12 weeks. Keep tracking your drops, rotations and fights to uncover the patterns behind your best matches.</p></section>
            </section>
          )}

          {active === "Team" && (
            <section className="view-section">
              <SectionTitle eyebrow="ROSTER MANAGEMENT" title="Team Inferno" action={<button className="primary-button" onClick={() => tellUser("Invite link copied to clipboard.")}>＋ Invite player</button>} />
              <div className="metrics-grid"><article className="metric-card"><div className="metric-top"><span>Active roster</span></div><div className="metric-value">{dashboard.roster.length}</div><div className="metric-change">Players on your squad</div></article><article className="metric-card"><div className="metric-top"><span>Team IQ score</span></div><div className="metric-value">86.2</div><div className="metric-change"><span>↗</span> +4.8% this month</div></article><article className="metric-card"><div className="metric-top"><span>Scrims this week</span></div><div className="metric-value">6</div><div className="metric-change">2 upcoming</div></article><article className="metric-card"><div className="metric-top"><span>Team synergy</span></div><div className="metric-value">92%</div><div className="metric-change"><span>↗</span> Strong coordination</div></article></div>
              <section className="panel full-panel"><SectionTitle eyebrow="ACTIVE ROSTER" title="Players" /><div className="roster-list expanded-roster">{dashboard.roster.map((player) => <div className="roster-row" key={player.tag}><Avatar initials={player.tag.slice(0, 2)} color={player.color} small /><div className="roster-name"><strong>{player.name}</strong><small>{player.role}</small></div><div className="roster-rating"><strong>{player.score}</strong><small>IQ SCORE</small></div><span className="online-status"><i /> Active</span></div>)}</div></section>
            </section>
          )}

          {active === "Scouting" && (
            <section className="view-section">
              <SectionTitle eyebrow="PLAYER DISCOVERY" title="Scout rising talent" action={<label className="search-box"><Icon>⌕</Icon><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search players" aria-label="Search players" /></label>} />
              <section className="panel full-panel"><SectionTitle eyebrow="BGMI · INDIA" title="Player leaderboard" /><div className="leaderboard">{filteredPlayers.length ? filteredPlayers.map((player) => <div className="leader-row" key={player.rank}><strong className="leader-rank">{player.rank}</strong><Avatar initials={player.tag.slice(0, 2)} small /><span className="leader-name"><strong>{player.name}</strong><small>{player.tag}</small></span><span className="leader-score"><strong>{player.score}</strong><small>IQ RATING</small></span><span className="leader-change">{player.change}</span><button className="outline-button" onClick={() => tellUser(`Added ${player.name} to your scouting list.`)}>Scout player</button></div>) : <p className="empty-state">No players match “{query}”. Try another name or tag.</p>}</div></section>
              <p className="disclaimer">Rankings are based on demo data and are not official in-game BGMI leaderboards.</p>
            </section>
          )}

          {active === "Tournaments" && (
            <section className="view-section">
              <SectionTitle eyebrow="COMPETE & CLIMB" title="Tournament intelligence" action={<button className="primary-button" onClick={() => tellUser("Tournament submission is coming soon.")}>＋ Find tournaments</button>} />
              <section className="panel full-panel"><SectionTitle eyebrow="YOUR CALENDAR" title="Upcoming tournaments" /><div className="tournament-list">{dashboard.tournaments.map((event) => <article className="tournament-row" key={event.name}><div className="date-block"><strong>{event.date.split(" ")[0]}</strong><small>{event.date.split(" ")[1]}</small></div><div className="tournament-name"><strong>{event.name}</strong><small>{event.type}</small></div><span className="event-status">{event.status}</span><button className="row-arrow" aria-label={`View ${event.name}`} onClick={() => tellUser(`${event.name} details opened.`)}>↗</button></article>)}</div></section>
              <section className="panel"><SectionTitle eyebrow="PREPARE WITH PURPOSE" title="Tournament readiness" /><p className="body-copy">Your squad has a 92% synergy score and 6 scrims this week. Keep reviewing match insights together before your next qualifier.</p></section>
            </section>
          )}

          {active === "AI Coach" && (
            <section className="view-section">
              <SectionTitle eyebrow="AI-ASSISTED TRAINING" title="Your coaching room" action={<span className="ai-badge">✦ INSIGHTS FROM YOUR MATCHES</span>} />
              <section className="panel full-panel"><SectionTitle eyebrow={dashboard.coaching.tag} title={dashboard.coaching.title} /><CoachCard coaching={dashboard.coaching} /><div className="coach-next"><strong>Try this in your next session</strong><p>Review your first two rotations after each match. Compare your route with the final safe-zone position and note when you had to take an avoidable fight.</p></div></section>
              <section className="panel"><SectionTitle eyebrow="TRAINING PLAN" title="A focused 20-minute routine" /><div className="routine-list"><div><span>01</span><strong>Warm up your aim</strong><small>5 min · Training grounds</small></div><div><span>02</span><strong>Practice close-range fights</strong><small>10 min · TDM arena</small></div><div><span>03</span><strong>Review your match rotations</strong><small>5 min · Match history</small></div></div></section>
            </section>
          )}

          <footer className="page-footer"><span>ESPORTSIQ INDIA <span className="footer-dot">·</span> PLAY SMARTER. RISE HIGHER.</span><span>BGMI is the initial supported game.</span></footer>
        </div>
      </main>

      {liveOpen && (
        <div className="modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) { if (sharing) stopLiveSession(); setLiveOpen(false); } }}>
          <section className="live-modal" role="dialog" aria-modal="true" aria-labelledby="live-title">
            <button className="modal-close" aria-label="Close live analysis" onClick={() => { if (sharing) stopLiveSession(); setLiveOpen(false); }}>×</button>
            <div className="live-modal-icon"><span className="live-pulse" /></div>
            <div className="eyebrow">CONSENT-BASED SESSION</div>
            <h2 id="live-title">{sharing ? "You’re in the session" : "Bring your match into focus."}</h2>
            <p className="modal-intro">{sharing ? sessionMessage : "Share your BGMI match screen to start a private live-analysis session. You choose exactly what to share."}</p>
            {sharing ? <video ref={videoRef} className="screen-preview" autoPlay muted playsInline aria-label="Local screen preview" /> : (
              <label className="consent-check"><input type="checkbox" checked={consent} onChange={(event) => setConsent(event.target.checked)} /><span>I consent to sharing my selected screen for this live session. I understand I can stop sharing at any time.</span></label>
            )}
            <div className="privacy-note"><span>♢</span><span>Your screen stays on this device in this demo. Video is not recorded or uploaded.</span></div>
            <button className={`primary-button modal-action${sharing ? " stop-button" : ""}`} onClick={sharing ? stopLiveSession : startLiveSession}>{sharing ? "Stop sharing" : "Share screen & start session"} <span>→</span></button>
          </section>
        </div>
      )}
      {notice && <div className="toast" role="status">{notice}</div>}
    </div>
  );
}

function CoachCard({ coaching }) {
  return <div className="coach-feature coach-feature-expanded"><div className="coach-icon">⌖</div><div className="coach-tag">{coaching.tag}</div><p>{coaching.text}</p></div>;
}

export default App;
