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
      "args": ["-y", "github:cumpute-coder/cumpute-mcp"],
      "env": {
        "CUMPUTE_API_KEY": "h3_live_YOUR_KEY"
      }
    }
  }
}
```

### Run via Docker (optional)

```bash
docker build -t cumpute-mcp .
docker run -i --rm -e CUMPUTE_API_KEY="h3_live_YOUR_KEY" cumpute-mcp
```

## Available MCP Tools

| Tool | Auth | Description |
| :--- | :--- | :--- |
| `cumpute_generate_video` | API key | Generate 736p HD unfiltered video + native synced audio (`text2va`, `ref2va` 1–3 refs, `fl2va` first/last frame; `3/5/7/10s`), poll, save MP4, and optionally shred remote copy |
| `cumpute_quote` | None | Free exact `usdMicro` price quote before submitting |
| `cumpute_get_balance` | API key | Check available credit balance (`usdMicro`), remaining free 3s Telegram trial clips, and API key spend limit |
| `cumpute_list_jobs` | API key | List recent video jobs with status filter, prompt search, and cursor pagination |
| `cumpute_get_job` | API key | Check status, error details, and output download URLs for a `jobId` |
| `cumpute_shred_job` | API key | Permanently hard-shred remote job media copy and scrub metadata |
| `cumpute_list_presets` | None | Browse public remixable video presets and prompt examples |

## License

MIT (`cumpute-coder`). Adults only (18+); automated fail-closed minor screening applies to all requests.
