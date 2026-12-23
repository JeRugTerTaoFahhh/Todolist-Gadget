CREATE TABLE quests (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  note TEXT,
  points INTEGER NOT NULL CHECK (typeof(points) = 'integer' AND points BETWEEN 1 AND 500),
  repeat TEXT NOT NULL CHECK (repeat IN ('once', 'daily', 'weekly')),
  weekdays INTEGER NOT NULL DEFAULT 0 CHECK (weekdays BETWEEN 0 AND 127 AND (repeat != 'weekly' OR weekdays > 0)),
  due_on TEXT,
  category TEXT,
  position INTEGER NOT NULL,
  starts_on TEXT NOT NULL,
  done_on TEXT,
  archived_at INTEGER,
  deleted_at INTEGER
);
CREATE INDEX live_quests ON quests (done_on, position) WHERE archived_at IS NULL AND deleted_at IS NULL;

CREATE TABLE completions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  quest_id INTEGER NOT NULL REFERENCES quests (id),
  occurrence_date TEXT NOT NULL,
  attempt INTEGER NOT NULL CHECK (attempt > 0),
  quest_name TEXT NOT NULL,
  points INTEGER NOT NULL,
  completed_on TEXT NOT NULL,
  completed_at INTEGER NOT NULL,
  undone_at INTEGER,
  UNIQUE (quest_id, occurrence_date, attempt)
);
CREATE UNIQUE INDEX one_active_completion ON completions (quest_id, occurrence_date) WHERE undone_at IS NULL;
CREATE INDEX completions_by_day ON completions (completed_on, points) WHERE undone_at IS NULL;

CREATE TABLE rewards (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  price INTEGER NOT NULL CHECK (typeof(price) = 'integer' AND price > 0),
  icon TEXT,
  note TEXT,
  stock INTEGER,
  position INTEGER NOT NULL,
  deleted_at INTEGER,
  CONSTRAINT stock_not_negative CHECK (stock IS NULL OR stock >= 0)
);
CREATE INDEX live_rewards ON rewards (position) WHERE deleted_at IS NULL;

CREATE TABLE settings (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  timezone TEXT NOT NULL DEFAULT 'Asia/Bangkok',
  day_start INTEGER NOT NULL DEFAULT 240 CHECK (day_start BETWEEN 0 AND 1439),
  appearance TEXT NOT NULL DEFAULT '{}' CHECK (json_valid(appearance)),
  goal_reward_id INTEGER REFERENCES rewards (id)
);
INSERT INTO settings (id) VALUES (1);

CREATE TABLE reward_images (
  reward_id INTEGER PRIMARY KEY REFERENCES rewards (id),
  type TEXT NOT NULL,
  bytes BLOB NOT NULL,
  updated_at INTEGER NOT NULL
);

CREATE TABLE redemptions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  reward_id INTEGER NOT NULL REFERENCES rewards (id),
  reward_name TEXT NOT NULL,
  price INTEGER NOT NULL,
  request_key TEXT NOT NULL UNIQUE,
  redeemed_at INTEGER NOT NULL,
  used_at INTEGER,
  refunded_at INTEGER,
  CHECK (used_at IS NULL OR refunded_at IS NULL)
);
CREATE INDEX redemptions_kept ON redemptions (redeemed_at) WHERE refunded_at IS NULL;

CREATE TABLE ledger (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  delta INTEGER NOT NULL CHECK (typeof(delta) = 'integer'),
  reason TEXT NOT NULL,
  ref_id INTEGER NOT NULL,
  idempotency_key TEXT NOT NULL UNIQUE,
  created_at INTEGER NOT NULL,
  CHECK ((reason IN ('quest', 'refund') AND delta > 0) OR (reason IN ('undo', 'redeem') AND delta < 0))
);
CREATE INDEX ledger_by_reason ON ledger (reason, id);

-- A cache of the ledger. It is a CHECK here, rather than a query in the Worker,
-- that stops two simultaneous requests from spending the same points.
CREATE TABLE balance (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  points INTEGER NOT NULL,
  xp INTEGER NOT NULL,
  CONSTRAINT points_not_negative CHECK (points >= 0),
  CONSTRAINT xp_not_negative CHECK (xp >= 0)
);
INSERT INTO balance (id, points, xp) VALUES (1, 0, 0);

CREATE TRIGGER ledger_updates_balance AFTER INSERT ON ledger BEGIN
  UPDATE balance SET
    points = points + NEW.delta,
    xp = xp + CASE WHEN NEW.reason IN ('quest', 'undo') THEN NEW.delta ELSE 0 END;
END;
CREATE TRIGGER ledger_no_update BEFORE UPDATE ON ledger BEGIN
  SELECT RAISE(ABORT, 'ledger is append-only');
END;
CREATE TRIGGER ledger_no_delete BEFORE DELETE ON ledger BEGIN
  SELECT RAISE(ABORT, 'ledger is append-only');
END;

CREATE TABLE sessions (
  token_hash TEXT PRIMARY KEY,
  expires_at INTEGER NOT NULL
);
CREATE TABLE login_attempts (
  id INTEGER PRIMARY KEY,
  ip TEXT NOT NULL,
  at INTEGER NOT NULL
);
CREATE INDEX login_attempts_by_ip ON login_attempts (ip, at);
CREATE INDEX login_attempts_by_time ON login_attempts (at);
CREATE TABLE widget_token (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  token_hash TEXT NOT NULL,
  created_at INTEGER NOT NULL
);
