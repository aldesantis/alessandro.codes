# alessandro.codes

My personal website and digital garden.

## Overview

This is a static website built with modern web technologies that serves as both my personal website and digital garden - a place where I cultivate and share my thoughts and knowledge through interconnected notes and essays.

## Development

1. Clone the repository
2. Install dependencies: `pnpm install`
3. Start the development server: `pnpm dev`
4. Visit `http://localhost:4321`

## Recipes MCP server

The site serves my published recipes over [MCP](https://modelcontextprotocol.io) at `https://alessandro.codes/mcp`. It is public and read-only. To connect it to Claude Code:

```bash
claude mcp add --transport http --scope user recipes https://alessandro.codes/mcp
```

It has three tools (`search_recipes`, `get_recipe` and `get_ingredients`) and serves the `make-shopping-list` skill from `src/mcp/skills`. New recipes appear with the next content update.

## License

All content is copyright © Alessandro Desantis unless otherwise noted.
