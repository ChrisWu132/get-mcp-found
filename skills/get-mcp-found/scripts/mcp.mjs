// A small MCP client over streamable HTTP, shared by check.mjs and result.mjs.
export function connect(url, header) {
  let session;
  async function rpc(method, params, id = 1) {
    const h = { "content-type": "application/json", accept: "application/json, text/event-stream" };
    if (session) h["mcp-session-id"] = session;
    if (header) { const [k, ...v] = header.split(":"); h[k.trim()] = v.join(":").trim(); }
    const r = await fetch(url, { method: "POST", headers: h, body: JSON.stringify({ jsonrpc: "2.0", ...(id && { id }), method, params }), signal: AbortSignal.timeout(20000) });
    session = r.headers.get("mcp-session-id") || session;
    if (r.status === 401) throw new Error("it asks for sign-in (401). Pass --header, or check it after connecting.");
    const t = await r.text();
    if (!id) return null;
    const line = t.trimStart().startsWith("{") ? t : (t.match(/^data: ?(\{.*)$/m) || [])[1];
    if (!line) throw new Error(`no JSON-RPC answer (HTTP ${r.status})`);
    const m = JSON.parse(line);
    if (m.error) throw new Error(`${method} failed: ${m.error.message || m.error.code}`);
    if (!m.result) throw new Error(`${method} gave no result`);
    return m.result;
  }
  return {
    rpc,
    async start() {
      const init = await rpc("initialize", { protocolVersion: "2025-11-25", capabilities: {}, clientInfo: { name: "get-mcp-found", version: "0.2.0" } });
      await rpc("notifications/initialized", {}, 0).catch(() => {});
      return init;
    },
  };
}
