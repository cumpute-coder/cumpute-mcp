# cumpute-mcp — Unfiltered 736p AI Video MCP Server ($0.04/s)

Zero-dependency **Model Context Protocol (MCP)** stdio server for **[Cumpute](https://cumpute.xyz)** — cheap, unfiltered 18+ 736p HD AI video with native synchronized audio (`$0.04/s` retail, down to `$0.0267/s` bulk; **6 free 3s clips** with a Telegram API key).

## Quick Setup (Claude Desktop, Cursor, Windsurf, OpenClaw)

1. Get an API key (`h3_live_...`) at [`cumpute.xyz/account`](https://cumpute.xyz/account) — signing in via [Telegram (`@CumputeXYZBot`)](https://t.me/CumputeXYZBot?start=studio) includes **6 free 3s video clips** usable directly over the API (`$0` upfront, no card).
2. Add to your MCP client config:

```json
{
  "mcpServers": {
    "cumpute": {
      "command": "npx",
      "args": ["-y", "cumpute-mcp"],
      "env": {
        "CUMPUTE_API_KEY": "h3_live_YOUR_KEY"
      }
    }
  }
}
```

## Available MCP Tools

| Tool | Description |
| :--- | :--- |
| `cumpute_generate_video` | Generate 736p HD unfiltered video + native synced audio (`text2va`, `ref2va` 1–3 refs, `fl2va` first/last frame; `3/5/7/10s`), poll, save MP4, and optionally shred remote copy |
| `cumpute_quote` | Free exact price quote before submitting |
| `cumpute_get_job` | Check job status & download URLs |
| `cumpute_shred_job` | Hard-shred remote job copy immediately |
| `cumpute_list_presets` | Browse public remixable video presets |

## License

MIT (`cumpute-coder`). Adults only (18+); automated fail-closed minor screening applies to all requests.
