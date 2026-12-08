import { spawn } from "node:child_process";
import { once } from "node:events";

export default async function startDemo(config) {
  const port = new URL(config.projects[0].use.baseURL).port;
  const server = spawn(process.execPath, ["server.mjs"], {
    env: { ...process.env, PORT: port, LOOM_DATABASE: ":memory:", LYZR_API_KEY: "" },
    stdio: ["ignore", "pipe", "inherit"],
    windowsHide: true
  });
  try {
    const [startup] = await Promise.race([
      once(server.stdout, "data"),
      once(server, "exit").then(([code]) => { throw new Error("Demo server exited with status " + code); })
    ]);
    if (!startup.toString().includes("http://localhost:" + port)) throw new Error("Demo server did not report its URL");
  } catch (error) {
    server.kill();
    throw error;
  }
  return async () => {
    if (server.exitCode !== null || server.signalCode !== null) return;
    const exited = once(server, "exit");
    server.kill();
    await exited;
  };
}
