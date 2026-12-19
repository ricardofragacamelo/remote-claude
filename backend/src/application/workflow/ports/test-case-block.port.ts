import type { TestCaseFields } from './workflow-test-cases.port';

/** A text with its `testCases:` block taken out, and the cases the block carried. */
export interface TakenTestCases {
  readonly text: string;
  readonly cases: readonly TestCaseFields[];
}

/**
 * The test cases inside the file of a workflow (plan 42, B-05, D-18): an export writes them as a
 * `testCases:` block at the end of the text; an import takes the block out — the rest of the text
 * byte for byte — before the text is checked and saved, so a version never carries them. A file
 * with no block, or one from before plan 42, has no cases (S-140).
 */
export interface TestCaseBlock {
  /** [text] with [cases] as a `testCases:` block at its end — [text] itself with none. */
  append(text: string, cases: readonly TestCaseFields[]): string;
  /** The cases of [text]'s block — the well-formed ones — and the text without it. */
  take(text: string): TakenTestCases;
}
