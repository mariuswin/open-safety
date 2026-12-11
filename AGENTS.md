# Instructions for coding agents

- Modelling a machine with open-safety: follow [skills/skill.md](skills/skill.md).
- Working on open-safety itself:
  - Run everything in the dev shell: `nix develop -c npm run test`, `nix develop -c npm run demo`.
    No npm dependencies; TypeScript runs via Node 24 type stripping (no enums,
    namespaces or parameter properties; import with explicit `.ts`).
  - Clingo rule files and the Lean kernel encode the *logic* of standards with
    clause references. Never paste standard text or tables (copyright).
  - Every new rule gets a mutation test in `tests/failures.test.ts`: break the demo
    model in one way and assert the code, clause and file:line of the diagnostic.
  - The Lean kernel must stay free of `sorry`, `axiom` and `native_decide`.
  - Changing the fact vocabulary in `packages/iso12100-engine/src/facts.ts` is a
    breaking change for packs: update `docs/pack-contract.md`.
