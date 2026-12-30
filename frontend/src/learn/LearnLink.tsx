import type { ReactNode } from "react";
import { useTracker } from "../state";

/** A link from a number on the screen to the lesson that explains it. */
export function LearnLink({ id, children }: { id: string; children: ReactNode }) {
  const { openLesson } = useTracker();
  return (
    <button className="learn-link" onClick={() => openLesson(id)}>
      {children}
    </button>
  );
}
