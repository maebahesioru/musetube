#!/usr/bin/env node
// MuseTube stdio MCP bridge: forwards JSON-RPC lines to the hosted /mcp endpoint.
// Env: MUSETUBE_BASE_URL (default http://localhost:3100), MUSETUBE_AI_TOKEN (Bearer token)
import readline from "node:readline";

const base = (process.env.MUSETUBE_BASE_URL || "http://localhost:3100").replace(/\/$/, "");
const token = process.env.MUSETUBE_AI_TOKEN || "";

readline.createInterface({ input: process.stdin }).on("line", async (line) => {
  const trimmed = line.trim();
  if (!trimmed) return;
  try {
    const res = await fetch(`${base}/mcp`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: trimmed,
    });
    if (res.status === 202 || res.status === 204) return;
    const text = await res.text();
    if (text) process.stdout.write(text + "\n");
  } catch (e) {
    let id = null;
    try { id = JSON.parse(trimmed).id ?? null; } catch { /* ignore */ }
    if (id !== null) {
      process.stdout.write(JSON.stringify({ jsonrpc: "2.0", id, error: { code: -32603, message: String(e) } }) + "\n");
    }
  }
});
