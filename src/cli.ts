import { readFile } from "node:fs/promises";
import { parseArgs } from "node:util";
import { setTimeout as sleep } from "node:timers/promises";
import { prepareDelivery } from "./replay.ts";

const DEFAULT_URL = "http://127.0.0.1:8787/webhook";

function usage(): string {
  return [
    "Usage: hookreplay <events.jsonl> [options]",
    "",
    "Options:",
    "  --url <url>          target endpoint (default: http://127.0.0.1:8787/webhook)",
    "  --secret-env <name>  environment variable holding the HMAC secret (default: HOOK_SECRET)",
    "  --delay-ms <number>  pause between deliveries (default: 0)",
    "  --timeout-ms <num>   request timeout in milliseconds (default: 5000)",
    "  --dry-run            print prepared requests without sending them",
    "  -h, --help           show this help",
  ].join("\n");
}

function parseNonNegativeInt(flag: string, raw: string): number {
  const value = Number(raw);
  if (!Number.isInteger(value) || value < 0) {
    throw new Error(`${flag} must be a non-negative integer`);
  }
  return value;
}

function parsePositiveInt(flag: string, raw: string): number {
  const value = Number(raw);
  if (!Number.isInteger(value) || value <= 0) {
    throw new Error(`${flag} must be a positive integer`);
  }
  return value;
}

async function main(argv: string[]): Promise<number> {
  const { values, positionals } = parseArgs({
    args: argv,
    allowPositionals: true,
    options: {
      url: { type: "string", default: DEFAULT_URL },
      "secret-env": { type: "string", default: "HOOK_SECRET" },
      "delay-ms": { type: "string", default: "0" },
      "timeout-ms": { type: "string", default: "5000" },
      "dry-run": { type: "boolean", default: false },
      help: { type: "boolean", short: "h", default: false },
    },
  });

  if (values.help) {
    console.log(usage());
    return 0;
  }
  const eventsPath = positionals[0];
  if (!eventsPath) {
    console.error(usage());
    return 2;
  }
  const secretEnv = String(values["secret-env"]);
  const secret = process.env[secretEnv];
  if (!secret) {
    console.error(`missing secret in environment variable ${secretEnv}`);
    return 2;
  }
  const url = String(values.url);
  const delayMs = parseNonNegativeInt("--delay-ms", String(values["delay-ms"]));
  const timeoutMs = parsePositiveInt("--timeout-ms", String(values["timeout-ms"]));
  const dryRun = Boolean(values["dry-run"]);

  const text = await readFile(eventsPath, "utf8");
  const lines = text.split(/\r?\n/);
  let delivered = 0;
  let lineNumber = 0;

  for (const line of lines) {
    lineNumber += 1;
    if (line.trim().length === 0) {
      continue;
    }
    const delivery = prepareDelivery(line, secret, Date.now(), lineNumber);
    if (dryRun) {
      console.log(JSON.stringify({ line: lineNumber, headers: delivery.headers, body: delivery.event }, null, 2));
      delivered += 1;
      continue;
    }
    const response = await fetch(url, {
      method: "POST",
      headers: delivery.headers,
      body: delivery.body,
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (!response.ok) {
      console.error(`line ${lineNumber}: endpoint returned ${response.status}`);
      return 1;
    }
    delivered += 1;
    if (delayMs > 0) {
      await sleep(delayMs);
    }
  }

  console.log(`replayed ${delivered} event(s) to ${url}`);
  return 0;
}

main(process.argv.slice(2))
  .then((code) => {
    process.exitCode = code;
  })
  .catch((error: unknown) => {
    const message = error instanceof Error ? error.message : String(error);
    console.error(message);
    process.exitCode = 1;
  });
