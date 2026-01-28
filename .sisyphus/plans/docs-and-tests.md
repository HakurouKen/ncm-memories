# TSDoc for api.ts + Expand Test Coverage

## TL;DR

> **Quick Summary**: Add TSDoc documentation to all exports in `src/api.ts` and expand test coverage to ensure all exported functions have tests.
> 
> **Deliverables**:
> - TSDoc comments for 8 exports in `src/api.ts` (2 interfaces, 6 functions)
> - New tests for untested functions (`fetchLyrics`, `saveLyrics`, `convertToMp3`)
> - Edge case tests for existing functions
> 
> **Estimated Effort**: Short
> **Parallel Execution**: YES - 2 waves (TSDoc first, then tests in parallel)
> **Critical Path**: Task 1 (TSDoc) → Tasks 2-4 (Tests in parallel)

---

## Context

### Original Request
User requested continuation of work from previous session:
1. Add TSDoc to `src/api.ts` (for consistency with `src/core.ts`)
2. Expand test coverage with edge case tests

User explicitly declined:
- TSDoc for `src/cli.ts`
- GitHub Actions CI

### Interview Summary
**Key Discussions**:
- User wants both `convertToMp3` and `saveLyrics` tested using mocks
- Target: all exported functions should have at least one test

**Research Findings**:
- `src/core.ts` already has TSDoc (reference for style)
- 8 exports in `api.ts`: `SongInfo`, `Lyrics`, `fetchSongInfo`, `fetchLyrics`, `mergeLyrics`, `lrcToPlainText`, `saveLyrics`, `writeId3Tags`
- Current 8 tests: 4 in `api.test.ts`, 4 in `core.test.ts`
- `fetchLyrics`, `saveLyrics`, `convertToMp3` currently have NO tests

### Metis Review
**Identified Gaps** (addressed):
- Private functions should NOT be documented → Guardrail added
- `convertToMp3` needs FFmpeg mock → Mock `spawn` pattern defined
- Test scope creep risk → Explicit "MUST NOT" list added

---

## Work Objectives

### Core Objective
Add TSDoc to `src/api.ts` exports and ensure all exported functions have test coverage.

### Concrete Deliverables
- `src/api.ts` with TSDoc for all 8 exports
- `tests/api.test.ts` with tests for `fetchLyrics`, `saveLyrics`
- `tests/core.test.ts` with tests for `convertToMp3`

### Definition of Done
- [ ] `pnpm lint` passes (0 warnings, 0 errors)
- [ ] `pnpm test` passes (all tests green)
- [ ] All 8 exports in `api.ts` have TSDoc
- [ ] All 9 exported functions across `api.ts` and `core.ts` have at least one test

### Must Have
- TSDoc for all exported interfaces and functions in `api.ts`
- Tests for `fetchLyrics` (currently untested)
- Tests for `saveLyrics` (currently untested)
- Tests for `convertToMp3` (currently untested)
- Mock all external dependencies (fetch, writeFile, spawn)

### Must NOT Have (Guardrails)
- NO TSDoc for private functions (`aesEncrypt`, `modPow`, `encryptWeapi`)
- NO modification to function logic (documentation only for Task 1)
- NO real network calls in tests
- NO FFmpeg dependency in tests (mock `spawn`)
- NO touching `src/cli.ts` or `src/index.ts`
- NO coverage tooling or thresholds
- NO `@example` blocks unless behavior is non-obvious

---

## Verification Strategy (MANDATORY)

### Test Decision
- **Infrastructure exists**: YES
- **User wants tests**: YES (Tests-after style, not TDD)
- **Framework**: vitest

### Manual Execution Verification

**After TSDoc Task:**
```bash
pnpm lint          # Expected: 0 warnings, 0 errors
pnpm build         # Expected: builds successfully
```

**After Test Tasks:**
```bash
pnpm test          # Expected: all tests pass
```

---

## Execution Strategy

### Parallel Execution Waves

```
Wave 1 (Start Immediately):
└── Task 1: Add TSDoc to api.ts [no dependencies]

Wave 2 (After Wave 1):
├── Task 2: Add fetchLyrics tests [depends: 1]
├── Task 3: Add saveLyrics tests [depends: 1]
└── Task 4: Add convertToMp3 tests [independent of 2,3]

Critical Path: Task 1 → Task 2 (longest)
Parallel Speedup: Tasks 2, 3, 4 can run together
```

### Dependency Matrix

| Task | Depends On | Blocks | Can Parallelize With |
|------|------------|--------|---------------------|
| 1 | None | 2, 3 | None (foundational) |
| 2 | 1 | None | 3, 4 |
| 3 | 1 | None | 2, 4 |
| 4 | None | None | 2, 3 |

### Agent Dispatch Summary

| Wave | Tasks | Recommended Agents |
|------|-------|-------------------|
| 1 | 1 | `delegate_task(category="quick", load_skills=[], ...)` |
| 2 | 2, 3, 4 | Can run in parallel after Wave 1 |

---

## TODOs

- [ ] 1. Add TSDoc comments to src/api.ts exports

  **What to do**:
  - Add TSDoc to `SongInfo` interface (with inline property comments)
  - Add TSDoc to `Lyrics` interface (with inline property comments)
  - Add TSDoc to `fetchSongInfo()` with `@param`, `@returns`, `@throws`
  - Add TSDoc to `fetchLyrics()` with `@param`, `@returns`
  - Add TSDoc to `mergeLyrics()` with `@param`, `@returns`
  - Add TSDoc to `lrcToPlainText()` with `@param`, `@returns`
  - Add TSDoc to `saveLyrics()` with `@param`, `@returns`
  - Add TSDoc to `writeId3Tags()` with `@param`, `@returns`, `@throws`

  **Must NOT do**:
  - Do NOT document private functions (`aesEncrypt`, `modPow`, `encryptWeapi`)
  - Do NOT add `@example` blocks (keep it simple like core.ts)
  - Do NOT modify any function logic

  **Recommended Agent Profile**:
  - **Category**: `quick`
    - Reason: Single file, documentation-only changes, straightforward task
  - **Skills**: `[]`
    - No specialized skills needed for TSDoc

  **Parallelization**:
  - **Can Run In Parallel**: NO (foundational task)
  - **Parallel Group**: Wave 1 (solo)
  - **Blocks**: Tasks 2, 3
  - **Blocked By**: None

  **References**:

  **Pattern References**:
  - `src/core.ts:7-18` - Interface TSDoc style with inline property comments
  - `src/core.ts:22-35` - Function TSDoc style with `@param`, `@returns`, `@example`
  - `src/core.ts:44-52` - Function TSDoc with `@throws` for error conditions

  **Target File**:
  - `src/api.ts:50-57` - `SongInfo` interface (needs TSDoc)
  - `src/api.ts:90-93` - `Lyrics` interface (needs TSDoc)
  - `src/api.ts:59-88` - `fetchSongInfo` function (needs TSDoc)
  - `src/api.ts:95-114` - `fetchLyrics` function (needs TSDoc)
  - `src/api.ts:116-138` - `mergeLyrics` function (needs TSDoc)
  - `src/api.ts:140-146` - `lrcToPlainText` function (needs TSDoc)
  - `src/api.ts:148-150` - `saveLyrics` function (needs TSDoc)
  - `src/api.ts:152-176` - `writeId3Tags` function (needs TSDoc)

  **Acceptance Criteria**:
  - [ ] All 8 exports have TSDoc comments
  - [ ] TSDoc follows style from `src/core.ts`
  - [ ] `pnpm lint` → 0 warnings, 0 errors
  - [ ] `pnpm build` → builds successfully
  - [ ] No changes to function signatures or logic

  **Commit**: YES
  - Message: `docs(api): add TSDoc comments to all exports`
  - Files: `src/api.ts`
  - Pre-commit: `pnpm lint`

---

- [ ] 2. Add tests for fetchLyrics function

  **What to do**:
  - Add test for successful lyrics fetch (with original only)
  - Add test for successful lyrics fetch (with translation)
  - Add test for null return (code !== 200)
  - Add test for null return (empty lyrics)
  - Mock `fetch` for all tests (no real network)

  **Must NOT do**:
  - Do NOT test encryption logic (`encryptWeapi`) - that's internal
  - Do NOT make real network calls
  - Do NOT modify `src/api.ts`

  **Recommended Agent Profile**:
  - **Category**: `quick`
    - Reason: Adding tests to existing test file, clear patterns to follow
  - **Skills**: `[]`
    - No specialized skills needed

  **Parallelization**:
  - **Can Run In Parallel**: YES
  - **Parallel Group**: Wave 2 (with Tasks 3, 4)
  - **Blocks**: None
  - **Blocked By**: Task 1

  **References**:

  **Pattern References**:
  - `tests/api.test.ts:5-6` - Mock setup/teardown pattern
  - `tests/api.test.ts:8-21` - Fetch mock response pattern
  
  **API Contract**:
  - `src/api.ts:95-114` - `fetchLyrics` implementation (returns `Lyrics | null`)
  - `src/api.ts:90-93` - `Lyrics` interface structure

  **Test Data**:
  - Success response: `{ code: 200, lrc: { lyric: "[00:01.00]Test" }, tlyric: { lyric: "[00:01.00]测试" } }`
  - Empty response: `{ code: 200, lrc: { lyric: "[00:00.00]" } }`
  - Error response: `{ code: 404 }`

  **Acceptance Criteria**:
  - [ ] `fetchLyrics` has at least 3 test cases
  - [ ] Tests cover: success with translation, success without, null cases
  - [ ] All fetch calls are mocked
  - [ ] `pnpm test` → all tests pass

  **Commit**: NO (groups with Task 3)

---

- [ ] 3. Add tests for saveLyrics function

  **What to do**:
  - Add test for successful file write
  - Mock `writeFile` from `node:fs/promises`

  **Must NOT do**:
  - Do NOT write actual files
  - Do NOT modify `src/api.ts`

  **Recommended Agent Profile**:
  - **Category**: `quick`
    - Reason: Single simple test, trivial function
  - **Skills**: `[]`

  **Parallelization**:
  - **Can Run In Parallel**: YES
  - **Parallel Group**: Wave 2 (with Tasks 2, 4)
  - **Blocks**: None
  - **Blocked By**: Task 1

  **References**:

  **Pattern References**:
  - `tests/api.test.ts:5-6` - Mock setup pattern

  **API Contract**:
  - `src/api.ts:148-150` - `saveLyrics` implementation

  **Mock Pattern**:
  ```typescript
  import { writeFile } from 'node:fs/promises';
  vi.mock('node:fs/promises', () => ({ writeFile: vi.fn() }));
  ```

  **Acceptance Criteria**:
  - [ ] `saveLyrics` has at least 1 test case
  - [ ] `writeFile` is mocked (no actual file IO)
  - [ ] `pnpm test` → all tests pass

  **Commit**: YES (with Task 2)
  - Message: `test(api): add tests for fetchLyrics and saveLyrics`
  - Files: `tests/api.test.ts`
  - Pre-commit: `pnpm test`

---

- [ ] 4. Add tests for convertToMp3 function

  **What to do**:
  - Add test for MP3 passthrough (already MP3 → return unchanged)
  - Add test for FLAC conversion (mock spawn)
  - Mock `spawn` from `node:child_process`
  - Mock file system operations

  **Must NOT do**:
  - Do NOT require FFmpeg to be installed
  - Do NOT write actual temp files
  - Do NOT modify `src/core.ts`

  **Recommended Agent Profile**:
  - **Category**: `quick`
    - Reason: Clear test patterns, mock-heavy but straightforward
  - **Skills**: `[]`

  **Parallelization**:
  - **Can Run In Parallel**: YES
  - **Parallel Group**: Wave 2 (with Tasks 2, 3)
  - **Blocks**: None
  - **Blocked By**: None (but sequencing after Task 1 for cleaner workflow)

  **References**:

  **Pattern References**:
  - `tests/core.test.ts:22-36` - Fixture setup/teardown pattern

  **API Contract**:
  - `src/core.ts:76-107` - `convertToMp3` implementation

  **Mock Pattern for spawn**:
  ```typescript
  import { spawn } from 'node:child_process';
  vi.mock('node:child_process', () => ({
    spawn: vi.fn(() => ({
      on: vi.fn((event, cb) => {
        if (event === 'close') setTimeout(() => cb(0), 0);
      }),
    })),
  }));
  ```

  **Acceptance Criteria**:
  - [ ] `convertToMp3` has at least 2 test cases
  - [ ] Tests cover: MP3 passthrough, conversion with mock
  - [ ] No FFmpeg dependency (spawn mocked)
  - [ ] `pnpm test` → all tests pass

  **Commit**: YES
  - Message: `test(core): add tests for convertToMp3`
  - Files: `tests/core.test.ts`
  - Pre-commit: `pnpm test`

---

## Commit Strategy

| After Task | Message | Files | Verification |
|------------|---------|-------|--------------|
| 1 | `docs(api): add TSDoc comments to all exports` | `src/api.ts` | `pnpm lint` |
| 2+3 | `test(api): add tests for fetchLyrics and saveLyrics` | `tests/api.test.ts` | `pnpm test` |
| 4 | `test(core): add tests for convertToMp3` | `tests/core.test.ts` | `pnpm test` |

---

## Success Criteria

### Verification Commands
```bash
pnpm lint   # Expected: 0 warnings, 0 errors
pnpm test   # Expected: all tests pass
pnpm build  # Expected: builds successfully
```

### Final Checklist
- [ ] All 8 exports in `api.ts` have TSDoc
- [ ] `fetchLyrics` has tests (was untested)
- [ ] `saveLyrics` has tests (was untested)
- [ ] `convertToMp3` has tests (was untested)
- [ ] All tests pass without FFmpeg or network
- [ ] No TSDoc on private functions
- [ ] No changes to function logic
