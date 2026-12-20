# Contributing to JSONV

Thank you for contributing to JSONV. This guide describes the development
environment, project conventions, and expected contribution workflow.

## Before You Start

Check open issues before starting a contribution. For significant changes, open
an issue or discuss the proposal before investing substantial implementation
time.

Keep pull requests (PRs) small and focused on one problem or behavior. Changes
to public APIs, language syntax, or output must account for backward
compatibility.

## Requirements

- A supported Node.js LTS release;
- npm, preferably from the same Node.js installation;
- Git.

Do not add a project-specific Node.js version requirement unless the code,
tests, and maintenance workflow are updated accordingly.

## Installation

Clone the repository and install the dependencies recorded in the lockfile:

```bash
git clone https://github.com/icarogabryel/jsonv.git
cd jsonv
npm ci
```

`npm ci` removes `node_modules/` and restores the exact versions in
`package-lock.json`. Use `npm install` only when adding or updating
dependencies.

## Available Commands

| Command                 | Purpose                                     |
| ----------------------- | ------------------------------------------- |
| `npm run dev`           | Runs the development entry point.           |
| `npm test`              | Runs the complete test suite once.          |
| `npm run test:watch`    | Runs tests in watch mode.                   |
| `npm run test:coverage` | Runs tests and generates a coverage report. |
| `npm run typecheck`     | Checks types without emitting files.        |
| `npm run build`         | Compiles the project into `dist/`.          |
| `npm run lint`          | Runs ESLint.                                |
| `npm run lint:fix`      | Applies available lint fixes.               |
| `npm run format:check`  | Checks formatting.                          |
| `npm run format`        | Formats repository files.                   |

Do not commit generated `dist/`, `coverage/`, or `node_modules/` directories.

## Development Workflow

Create a branch from the primary branch:

```bash
git switch main
git pull --ff-only
git switch -c feature/your-change
```

Recommended prefixes:

- `feature/` for new functionality;
- `fix/` for bug fixes;
- `docs/` for documentation;
- `refactor/` for internal changes that do not alter behavior;
- `test/` for test-only changes;
- `build/` or `chore/` for maintenance and tooling.

Before submitting a change, run at least:

```bash
npm run format:check
npm run lint
npm run typecheck
npm test
npm run build
```

Use `npm run lint:fix` and `npm run format` only after reviewing the affected
files. The Husky pre-commit hook runs the configured lint-staged tasks.

## Tests

The Vitest suite is located in `test/**/*.test.ts` and runs in the Node.js
environment.

When fixing a bug, add a test that fails without the fix. For new functionality,
cover:

- the primary case;
- invalid input and relevant boundaries;
- warning and error behavior;
- integration between the parser, resolver, and public API when applicable.

Useful commands:

```bash
npm test -- test/parser.test.ts
npm run test:watch -- test
npm run test:coverage
```

Tests may use temporary fixtures created during execution. Do not depend on
global process state, the current working directory, or external files. Clean up
temporary resources in `afterAll` or `afterEach` as appropriate.

Coverage reports are generated in `coverage/`. High coverage does not replace
clear assertions about behavior.

## Code Standards

- Write strict TypeScript and avoid `any`;
- follow the existing parser, resolver, and public API conventions;
- prefer small functions and names that describe intent;
- do not introduce dependencies when existing APIs or Node.js already solve the
  problem;
- keep error handling explicit and messages useful;
- update documentation and tests for public API changes;
- avoid unrelated changes in the same PR.

Prettier defines formatting, and ESLint defines static rules. Do not disable
formatting or lint rules without a clear justification.

## Project Structure

- `src/parser.ts`: syntax analysis and output generation;
- `src/resolver.ts`: variable resolution;
- `src/index.ts`: public library API;
- `src/cli.ts` and `src/bin.ts`: CLI implementation and executable entry point;
- `test/`: Vitest tests;
- `grammar/jsonv.ebnf`: formal language grammar;
- `docs/` and `README.md`: user-facing documentation.

Syntax changes must keep the grammar, tests, documentation, and public behavior
consistent.

## Commits

The project uses
[Conventional Commits](https://www.conventionalcommits.org/) to standardize its
history.

Format:

```text
<type>(<optional scope>): <short description>
```

Common types:

| Type       | Use                                     |
| ---------- | --------------------------------------- |
| `feat`     | New functionality                       |
| `fix`      | Bug fix                                 |
| `docs`     | Documentation                           |
| `refactor` | Internal change with no behavior change |
| `test`     | Tests                                   |
| `build`    | Build system or dependencies            |
| `chore`    | General maintenance                     |

Examples:

```text
feat(parser): support trailing comments
fix(resolver): detect nested circular references
docs: document CLI exit codes
test(cli): cover missing input files
```

Use concise, imperative descriptions and do not include build logs or generated
artifacts.

## Pull Requests

Before opening a PR:

1. Update directly affected documentation;
2. Add or adjust tests;
3. Run the validation commands;
4. Confirm that the diff contains no generated files or accidental changes;
5. Explain the problem, implementation, and validation method.

Include in the PR:

- context and motivation;
- a concise implementation summary;
- tests executed;
- compatibility or migration impact, if applicable;
- related issue references, using `Closes #123` or `Fixes #123` when
  appropriate.

Respond to review comments based on code and requirements. Resolve review
feedback by updating the implementation and explain the decision clearly.

## Dependencies

Add a dependency only when it solves a concrete requirement and is not already
covered by existing APIs or tools.

When changing dependencies:

```bash
npm install <package>
```

For development dependencies:

```bash
npm install --save-dev <package>
```

Verify both `package.json` and `package-lock.json`, then run build, lint, and
tests and explain the dependency's purpose in the PR.

## License

By contributing, you agree that your contributions will be distributed under
the project's licenses:

- implementation and source code: MIT;
- documentation and language specification: CC BY 4.0.
