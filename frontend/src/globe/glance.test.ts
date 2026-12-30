import { glance } from "./glance";

test("a republic with a president says so", () => {
  const people = [{ name: "William Ruto", office: "Head of state and government" }, { name: "Kithure Kindiki", office: "Deputy President" }];
  expect(glance({ iso3: "AAA", capital: "Nairobi", government: "presidential republic" }, people)).toEqual([["Capital", "Nairobi"], ["President", "William Ruto"]]);
});

test("a king and a prime minister are both shown, and ministers are not", () => {
  const people = [{ name: "Charles III", office: "Head of state" }, { name: "A B", office: "Head of government" }, { name: "C D", office: "Secretary of State" }];
  expect(glance({ iso3: "AAA", capital: "London", government: "parliamentary constitutional monarchy" }, people)).toEqual([
    ["Capital", "London"], ["Head of state", "Charles III"], ["Head of government", "A B"],
  ]);
});

test("titles from the directory are kept as they are", () => {
  const people = [{ name: "E F", office: "Prime Minister" }, { name: "G H", office: "Chancellor of the Exchequer" }];
  expect(glance(null, people)).toEqual([["Prime Minister", "E F"]]);
});

test("notes on a capital's spelling are left to the country's page, but not what kind of capital it is", () => {
  const capital = (text: string) => glance({ iso3: "AAA", capital: text, government: "" }, [])[0]?.[1];
  expect(capital("Kyiv (Kiev is the transliteration from Russian)")).toBe("Kyiv");
  expect(capital("Pretoria (administrative capital)")).toBe("Pretoria (administrative capital)");
  expect(capital("")).toBeUndefined();
});

test("only a government that has a president now gets the word", () => {
  const label = (government: string, iso3 = "AAA") => glance({ iso3, capital: "", government }, [{ name: "A B", office: "Head of state" }])[0][0];
  expect(label("semi-presidential federation")).toBe("President");
  expect(label("federal parliamentary republic")).toBe("President");
  expect(label("communist party-led state")).toBe("President");
  expect(label("parliamentary republic", "WSM")).toBe("Head of state"); // O le Ao o le Malo
  expect(label("parliamentary constitutional monarchy")).toBe("Head of state");
  expect(label("formerly, semi-presidential republic")).toBe("Head of state");
});
