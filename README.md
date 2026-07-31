# hookreplay-cli

Replays webhook events from a JSONL file against a local endpoint with HMAC-SHA256 headers.

Blank lines in the event file are skipped; all other lines are replayed in order.

```sh
HOOK_SECRET=local-dev-secret node --experimental-strip-types src/cli.ts events.jsonl
```

Source: https://github.com/asgdecvwobp/hookreplay-cli
