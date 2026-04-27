const Database = require("better-sqlite3");
const path = require("path");
const fs = require("fs");

const DB_PATH = process.env.DB_PATH || path.join(__dirname, "../data/changelog.db");
fs.mkdirSync(path.dirname(DB_PATH), { recursive: true });

const db = new Database(DB_PATH);

db.exec(`
  CREATE TABLE IF NOT EXISTS projects (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    github_repo TEXT NOT NULL,
    github_token TEXT,
    slug TEXT UNIQUE NOT NULL,
    description TEXT,
    webhook_secret TEXT,
    created_at TEXT DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS changelog_entries (
    id TEXT PRIMARY KEY,
    project_id TEXT NOT NULL,
    version TEXT NOT NULL,
    title TEXT,
    body TEXT NOT NULL,
    type TEXT DEFAULT 'release',
    released_at TEXT,
    commit_count INTEGER DEFAULT 0,
    raw_commits TEXT,
    created_at TEXT DEFAULT (datetime('now')),
    FOREIGN KEY (project_id) REFERENCES projects(id)
  );
`);

module.exports = {
  run: (sql, params = []) => db.prepare(sql).run(...params),
  get: (sql, ...params) => db.prepare(sql).get(...params.flat()),
  all: (sql, params = []) => db.prepare(sql).all(...params),
};
