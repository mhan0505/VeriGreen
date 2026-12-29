import { spawn } from "node:child_process";
import { mkdirSync, openSync } from "node:fs";
import { join } from "node:path";
import { projectRoot } from "./with-app-env.mjs";

const root = projectRoot();
try {
  const response = await fetch("http://127.0.0.1:8080/", { signal: AbortSignal.timeout(2000) });
  if (response.ok) {
    console.log("Product is already running.");
    process.exit(0);
  }
} catch {
  /* Start the server if no healthy app answers. */
}
mkdirSync(join(root, ".grok"), { recursive: true });
const log = openSync(join(root, ".grok/product-dev.log"), "a");
const npmCli = process.env.npm_execpath;
if (!npmCli) throw new Error("Start through npm run start:local.");
const child = spawn(process.execPath, [npmCli, "run", "dev"], {
  cwd: root,
  detached: true,
  windowsHide: true,
  stdio: ["ignore", log, log],
});
child.on("error", (error) => {
  console.error(error.message);
  process.exitCode = 1;
});
child.unref();
console.log(`Product dev server started (${child.pid}).`);
