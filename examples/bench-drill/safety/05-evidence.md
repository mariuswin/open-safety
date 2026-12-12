# BD-350 — Evidence for the technical documentation

Evidence is code: every document is a file in this project (`ref`), pinned by
its SHA-256, with its issuer and how long it remains valid. `open-safety
check` recomputes the checksum, fails when a file is missing, changed or
expired, and fails when a measure or safety function lacks the evidence it
requires (`supports`). The files under `evidence/` are illustrative
placeholders.

```yaml os:evidence
id: E-01
title: Operating and maintenance instructions BD-350 (DE/EN)
kind: manual
addresses: ["1.7.4"]
ref: evidence/BD-350-manual.md
sha256: b714c821402694e0c56833c55e8f16b3eb2925eb3befc58717197fdf101ce9a9
source: Example Maschinenbau GmbH, technical documentation
valid_until: indefinite
status: draft
```

```yaml os:evidence
id: E-02
title: Rating plate and CE marking drawing
kind: drawing
addresses: ["1.7.3"]
ref: evidence/BD-350-rating-plate.md
sha256: 8e27c10070c00baf0569d1c93a577c139cc544cdeabdcb9ac0771a6bf624ec9a
source: Example Maschinenbau GmbH, design office
valid_until: indefinite
status: released
```

```yaml os:evidence
id: E-03
title: EN 60204-1 verification report (continuity of PE, insulation, voltage test)
kind: test_report
addresses: ["1.5.1"]
ref: evidence/BD-350-60204-verification.md
sha256: e06e60c1b150ca70138b4c584ec4e5baaff2f90e2e3f09fc04d0af04b86ed906
source: Example Maschinenbau GmbH, final inspection
issued: 2026-11-20
valid_until: 2031-11-19
status: released
```

## Safety functions

```yaml os:evidence
id: E-04
title: Function test report — guard interlock (M-01) and emergency stop (M-02), incl. fault simulation
kind: test_report
supports: [M-01, M-02]
ref: evidence/BD-350-function-tests.md
sha256: b287d65a6ee1704b570713359041b551d19154779bd1b73278e2e1778f94c6d8
source: Example Maschinenbau GmbH, final inspection
issued: 2026-11-25
valid_until: 2031-11-24
status: released
```

```yaml os:evidence
id: E-05
title: Validation of SF-01 and SF-02 per ISO 13849-2 (plan, fault lists, analysis, tests)
kind: validation_report
supports: [SF-01, SF-02]
ref: evidence/BD-350-validation-13849-2.md
sha256: 345ef2fb593037f3a41a8501bc06cd854cc84fed3b60445c4f446c35f73d50a1
source: Example Maschinenbau GmbH, functional safety (four-eyes review)
issued: 2026-12-01
valid_until: 2031-11-30
status: released
```
