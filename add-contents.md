# Data Migration Plan: Filling Missing Weeks in `data.ts`

## Executive Summary

The original SPA (`_original/scripts.js`) contains **45 weeks** of Spanish learning notes spanning **10,311 lines**. The new TypeScript app (`data.ts`) currently only has **4 weeks** (Weeks 44-47). This document outlines the optimal strategy for an AI to migrate the remaining **41 weeks** of content reliably and without data loss.

---

## Current State Analysis

### Source: `_original/scripts.js`
- **Format**: JavaScript object with week keys mapping to HTML template literals
- **Total Weeks**: 45 entries (Week 5 → Week 47, plus Week 27.5)
- **Lines**: 10,311
- **Structure**:
```javascript
const notes = {
    "Week 47: Lessons 246-250": `<h2>Week 47...</h2>...`,
    "Week 46: Lessons 241-245": `...`,
    // ...
};
```

### Target: `data.ts`
- **Format**: TypeScript array of `NoteData` objects
- **Current Weeks**: 4 (Weeks 44-47)
- **Lines**: 671
- **Structure**:
```typescript
export const notesData: NoteData[] = [
    {
        id: "week-47",
        title: "Week 47",
        subtitle: "Lessons 246-250",
        content: `<h2>Week 47...</h2>...`
    },
    // ...
];
```

### Missing Content Map

| Week Range | Line Range (scripts.js) | Status | Notes |
|------------|------------------------|--------|-------|
| Week 43 | 648-808 | ❌ Missing | |
| Week 42 | 809-1005 | ❌ Missing | Uses "Lessons 221 - 225" (extra spaces) |
| Week 41 | 1006-1248 | ❌ Missing | |
| Week 40 | 1249-1435 | ❌ Missing | |
| Week 39 | 1436-1706 | ❌ Missing | |
| Week 38 | 1707-1920 | ❌ Missing | |
| Week 37 | 1921-2175 | ❌ Missing | |
| Week 36 | 2176-2290 | ❌ Missing | Uses "Lessons 191 -195" (inconsistent spacing) |
| Week 35 | 2291-2512 | ❌ Missing | |
| Week 34 | 2513-2711 | ❌ Missing | |
| Week 33 | 2712-2941 | ❌ Missing | |
| Week 32 | 2942-3104 | ❌ Missing | |
| Week 31 | 3105-3221 | ❌ Missing | |
| Week 30 | 3222-3378 | ❌ Missing | |
| Week 29 | 3379-3575 | ❌ Missing | |
| Week 28 | 3576-3805 | ❌ Missing | ⚠️ DUPLICATE: Two Week 28 entries exist |
| Week 28 (dup) | 3806-4194 | ❌ Missing | Second Week 28 entry - verify which to use |
| Week 27 | 4195-4376 | ❌ Missing | Uses "Lectures" instead of "Lessons" |
| Week 27.5 | 4377-4538 | ❌ Missing | Special fractional week |
| Week 26 | 4539-4736 | ❌ Missing | |
| Week 25 | 4737-5030 | ❌ Missing | |
| Week 24 | 5031-5313 | ❌ Missing | |
| Week 23 | 5314-5572 | ❌ Missing | |
| Week 22 | 5573-5760 | ❌ Missing | |
| Week 21 | 5761-5987 | ❌ Missing | |
| Week 20 | 5988-6258 | ❌ Missing | |
| Week 19 | 6259-6562 | ❌ Missing | |
| Week 18 | 6563-6868 | ❌ Missing | |
| Week 17 | 6869-7163 | ❌ Missing | |
| Week 16 | 7164-7367 | ❌ Missing | |
| Week 15 | 7368-7652 | ❌ Missing | |
| Week 14 | 7653-7968 | ❌ Missing | |
| Week 13 | 7969-8176 | ❌ Missing | |
| Week 12 | 8177-8414 | ❌ Missing | |
| Week 11 | 8415-8667 | ❌ Missing | |
| Week 10 | 8668-8976 | ❌ Missing | |
| Week 9 | 8977-9164 | ❌ Missing | |
| Week 8 | 9165-9367 | ❌ Missing | |
| Week 7 | 9368-9578 | ❌ Missing | |
| Week 6 | 9579-9809 | ❌ Missing | |
| Week 5 | 9810-10256 | ❌ Missing | |

---

## Key Challenges

1. **Volume**: ~9,500 lines of content to migrate
2. **Context Window Limits**: AI cannot process all content in a single request
3. **Inconsistencies in Source Data**:
   - "Lessons" vs "Lectures" naming
   - Spacing variations in subtitles ("221 - 225" vs "246-250")
   - Duplicate Week 28 entries
   - Special Week 27.5 entry
4. **Format Transformation**: Must extract HTML and wrap in TypeScript objects
5. **Validation Risk**: High chance of missing or corrupted data without verification

---

## Optimal Migration Strategy

### Phase 1: Batch Processing (Recommended Approach)

**Process weeks in batches of 5-6 at a time** to stay within context limits while maintaining enough context for validation.

#### Batch Schedule:
| Batch | Weeks | Lines to Process |
|-------|-------|------------------|
| 1 | 43, 42, 41, 40, 39 | 648-1706 (~1,058 lines) |
| 2 | 38, 37, 36, 35, 34 | 1707-2711 (~1,004 lines) |
| 3 | 33, 32, 31, 30, 29 | 2712-3575 (~863 lines) |
| 4 | 28 (both), 27, 27.5, 26 | 3576-4736 (~1,160 lines) |
| 5 | 25, 24, 23, 22, 21 | 4737-5987 (~1,250 lines) |
| 6 | 20, 19, 18, 17, 16 | 5988-7367 (~1,379 lines) |
| 7 | 15, 14, 13, 12, 11 | 7368-8667 (~1,299 lines) |
| 8 | 10, 9, 8, 7, 6, 5 | 8668-10256 (~1,588 lines) |

#### For Each Batch:
1. **Read** the specific line range from `scripts.js`
2. **Transform** each week entry to TypeScript format:
   - Generate `id`: `"week-{number}"` (use `"week-27-5"` for Week 27.5)
   - Extract `title`: `"Week {number}"`
   - Normalize `subtitle`: `"Lessons {X}-{Y}"` (standardize spacing and Lessons/Lectures)
   - Copy `content` verbatim (preserve all HTML)
3. **Append** to `data.ts` in correct position (maintain descending week order)
4. **Validate** the batch before moving to next

### Phase 2: Validation Checkpoints

After each batch, perform these validations:

#### A. Count Validation
```
✓ Expected weeks in batch: [list]
✓ Actual weeks added: [count]
✓ Total weeks in data.ts: [count]
```

#### B. Content Integrity Checks
- [ ] Each entry has non-empty `id`, `title`, `subtitle`, `content`
- [ ] No duplicate `id` values
- [ ] HTML content starts with `<h2>Week...`
- [ ] Content contains expected sections (Tips, Examples, etc.)

#### C. Quick Syntax Check
- [ ] TypeScript compiles without errors
- [ ] Array brackets and commas are correct

### Phase 3: Final Validation

After all batches complete:

1. **Full Count Check**:
   - Source weeks (grep count): 45
   - Target weeks: Should be 45 (or 46 if keeping both Week 28s)

2. **ID Uniqueness Check**:
   ```bash
   grep -o 'id: "[^"]*"' data.ts | sort | uniq -d
   # Should return empty (no duplicates)
   ```

3. **Content Spot Check**:
   - Verify first week (Week 47) content unchanged
   - Verify last week (Week 5) content matches source
   - Random sample 3-5 weeks from middle

4. **Compile & Run**:
   ```bash
   npm run build
   npm run dev
   ```
   - Navigate through app and verify content displays correctly

---

## Handling Edge Cases

### 1. Duplicate Week 28
**Recommendation**: Compare both entries. Options:
- Keep the more complete/recent one
- Merge them if they contain different episodes
- Keep both with IDs: `week-28` and `week-28-alt`

### 2. Week 27.5
**Recommendation**: Use ID `week-27-5` to maintain valid identifier format

### 3. "Lectures" vs "Lessons" Naming
**Recommendation**: Normalize all to "Lessons" in the `subtitle` field for consistency

### 4. Spacing Inconsistencies
**Recommendation**: Normalize to `"Lessons X-Y"` format (single hyphen, no extra spaces)

---

## AI Execution Instructions

When performing migration, use this prompt pattern for each batch:

```
Read lines [START]-[END] from _original/scripts.js and convert each week entry 
to the NoteData TypeScript format. Add them to data.ts after Week [LAST_ADDED], 
maintaining descending order.

For each week:
1. id: "week-{number}" (lowercase, hyphens)
2. title: "Week {number}"  
3. subtitle: Normalize to "Lessons X-Y" format
4. content: Copy HTML exactly as-is

After adding, confirm:
- Number of weeks added
- List of week IDs added
- Any issues encountered
```

---

## Rollback Plan

Before starting migration:
1. Create backup of current `data.ts`
2. Commit current state to git: `git commit -m "pre-migration checkpoint"`

If issues occur:
1. Restore from backup or `git checkout data.ts`
2. Identify failed batch
3. Re-run that batch only

---

## Success Criteria

- [ ] All 45 weeks present in `data.ts`
- [ ] TypeScript compiles without errors
- [ ] App runs and displays all content correctly
- [ ] No duplicate IDs (except intentional Week 28 handling)
- [ ] Content integrity verified for first, last, and sample weeks
- [ ] Week order is correct (descending: 47 → 5)

---

## Estimated Effort

- **Batches**: 8
- **Time per batch**: 5-10 minutes
- **Validation per batch**: 2-3 minutes
- **Final validation**: 15-20 minutes
- **Total estimated time**: 1-2 hours

---

## Next Steps

1. Approve this plan
2. Backup current `data.ts`
3. Begin with Batch 1 (Weeks 43-39)
4. Proceed through all batches with validation
5. Complete final validation
6. Celebrate! 🎉
