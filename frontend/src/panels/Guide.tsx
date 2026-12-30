import type { CountryScore } from "../api";
import { CATEGORIES, type Mood, moodOf } from "../categories";
import { LEVELS, levelOf } from "../colors";
import { LearnLink } from "../learn/LearnLink";
import { MoodBar } from "./MoodBar";
import { Symbol } from "./EventText";

type News = { good: number; words: number; actions: number };

/** The formula in backend/app/scoring.py, for equally reported events. */
export const tensionOf = ({ good, words, actions }: News) => (100 * (actions + 0.35 * words)) / (good + words + actions + 50);

const EXAMPLE: News = { good: 500, words: 350, actions: 150 };

/** What every number and colour on Today means. */
export function Guide({ countries }: { countries: CountryScore[] }) {
  const result = Math.round(tensionOf(EXAMPLE));
  return (
    <main className="guide">
      <h2>What the numbers mean</h2>
      <p>
        Tension says <strong>how much of a country's news is bad</strong>, from 0 to 100. More tension means a bigger share
        of bad news. It does not mean more events.
      </p>
      <Now countries={countries} />

      <section aria-label="Good news and bad news">
        <h3>Good news and bad news</h3>
        <p>Every event is one or the other, by the kind of event it is.</p>
        <Kinds mood="good" title="Good news" text="Countries talk, agree, visit or help each other." />
        <Kinds mood="bad" title="Bad news" text="They accuse, threaten, protest, punish or fight." />
        <p className="muted note">
          A computer sorts the events, not a person. It makes mistakes, and it does not judge who is right. A protest counts
          as bad news even when its cause is good.
        </p>
      </section>

      <section aria-label="The numbers beside a country">
        <h3>The numbers beside a country</h3>
        <MoodBar bad={EXAMPLE.words + EXAMPLE.actions} events={1000} />
        <p>
          These count events in the period you chose in the menu at the top. Large countries are in the news more, so their counts are
          always bigger. The list puts the most bad news first.
        </p>
      </section>

      <section aria-label="The levels">
        <h3>The levels</h3>
        <ol className="levels">
          {LEVELS.map((l) => (
            <li key={l.label}>
              <i style={{ background: l.color }} />
              <strong>{`${l.from} to ${l.to}`}</strong>
              <span>
                <strong>{l.label}</strong>
                <small>{l.means}</small>
              </span>
            </li>
          ))}
        </ol>
        <p className="muted note">With fewer than 10 events there is no tension number. That means "not enough news", not "calm".</p>
      </section>

      <section aria-label="How tension is worked out">
        <h3>How tension is worked out</h3>
        <ul className="steps-list">
          <li>Bad actions, such as attacks, protests and sanctions, count in full.</li>
          <li>Bad words, such as threats and accusations, count for about a third.</li>
          <li>Good news counts as zero, but it makes the bad share smaller.</li>
          <li>Events that are mentioned more often weigh more, up to a limit.</li>
        </ul>
        <p className="example">
          Example: a country has {EXAMPLE.good} good events, {EXAMPLE.words} with bad words and {EXAMPLE.actions} bad actions.{" "}
          {EXAMPLE.actions} + a third of {EXAMPLE.words} is about 270 out of 1,000.{" "}
          <strong>
            Tension {result}, {levelOf(result).label}.
          </strong>
        </p>
        <p className="muted note">
          A small fixed amount is added to the total, so a country with very little news does not jump to the top.
        </p>
      </section>

      <section aria-label="What it is not">
        <h3>What it is not</h3>
        <p>
          Tension measures news, not danger. Do not use it to decide if a place is safe: a war that websites ignore hardly
          shows. <LearnLink id="tension-score">Read the full lesson</LearnLink>
        </p>
      </section>
    </main>
  );
}

function Kinds({ mood, title, text }: { mood: Mood; title: string; text: string }) {
  return (
    <div className="kinds" data-mood={mood}>
      <strong className="mood">{title}</strong>
      <p>{text}</p>
      <ul>
        {CATEGORIES.filter((c) => moodOf(c.key) === mood).map((c) => (
          <li key={c.key}>
            <Symbol category={c.key} /> <span>{c.label}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Two real countries that show why both numbers are needed. */
function Now({ countries }: { countries: CountryScore[] }) {
  const scored = countries.filter((c) => c.score !== null);
  if (scored.length === 0) return null;
  const most = scored.reduce((a, b) => (b.conflicts > a.conflicts ? b : a));
  const top = scored.reduce((a, b) => (b.score! > a.score! ? b : a));
  if (most === top) return null;
  return (
    <section aria-label="Right now">
      <h3>Right now</h3>
      <p>
        {`${most.name} has the most bad news: ${most.conflicts.toLocaleString()} events. But it has plenty of good news too, so its tension is ${most.score!.toFixed(0)}.`}
      </p>
      <p>
        {`${top.name} has the highest tension: ${top.score!.toFixed(0)}. It has only ${top.conflicts.toLocaleString()} bad events, but they are most of its news.`}
      </p>
    </section>
  );
}
