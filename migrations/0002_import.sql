-- A backup is uploaded in parts, because one bound value is limited to 2 MB, and then imported in a single batch.
CREATE TABLE import_parts (
  id INTEGER PRIMARY KEY,
  body TEXT NOT NULL CHECK (json_valid(body))
);
