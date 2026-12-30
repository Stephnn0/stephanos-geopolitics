import { LessonView } from "../learn/LessonView";
import { LESSONS } from "../learn/lessons";
import { Path } from "../learn/Path";
import { useTracker } from "../state";

/** The start of the app: the path, or the lesson that was opened from it. */
export function Learn() {
  const { lesson } = useTracker();
  const open = LESSONS.find((l) => l.id === lesson);
  return open ? <LessonView key={open.id} lesson={open} /> : <Path />;
}
