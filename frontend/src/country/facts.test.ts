import { neighbours, short } from "./facts";

const countries = [
  { iso3: "ETH", iso2: "ET", name: "Ethiopia" }, { iso3: "MMR", iso2: "MM", name: "Myanmar" },
  { iso3: "NER", iso2: "NE", name: "Niger" }, { iso3: "NGA", iso2: "NG", name: "Nigeria" }, { iso3: "TUR", iso2: "TR", name: "Turkey" },
];

test("neighbours become countries that can be opened", () => {
  expect(neighbours("Ethiopia 867 km; Burma 1,468 km; Nigeria 1,608 km; Turkey (Turkiye) 9 km", countries)).toEqual([
    { country: countries[0], text: "867 km" }, { country: countries[1], text: "1,468 km" },
    { country: countries[3], text: "1,608 km" }, { country: countries[4], text: "9 km" },
  ]);
});

test("a neighbour that is not in the list keeps its text", () => {
  expect(neighbours("Atlantis 5 km", countries)).toEqual([{ country: null, text: "Atlantis 5 km" }]);
  expect(neighbours("", countries)).toEqual([]);
});

test("long text is cut at a sentence or a semicolon, never inside a word", () => {
  expect(short("One.", 10)).toBeNull();
  expect(short("First part; second part that goes on", 20)).toBe("First part;");
  expect(short("Aaa bbb ccc ddd eee", 9)).toBe("Aaa bbb…");
});
