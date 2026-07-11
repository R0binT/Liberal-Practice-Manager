# Contributing to Liberal Practice Manager

Thank you for your interest in contributing. This document provides guidelines for contributing to the project.

## Code of conduct

Please be respectful and constructive in all interactions (issues, pull requests, discussions).

## How to contribute

### Reporting bugs

- Use the [GitHub Issues](https://github.com/Practice-Manager-Project/liberal-practice-manager/issues) (replace with your repo URL).
- Describe the problem, steps to reproduce, and your environment (OS, Node version).

### Suggesting features

- Open an issue with the "enhancement" label and describe the use case and proposed behavior.

### Pull requests

1. **Fork and clone** the repository.
2. **Create a branch** from `main`: `git checkout -b fix/your-change` or `feature/your-feature`.
3. **Install dependencies**: `npm install`.
4. **Make your changes** and ensure:
   - `npm run check` passes (lint + format check).
   - For a full gate before opening a PR, run `npm run check:all` (adds tests and `tsc --noEmit`).
   - Code follows existing style (ESLint + Prettier).
5. **Commit** with clear messages (e.g. "fix: validate file path in shell handler").
6. **Push** to your fork and open a Pull Request against `main`.
7. Fill in the PR template if one exists; describe what changed and why.

### Development setup

- **Node.js**: 18 or higher.
- **Run app**: `npm start`.
- **Lint**: `npm run lint` / `npm run lint:fix`.
- **Format**: `npm run format` / `npm run format:check`.
- **Full check**: `npm run check`.
- **CI-equivalent check**: `npm run check:all` (lint, format, Jest with coverage, TypeScript).
- **Seed test data**: `npm run seed`.
- **Wipe data**: `npm run wipe`.

### Code style

- TypeScript strict mode; avoid `any` where possible.
- Use the existing patterns (IPC controllers, composition root, React components, shared types).
- Prefer named exports for functions and components.
- Keep commits focused; one logical change per commit.

When work is done **in several steps** (migrations, multi-file refactors), prefer **one commit per coherent step** rather than a single huge diff, unless you intentionally squash before merge.

### Project structure

- `packages/application/` — Hexagonal application core (use cases, ports; no Electron).
- `packages/shared/` — Cross-app DTOs and contracts (`@practice-manager/shared`).
- `apps/desktop/src/main/` — Electron main: `framework/` (bootstrap), `composition/` (wiring), `adapters/` (SQLite, email, PDF, security, …), `ipc/controllers/` (IPC driving adapters), `persistence.ts` (canonical `PersistencePort` instance).
- `apps/desktop/src/preload/` — Preload script (exposes safe API to renderer).
- `apps/desktop/src/renderer/` — React UI (components, views, i18n, styles).
- `apps/desktop/src/shared/` — Desktop-only helpers/types being phased toward `packages/shared`.
- `packages/mobile/` — Expo app; routes under `app/(main)/` only (see ADR 0018); adapters under `src/`

### Architecture decisions (ADR)

Structural choices (monorepo layout, IPC boundaries, persistence, security, commercial gating, etc.) are documented as **Architecture Decision Records** in [`docs/adr/`](docs/adr/README.md). Before introducing a new package, security boundary, or cross-app contract, read the relevant ADR and add a new one if the decision is not covered.

Project-wide analysis (current state, identified problems, action plan) lives in [`docs/superpowers/`](docs/superpowers/README.md).

## License

By contributing, you agree that your contributions will be licensed under the MIT License.
