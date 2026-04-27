function renderChangelogHTML(project, entries) {
  const entriesHTML = entries
    .map((entry) => {
      const date = new Date(entry.released_at).toLocaleDateString("en-US", {
        year: "numeric", month: "long", day: "numeric",
      });
      const bodyHTML = markdownToHTML(entry.body || "");
      const badgeColor = { release: "#4F46E5", feature: "#059669", fix: "#DC2626", improvement: "#D97706" };
      const color = badgeColor[entry.type] || "#6B7280";

      return `
<article class="entry" id="${entry.id}">
  <div class="entry-header">
    <span class="version">${escapeHTML(entry.version)}</span>
    <span class="badge" style="background:${color}">${entry.type || "release"}</span>
    <time class="date">${date}</time>
  </div>
  ${entry.title ? `<h2 class="entry-title">${escapeHTML(entry.title)}</h2>` : ""}
  <div class="entry-body">${bodyHTML}</div>
  ${entry.commit_count ? `<p class="commit-count">🔧 ${entry.commit_count} commits</p>` : ""}
</article>`;
    })
    .join("\n");

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${escapeHTML(project.name)} — Changelog</title>
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif; background: #f8fafc; color: #1e293b; }
    .container { max-width: 760px; margin: 0 auto; padding: 40px 20px; }
    header { margin-bottom: 48px; border-bottom: 2px solid #e2e8f0; padding-bottom: 24px; }
    header h1 { font-size: 2rem; font-weight: 800; color: #0f172a; }
    header p { color: #64748b; margin-top: 8px; font-size: 1.1rem; }
    .feed-link { display: inline-block; margin-top: 12px; font-size: 0.85rem; color: #6366f1; text-decoration: none; }
    .entry { background: white; border: 1px solid #e2e8f0; border-radius: 12px; padding: 28px; margin-bottom: 24px; }
    .entry-header { display: flex; align-items: center; gap: 10px; margin-bottom: 12px; flex-wrap: wrap; }
    .version { font-family: monospace; font-size: 1rem; font-weight: 700; color: #1e293b; }
    .badge { color: white; padding: 3px 10px; border-radius: 20px; font-size: 0.75rem; font-weight: 600; text-transform: uppercase; }
    .date { color: #94a3b8; font-size: 0.9rem; margin-left: auto; }
    .entry-title { font-size: 1.3rem; font-weight: 700; color: #0f172a; margin-bottom: 16px; }
    .entry-body h2 { font-size: 1rem; font-weight: 700; margin: 16px 0 8px; color: #475569; text-transform: uppercase; letter-spacing: 0.05em; }
    .entry-body ul { padding-left: 20px; }
    .entry-body li { margin-bottom: 6px; line-height: 1.6; color: #334155; }
    .entry-body p { line-height: 1.6; color: #334155; margin-bottom: 12px; }
    .entry-body code { background: #f1f5f9; padding: 2px 6px; border-radius: 4px; font-size: 0.9em; }
    .commit-count { color: #94a3b8; font-size: 0.8rem; margin-top: 16px; }
    .empty { text-align: center; color: #94a3b8; padding: 80px 0; }
  </style>
</head>
<body>
  <div class="container">
    <header>
      <h1>${escapeHTML(project.name)}</h1>
      ${project.description ? `<p>${escapeHTML(project.description)}</p>` : ""}
      <a class="feed-link" href="feed.json">📡 JSON Feed</a>
    </header>
    ${entries.length ? entriesHTML : '<div class="empty"><p>No changelog entries yet.</p></div>'}
  </div>
</body>
</html>`;
}

function markdownToHTML(md) {
  return md
    .replace(/^## (.+)$/gm, "<h2>$1</h2>")
    .replace(/^### (.+)$/gm, "<h3>$1</h3>")
    .replace(/^\- (.+)$/gm, "<li>$1</li>")
    .replace(/(<li>.*<\/li>\n?)+/g, (m) => `<ul>${m}</ul>`)
    .replace(/`([^`]+)`/g, "<code>$1</code>")
    .replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>")
    .replace(/\*([^*]+)\*/g, "<em>$1</em>")
    .replace(/\n\n/g, "</p><p>")
    .replace(/^(?!<[hul])/gm, "<p>")
    .replace(/(?<![>])$/gm, "</p>")
    .replace(/<p><\/p>/g, "");
}

function escapeHTML(str) {
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

module.exports = { renderChangelogHTML };
