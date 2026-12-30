import { useEffect, useRef } from "react";
import { BackIcon } from "../icons";
import { SourceLink } from "../panels/SourceLink";
import { useTracker } from "../state";
import { type Lesson, LESSONS } from "./lessons";
import { useRead } from "./progress";

/** One lesson, from its text to the next one. */
export function LessonView({ lesson }: { lesson: Lesson }) {
  const { openLesson, setSection } = useTracker();
  const { read, toggle } = useRead();
  const title = useRef<HTMLHeadingElement>(null);
  useEffect(() => title.current?.focus(), []); // the button that opened it is gone
  const next = LESSONS[LESSONS.indexOf(lesson) + 1];
  return (
    <main className="page lesson">
      <button className="back" onClick={() => setSection("learn")}>
        <BackIcon /> All lessons
      </button>
      <article>
        <h2 ref={title} tabIndex={-1}>
          {lesson.title}
        </h2>
        {lesson.body.map((text) => (
          <p key={text}>{text}</p>
        ))}
        <button className="primary" onClick={() => setSection(lesson.tryIt.section)}>
          {lesson.tryIt.label}
        </button>
        <h3>Sources</h3>
        <ul>
          {lesson.sources.map((s) => (
            <li key={s.url}>
              <SourceLink url={s.url}>{s.label}</SourceLink>
            </li>
          ))}
        </ul>
        <footer>
          <button className="secondary" onClick={() => toggle(lesson.id)}>
            {read.includes(lesson.id) ? "Mark as not read" : "Mark as read"}
          </button>
          {next && (
            <button className="secondary" onClick={() => openLesson(next.id)}>
              Next: {next.title}
            </button>
          )}
        </footer>
      </article>
    </main>
  );
}
