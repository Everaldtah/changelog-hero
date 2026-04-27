require("dotenv").config();
const express = require("express");
const crypto = require("crypto");
const axios = require("axios");
const { v4: uuidv4 } = require("uuid");
const db = require("./database");
const { generateChangelog } = require("./ai");
const { renderChangelogHTML } = require("./renderer");

const app = express();
app.use(express.json());
app.use(express.static("public"));

// ── Auth middleware ──────────────────────────────────────────────────────────

function auth(req, res, next) {
  const token = req.headers["x-api-token"] || req.headers["authorization"]?.replace("Bearer ", "");
  if (token !== process.env.API_TOKEN) {
    return res.status(401).json({ error: "Unauthorized" });
  }
  next();
}

// ── Project routes ──────────────────────────────────────────────────────────

app.post("/projects", auth, (req, res) => {
  const { name, github_repo, github_token, slug, description } = req.body;
  if (!name || !github_repo || !slug) {
    return res.status(400).json({ error: "name, github_repo, slug required" });
  }

  const id = uuidv4();
  const webhookSecret = crypto.randomBytes(20).toString("hex");

  db.run(
    "INSERT INTO projects (id, name, github_repo, github_token, slug, description, webhook_secret) VALUES (?, ?, ?, ?, ?, ?, ?)",
    [id, name, github_repo, github_token || null, slug, description || null, webhookSecret]
  );

  res.status(201).json({
    id,
    name,
    slug,
    webhook_url: `${process.env.BASE_URL || "http://localhost:3001"}/webhook/github/${id}`,
    webhook_secret: webhookSecret,
    public_url: `${process.env.BASE_URL || "http://localhost:3001"}/changelog/${slug}`,
  });
});

app.get("/projects", auth, (req, res) => {
  res.json(db.all("SELECT id, name, github_repo, slug, description, created_at FROM projects"));
});

app.get("/projects/:id", auth, (req, res) => {
  const p = db.get("SELECT * FROM projects WHERE id = ?", req.params.id);
  if (!p) return res.status(404).json({ error: "Project not found" });
  res.json(p);
});

// ── Changelog routes ─────────────────────────────────────────────────────────

app.get("/projects/:id/entries", auth, (req, res) => {
  const { limit = 20, offset = 0 } = req.query;
  const entries = db.all(
    "SELECT * FROM changelog_entries WHERE project_id = ? ORDER BY released_at DESC LIMIT ? OFFSET ?",
    [req.params.id, parseInt(limit), parseInt(offset)]
  );
  res.json(entries);
});

app.post("/projects/:id/entries", auth, async (req, res) => {
  const { version, title, body, type, released_at } = req.body;
  if (!version || !body) {
    return res.status(400).json({ error: "version and body required" });
  }

  const id = uuidv4();
  db.run(
    "INSERT INTO changelog_entries (id, project_id, version, title, body, type, released_at) VALUES (?, ?, ?, ?, ?, ?, ?)",
    [id, req.params.id, version, title || version, body, type || "release", released_at || new Date().toISOString()]
  );
  res.status(201).json({ id, version, title, type });
});

// ── AI generation from GitHub commits ──────────────────────────────────────

app.post("/projects/:id/generate", auth, async (req, res) => {
  const project = db.get("SELECT * FROM projects WHERE id = ?", req.params.id);
  if (!project) return res.status(404).json({ error: "Project not found" });

  const { from_sha, to_sha, version, since_days = 7 } = req.body;

  try {
    const commits = await fetchCommits(project, from_sha, to_sha, since_days);
    if (!commits.length) {
      return res.status(400).json({ error: "No commits found in range" });
    }

    const changelog = await generateChangelog(commits, project.name, version || "v" + new Date().toISOString().split("T")[0]);

    const id = uuidv4();
    db.run(
      "INSERT INTO changelog_entries (id, project_id, version, title, body, type, released_at, commit_count, raw_commits) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)",
      [id, project.id, changelog.version, changelog.title, changelog.body, "release",
       new Date().toISOString(), commits.length, JSON.stringify(commits.slice(0, 20))]
    );

    res.json({ id, ...changelog, commit_count: commits.length });
  } catch (err) {
    res.status(500).json({ error: "Generation failed", detail: err.message });
  }
});

// ── Public changelog page ─────────────────────────────────────────────────

app.get("/changelog/:slug", (req, res) => {
  const project = db.get("SELECT * FROM projects WHERE slug = ?", req.params.slug);
  if (!project) return res.status(404).send("<h1>Changelog not found</h1>");

  const entries = db.all(
    "SELECT * FROM changelog_entries WHERE project_id = ? ORDER BY released_at DESC LIMIT 50",
    project.id
  );

  res.send(renderChangelogHTML(project, entries));
});

app.get("/changelog/:slug/feed.json", (req, res) => {
  const project = db.get("SELECT * FROM projects WHERE slug = ?", req.params.slug);
  if (!project) return res.status(404).json({ error: "Not found" });

  const entries = db.all(
    "SELECT * FROM changelog_entries WHERE project_id = ? ORDER BY released_at DESC LIMIT 20",
    project.id
  );

  res.json({
    version: "https://jsonfeed.org/version/1.1",
    title: `${project.name} Changelog`,
    home_page_url: `${process.env.BASE_URL}/changelog/${project.slug}`,
    feed_url: `${process.env.BASE_URL}/changelog/${project.slug}/feed.json`,
    items: entries.map((e) => ({
      id: e.id,
      title: e.title || e.version,
      content_html: e.body,
      date_published: e.released_at,
      tags: [e.type],
    })),
  });
});

// ── GitHub webhook ──────────────────────────────────────────────────────────

app.post("/webhook/github/:project_id", express.raw({ type: "*/*" }), async (req, res) => {
  const project = db.get("SELECT * FROM projects WHERE id = ?", req.params.project_id);
  if (!project) return res.status(404).send("Not found");

  const sig = req.headers["x-hub-signature-256"] || "";
  const expected = "sha256=" + crypto.createHmac("sha256", project.webhook_secret).update(req.body).digest("hex");

  if (!crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected))) {
    return res.status(403).send("Invalid signature");
  }

  const payload = JSON.parse(req.body.toString());
  const event = req.headers["x-github-event"];

  if (event === "push" && payload.ref === "refs/heads/main") {
    const version = "auto-" + payload.after.slice(0, 7);
    const commits = payload.commits || [];

    if (commits.length > 0) {
      try {
        const formatted = commits.map((c) => ({
          sha: c.id,
          message: c.message,
          author: c.author.name,
          date: c.timestamp,
          url: c.url,
        }));
        const changelog = await generateChangelog(formatted, project.name, version);
        const id = uuidv4();
        db.run(
          "INSERT INTO changelog_entries (id, project_id, version, title, body, type, released_at, commit_count) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
          [id, project.id, changelog.version, changelog.title, changelog.body, "release", new Date().toISOString(), commits.length]
        );
        console.log(`[changelog-hero] Auto-generated entry for ${project.name} push: ${commits.length} commits`);
      } catch (err) {
        console.error("[changelog-hero] Auto-gen failed:", err.message);
      }
    }
  }

  res.status(200).send("ok");
});

// ── GitHub API helper ────────────────────────────────────────────────────────

async function fetchCommits(project, fromSha, toSha, sinceDays) {
  const headers = project.github_token
    ? { Authorization: `token ${project.github_token}` }
    : {};

  const [owner, repo] = project.github_repo.split("/");
  let url = `https://api.github.com/repos/${owner}/${repo}/commits`;
  const params = { per_page: 100 };

  if (fromSha && toSha) {
    params.sha = toSha;
  } else {
    const since = new Date(Date.now() - sinceDays * 86400000).toISOString();
    params.since = since;
  }

  const resp = await axios.get(url, { headers, params });
  return resp.data.map((c) => ({
    sha: c.sha,
    message: c.commit.message,
    author: c.commit.author.name,
    date: c.commit.author.date,
    url: c.html_url,
  }));
}

app.get("/health", (req, res) => res.json({ status: "ok" }));

const PORT = process.env.PORT || 3001;
app.listen(PORT, () => console.log(`Changelog Hero running on port ${PORT}`));
