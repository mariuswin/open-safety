# example-drill-pack (template)

The smallest complete sector pack. Real packs (ISO 10218, SEMI S2/S8, EN 415,
ISO 16090/23125, ISO 3691-4, ...) live in their own repositories and follow
exactly this layout:

```
pack.yaml        manifest (validated against #/$defs/packManifest)
rules/*.lp       Clingo rules, reporting via pack_check/5 and pack_diag/7
README.md
```

The rules here are **illustrative only** and not derived from any Type-C
standard. See `docs/pack-contract.md` in the open-safety repository for the full
contract. The open-safety test suite uses this pack as a fixture.
