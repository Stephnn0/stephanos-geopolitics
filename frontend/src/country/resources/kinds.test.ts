import type { Resources } from "../../api";
import { capacity, describe as say, firstShown, KINDS, minerals, power } from "./kinds";

const many = (n: number) => Array.from({ length: n }, () => [0, 0, "x", null]) as never;

test("a country with few points starts with all of them, one with many starts with the main kinds", () => {
  expect(firstShown({ wind: many(3), data: many(2) })).toEqual(["wind", "data"]);
  expect(firstShown({ wind: many(900), nuclear: many(2), data: many(9) })).toEqual(["nuclear", "data"]);
  expect(firstShown({ wind: many(900) })).toEqual(["wind"]);
});

test("sizes are read easily", () => {
  expect([power(35), power(7.25), power(3937), power(102_400)]).toEqual(["35 MW", "7.3 MW", "3.9 GW", "102 GW"]);
  expect(capacity([[0, 0, "a", 5], [0, 0, "b", 7]])).toBe(12);
  expect(capacity([[0, 0, "a", "gold"]])).toBeNull();
});

test("a point says what it is, also without a name", () => {
  const kind = (key: string) => KINDS.find((k) => k.key === key)!;
  expect(say(kind("nuclear"), [0, 0, "Doel", 900])).toEqual({ name: "Doel", text: "Nuclear plant, 900 MW" });
  expect(say(kind("data"), [0, 0, "", null])).toEqual({ name: "Unnamed data center", text: "Data center" });
});

test("minerals are counted once per deposit", () => {
  const all: Resources = { minerals: [[0, 0, "a", "copper, gold"], [0, 0, "b", "Gold"], [0, 0, "c", null], [0, 0, "d", "Gold-REE (tube-like)"]] };
  expect(minerals(all.minerals)).toEqual([["gold", 3], ["copper", 1], ["rare earth elements", 1]]);
});
