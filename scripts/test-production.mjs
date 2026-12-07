import { once } from "node:events";
import { createServer } from "node:net";
import { spawn } from "node:child_process";
import { setTimeout as delay } from "node:timers/promises";
import { resolve } from "node:path";
import process from "node:process";

async function getAvailablePort() {
  const server = createServer();
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const { port } = server.address();
  await new Promise((resolveClose, rejectClose) => {
    server.close((error) => (error ? rejectClose(error) : resolveClose()));
  });
  return port;
}

async function waitForServer(server, url) {
  const deadline = Date.now() + 30_000;

  while (Date.now() < deadline) {
    if (server.exitCode !== null || server.signalCode !== null) {
      throw new Error("The Next.js server exited before becoming ready.");
    }

    try {
      const response = await fetch(url, { signal: AbortSignal.timeout(2_000) });
      await response.body?.cancel();
      return;
    } catch {
      await delay(250);
    }
  }

  throw new Error(`The Next.js server did not become ready at ${url}.`);
}

async function stopServer(server) {
  if (server.exitCode !== null || server.signalCode !== null) {
    return;
  }

  const closed = once(server, "close");
  server.kill("SIGTERM");

  try {
    await Promise.race([closed, delay(5_000)]);
  } finally {
    if (server.exitCode === null && server.signalCode === null) {
      server.kill("SIGKILL");
      await closed;
    }
  }
}

function runVitest(baseUrl) {
  return new Promise((resolveExit, reject) => {
    const vitest = spawn(
      process.execPath,
      [resolve("node_modules/vitest/vitest.mjs"), "run"],
      {
        stdio: "inherit",
        env: { ...process.env, TEST_BASE_URL: baseUrl },
      },
    );

    vitest.once("error", reject);
    vitest.once("exit", (code, signal) => {
      if (signal) {
        reject(new Error(`Vitest exited after receiving ${signal}.`));
      } else {
        resolveExit(code ?? 1);
      }
    });
  });
}

const port = await getAvailablePort();
const baseUrl = `http://127.0.0.1:${port}`;
const nextCli = resolve("node_modules/next/dist/bin/next");
const server = spawn(
  process.execPath,
  [nextCli, "start", "--hostname", "127.0.0.1", "--port", String(port)],
  { stdio: "inherit", env: { ...process.env, PORT: String(port) } },
);

let exitCode = 1;

try {
  await waitForServer(server, baseUrl);
  exitCode = await runVitest(baseUrl);
} finally {
  await stopServer(server);
}

process.exitCode = exitCode;
