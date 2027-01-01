import { useFaces } from "../queries";
import { Credits, Face } from "./Face";

type Props = { iso3: string; people: { name: string; count: number }[]; unit: [one: string, many: string]; year?: number; label?: string };

/** People with their photo, and a bar for how often the news names them. */
export function PeopleList({ iso3, people, unit, year, label }: Props) {
  const { data: faces } = useFaces(iso3, year ?? null);
  const most = Math.max(1, ...people.map((p) => p.count));
  return (
    <>
      <ol className="people faces" aria-label={label}>
        {people.map(({ name, count }) => (
          <li key={`${name} ${!!faces}`}>
            <Face name={name} credit={faces?.[name]} />
            <span>{name}</span>
            <small>{count.toLocaleString()} {count === 1 ? unit[0] : unit[1]}</small>
            <i style={{ width: `${(100 * count) / most}%` }} />
          </li>
        ))}
      </ol>
      <Credits faces={faces} names={people.map((p) => p.name)} />
    </>
  );
}
