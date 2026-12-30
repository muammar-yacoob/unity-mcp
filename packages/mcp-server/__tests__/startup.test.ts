import { expect, test } from "bun:test";
import { join } from "node:path";

const EXPECTED_TOOLS = [
  "execute_csharp",
  "get_scene_hierarchy",
  "load_scene",
  "save_scene",
  "get_console_logs",
  "enter_playmode",
  "exit_playmode",
  "get_playmode_status",
];

// Startup smoke test: the server must answer `initialize` and list its tools.
// It runs against the lockfile, so it cannot catch a break that only appears
// when `npx` resolves newer dependencies than the lockfile pins.
test("server starts over stdio and lists its tools", async () => {
  const proc = Bun.spawn(["bun", join(import.meta.dir, "../src/index.ts")], {
    stdin: "pipe",
    stdout: "pipe",
    stderr: "ignore",
  });

  const send = (message: object) => proc.stdin.write(`${JSON.stringify(message)}\n`);
  send({
    jsonrpc: "2.0",
    id: 1,
    method: "initialize",
    params: { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "test", version: "0" } },
  });
  send({ jsonrpc: "2.0", method: "notifications/initialized" });
  send({ jsonrpc: "2.0", id: 2, method: "tools/list" });
  proc.stdin.flush();

  const decoder = new TextDecoder();
  let buffer = "";
  let tools: string[] | undefined;
  for await (const chunk of proc.stdout) {
    buffer += decoder.decode(chunk);
    const lines = buffer.split("\n");
    buffer = lines.pop() ?? "";
    for (const line of lines.filter(Boolean)) {
      const message = JSON.parse(line);
      if (message.id === 2) tools = message.result.tools.map((tool: { name: string }) => tool.name);
    }
    if (tools) break;
  }
  proc.kill();

  expect(tools).toEqual(EXPECTED_TOOLS);
}, 20_000);
