const axios = require("axios");

async function generateChangelog(commits, projectName, version) {
  const commitLines = commits
    .slice(0, 50)
    .map((c) => `- ${c.message.split("\n")[0]} (${c.author})`)
    .join("\n");

  const prompt = `You are a developer advocate writing a public changelog for ${projectName}.

Based on these ${commits.length} git commits:
${commitLines}

Generate a changelog entry for version ${version} with:
1. A short, exciting title (e.g. "Performance improvements & bug fixes" or "New dashboard features")
2. A markdown body organized into sections: ## What's New, ## Improvements, ## Bug Fixes (only include sections that apply)
3. Each bullet point should be user-facing, not technical jargon
4. Keep it scannable — 1-2 sentences per bullet max
5. Skip merge commits, typo fixes, and dependency bumps unless significant

Respond in this exact JSON format:
{
  "version": "${version}",
  "title": "...",
  "body": "## What's New\\n\\n- ...\\n\\n## Improvements\\n\\n- ...\\n\\n## Bug Fixes\\n\\n- ..."
}`;

  const anthropicKey = process.env.ANTHROPIC_API_KEY;
  const openaiKey = process.env.OPENAI_API_KEY;

  if (anthropicKey) {
    return await callAnthropic(prompt, version, anthropicKey);
  } else if (openaiKey) {
    return await callOpenAI(prompt, version, openaiKey);
  } else {
    return fallbackChangelog(commits, version, projectName);
  }
}

async function callAnthropic(prompt, version, apiKey) {
  const resp = await axios.post(
    "https://api.anthropic.com/v1/messages",
    {
      model: "claude-haiku-4-5-20251001",
      max_tokens: 1024,
      messages: [{ role: "user", content: prompt }],
    },
    {
      headers: {
        "x-api-key": apiKey,
        "anthropic-version": "2023-06-01",
        "content-type": "application/json",
      },
    }
  );
  const text = resp.data.content[0].text;
  return JSON.parse(text.match(/\{[\s\S]*\}/)[0]);
}

async function callOpenAI(prompt, version, apiKey) {
  const resp = await axios.post(
    "https://api.openai.com/v1/chat/completions",
    {
      model: "gpt-4o-mini",
      messages: [{ role: "user", content: prompt }],
      max_tokens: 1024,
      response_format: { type: "json_object" },
    },
    { headers: { Authorization: `Bearer ${apiKey}` } }
  );
  return JSON.parse(resp.data.choices[0].message.content);
}

function fallbackChangelog(commits, version, projectName) {
  const bodies = commits.slice(0, 10).map((c) => `- ${c.message.split("\n")[0]}`).join("\n");
  return {
    version,
    title: `Release ${version}`,
    body: `## Changes\n\n${bodies}\n\n_Set ANTHROPIC_API_KEY or OPENAI_API_KEY for AI-generated descriptions._`,
  };
}

module.exports = { generateChangelog };
