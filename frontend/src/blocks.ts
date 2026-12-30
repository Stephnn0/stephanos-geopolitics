/** What geopolitics is made of. The path, the country pages and the rankings are all built from these. */
import type { ReactNode } from "react";
import { BoltIcon, CoinIcon, ColumnsIcon, GemIcon, GlobeIcon, HourglassIcon, PairIcon, ShieldIcon } from "./icons";

export type BlockKey = "geography" | "power" | "economics" | "security" | "resources" | "technology" | "history" | "relations";
export type Block = { key: BlockKey; label: string; about: string; Icon: () => ReactNode };

export const BLOCKS: Block[] = [
  { key: "geography", label: "Geography", about: "Where a country sits, and what that allows or prevents.", Icon: GlobeIcon },
  { key: "power", label: "Political power", about: "Who governs, how they got there, and who can stop them.", Icon: ColumnsIcon },
  { key: "economics", label: "Economics", about: "What a country makes, trades and owes, and how that is used as pressure.", Icon: CoinIcon },
  { key: "security", label: "Security", about: "Armies, alliances, and where fighting is or may be.", Icon: ShieldIcon },
  { key: "resources", label: "Resources", about: "Energy, minerals, food and water, and the routes they travel.", Icon: GemIcon },
  { key: "technology", label: "Technology", about: "Chips, networks and space: who has them and who depends on others.", Icon: BoltIcon },
  { key: "history", label: "History", about: "How today's countries and borders came to be, and who tells the story.", Icon: HourglassIcon },
  { key: "relations", label: "Relationships", about: "Who works together, who does not, and what they say and do.", Icon: PairIcon },
];
