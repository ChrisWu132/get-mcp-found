// A small MCP client over streamable HTTP, shared by check.mjs, result.mjs and the online check.
// The other side is a stranger: every answer has a size limit, a time limit, and no redirect is followed.
const MAX = 3e6;

// Reads until the answer to our request is complete. A server may send progress first, or keep the stream open afterwards.
async function answer(r, id, budget) {
  const reader = r.body?.getReader(), decode = new TextDecoder(), sse = (r.headers.get("content-type") || "").includes("event-stream");
  let text = "";
  const pick = (all) => {
    for (const event of all.split(/\r?\n\r?\n/)) {
      const data = event.split(/\r?\n/).filter((l) => l.startsWith("data:")).map((l) => l.slice(5).trimStart()).join("\n");
      if (!data) continue;
      try { const m = JSON.parse(data); if (m && m.id === id && ("result" in m || "error" in m)) return m; } catch { /* half an event */ }
    }
  };
  try {
    while (reader) {
      const { done, value } = await reader.read();
      if (value) { budget.left -= value.length; if (budget.left < 0) throw new Error("the answers are over 3 MB"); text += decode.decode(value, { stream: true }); }
      if (sse && (done || /\r?\n\r?\n/.test(text))) { const m = pick(text); if (m) return m; }
      if (done) break;
    }
  } finally { await reader?.cancel().catch(() => {}); }
  try { const m = JSON.parse(text); if (m && typeof m === "object") return m; } catch { /* not JSON */ }
  throw new Error(`no JSON-RPC answer (HTTP ${r.status})`);
}

export function connect(url, header, seconds = 60) {
  const budget = { left: MAX }, end = AbortSignal.timeout(seconds * 1000);
  let session, version;
  async function rpc(method, params, id = 1) {
    const h = { "content-type": "application/json", accept: "application/json, text/event-stream" };
    if (session) h["mcp-session-id"] = session;
    if (version) h["mcp-protocol-version"] = version;
    if (header) { const [k, ...v] = header.split(":"); h[k.trim()] = v.join(":").trim(); }
    const r = await fetch(url, { method: "POST", headers: h, redirect: "manual", body: JSON.stringify({ jsonrpc: "2.0", ...(id && { id }), method, params }), signal: AbortSignal.any([end, AbortSignal.timeout(20000)]) });
    session = r.headers.get("mcp-session-id") || session;
    if (r.status >= 300 && r.status < 400) { await r.body?.cancel(); throw new Error(`the address redirects${r.headers.get("location") ? ` to ${r.headers.get("location").slice(0, 200)}` : ""}. Give the final address`); }
    if (r.status === 401) { await r.body?.cancel(); throw new Error("it asks for sign-in (401). Pass --header, or check it after connecting."); }
    if (!id) { await r.body?.cancel(); return null; }
    const m = await answer(r, id, budget);
    if (m.error) throw new Error(`${method} failed: ${String(m.error.message || m.error.code).slice(0, 300)}`);
    if (!m.result || typeof m.result !== "object") throw new Error(`${method} gave no result`);
    return m.result;
  }
  return {
    rpc,
    async start() {
      const init = await rpc("initialize", { protocolVersion: "2025-11-25", capabilities: {}, clientInfo: { name: "get-mcp-found", version: "0.3.0" } });
      if (typeof init.protocolVersion === "string") version = init.protocolVersion;
      await rpc("notifications/initialized", {}, 0).catch(() => {});
      return init;
    },
  };
}
