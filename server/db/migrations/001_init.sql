-- SKYHOOP server: the first schema. Coins are integers, times ISO 8601 strings (challenge clocks: ms).

CREATE TABLE players (
  id TEXT PRIMARY KEY,
  nickname TEXT NOT NULL,               -- the own name (the player's phone, a LAN room)
  public_nickname TEXT NOT NULL,        -- generated: the only name others see ONLINE
  locale TEXT NOT NULL,
  level INTEGER NOT NULL,
  coins INTEGER NOT NULL DEFAULT 0,
  restrictions TEXT NOT NULL DEFAULT '[]',
  skin_id TEXT NOT NULL DEFAULT 'DEFAULT',
  card_number TEXT NOT NULL,
  card_holder TEXT NOT NULL,
  card_expires TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE TABLE transactions (
  id TEXT PRIMARY KEY,
  player_id TEXT NOT NULL REFERENCES players(id),
  amount INTEGER NOT NULL,
  type TEXT NOT NULL,
  reason_code TEXT NOT NULL,
  gross_amount INTEGER,
  tax_amount INTEGER,
  net_amount INTEGER,
  description TEXT NOT NULL,
  created_at TEXT NOT NULL
);
CREATE INDEX transactions_player ON transactions(player_id, created_at);

CREATE TABLE inventory (
  player_id TEXT NOT NULL REFERENCES players(id),
  item_id TEXT NOT NULL,
  qty INTEGER NOT NULL,
  PRIMARY KEY (player_id, item_id)
);

CREATE TABLE quests (
  player_id TEXT NOT NULL REFERENCES players(id),
  quest_id TEXT NOT NULL,
  status TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  PRIMARY KEY (player_id, quest_id)
);

CREATE TABLE dialogue_sessions (
  id TEXT PRIMARY KEY,
  player_id TEXT NOT NULL REFERENCES players(id),
  npc_id TEXT NOT NULL,
  scenario_id TEXT NOT NULL,
  node_id TEXT NOT NULL,
  status TEXT NOT NULL,
  messages TEXT NOT NULL,               -- JSON DialogueMessage[] (stored in the player's locale)
  outcome TEXT,                         -- JSON DecisionOutcome
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX dialogue_sessions_player ON dialogue_sessions(player_id, scenario_id, status);

CREATE TABLE scenario_completions (
  player_id TEXT NOT NULL REFERENCES players(id),
  scenario_id TEXT NOT NULL,
  outcome_key TEXT NOT NULL,
  completed_at TEXT NOT NULL,
  PRIMARY KEY (player_id, scenario_id)
);

CREATE TABLE inbox_messages (
  id TEXT PRIMARY KEY,
  player_id TEXT NOT NULL REFERENCES players(id),
  template_id TEXT NOT NULL,
  resolved INTEGER NOT NULL DEFAULT 0,
  action TEXT,
  created_at TEXT NOT NULL
);
CREATE INDEX inbox_player ON inbox_messages(player_id, created_at);

CREATE TABLE loans (
  id TEXT PRIMARY KEY,
  player_id TEXT NOT NULL REFERENCES players(id),
  offer_id TEXT NOT NULL,
  lender_type TEXT NOT NULL,
  principal INTEGER NOT NULL,
  status TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE TABLE loan_installments (
  loan_id TEXT NOT NULL REFERENCES loans(id),
  idx INTEGER NOT NULL,
  due_at TEXT NOT NULL,
  amount INTEGER NOT NULL,              -- the installment (a late fee is added to it)
  paid INTEGER NOT NULL DEFAULT 0,      -- paid of it so far
  late_at TEXT,                         -- when it went overdue (its late fee was added then)
  paid_at TEXT,
  PRIMARY KEY (loan_id, idx)
);

CREATE TABLE tax_liabilities (
  id TEXT PRIMARY KEY,
  player_id TEXT NOT NULL REFERENCES players(id),
  reason_code TEXT NOT NULL,            -- the income it comes from
  gross_amount INTEGER NOT NULL,
  amount INTEGER NOT NULL,              -- the tax
  late_fee INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  due_at TEXT NOT NULL,
  last_fee_at TEXT,
  paid_at TEXT
);
CREATE INDEX tax_liabilities_player ON tax_liabilities(player_id, paid_at);

CREATE TABLE rentals (
  player_id TEXT NOT NULL REFERENCES players(id),
  location_id TEXT NOT NULL,
  rent_per_day INTEGER NOT NULL,
  ends_at TEXT NOT NULL,
  PRIMARY KEY (player_id, location_id)
);

CREATE TABLE market_offers (
  id TEXT PRIMARY KEY,
  location_id TEXT NOT NULL,
  seller_id TEXT REFERENCES players(id), -- NULL: the game itself. Never leaves the server.
  item_id TEXT NOT NULL,
  base_price INTEGER NOT NULL,
  fees INTEGER NOT NULL,
  vat_kind TEXT NOT NULL,               -- a key of TAX_RATES
  stock INTEGER NOT NULL,
  created_at TEXT NOT NULL
);
CREATE INDEX market_offers_location ON market_offers(location_id);

CREATE TABLE auctions (
  id TEXT PRIMARY KEY,
  world_id TEXT NOT NULL,
  building_id TEXT NOT NULL,
  x REAL NOT NULL, y REAL NOT NULL, z REAL NOT NULL,
  district_tier INTEGER NOT NULL,
  starting_price INTEGER NOT NULL,
  current_bid INTEGER NOT NULL,
  min_step INTEGER NOT NULL,
  leader_id TEXT REFERENCES players(id),
  ends_at TEXT NOT NULL,
  lease_hours INTEGER NOT NULL,
  status TEXT NOT NULL,                 -- OPEN | SETTLED
  created_at TEXT NOT NULL
);
CREATE INDEX auctions_open ON auctions(status, ends_at);

CREATE TABLE bids (
  id TEXT PRIMARY KEY,
  auction_id TEXT NOT NULL REFERENCES auctions(id),
  player_id TEXT NOT NULL REFERENCES players(id),
  amount INTEGER NOT NULL,
  created_at TEXT NOT NULL
);

CREATE TABLE businesses (
  id TEXT PRIMARY KEY,
  building_id TEXT NOT NULL,
  owner_id TEXT NOT NULL REFERENCES players(id),
  idea_id TEXT,
  lease_ends_at TEXT NOT NULL,
  daily_fees INTEGER NOT NULL DEFAULT 0,
  revenue_today INTEGER NOT NULL DEFAULT 0,
  day_started_at TEXT NOT NULL,
  status TEXT NOT NULL,                 -- ACTIVE | ENDED
  created_at TEXT NOT NULL
);

CREATE TABLE crypto_prices (
  asset_id TEXT NOT NULL,
  t TEXT NOT NULL,
  price REAL NOT NULL,
  PRIMARY KEY (asset_id, t)
);

CREATE TABLE crypto_holdings (
  player_id TEXT NOT NULL REFERENCES players(id),
  asset_id TEXT NOT NULL,
  qty REAL NOT NULL,
  avg_price REAL NOT NULL,
  PRIMARY KEY (player_id, asset_id)
);

CREATE TABLE crypto_trades (
  id TEXT PRIMARY KEY,
  player_id TEXT NOT NULL REFERENCES players(id),
  asset_id TEXT NOT NULL,
  side TEXT NOT NULL,
  qty REAL NOT NULL,
  price REAL NOT NULL,
  fee INTEGER NOT NULL,
  created_at TEXT NOT NULL
);

CREATE TABLE challenge_runs (
  token TEXT PRIMARY KEY,
  player_id TEXT NOT NULL REFERENCES players(id),
  challenge_id TEXT NOT NULL,
  started_at INTEGER NOT NULL,          -- server time, ms
  used INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE challenge_results (
  player_id TEXT NOT NULL REFERENCES players(id),
  challenge_id TEXT NOT NULL,
  best_time_ms INTEGER,
  completed_at TEXT NOT NULL,
  PRIMARY KEY (player_id, challenge_id)
);

CREATE TABLE challenge_state (
  challenge_id TEXT PRIMARY KEY,
  rotation_index INTEGER NOT NULL,
  scenario_id TEXT,
  active_until TEXT NOT NULL
);

CREATE TABLE match_prizes (
  match_id TEXT NOT NULL,
  player_id TEXT NOT NULL REFERENCES players(id),
  transaction_id TEXT NOT NULL,
  PRIMARY KEY (match_id, player_id)
);

CREATE TABLE meta (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);
