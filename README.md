# hookreplay-cli

Replays webhook events from a JSONL file against a local endpoint. Each non-empty line is trimmed of surrounding whitespace and sent as the request body, with HMAC-SHA256 signature and timestamp headers.

Blank lines in the event file are skipped; all other lines are replayed in order.

```sh
HOOK_SECRET=local-dev-secret node --experimental-strip-types src/cli.ts events.jsonl --url http://127.0.0.1:8787/webhook
```

Run the test suite with `npm test`. The source lives at https://github.com/asgdecvwobp/hookreplay-cli.
