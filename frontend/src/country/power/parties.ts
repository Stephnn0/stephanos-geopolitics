/** Colors people already know for a few countries' parties. Elsewhere the largest party takes the first color, and so on. */
const KNOWN: Record<string, [RegExp, string][]> = {
  USA: [[/republican/i, "#ec6a62"], [/democrat/i, "#5b9df5"]],
  GBR: [[/labour/i, "#ec6a62"], [/conservative/i, "#5b9df5"], [/liberal democrat/i, "#f0a03f"], [/crossbench/i, "#b9c4d0"]],
  ESP: [[/people's party/i, "#5b9df5"], [/socialist/i, "#ec6a62"], [/^vox/i, "#5cc26a"], [/sumar/i, "#e77ab4"]],
  DEU: [[/^christian social|^csu/i, "#8ccbea"], [/christian|^cdu/i, "#4bb5b0"], [/alternative/i, "#5b8df0"], [/social dem|^spd/i, "#ec6a62"], [/green/i, "#5cc26a"], [/left/i, "#d873b8"]],
  FRA: [[/popular front/i, "#ec6a62"], [/ensemble/i, "#e8c04c"], [/national rally/i, "#6f86e0"], [/republicans/i, "#5bb4f0"]],
  CAN: [[/liberal/i, "#ec6a62"], [/conservative/i, "#5b9df5"], [/bloc/i, "#7fd3ee"]],
  AUS: [[/labor/i, "#ec6a62"], [/liberal|coalition/i, "#5b9df5"], [/green/i, "#5cc26a"]],
};
const PALETTE = ["#5b9df5", "#f0a03f", "#45c295", "#b98af3", "#e8cf5a", "#ee7f92", "#7fd3ee", "#c2a27c"];
const REST = "#5d748c";

export function partyColor(iso3: string, party: string, place: number, known = true): string {
  if (!known) return REST;
  return KNOWN[iso3]?.find(([name]) => name.test(party))?.[1] ?? (KNOWN[iso3] ? ["#b98af3", "#e8cf5a", "#45c295", "#f0a03f", "#b9c4d0"] : PALETTE)[place % (KNOWN[iso3] ? 5 : PALETTE.length)];
}
