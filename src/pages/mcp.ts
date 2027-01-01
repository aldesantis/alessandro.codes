import type { APIRoute } from "astro";

import { handler } from "src/mcp/server";

export const prerender = false;

export const ALL: APIRoute = ({ request }) => handler.fetch(request);
