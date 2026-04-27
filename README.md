# changelog-hero

> Auto-generates beautiful, user-facing public changelogs from GitHub commits using AI.

## The Problem

Developers ship code constantly but rarely communicate what changed to users. Writing changelogs manually takes time and developers hate it — so most products either have no changelog or one nobody reads. **changelog-hero** solves this by reading your GitHub commits and using AI to write user-friendly release notes automatically.

## Features

- **AI-powered changelog generation** — converts raw commits into human-readable release notes (Claude/GPT-4o-mini)
- **Auto-generation on push** — GitHub webhook triggers changelog creation on every merge to main
- **Beautiful public changelog page** — shareable `/changelog/your-product` URL, no login required
- **JSON Feed** — machine-readable feed for RSS readers and integrations
- **Manual generation** — pull any date range or SHA range from GitHub API
- **Commit categorization** — AI groups commits into What's New, Improvements, Bug Fixes
- **Multi-project** — manage changelogs for multiple products from one instance
- **Version badges** — color-coded by entry type (release, feature, fix, improvement)

## Tech Stack

- Node.js 18+ / Express
- Anthropic Claude / OpenAI GPT-4o-mini
- GitHub REST API
- better-sqlite3
- GitHub Webhooks

## Installation

```bash
git clone https://github.com/Everaldtah/changelog-hero.git
cd changelog-hero
npm install

cp .env.example .env
# Add API keys and configure

npm start
```

## Usage

### Register a project
```bash
curl -X POST http://localhost:3001/projects \
  -H "X-Api-Token: your-secret-api-token" \
  -H "Content-Type: application/json" \
  -d '{
    "name": "My Product",
    "github_repo": "myorg/myrepo",
    "github_token": "ghp_...",
    "slug": "my-product",
    "description": "The best product ever"
  }'
# Returns webhook_url to add in GitHub repo settings
```

### Generate changelog from last 7 days of commits
```bash
curl -X POST http://localhost:3001/projects/PROJECT_ID/generate \
  -H "X-Api-Token: your-secret-api-token" \
  -H "Content-Type: application/json" \
  -d '{"version": "v2.1.0", "since_days": 7}'
```

### View the public changelog
Open: `http://localhost:3001/changelog/my-product`

### Set up auto-generation via GitHub webhook
1. Copy the `webhook_url` from the project registration response
2. Go to GitHub repo → Settings → Webhooks → Add webhook
3. Paste the URL, set Content-Type to `application/json`
4. Copy the `webhook_secret` as the secret
5. Select "Push events"

Every push to `main` will now auto-generate a changelog entry.

### Manual entry
```bash
curl -X POST http://localhost:3001/projects/PROJECT_ID/entries \
  -H "X-Api-Token: your-secret-api-token" \
  -H "Content-Type: application/json" \
  -d '{
    "version": "v2.0.0",
    "title": "Major redesign",
    "body": "## What'\''s New\n\n- Complete UI overhaul\n- Dark mode support",
    "type": "release"
  }'
```

## Monetization Model

| Plan | Price | Features |
|------|-------|---------|
| Free | $0 | 1 project, 10 entries/month |
| Indie | $12/mo | 3 projects, unlimited entries, custom domain |
| Team | $39/mo | 10 projects, team access, embed widget, Slack notify |
| Business | $99/mo | Unlimited, white-label, priority support |

**Revenue drivers:** Developer tool with strong B2B pull — SaaS companies need public changelogs for compliance (SOC 2, enterprise trust). Upsell "email subscribers to changelog" feature. Integrate with Linear/Jira to pull ticket titles into release notes.

## License

MIT
