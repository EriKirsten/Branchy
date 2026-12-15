Moves a JavaScript or TypeScript project to the lint rules of @cloudflare/oxlint-config, one rule a commit.

# Migrate to @cloudflare/oxlint-config

## Commit a passing baseline

1. Run the project's current lint command to establish its baseline. Adopt
   the preset using the setup for the project's lint command in the package
   README. Use `@cloudflare/oxlint-config` with standalone Oxlint or
   `@cloudflare/oxlint-config/vite-plus` with `vp lint`. Update the project's
   lint command and CI where needed.
   Carry forward applicable project rules, ignore patterns, environments,
   and file overrides. Keep the project's type-check command. If the old preset
   ran the compiler in CI, preserve that coverage with a separate type-check
   command or `options.typeCheck: true`.
2. Run the project's lint command with the new preset across the same files
   checked in CI. Temporarily set each newly failing rule to `'off'` in the
   project config. This may disable most of the preset in a large migration.
   Keep the rest enabled. For example, add
   `'typescript/no-unsafe-assignment': 'off'` to `rules` in `oxlint.config.ts`
   or to `lint.rules` in a Vite+ project's `vite.config.ts`.

   If a matching file override re-enables a rule, append a scoped override
   after the inherited and project overrides to disable it there as well.

3. Rerun lint and commit the dependency, config, and lint command changes as
   one passing baseline. Save the rule fixes for the subsequent commits.

## Evaluate one rule per commit

For existing projects, including those migrating from an internal preset,
decide case by case whether each new rule fits the project. It's acceptable
to keep individual rules disabled in the project config.

1. Remove one rule's temporary disables and rerun lint. If the rule fits,
   fix its findings, rerun lint, and commit the config and fixes together.
   Run the relevant tests and type checks for changes that affect code behavior
   or types.
2. If a rule should stay off, record the reason beside its configuration in
   a commit for that rule. Scope the exception to the files that need it when
   possible. Follow the project's existing exception process for required rules
   and flag any decisions that need maintainer review.
3. Repeat for each temporary disable. Keep the commits focused so reviewers
   can assess each rule and its fixes together.

## Review and squash

Open a single pull request or merge request with the baseline commit and
all the rule commits. Summarize any rules that remain disabled and why, and
include the validation results. Keep the individual commits through review
and squash them when merging.

---

## File: README.md, the part "Usage"

## Usage

Use Node.js 22.18 or later on the 22.x line, or Node.js 24 or later.
Node.js 22.18 is the first 22.x release that can load `oxlint.config.ts`
without extra flags.

### Standalone Oxlint

Install the preset with Oxlint and `tsrs`, its type-aware backend.

```sh
npm install -D @cloudflare/oxlint-config oxlint@^1.94.0 tsrs@^7.1.0-beta.tsrs2
```

Create `oxlint.config.ts` in the project root:

```ts
import cloudflare from '@cloudflare/oxlint-config';
import { defineConfig } from 'oxlint';

export default defineConfig({
  extends: [cloudflare],
  env: cloudflare.env,
  ignorePatterns: cloudflare.ignorePatterns,
});
```

Run `oxlint .` locally and in CI.

### Vite+

In a project that uses `vite-plus@1.7.0` or later, install the preset.
Vite+ supplies Oxlint and its type-aware backend.

```sh
vp add -D @cloudflare/oxlint-config
```

Import the Vite+ entry in the project's root `vite.config.ts`.

```ts
import cloudflare from '@cloudflare/oxlint-config/vite-plus';
import { defineConfig } from 'vite-plus';

export default defineConfig({
  lint: {
    extends: [cloudflare],
    env: cloudflare.env,
    ignorePatterns: cloudflare.ignorePatterns,
  },
});
```

Run `vp lint` locally and in CI.

### Project settings

Both examples set `env` and `ignorePatterns` explicitly because Oxlint 1.94
reads them from the root lint config. To customize the preset, add `rules`
and `overrides` alongside `extends`. This standalone example allows non-null
assertions throughout the project and console calls in `scripts/`.

```ts
export default defineConfig({
  extends: [cloudflare],
  env: cloudflare.env,
  ignorePatterns: cloudflare.ignorePatterns,
  rules: {
    'typescript/no-non-null-assertion': 'off',
  },
  overrides: [
    {
      files: ['scripts/**'],
      rules: { 'no-console': 'off' },
    },
  ],
});
```

Oxlint doesn't report TypeScript compiler errors by default, so keep your
type-check command in CI or set `options.typeCheck: true`.

---

From @cloudflare/oxlint-config (https://github.com/cloudflare/oxlint-config). The work of its authors at Cloudflare, Apache-2.0 licence: the full notice is in THIRD-PARTY-NOTICES.md, which comes with Branchy. Changed for Branchy: this is the package's skill "migrate-oxlint-config", with the part of its README the skill points to put below it.
