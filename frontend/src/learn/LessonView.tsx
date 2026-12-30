import { useEffect, useRef } from "react";
import { BackIcon } from "../icons";
import { SourceLink } from "../panels/SourceLink";
import { useTracker } from "../state";
import type { Lesson } from "./lessons";
import { useRead } from "./progress";

/** One lesson. Finishing it goes back to the path, where the next step is marked. */
export function LessonView({ lesson }: { lesson: Lesson }) {
  const { setSection, goTo } = useTracker();
  const { read, mark } = useRead();
  const title = useRef<HTMLHeadingElement>(null);
  useEffect(() => title.current?.focus(), []); // the button that opened it is gone
  const { label, ...place } = lesson.tryIt;
  return (
    <main className="page lesson" data-level={lesson.level}>
      <article>
        <button className="back" onClick={() => setSection("learn")}>
          <BackIcon /> Back to learning
        </button>
        <h2 ref={title} tabIndex={-1}>
          {lesson.title}
        </h2>
        {lesson.body.map((text) => (
          <p key={text}>{text}</p>
        ))}
        <footer>
          {!read.includes(lesson.id) && (
            <button
              className="primary"
              onClick={() => {
                mark(lesson.id);
                setSection("learn");
              }}
            >
              Finish lesson
            </button>
          )}
          <button className="secondary" onClick={() => goTo(place)}>
            {label}
          </button>
        </footer>
        <h3>Sources</h3>
        <ul>
          {lesson.sources.map((s) => (
            <li key={s.url}>
              <SourceLink url={s.url}>{s.label}</SourceLink>
            </li>
          ))}
        </ul>
      </article>
    </main>
  );
}
