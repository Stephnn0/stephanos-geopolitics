import { act, cleanup, render, renderHook } from "@testing-library/react";
import { CountryList } from "../panels/CountryList";
import { Sidebar } from "../panels/Sidebar";
import { UnusualToday } from "../panels/UnusualToday";
import { resetTracker, useTracker } from "../state";
import { LESSONS } from "./lessons";

afterEach(() => { cleanup(); act(resetTracker); });

test.each([
  ["the main list", <CountryList countries={[]} />, "tension-score"],
  ["latest events", <Sidebar feed={[]} />, "reading-events"],
  ["unusual today", <UnusualToday data={{ ready: true, days: 9, needed: 7, countries: [] }} />, "indicators"],
])("%s links to the lesson that explains it", (_, screenPart, id) => {
  const { container } = render(screenPart);
  act(() => container.querySelector<HTMLButtonElement>(".learn-link")!.click());
  expect(renderHook(useTracker).result.current.lesson).toBe(id);
  expect(LESSONS.some((l) => l.id === id)).toBe(true);
});
