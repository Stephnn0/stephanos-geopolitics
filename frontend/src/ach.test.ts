import { type AnalysisBody, addHypothesis, diagnostic, inconsistency, leastContradicted, removeHypothesis } from "./ach";

const evidence = (credibility: 1 | 2 | 3, ...marks: AnalysisBody["evidence"][0]["marks"]) => ({ text: "e", url: "", credibility, marks });
const body = (...e: AnalysisBody["evidence"]): AnalysisBody => ({ hypotheses: ["Bluff", "Attack", "Exercise"], evidence: e, assumptions: [] });

test("only contradictions count, weighed by how credible the evidence is", () => {
  expect(inconsistency(body(evidence(3, "II", "CC", "N"), evidence(2, "I", "I", "C")))).toEqual([8, 2, 0]);
  expect(inconsistency(body())).toEqual([0, 0, 0]);
});

test("evidence that treats every explanation the same says nothing", () => {
  expect(diagnostic(evidence(3, "C", "C", "C"))).toBe(false);
  expect(diagnostic(evidence(3, "C", "N", "C"))).toBe(true);
});

test("the least contradicted, with ties, and nothing without telling evidence", () => {
  expect(leastContradicted(body(evidence(1, "II", "I", "C")))).toEqual(["Exercise"]);
  expect(leastContradicted(body(evidence(1, "I", "N", "C")))).toEqual(["Attack", "Exercise"]);
  expect(leastContradicted(body(evidence(1, "I", "I", "I")))).toEqual([]);
  expect(leastContradicted(body())).toEqual([]);
});

test("support alone does not produce a winner", () => {
  expect(leastContradicted(body(evidence(3, "CC", "C", "N")))).toEqual([]);
});

test("removing an explanation removes its marks, adding one starts neutral", () => {
  const smaller = removeHypothesis(body(evidence(1, "II", "I", "C")), 1);
  expect([smaller.hypotheses, smaller.evidence[0].marks]).toEqual([["Bluff", "Exercise"], ["II", "C"]]);
  const larger = addHypothesis(smaller, "Accident");
  expect([larger.hypotheses[2], larger.evidence[0].marks]).toEqual(["Accident", ["II", "C", "N"]]);
});
