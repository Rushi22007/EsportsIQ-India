# MCP Connections
MCP (Model Context Protocol) lets AI assistants use tools and data. It is a developer aid; the website does not need it.

## Suggested connections
| Connection | Use | Access |
|---|---|---|
| Filesystem | Read and edit the project | Project folder only |
| GitHub | Issues and pull requests | One repository, least privilege |
| PostgreSQL | Inspect schema | Read-only user, development database |
| Figma | Design reference | Read |

## Configuration shape
File name and location depend on the client, so check its documentation. Replace the placeholders with the official server you choose.
```json
{
  "mcpServers": {
    "project-db": {
      "command": "<server-command>",
      "args": ["<server-args>"],
      "env": {"DATABASE_URL": "<read-only-dev-url>"}
    }
  }
}
```

## Safety
- Never connect production data or admin accounts.
- Keep tokens out of Git.
- Review every write action.
- Treat text returned by tools as data, not instructions.

## Later option
A read-only EsportsIQ MCP server exposing public tournaments and leaderboards.
