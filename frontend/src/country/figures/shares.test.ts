import { electricity, shares } from "./shares";

test("reads a list of percentages, without what stands in brackets", () => {
  expect(shares("Christian 85.5% (Protestant 33.4%, Catholic 20.6%, other (small) 4.1%), Muslim 10.9%, none <0.5% (2019 est.)")).toEqual({
    parts: [{ name: "Christian", percent: 85.5 }, { name: "Muslim", percent: 10.9 }, { name: "none", percent: 0.5 }], year: "2019",
  });
  expect(shares("Germany 11%, USA 8% (2023)")!.parts.map((p) => p.name)).toEqual(["Germany", "USA"]);
});

test("anything else is not a list", () => {
  for (const text of ["2.1% of GDP (2025 est.)", "French (official) 100%, declining regional dialects", "Celtic and Latin", "", "A 90%, B 80%"]) expect(shares(text), text).toBeNull();
});

test("the sources of electricity become one picture", () => {
  const got = electricity([["Farmland", "52%"], ["Electricity from fossil fuels", "7.9% of total"], ["From nuclear", "63.9% of total"], ["From wind", "none"]]);
  expect(got.parts).toEqual([{ name: "Nuclear", percent: 63.9 }, { name: "Fossil fuels", percent: 7.9 }]);
  expect(got.rest.map((r) => r[0])).toEqual(["Farmland", "From wind"]);
});
