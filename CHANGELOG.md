# Changelog

## 0.2.0 (2026-12-13)

- New rule `no-secret-in-define` (in `server` and `recommended`): reports secret-looking variables that a build config copies into the bundle through Vite's or esbuild's `define`, webpack's or Rspack's `DefinePlugin` and `EnvironmentPlugin`, or Next.js's `env` option, and a `define` that copies a whole environment object (`"process.env": env`). On a sample of 150 public build configs it reported 25 repositories: 24 with a Gemini or OpenAI key in `define`, one with an Upstash Redis token in Next.js's `env`, and nothing else.
- `no-secret-public-env` (and the new rule) treat more providers' keys as secrets: Gemini and Google's AI SDKs (`GEMINI`, `GOOGLE_AI`, `GOOGLE_GENAI`, `GOOGLE_GENERATIVE_AI`), OpenRouter, xAI, Together, Fireworks, Hugging Face (`HF_TOKEN`), Upstash and Turso. A provider name now counts at the start of a variable name or after `_`.

## 0.1.2 (2026-11-19)

- `h3-validated-input` now recognises helpers imported from `nitro/h3`, where Nitro 3 (the `nitro` package, used by TanStack Start through `nitro/vite`) imports all of h3's utilities from. Before, `readBody` and `getQuery` imported from there went unreported.

## 0.1.1 (2026-11-16)

Documentation only: the README shows how to mark a finding that is on purpose (an `eslint-disable-next-line` comment naming the rule, with a reason), and which form Agnes honours.

## 0.1.0 (2026-11-15)

First release. Nine rules in two configs:

- `server`: `astro-action-input`, `tanstack-server-fn-validator`, `h3-validated-input`, `no-secret-public-env`, `no-server-import-in-client`
- `infra`: `no-public-bucket`, `no-wildcard-iam`, `no-open-ingress`, `no-public-database`
