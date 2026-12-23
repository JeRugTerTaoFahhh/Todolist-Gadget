CREATE TABLE quests (
  id INTEGER PRIMARY KEY,
  name TEXT NOT NULL,
  points INTEGER NOT NULL CHECK (points BETWEEN 1 AND 500)
);
CREATE TABLE completions (
  id INTEGER PRIMARY KEY,
  quest_id INTEGER NOT NULL REFERENCES quests (id),
  occurrence_date TEXT NOT NULL,
  attempt INTEGER NOT NULL,
  points INTEGER NOT NULL,
  completed_at INTEGER NOT NULL,
  undone_at INTEGER,
  idempotency_key TEXT NOT NULL UNIQUE
);
CREATE UNIQUE INDEX one_active_completion ON completions (quest_id, occurrence_date) WHERE undone_at IS NULL;
CREATE TABLE events (
  id INTEGER PRIMARY KEY,
  at INTEGER NOT NULL,
  kind TEXT NOT NULL CHECK (kind IN ('complete', 'summary')),
  mode TEXT NOT NULL,
  quest_id INTEGER,
  started_at INTEGER
);
CREATE INDEX events_by_kind ON events (kind, at);
INSERT INTO quests (id, name, points) VALUES
  (1, 'ทดสอบแถวที่ 1', 5),
  (2, 'ทดสอบแถวที่ 2', 10),
  (3, 'ทดสอบแถวที่ 3', 20),
  (4, 'ทดสอบแถวที่ 4', 5),
  (5, 'ทดสอบแถวที่ 5', 10),
  (6, 'ทดสอบแถวที่ 6', 40);
