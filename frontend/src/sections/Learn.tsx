import { LessonView } from "../learn/LessonView";
import { type Level, LESSONS } from "../learn/lessons";
import { useRead } from "../learn/progress";
import { useTracker } from "../state";

const LEVELS: { key: Level; label: string; about: string }[] = [
  { key: "beginner", label: "Beginner", about: "The players, the map, and how to read the news." },
  { key: "intermediate", label: "Intermediate", about: "How power, pressure and risk work." },
  { key: "advanced", label: "Advanced", about: "The methods analysts use, and where they fail." },
];

/** Short lessons, from beginner to advanced. */
export function Learn() {
  const { lesson, openLesson } = useTracker();
  const { read } = useRead();
  const open = LESSONS.find((l) => l.id === lesson);
  if (open) return <LessonView key={open.id} lesson={open} />;
  return (
    <main className="page learn">
      <header>
        <h2>Learn geopolitics</h2>
        <p className="muted">
          Eighteen short lessons, two minutes each, with their sources. Each ends with something to try in the app.
        </p>
        <p className="muted">
          {LESSONS.filter((l) => read.includes(l.id)).length} of {LESSONS.length} read
        </p>
      </header>
      <div className="levels">
        {LEVELS.map(({ key, label, about }) => (
          <section key={key} aria-label={label}>
            <h3>{label}</h3>
            <p className="muted">{about}</p>
            <ol>
              {LESSONS.filter((l) => l.level === key).map((l) => (
                <li key={l.id}>
                  <button onClick={() => openLesson(l.id)}>
                    <span>{l.title}</span>
                    {read.includes(l.id) && <small>Read</small>}
                  </button>
                </li>
              ))}
            </ol>
          </section>
        ))}
      </div>
    </main>
  );
}
