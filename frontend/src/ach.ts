/** Analysis of Competing Hypotheses: the arithmetic, apart from the screen. */
export type Mark = "CC" | "C" | "N" | "I" | "II";
export type Evidence = { text: string; url: string; credibility: 1 | 2 | 3; marks: Mark[] };
export type Assumption = { text: string; confidence: "solid" | "caveated" | "unsupported" };
export type AnalysisBody = { hypotheses: string[]; evidence: Evidence[]; assumptions: Assumption[] };

const AGAINST: Record<Mark, number> = { CC: 0, C: 0, N: 0, I: 1, II: 2 };

/** How much the evidence speaks against each hypothesis. Support adds nothing, on purpose. */
export function inconsistency(a: AnalysisBody): number[] {
  return a.hypotheses.map((_, h) => a.evidence.reduce((sum, e) => sum + e.credibility * AGAINST[e.marks[h]], 0));
}

/** Whether this evidence helps to tell the hypotheses apart. */
export function diagnostic(e: Evidence): boolean {
  return new Set(e.marks).size > 1;
}

/** Empty when nothing separates them yet. */
export function leastContradicted(a: AnalysisBody): string[] {
  const scores = inconsistency(a);
  const least = Math.min(...scores);
  return least === Math.max(...scores) ? [] : a.hypotheses.filter((_, h) => scores[h] === least);
}

export function removeHypothesis(a: AnalysisBody, index: number): AnalysisBody {
  const keep = (_: unknown, i: number) => i !== index;
  return {
    ...a,
    hypotheses: a.hypotheses.filter(keep),
    evidence: a.evidence.map((e) => ({ ...e, marks: e.marks.filter(keep) })),
  };
}

export function addHypothesis(a: AnalysisBody, text: string): AnalysisBody {
  return {
    ...a,
    hypotheses: [...a.hypotheses, text],
    evidence: a.evidence.map((e) => ({ ...e, marks: [...e.marks, "N"] })),
  };
}
