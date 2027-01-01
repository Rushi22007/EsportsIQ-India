const crypto = require("node:crypto");
const fs = require("node:fs");
const path = require("node:path");
const { DatabaseSync } = require("node:sqlite");
const argon2 = require("argon2");
const config = require("../config");

let dbInstance = null;

function ensureDir(filePath) {
  const dir = path.dirname(filePath);
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
}

function getDb() {
  if (dbInstance) return dbInstance;

  if (config.SQLITE_PATH !== ":memory:") {
    ensureDir(config.SQLITE_PATH);
  }
  const db = new DatabaseSync(config.SQLITE_PATH);
  db.exec("PRAGMA journal_mode = WAL;");
  db.exec("PRAGMA foreign_keys = ON;");

  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      email TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,
      display_name TEXT NOT NULL,
      is_active INTEGER NOT NULL DEFAULT 1,
      date_of_birth TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS roles (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL UNIQUE
    );

    CREATE TABLE IF NOT EXISTS user_roles (
      user_id TEXT NOT NULL,
      role_id TEXT NOT NULL,
      PRIMARY KEY (user_id, role_id),
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
      FOREIGN KEY (role_id) REFERENCES roles(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS refresh_tokens (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      token_hash TEXT NOT NULL UNIQUE,
      expires_at TEXT NOT NULL,
      revoked_at TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS players (
      id TEXT PRIMARY KEY,
      user_id TEXT UNIQUE,
      ign TEXT NOT NULL UNIQUE,
      display_name TEXT NOT NULL,
      team_name TEXT NOT NULL,
      game_code TEXT NOT NULL DEFAULT 'bgmi',
      tier TEXT NOT NULL DEFAULT 'Tier 1 PRO',
      role_label TEXT NOT NULL DEFAULT 'Assaulter',
      map_specialty TEXT NOT NULL DEFAULT 'Erangel',
      kd_ratio REAL NOT NULL DEFAULT 0,
      finish_contrib REAL NOT NULL DEFAULT 0,
      survival_rating TEXT NOT NULL DEFAULT 'A',
      points INTEGER NOT NULL DEFAULT 0,
      region TEXT NOT NULL DEFAULT 'India',
      avatar_url TEXT NOT NULL DEFAULT 'assets/avatar-1.jpg',
      visibility TEXT NOT NULL DEFAULT 'public',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS tournaments (
      id TEXT PRIMARY KEY,
      organiser_id TEXT NOT NULL,
      game_code TEXT NOT NULL DEFAULT 'bgmi',
      name TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'active',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS matches (
      id TEXT PRIMARY KEY,
      tournament_id TEXT NOT NULL,
      match_number INTEGER NOT NULL,
      map_name TEXT NOT NULL,
      scheduled_at TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (tournament_id) REFERENCES tournaments(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS match_submissions (
      id TEXT PRIMARY KEY,
      match_id TEXT NOT NULL,
      submitted_by TEXT NOT NULL,
      source TEXT NOT NULL DEFAULT 'screenshot',
      raw_json TEXT NOT NULL DEFAULT '{}',
      status TEXT NOT NULL DEFAULT 'pending',
      reviewer_id TEXT,
      reviewed_at TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (match_id) REFERENCES matches(id) ON DELETE CASCADE
    );

    CREATE UNIQUE INDEX IF NOT EXISTS idx_one_approved_per_match
      ON match_submissions (match_id) WHERE status = 'approved';

    CREATE TABLE IF NOT EXISTS player_bookmarks (
      user_id TEXT NOT NULL,
      player_id TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      PRIMARY KEY (user_id, player_id)
    );

    CREATE TABLE IF NOT EXISTS partnership_enquiries (
      id TEXT PRIMARY KEY,
      ign TEXT NOT NULL,
      email TEXT NOT NULL,
      type TEXT NOT NULL DEFAULT 'claim',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS audit_logs (
      id TEXT PRIMARY KEY,
      actor_id TEXT,
      action TEXT NOT NULL,
      entity TEXT NOT NULL,
      entity_id TEXT NOT NULL,
      details_json TEXT NOT NULL DEFAULT '{}',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS idempotency_keys (
      key TEXT PRIMARY KEY,
      method TEXT NOT NULL,
      path TEXT NOT NULL,
      status_code INTEGER NOT NULL,
      response_json TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    -- AI Coach & Virtual Team Manager Tables
    CREATE TABLE IF NOT EXISTS games (
      id TEXT PRIMARY KEY,
      code TEXT NOT NULL UNIQUE,
      name TEXT NOT NULL,
      genre TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'active'
    );

    CREATE TABLE IF NOT EXISTS teams (
      id TEXT PRIMARY KEY,
      game_code TEXT NOT NULL DEFAULT 'bgmi',
      name TEXT NOT NULL,
      description TEXT,
      owner_id TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS team_members (
      id TEXT PRIMARY KEY,
      team_id TEXT NOT NULL,
      player_id TEXT NOT NULL,
      team_role TEXT NOT NULL,
      suggested_role TEXT NOT NULL,
      strongest_area TEXT NOT NULL,
      approved INTEGER NOT NULL DEFAULT 1,
      UNIQUE(team_id, player_id),
      FOREIGN KEY (team_id) REFERENCES teams(id) ON DELETE CASCADE,
      FOREIGN KEY (player_id) REFERENCES players(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS skill_assessments (
      id TEXT PRIMARY KEY,
      player_id TEXT NOT NULL,
      game_code TEXT NOT NULL DEFAULT 'bgmi',
      skill_name TEXT NOT NULL,
      score REAL NOT NULL,
      previous_score REAL,
      target_score REAL,
      confidence REAL NOT NULL DEFAULT 0.82,
      sample_size INTEGER NOT NULL DEFAULT 10,
      model_version TEXT NOT NULL DEFAULT 'bgmi-skill-v1',
      evidence_json TEXT NOT NULL DEFAULT '{}',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS gameplay_events (
      id TEXT PRIMARY KEY,
      match_id TEXT NOT NULL,
      timestamp_label TEXT NOT NULL,
      stage TEXT NOT NULL,
      situation_title TEXT NOT NULL,
      weakness_tag TEXT NOT NULL,
      observations_json TEXT NOT NULL DEFAULT '[]',
      recommendations_json TEXT NOT NULL DEFAULT '[]',
      confidence REAL NOT NULL DEFAULT 0.84,
      needs_video_confirmation INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS coach_conversations (
      id TEXT PRIMARY KEY,
      user_id TEXT,
      player_id TEXT,
      game_code TEXT NOT NULL DEFAULT 'bgmi',
      conversation_type TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS coach_messages (
      id TEXT PRIMARY KEY,
      conversation_id TEXT NOT NULL,
      sender TEXT NOT NULL,
      message TEXT NOT NULL,
      agent_name TEXT NOT NULL,
      evidence_json TEXT NOT NULL DEFAULT '{}',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (conversation_id) REFERENCES coach_conversations(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS training_activities (
      id TEXT PRIMARY KEY,
      player_id TEXT NOT NULL,
      game_code TEXT NOT NULL DEFAULT 'bgmi',
      day_order INTEGER NOT NULL,
      day_label TEXT NOT NULL,
      target_skill TEXT NOT NULL,
      activity_name TEXT NOT NULL,
      duration_minutes INTEGER NOT NULL DEFAULT 45,
      completed INTEGER NOT NULL DEFAULT 0,
      completed_at TEXT
    );

    CREATE TABLE IF NOT EXISTS team_practice_sessions (
      id TEXT PRIMARY KEY,
      team_id TEXT NOT NULL,
      session_title TEXT NOT NULL,
      session_type TEXT NOT NULL,
      scheduled_at TEXT NOT NULL,
      duration_minutes INTEGER NOT NULL DEFAULT 90,
      status TEXT NOT NULL DEFAULT 'scheduled'
    );

    CREATE TABLE IF NOT EXISTS practice_attendance (
      id TEXT PRIMARY KEY,
      session_id TEXT NOT NULL,
      player_id TEXT NOT NULL,
      attendance_status TEXT NOT NULL DEFAULT 'confirmed',
      UNIQUE(session_id, player_id)
    );

    -- Live Match Intelligence & Screen Capture Tables
    CREATE TABLE IF NOT EXISTS email_otps (
      id TEXT PRIMARY KEY,
      email TEXT NOT NULL,
      otp_hash TEXT NOT NULL,
      verified INTEGER NOT NULL DEFAULT 0,
      expires_at TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS linked_game_accounts (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      game TEXT NOT NULL DEFAULT 'bgmi',
      game_player_id TEXT NOT NULL,
      in_game_name TEXT NOT NULL,
      verified INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE(user_id, game)
    );

    CREATE TABLE IF NOT EXISTS match_analysis_sessions (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'awaiting_consent',
      capture_source TEXT NOT NULL DEFAULT 'android_mediaprojection',
      started_at TEXT NOT NULL DEFAULT (datetime('now')),
      ended_at TEXT
    );

    CREATE TABLE IF NOT EXISTS capture_consents (
      id TEXT PRIMARY KEY,
      session_id TEXT NOT NULL,
      approved INTEGER NOT NULL DEFAULT 0,
      permission_method TEXT NOT NULL DEFAULT 'Android MediaProjection',
      granted_at TEXT,
      revoked_at TEXT,
      FOREIGN KEY (session_id) REFERENCES match_analysis_sessions(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS capture_streams (
      id TEXT PRIMARY KEY,
      session_id TEXT NOT NULL,
      capture_source TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'idle',
      FOREIGN KEY (session_id) REFERENCES match_analysis_sessions(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS captured_assets (
      id TEXT PRIMARY KEY,
      session_id TEXT NOT NULL,
      storage_path TEXT NOT NULL,
      frame_index INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (session_id) REFERENCES match_analysis_sessions(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS detected_match_events (
      id TEXT PRIMARY KEY,
      session_id TEXT NOT NULL,
      event_type TEXT NOT NULL,
      detail TEXT NOT NULL,
      confidence REAL NOT NULL,
      reliable INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (session_id) REFERENCES match_analysis_sessions(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS match_metric_snapshots (
      id TEXT PRIMARY KEY,
      session_id TEXT NOT NULL,
      metric_name TEXT NOT NULL,
      metric_value REAL NOT NULL,
      status TEXT NOT NULL DEFAULT 'verified',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (session_id) REFERENCES match_analysis_sessions(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS match_predictions (
      id TEXT PRIMARY KEY,
      session_id TEXT NOT NULL,
      prediction_type TEXT NOT NULL,
      summary TEXT NOT NULL,
      confidence REAL NOT NULL,
      data_sufficient INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (session_id) REFERENCES match_analysis_sessions(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS match_analysis_reports (
      id TEXT PRIMARY KEY,
      session_id TEXT NOT NULL UNIQUE,
      report_path TEXT NOT NULL,
      summary_json TEXT NOT NULL DEFAULT '{}',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (session_id) REFERENCES match_analysis_sessions(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS ai_model_registry (
      id TEXT PRIMARY KEY,
      game_code TEXT NOT NULL,
      model_name TEXT NOT NULL,
      model_version TEXT NOT NULL,
      model_type TEXT NOT NULL,
      evaluation_metrics_json TEXT NOT NULL DEFAULT '{}',
      active INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS coach_feedback (
      id TEXT PRIMARY KEY,
      message_id TEXT,
      user_id TEXT,
      rating INTEGER NOT NULL CHECK (rating BETWEEN 1 AND 5),
      feedback TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS player_memory (
      id TEXT PRIMARY KEY,
      player_id TEXT NOT NULL,
      week_label TEXT NOT NULL,
      category TEXT NOT NULL,
      summary TEXT NOT NULL,
      delta_note TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE INDEX IF NOT EXISTS idx_players_points ON players(points DESC);
    CREATE INDEX IF NOT EXISTS idx_players_game ON players(game_code);
    CREATE INDEX IF NOT EXISTS idx_submissions_match ON match_submissions(match_id);
    CREATE INDEX IF NOT EXISTS idx_skill_player ON skill_assessments(player_id);
    CREATE INDEX IF NOT EXISTS idx_events_match ON gameplay_events(match_id);
  `);

  dbInstance = db;
  return db;
}

/**
 * Automatic SQL Transaction wrapper with guaranteed ROLLBACK on any thrown error.
 */
function withTransaction(fn) {
  const db = getDb();
  db.exec("BEGIN IMMEDIATE");
  try {
    const result = fn(db);
    db.exec("COMMIT");
    return result;
  } catch (err) {
    try {
      db.exec("ROLLBACK");
    } catch {
      // Ignore rollback error if transaction already aborted
    }
    throw err;
  }
}

async function seedDatabase() {
  const db = getDb();
  const roleNames = ["player", "manager", "coach", "organiser", "scout", "admin"];
  const insertRole = db.prepare("INSERT OR IGNORE INTO roles (id, name) VALUES (?, ?)");
  for (const r of roleNames) {
    insertRole.run(crypto.randomUUID(), r);
  }

  // Seed default demo users with Argon2id hashes if table is empty
  const userCount = db.prepare("SELECT COUNT(*) AS count FROM users").get().count;
  if (userCount === 0) {
    const demoHashOptions = {
      type: argon2.argon2id,
      memoryCost: config.isTest ? 8192 : config.ARGON2_MEMORY_COST,
      timeCost: config.isTest ? 2 : config.ARGON2_TIME_COST,
      parallelism: config.isTest ? 1 : config.ARGON2_PARALLELISM,
    };

    const seedUsers = [
      { id: "usr-player-1", email: "slayer@esportsiq.in", pw: "SlayerPass#2027", name: "IND_Slayer", role: "player" },
      { id: "usr-coach-1", email: "coach@esportsiq.in", pw: "CoachIntel#2027", name: "Coach Vikram", role: "coach" },
      { id: "usr-org-1", email: "organiser@esportsiq.in", pw: "ScrimHost#2027", name: "Underdog Cup Org", role: "organiser" },
      { id: "usr-admin-1", email: "admin@esportsiq.in", pw: "AdminGuard#2027", name: "Platform Admin", role: "admin" },
    ];

    const insertUser = db.prepare(
      "INSERT INTO users (id, email, password_hash, display_name, date_of_birth) VALUES (?, ?, ?, ?, ?)"
    );
    const getRoleId = db.prepare("SELECT id FROM roles WHERE name = ?");
    const insertUserRole = db.prepare(
      "INSERT OR IGNORE INTO user_roles (user_id, role_id) VALUES (?, ?)"
    );

    for (const u of seedUsers) {
      const hash = await argon2.hash(u.pw, demoHashOptions);
      insertUser.run(u.id, u.email, hash, u.name, "2002-05-14");
      const roleRow = getRoleId.get(u.role);
      if (roleRow) insertUserRole.run(u.id, roleRow.id);
    }
  }

  // Seed 24 competitive Indian BGMI players for realistic search, filtering & pagination
  const playerCount = db.prepare("SELECT COUNT(*) AS count FROM players").get().count;
  if (playerCount === 0) {
    const avatars = [
      "assets/player-main.jpg",
      "assets/avatar-1.jpg",
      "assets/avatar-2.jpg",
      "assets/avatar-3.jpg",
      "assets/avatar-4.jpg",
    ];
    const seedPlayers = [
      ["plr-1", "usr-player-1", "IND_Slayer", "Arjun Mehta", "Team Elite", "Tier 1 PRO", "IGL / Entry", "Erangel", 5.14, 34.2, "S+", 2840, "Mumbai"],
      ["plr-2", null, "SOUL_MortalX", "Rohan Verma", "Soul Reapers", "Tier 1 PRO", "Support", "Erangel", 4.82, 31.5, "S+", 2795, "Pune"],
      ["plr-3", null, "GODL_Vortex", "Karan Kapoor", "GodLike IND", "Tier 1 PRO", "Assaulter", "Miramar", 4.67, 29.8, "S", 2742, "Delhi"],
      ["plr-4", null, "TX_Phantom", "Siddharth Nair", "Team XSpark", "Tier 1 PRO", "Sniper", "Erangel", 4.51, 28.4, "S", 2688, "Kochi"],
      ["plr-5", null, "OG_Blaze", "Aditya Rao", "Orangutan GG", "Tier 1 PRO", "Entry Fragger", "Sanhok", 4.44, 30.1, "S", 2645, "Bengaluru"],
      ["plr-6", null, "BLD_Knight", "Vikram Singh", "Blind Esports", "Tier 1 PRO", "IGL", "Miramar", 4.28, 26.9, "A+", 2590, "Jaipur"],
      ["plr-7", null, "REV_Nova", "Kabir Sharma", "Revenant IND", "Tier 1 PRO", "Assaulter", "Erangel", 4.19, 27.6, "A+", 2544, "Chandigarh"],
      ["plr-8", null, "GE_Raptor", "Nikhil Joshi", "Global Esports", "Tier 1 PRO", "Support", "Vikendi", 4.12, 25.4, "A+", 2502, "Hyderabad"],
      ["plr-9", null, "IND_Kratos", "Pranav Kulkarni", "Deccan Hawks", "Tier 2", "Entry Fragger", "Erangel", 3.98, 26.1, "A+", 2461, "Pune"],
      ["plr-10", null, "MUM_Zenith", "Devansh Patel", "Coastal Five", "Tier 2", "Assaulter", "Miramar", 3.92, 24.8, "A", 2425, "Ahmedabad"],
      ["plr-11", null, "HYD_Reaper", "Sai Teja", "Nizam Squad", "Tier 2", "Sniper", "Miramar", 3.87, 23.7, "A", 2389, "Hyderabad"],
      ["plr-12", null, "KOL_Viper", "Ritvik Banerjee", "Bengal Pulse", "Tier 2", "IGL", "Sanhok", 3.81, 22.9, "A", 2354, "Kolkata"],
      ["plr-13", null, "BLR_Clutch", "Harshvardhan S", "Silicon Wolves", "Tier 2", "Support", "Erangel", 3.74, 24.2, "A", 2320, "Bengaluru"],
      ["plr-14", null, "DEL_Fury", "Yash Tiwari", "Capital Strike", "Underdog", "Entry Fragger", "Sanhok", 3.68, 25.6, "A", 2285, "New Delhi"],
      ["plr-15", null, "CHN_Spectre", "Karthik R", "Marina Esports", "Underdog", "Assaulter", "Erangel", 3.61, 21.8, "A-", 2248, "Chennai"],
      ["plr-16", null, "PUN_Shadow", "Omkar Deshmukh", "Sahyadri Force", "Underdog", "Sniper", "Vikendi", 3.55, 22.3, "A-", 2212, "Pune"],
      ["plr-17", null, "LKO_Titan", "Anurag Mishra", "Awadh Raiders", "Underdog", "IGL", "Miramar", 3.49, 20.9, "B+", 2178, "Lucknow"],
      ["plr-18", null, "IND_Draco", "Tushar Verma", "Team Elite", "Tier 1 PRO", "Support", "Erangel", 3.44, 23.1, "B+", 2145, "Nagpur"],
      ["plr-19", null, "SUR_Pulse", "Meet Desai", "Diamond City", "Underdog", "Assaulter", "Sanhok", 3.38, 21.2, "B+", 2110, "Surat"],
      ["plr-20", null, "GHY_Frost", "Rishabh Das", "Northeast Arc", "Underdog", "Sniper", "Vikendi", 3.31, 19.8, "B+", 2075, "Guwahati"],
      ["plr-21", null, "IND_Orion", "Manav Bhatia", "Apex Scrims", "Tier 2", "IGL", "Erangel", 3.27, 20.4, "B", 2042, "Noida"],
      ["plr-22", null, "KOC_Striker", "Abin Thomas", "Malabar Crew", "Underdog", "Entry Fragger", "Sanhok", 3.21, 22.0, "B", 2008, "Kochi"],
      ["plr-23", null, "JPR_Raze", "Kunal Rathore", "Pink City GG", "Underdog", "Assaulter", "Miramar", 3.16, 19.2, "B", 1974, "Jaipur"],
      ["plr-24", null, "PAT_Havoc", "Rohan Kumar", "Magadh Gaming", "Underdog", "Support", "Vikendi", 3.09, 18.6, "B", 1940, "Patna"],
    ];

    const insertPlayer = db.prepare(`
      INSERT INTO players (
        id, user_id, ign, display_name, team_name, game_code, tier, role_label,
        map_specialty, kd_ratio, finish_contrib, survival_rating, points, region, avatar_url
      ) VALUES (?, ?, ?, ?, ?, 'bgmi', ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    seedPlayers.forEach((p, idx) => {
      insertPlayer.run(...p, avatars[idx % avatars.length]);
    });
  }

  // Seed tournament & match for submission/verification/rollback demo
  const tourCount = db.prepare("SELECT COUNT(*) AS count FROM tournaments").get().count;
  if (tourCount === 0) {
    db.prepare("INSERT INTO tournaments (id, organiser_id, game_code, name, status) VALUES (?, ?, ?, ?, ?)")
      .run("tour-uc-s4", "usr-org-1", "bgmi", "Underdog Cup Season 4", "active");
    db.prepare("INSERT INTO matches (id, tournament_id, match_number, map_name, scheduled_at) VALUES (?, ?, ?, ?, ?)")
      .run("match-uc-7", "tour-uc-s4", 7, "Erangel", new Date().toISOString());
    db.prepare("INSERT INTO matches (id, tournament_id, match_number, map_name, scheduled_at) VALUES (?, ?, ?, ?, ?)")
      .run("match-uc-8", "tour-uc-s4", 8, "Miramar", new Date().toISOString());
  }

  // Seed multi-game registry (BGMI first, Valorant second, Free Fire MAX third)
  const gameCount = db.prepare("SELECT COUNT(*) AS count FROM games").get().count;
  if (gameCount === 0) {
    const insGame = db.prepare("INSERT INTO games (id, code, name, genre, status) VALUES (?, ?, ?, ?, ?)");
    insGame.run("game-bgmi", "bgmi", "Battlegrounds Mobile India", "battle_royale", "active");
    insGame.run("game-val", "valorant", "Valorant", "fps", "planned_phase_2");
    insGame.run("game-ffm", "free_fire_max", "Free Fire MAX", "battle_royale", "planned_phase_3");
  }

  // Seed Team Elite (5-player squad with AI role recommendations)
  const teamCount = db.prepare("SELECT COUNT(*) AS count FROM teams").get().count;
  if (teamCount === 0) {
    db.prepare("INSERT INTO teams (id, game_code, name, description, owner_id) VALUES (?, 'bgmi', ?, ?, ?)")
      .run("team-elite", "Team Elite", "Tier 1 Indian BGMI competitive scrim roster", "usr-player-1");

    const insMem = db.prepare(
      `INSERT INTO team_members (id, team_id, player_id, team_role, suggested_role, strongest_area, approved)
       VALUES (?, 'team-elite', ?, ?, ?, ?, 1)`
    );
    insMem.run("tm-1", "plr-1", "Entry fragger", "Entry fragger", "Aggressive engagements");
    insMem.run("tm-2", "plr-6", "IGL", "IGL", "Tactical awareness");
    insMem.run("tm-3", "plr-18", "Support", "Support", "Support performance");
    insMem.run("tm-4", "plr-3", "Assaulter", "Assaulter", "Consistent combat");
    insMem.run("tm-5", "plr-2", "Flex", "Flex", "Survival and recovery");
  }

  // Seed illustrative BGMI skill assessment for IND_Slayer (Aim 78, Positioning 42 -> Target 55)
  const skillCount = db.prepare("SELECT COUNT(*) AS count FROM skill_assessments").get().count;
  if (skillCount === 0) {
    const insSkill = db.prepare(
      `INSERT INTO skill_assessments (id, player_id, game_code, skill_name, score, previous_score, target_score, confidence, sample_size, model_version, evidence_json)
       VALUES (?, 'plr-1', 'bgmi', ?, ?, ?, ?, ?, 10, 'bgmi-skill-v1', ?)`
    );
    insSkill.run("sk-aim", "Aim", 78, 74, 83, 0.89, JSON.stringify({ note: "Illustrative — strong recoil stability across last 10 uploaded matches" }));
    insSkill.run("sk-pos", "Positioning", 42, 39, 55, 0.81, JSON.stringify({ note: "Priority improvement area — exposed entries in Zone 3–4 transitions" }));
    insSkill.run("sk-sur", "Survival", 64, 60, 72, 0.86, JSON.stringify({ note: "Solid endgame survival once inside Zone 4" }));
    insSkill.run("sk-tw", "Teamwork", 71, 67, 78, 0.84, JSON.stringify({ note: "Consistent trade support with Entry/Flex pair" }));
    insSkill.run("sk-dec", "Decision", 58, 55, 68, 0.79, JSON.stringify({ note: "Needs video confirmation for high-pressure push timings" }));
  }

  // Seed gameplay replay events (timestamped evidence)
  const evCount = db.prepare("SELECT COUNT(*) AS count FROM gameplay_events").get().count;
  if (evCount === 0) {
    const insEv = db.prepare(
      `INSERT INTO gameplay_events (id, match_id, timestamp_label, stage, situation_title, weakness_tag, observations_json, recommendations_json, confidence, needs_video_confirmation)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    );
    insEv.run(
      "ev-1",
      "match-uc-7",
      "18:42",
      "Team engagement",
      "Poor team positioning",
      "Team coordination",
      JSON.stringify([
        "Two squad members were separated.",
        "The team had limited mutual support.",
        "One player was exposed during an engagement.",
        "The squad lost its numerical advantage.",
      ]),
      JSON.stringify([
        "Practise maintaining support distance.",
        "Assign clear engagement and support roles.",
        "Review team positioning before taking fights.",
        "Practise coordinated team rotations.",
      ]),
      0.86,
      0
    );
    insEv.run(
      "ev-2",
      "match-uc-7",
      "04:15",
      "Early game",
      "Delayed loot exit",
      "Rotation timing",
      JSON.stringify([
        "Squad stayed in compound 35s after first circle announcement.",
        "Vehicle staging completed under zone pressure.",
      ]),
      JSON.stringify([
        "Designate one scout to stage vehicles at 02:45.",
        "Cut low-priority looting when compound is edge-locked.",
      ]),
      0.74,
      1
    );
  }

  // Seed Mon–Sun weekly training plan
  const trainCount = db.prepare("SELECT COUNT(*) AS count FROM training_activities").get().count;
  if (trainCount === 0) {
    const insT = db.prepare(
      `INSERT INTO training_activities (id, player_id, game_code, day_order, day_label, target_skill, activity_name, duration_minutes, completed)
       VALUES (?, 'plr-1', 'bgmi', ?, ?, ?, ?, ?, ?)`
    );
    insT.run("tr-1", 1, "Monday", "Aim", "Aim and recoil drills", 45, 1);
    insT.run("tr-2", 2, "Tuesday", "Positioning", "Positioning review", 40, 1);
    insT.run("tr-3", 3, "Wednesday", "Teamwork", "Team coordination", 60, 0);
    insT.run("tr-4", 4, "Thursday", "Positioning", "Rotation analysis", 45, 0);
    insT.run("tr-5", 5, "Friday", "Combat", "Combat practice", 50, 0);
    insT.run("tr-6", 6, "Saturday", "Team", "Team scrims", 120, 0);
    insT.run("tr-7", 7, "Sunday", "Decision", "Match review", 45, 0);
  }

  // Seed team practice sessions & memory timeline
  const pracCount = db.prepare("SELECT COUNT(*) AS count FROM team_practice_sessions").get().count;
  if (pracCount === 0) {
    db.prepare(
      `INSERT INTO team_practice_sessions (id, team_id, session_title, session_type, scheduled_at, duration_minutes, status)
       VALUES (?, 'team-elite', ?, ?, ?, ?, 'scheduled')`
    ).run("ps-1", "Erangel Phase 3 Rotation Block", "Rotation & Comms", new Date(Date.now() + 86400_000).toISOString(), 90);
    db.prepare(
      `INSERT INTO team_practice_sessions (id, team_id, session_title, session_type, scheduled_at, duration_minutes, status)
       VALUES (?, 'team-elite', ?, ?, ?, ?, 'completed')`
    ).run("ps-2", "Support Distance & Revive Drills", "Team Coordination", new Date(Date.now() - 86400_000).toISOString(), 60);
  }

  const memCount = db.prepare("SELECT COUNT(*) AS count FROM player_memory").get().count;
  if (memCount === 0) {
    const insM = db.prepare(
      `INSERT INTO player_memory (id, player_id, week_label, category, summary, delta_note)
       VALUES (?, 'plr-1', ?, ?, ?, ?)`
    );
    insM.run("mem-1", "Week 1", "Weakness", "Identified positioning & Zone 3 exposure as primary weakness.", "Baseline: 42/100");
    insM.run("mem-2", "Week 2", "Training", "Completed Mon Aim & Tue Positioning review drills.", "2/7 drills logged");
    insM.run("mem-3", "Week 3", "Evaluation", "Scheduled review after 10 verified BGMI scrim matches.", "Target: 55/100");
  }

  const modelCount = db.prepare("SELECT COUNT(*) AS count FROM ai_model_registry").get().count;
  if (modelCount === 0) {
    const insMod = db.prepare(
      `INSERT INTO ai_model_registry (id, game_code, model_name, model_version, model_type, evaluation_metrics_json, active)
       VALUES (?, ?, ?, ?, ?, ?, ?)`
    );
    insMod.run("mod-1", "bgmi", "bgmi-skill-gap", "v1.0.0", "random-forest", JSON.stringify({ f1: 0.82, mae: 4.1 }), 1);
    insMod.run("mod-2", "bgmi", "bgmi-trend-xgb", "v0.9.0", "xgboost", JSON.stringify({ rmse: 5.4 }), 1);
    insMod.run("mod-3", "bgmi", "bgmi-event-yolo", "v0.1.0-draft", "yolo-cv", JSON.stringify({ status: "collecting-labelled-frames" }), 0);
  }

  const linkedCount = db.prepare("SELECT COUNT(*) AS count FROM linked_game_accounts").get().count;
  if (linkedCount === 0) {
    db.prepare(
      "INSERT INTO linked_game_accounts (id, user_id, game, game_player_id, in_game_name, verified) VALUES (?, ?, 'bgmi', ?, ?, 1)"
    ).run("lga-1", "usr-player-1", "5219487361", "IND_Slayer");
  }
}

module.exports = { getDb, withTransaction, seedDatabase };
