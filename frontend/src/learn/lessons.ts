import type { Place } from "../state";

export type Level = "beginner" | "intermediate" | "advanced";
export type Lesson = {
  id: string;
  level: Level;
  title: string;
  /** One paragraph each. */
  body: string[];
  tryIt: { label: string } & Place;
  sources: { label: string; url: string }[];
};

const CHARTER = { label: "United Nations Charter", url: "https://www.un.org/en/about-us/un-charter/full-text" };
const PRIMER = {
  label: "US government Tradecraft Primer (PDF)",
  url: "https://www.cia.gov/resources/csi/static/955180a45afe3f5013772c313b16face/Tradecraft-Primer-apr09.pdf",
};
const HEARTLAND = {
  label: "Mackinder's theory and its critics (Wikipedia)",
  url: "https://en.wikipedia.org/wiki/The_Geographical_Pivot_of_History",
};
const CODEBOOK = {
  label: "GDELT event codebook (PDF)",
  url: "https://data.gdeltproject.org/documentation/GDELT-Event_Codebook-V2.0.pdf",
};
const CARNEGIE = {
  label: "Carnegie: measuring national power",
  url: "https://carnegieendowment.org/research/2026/04/methods-of-national-power-analysis-pitfalls-and-best-practices",
};
const CHOKEPOINTS = {
  label: "US Energy Information Administration: oil chokepoints",
  url: "https://www.eia.gov/international/content/analysis/special_topics/World_Oil_Transit_Chokepoints",
};
const GOOD_JUDGMENT = {
  label: "AI Impacts: what made forecasters accurate",
  url: "https://aiimpacts.org/evidence-on-good-forecasting-practices-from-the-good-judgment-project/",
};

export const LESSONS: Lesson[] = [
  {
    id: "what-is-geopolitics",
    level: "beginner",
    title: "What geopolitics is",
    body: [
      "Geopolitics is more than relations between sovereign nations. It studies how eight things act on each other: geography, political power, economics, security, resources, technology, history and international relationships. Those eight are the building blocks of this app.",
      "Take one country. Its mountains and coasts shape its army. Its army depends on its economy, its economy on energy and chips from abroad, and those on its relationships. Its history explains whom it trusts. Change one block and the others move.",
      "The word comes from the Swedish political scientist Rudolf Kjellén, around 1900. Today many people use it more loosely, to mean international politics in general. When you read it, ask which meaning the writer has in mind.",
      "A useful habit is to ask four questions about any story. Who are the players? What does each one want? What does location allow or prevent? What can each side actually do about it?",
      "Geography is a limit, not a script. Two countries with similar maps can choose very different policies, and technology changes what distance means. Treat location as one cause among several.",
    ],
    tryIt: { label: "Open a country and look at its eight blocks", section: "globe" },
    sources: [{ label: "Britannica: geopolitics", url: "https://eb.com/summary/geopolitics" }],
  },
  {
    id: "states",
    level: "beginner",
    title: "States and sovereignty",
    body: [
      "A state is the basic player on the world map. The Montevideo Convention of 1933 gives the classic test: a permanent population, a defined territory, a government, and the capacity to enter into relations with other states.",
      "Sovereignty means that no other state has the right to govern it. The United Nations Charter is built on the sovereign equality of its members, large and small. It also tells them not to threaten or use force against another state's territory or independence. An attacked state may defend itself, alone or with others.",
      "Real cases are messier. Some places have a government and a population but are recognised by few others. The Montevideo text says a state exists even without recognition. In practice, recognition decides much of what a government can do abroad.",
      "This is why border and recognition disputes matter so much, and why any map takes a position. This app's country list follows GeoNames. It is not a ruling on who is right.",
    ],
    tryIt: { label: "See how states and borders changed over 5,000 years", section: "history" },
    sources: [
      { label: "Montevideo Convention (Yale)", url: "https://avalon.law.yale.edu/20th_century/intam03.asp" },
      CHARTER,
    ],
  },
  {
    id: "geography",
    level: "beginner",
    title: "Why geography matters",
    body: [
      "Start with a map, not with a speech. Mountains and seas can make a country hard to invade. Open plains can make it nervous. A country without a coast depends on its neighbours to trade by sea.",
      "Narrow sea passages matter most of all, because so much moves through them. In the first half of 2025, about 23 million barrels of oil a day passed through the Strait of Malacca, and about 21 million through the Strait of Hormuz. Trouble in either place reaches fuel prices far away.",
      "Geography also explains why a small place can attract large powers. A port, a pass or an island may be worth more than its size suggests.",
      "Be careful with explanations that use nothing else. Critics of the classic theories call that geographical determinism: the mistake of treating the map as destiny. The map tells you what is easy and what is costly. People still decide.",
    ],
    tryIt: { label: "Watch empires follow coasts, rivers and plains", section: "history" },
    sources: [CHOKEPOINTS, HEARTLAND],
  },
  {
    id: "reading-events",
    level: "beginner",
    title: "How to read a news event",
    body: [
      "Every line under Latest events was written by software, not by a person. A project called GDELT reads news articles from around the world and turns each one into a short record: who did what to whom, and where.",
      "That is fast, and often wrong. One study compared such records with what really happened and found that only 21 percent of the protest events it checked in GDELT were real protests. That was in 2016 and covered protests only, but the warning still holds.",
      "So treat each line as a lead. Open the source and ask three things. Does the article really say this? Is it reporting something new, or repeating an old story? Who else reports it?",
      "The outlet count helps with the last question. It shows how many different websites carry the same story. Many websites may repeat one news agency, so a high number means widely reported, not proven. A low number on a new story may only mean that it is new.",
    ],
    tryIt: { label: "Open a source under Latest events and compare", section: "globe", panel: "latest" },
    sources: [
      {
        label: "Northeastern University on event data errors",
        url: "https://news.northeastern.edu/2016/09/29/study-using-big-data-to-monitor-societal-events-shows-promise-but-the-coding-tech-needs-work",
      },
      CODEBOOK,
    ],
  },
  {
    id: "talk-and-action",
    level: "beginner",
    title: "Talk against action",
    body: [
      "A threat and an attack are both conflict, but they are not the same thing. Analysts separate what is said from what is done, because words are cheap and actions cost something.",
      "GDELT sorts every event into four groups. Verbal cooperation is talking or promising. Material cooperation is giving aid or signing something. Verbal conflict is accusing, demanding or threatening. Material conflict is sanctions, arrests, troop movements or fighting.",
      "A second tool is the Goldstein scale, which rates kinds of events from about -10 to +10. In the original version a military attack scores -10, and a threat of force scores -7. It rates the type of event only. A clash that kills one person and a battle that kills a thousand get the same number.",
      "When tension rises, look at which kind rose. Growing threats without action can be bargaining. Quiet words during troop movements can be the more worrying sign.",
    ],
    tryIt: { label: "Open a country and compare its event mix", section: "globe", panel: "bad" },
    sources: [
      { label: "The Goldstein scale (Portland State University)", url: "https://web.pdx.edu/~kinsella/jgscale.html" },
      CODEBOOK,
    ],
  },
  {
    id: "tension-score",
    level: "beginner",
    title: "What the tension score means",
    body: [
      "The tension score runs from 0 to 100. It answers one narrow question: of the recent geopolitical news about this country, how much is bad? Bad news is countries accusing, threatening, punishing or fighting. Good news is countries talking, agreeing or helping. Under 10 is low, 10 to 19 moderate, 20 to 34 high, and 35 or more very high.",
      "Actions count fully and hostile words count for about a third. Stories mentioned more often weigh more, up to a limit, so that one viral story cannot decide the score.",
      "It is a share, not an amount. A country with little coverage, most of it about a clash, can score higher than one with thousands of bad news events among many good ones. That is why the main list shows both.",
      "It is not a risk rating. A high score does not mean a place is dangerous to visit, and a low score does not mean it is safe. Wars that newspapers ignore barely appear. Countries often covered in English appear more. When there are fewer than ten events the app says there is not enough data, which is different from calm.",
    ],
    tryIt: { label: "Compare the counts and the tension in the list of all countries", section: "globe", panel: "countries" },
    sources: [CODEBOOK],
  },
  {
    id: "kinds-of-government",
    level: "beginner",
    title: "Kinds of government",
    body: [
      "Two questions sort most governments. First, who is in charge? In a presidential republic the president leads the government. In a parliamentary system a prime minister does, and stays only while parliament agrees. In a semi-presidential one they share the work. A monarchy can be ceremonial, as in Japan, or hold real power, as in Saudi Arabia.",
      "Second, can voters remove them? The V-Dem project sorts countries into four types. In a closed autocracy, people cannot choose their leader in elections with more than one party. In an electoral autocracy there are elections, but not free or fair ones. In an electoral democracy they are free and fair. A liberal democracy adds courts and laws that limit the winner.",
      "The label a country gives itself proves little. Many states with \"democratic\" or \"republic\" in their name hold no free elections.",
      "This matters abroad. A leader who answers to voters, a party or a few generals has different things to fear, and that shapes which promises and threats can be believed.",
    ],
    tryIt: { label: "See where people have a say in their government", section: "world", worldView: "rankings", metric: "voice" },
    sources: [{ label: "Our World in Data: Regimes of the World", url: "https://ourworldindata.org/regimes-of-the-world-data" }],
  },
  {
    id: "how-countries-began",
    level: "beginner",
    title: "How today's countries began",
    body: [
      "Most countries are younger than they seem. The United Nations started in 1945 with 51 members. Today it has 193. Most of the others did not exist as independent states when it was founded.",
      "The largest wave came from the end of empires. Between 1945 and 1960, about three dozen new states in Asia and Africa won autonomy or independence from European rulers. More followed in the 1960s and 1970s. Another wave came in the early 1990s, when the Soviet Union, Yugoslavia and Czechoslovakia broke up.",
      "Many borders were drawn by outsiders. Some split one people between several states, and others put rivals in the same one. Governments often keep such borders anyway, because reopening one can reopen them all.",
      "So a country's founding story is worth knowing. It tells you which border it sees as unfair, which neighbour it fears, and which former ruler it still trades with or distrusts.",
    ],
    tryIt: { label: "Watch empires rise and break up on the maps", section: "history" },
    sources: [
      { label: "United Nations: growth in membership", url: "https://www.un.org/en/about-us/growth-in-un-membership" },
      { label: "US State Department: decolonization of Asia and Africa", url: "https://history.state.gov/milestones/1945-1952/asia-and-africa" },
    ],
  },
  {
    id: "sea-and-land-power",
    level: "intermediate",
    title: "Sea power and the Heartland",
    body: [
      "Two old theories still shape how people talk about strategy. In 1890 the American naval officer Alfred Thayer Mahan argued that control of the seas had made Britain the leading power. Trade needs safe sea routes, so a great power needs a strong navy.",
      "In 1904 the British geographer Halford Mackinder looked inland instead. He argued that the centre of Eurasia, which he called the Heartland, was protected from navies and full of resources. In 1919 he put it in one line: who rules East Europe commands the Heartland, and who rules the Heartland commands the world.",
      "A third writer, Nicholas Spykman, answered that the coastal edge around Eurasia, the Rimland, mattered more than its centre.",
      "None of these is a law. Critics point out that rulers of East Europe have not commanded the world, and that aircraft and missiles changed the map Mackinder knew. Read them as ways of asking questions, and notice when leaders today still repeat them.",
    ],
    tryIt: { label: "Compare sea and land empires in 1914", section: "history" },
    sources: [
      { label: "US State Department history: Mahan", url: "https://history.state.gov/milestones/1866-1898/mahan" },
      HEARTLAND,
    ],
  },
  {
    id: "alliances-deterrence",
    level: "intermediate",
    title: "Alliances and deterrence",
    body: [
      "Deterrence means convincing someone not to act. There are two main ways. Denial makes the action likely to fail, for example with strong defences. Punishment threatens a painful answer afterwards. Classic studies tend to find denial more reliable.",
      "It works in the other side's mind. What matters is what they believe you can do and will do, and how badly they want to act. A strong army that nobody expects you to use deters little.",
      "Alliances add weight to the promise. In NATO, an armed attack on one member is considered an attack on all, and each must help. The help may or may not include armed force, which is a detail news reports often miss. NATO has used this article once, after the attacks of 11 September 2001.",
      "There is a trap here. Steps meant as defence can look like preparation for attack, and the other side may answer with its own. Both can end up less safe than before.",
    ],
    tryIt: { label: "See how any two countries get along", section: "world", worldView: "pair" },
    sources: [
      { label: "RAND: Understanding Deterrence", url: "https://www.rand.org/pubs/perspectives/PE295.html" },
      { label: "NATO: collective defence and Article 5", url: "https://www.nato.int/cps/en/natohq/topics_110496.htm" },
    ],
  },
  {
    id: "measuring-power",
    level: "intermediate",
    title: "Measuring power",
    body: [
      "Which country is strongest? The question sounds simple and has no single answer. Power depends on what you want to do with it, and against whom.",
      "Analysts look at separate areas: the size and wealth of the economy, military spending, technology, energy, allies, and how stable the country is at home. A state can lead in one and be weak in another.",
      "It is tempting to add these up into one ranking. A 2026 Carnegie paper warns against trusting that. The kinds of power cannot simply be swapped or summed, and rankings and dashboards can give false confidence. They pull attention to the number instead of the thing it stands for.",
      "So compare countries area by area, and check the year on every figure. Ask what a number leaves out. Military spending, for example, says little about training, experience or the will to fight. This app never shows a total power score, for the same reason.",
    ],
    tryIt: { label: "Compare countries area by area", section: "world", worldView: "compare" },
    sources: [CARNEGIE],
  },
  {
    id: "sanctions",
    level: "intermediate",
    title: "Sanctions",
    body: [
      "Sanctions are economic punishment: blocking money, trade or travel to change what a government or person does. Some cover a whole country. Many target named people, companies and ships instead.",
      "Do they work? Experts disagree. One well-known study counted success in about a third of the cases it examined, 40 of 115. The political scientist Robert Pape looked at the same cases and accepted only five, arguing that military force explained many of the others. His critics answer that his definition of success is too narrow.",
      "A 2019 review by the US government's audit office found that American agencies do not generally measure whether their sanctions reach their broad goals. It also found that sanctions tend to have more effect when an international organisation backs them, and when the target already depends on the country imposing them.",
      "Sanctions can have other purposes too, such as showing disapproval or making a policy more costly. Judge them against their stated aim.",
    ],
    tryIt: { label: "Filter the latest events to Sanctions & pressure", section: "globe", panel: "latest" },
    sources: [
      { label: "US Government Accountability Office, 2019", url: "https://www.gao.gov/products/gao-20-145" },
      { label: "National Academies: the sanctions debate", url: "https://www.nationalacademies.org/read/9897/chapter/5" },
    ],
  },
  {
    id: "energy-chokepoints",
    level: "intermediate",
    title: "Energy and chokepoints",
    body: [
      "A chokepoint is a narrow passage that a lot of trade must use. The Strait of Hormuz, the Strait of Malacca, the Suez Canal and the Bab el-Mandeb are the ones you will read about most.",
      "Hormuz is the best example. From 2022 to mid 2023 it carried more than a quarter of all oil traded by sea. In 2024 about a fifth of the world's trade in liquefied natural gas passed through it too, mostly from Qatar.",
      "When a passage is threatened, three things matter. Is there another route? Ships can sail around Africa instead of using Suez, which takes longer and costs more. How long can buyers live on stored supplies? And who is hurt most, the buyer or the seller?",
      "A threat alone can raise prices, because insurers and traders react before anything is blocked. A full closure is much harder, and often hurts the country that attempts it.",
    ],
    tryIt: { label: "See the straits and the conflict news near them", section: "world", worldView: "straits" },
    sources: [CHOKEPOINTS],
  },
  {
    id: "country-risk",
    level: "intermediate",
    title: "Country risk",
    body: [
      "Banks, insurers and companies pay for country risk ratings before they invest. The question is practical: could politics here damage our plans?",
      "One long-running guide, the International Country Risk Guide, uses 22 variables in three groups. Political risk counts for half of the total. Financial and economic risk count for a quarter each. Its scale can confuse you: a high score means low risk.",
      "The useful idea is the separation. A country can have a calm government and a debt problem, or a healthy economy and a disputed election. Those are different risks and they call for different answers.",
      "Three habits help. Compare a country with its own past before comparing it with others. Ask who the risk falls on, because a danger to an investor is not the same as a danger to people who live there. And look for what could change quickly, such as an election, a succession or a price shock.",
    ],
    tryIt: { label: "Compare stability and displacement in two countries", section: "world", worldView: "compare" },
    sources: [
      { label: "ICRG methodology (PDF)", url: "https://gsg.uottawa.ca/data/icrg/icrgmethodology2019.pdf" },
    ],
  },
  {
    id: "critical-minerals",
    level: "intermediate",
    title: "Minerals everyone needs",
    body: [
      "Phones, electric cars, wind turbines and missiles all need small amounts of unusual minerals. What makes a mineral critical is not that it is rare, but that it is hard to replace and comes from few places.",
      "The US Geological Survey gives clear examples for 2024. China mined about 270,000 of the world's 390,000 tonnes of rare earths, roughly 69%. The Democratic Republic of the Congo mined about 76% of the world's cobalt, and China refined more cobalt than anyone else.",
      "Mining is only the first step. The ore must be refined, and refining is often even more concentrated. A country can have the mine and still depend on another for the finished metal. When you read about a new mine, ask where the ore goes next.",
      "Buyers respond by storing reserves, recycling, finding other suppliers or designing the mineral out. All of these take years, so a sudden export limit can hurt long before it stops working.",
    ],
    tryIt: { label: "See who lives off natural resources", section: "world", worldView: "rankings", metric: "rents" },
    sources: [
      { label: "US Geological Survey: rare earths, 2025 (PDF)", url: "https://pubs.usgs.gov/periodicals/mcs2025/mcs2025-rare-earths.pdf" },
      { label: "US Geological Survey: cobalt, 2025 (PDF)", url: "https://pubs.usgs.gov/periodicals/mcs2025/mcs2025-cobalt.pdf" },
    ],
  },
  {
    id: "technology-power",
    level: "intermediate",
    title: "Technology as power",
    body: [
      "Technology changes what a country can do with the same land, people and money. Railways, nuclear weapons and satellites each changed who could threaten or help whom.",
      "Advanced computer chips are the clearest case today. No country makes them alone: design, machines, materials and factories sit in different places. One step has a single supplier. The Dutch company ASML says the extreme ultraviolet machines that print the most advanced chips are unique to it.",
      "A narrow step like that is a chokepoint, as a strait is for ships. On 7 October 2022 the United States limited exports to China of advanced chips and of tools to make them, so that they would not serve China's military.",
      "Such limits have two effects. They slow the target now, and they give it a strong reason to build its own. To judge one, ask how long the target needs to catch up, and whether every supplier joins in.",
    ],
    tryIt: { label: "Compare how much countries spend on research", section: "world", worldView: "rankings", metric: "research" },
    sources: [
      { label: "US Commerce Department: chip export controls, October 2022", url: "https://www.bis.gov/press-release/commerce-implements-new-export-controls-advanced-computing-semiconductor-manufacturing-items-peoples" },
      { label: "ASML: extreme ultraviolet machines", url: "https://www.asml.com/en/products/euv-lithography-systems" },
    ],
  },
  {
    id: "competing-hypotheses",
    level: "advanced",
    title: "Testing rival explanations",
    body: [
      "People tend to pick the first explanation that fits, then collect evidence for it. Analysis of Competing Hypotheses, or ACH, tries to stop that.",
      "List every reasonable explanation, including ones you dislike. List your evidence. Then ask of each item, for each explanation: if this explanation were true, would I expect to see this? Look for evidence that contradicts an explanation. The one that survives best is the one with the least against it, not the one with the most for it.",
      "Evidence that fits every explanation tells you nothing, however dramatic it is. The valuable items are those that fit some and not others.",
      "Does it work? The evidence is mixed. In a 2019 experiment with 50 intelligence analysts, those trained in ACH did not follow all its steps. The results on bias were mixed, and the method may have made judgements less consistent. Use it to slow down and to show your reasoning to others. Do not treat the result as proof.",
    ],
    tryIt: { label: "Start an analysis with rival explanations", section: "notebook", notebookView: "analyses" },
    sources: [PRIMER, { label: "Experiment with 50 analysts, 2019", url: "https://strathprints.strath.ac.uk/69049/" }],
  },
  {
    id: "indicators",
    level: "advanced",
    title: "Indicators and warning",
    body: [
      "Warning is not prediction. It means deciding in advance what you would expect to see if something were beginning, and then watching for it.",
      "Imagine you worry that a border dispute could turn violent. Write a list now, while you are calm: reserves called up, diplomats sent home, field hospitals moved, airspace closed. Each item should be something you could really observe, and something that would be rare in normal times.",
      "The list protects you in two ways. It is harder to explain away a sign that you wrote down yourself last month. And it stops you from treating every loud headline as an alarm.",
      "You also need to know what is normal. Ten conflict reports a day may be ordinary for one country and extraordinary for another. The signpost called Bad news is unusual does this: it measures each country against its own recent past. It still only measures news. A quiet build-up that nobody reports will not show.",
    ],
    tryIt: { label: "Open a country and set a signpost", section: "globe", panel: "countries" },
    sources: [PRIMER],
  },
  {
    id: "probability-words",
    level: "advanced",
    title: "Words for how likely",
    body: [
      "Unlikely means 5 percent to one person and 40 percent to another. When the stakes are high, that gap is dangerous.",
      "US intelligence agencies use a fixed scale, set in a directive called ICD 203. Almost no chance is 1 to 5 percent. Very unlikely is 5 to 20. Unlikely is 20 to 45. Roughly even chance is 45 to 55. Likely is 55 to 80. Very likely is 80 to 95. Almost certainly is 95 to 99.",
      "Notice that nothing is 0 or 100. The scale leaves room for being wrong.",
      "Words alone are not enough, even with a standard. In an experiment, readers' understanding matched the scale only 32 percent of the time when they saw just the words. With the numbers printed beside the words, it rose to 66 percent. So always write both: likely, about 70 percent.",
      "Keep one more thing apart. How likely something is and how sure you are of your sources are different questions. Say both.",
    ],
    tryIt: { label: "Give a forecast a number and see its word", section: "notebook", notebookView: "forecasts" },
    sources: [
      { label: "Study of how readers understand ICD 203", url: "https://pmc.ncbi.nlm.nih.gov/articles/PMC6469752/" },
    ],
  },
  {
    id: "forecasting",
    level: "advanced",
    title: "Forecasting and keeping score",
    body: [
      "Most predictions in the news can never be proved wrong, because they have no date and no number. A real forecast has both: there is a 30 percent chance that these talks end in a signed agreement by 30 June.",
      "The Brier score measures how good such forecasts are. Take the chance you gave, compare it with what happened, counted as 1 or 0, and square the difference. If you said 80 percent and it happened, you score 0.04. If it did not, you score 0.64. Zero is perfect. Always saying 50 percent gives you 0.25, so aim lower than that.",
      "From 2011 to 2015 the Good Judgment Project won a large US forecasting contest. Its accurate forecasters updated often as facts changed, worked in teams, and began with the outside view: how often do things like this usually happen? One hour of training helped, and the effect lasted at least a year.",
      "One forecast proves nothing about you. Judge yourself over many.",
    ],
    tryIt: { label: "Write your first forecast", section: "notebook", notebookView: "forecasts" },
    sources: [GOOD_JUDGMENT, { label: "How the Brier score works (Wikipedia)", url: "https://en.wikipedia.org/wiki/Brier_score" }],
  },
  {
    id: "weaponized-interdependence",
    level: "advanced",
    title: "When networks become weapons",
    body: [
      "Trade was often expected to make conflict less likely, because everyone would lose from it. In 2019 Henry Farrell and Abraham Newman described the other side of that idea.",
      "Global networks for money, data and parts are not flat. They run through a few hubs. A state with legal power over a hub can use it in two ways. It can watch what passes through, which the authors call the panopticon effect. Or it can cut an opponent off, which they call the chokepoint effect.",
      "The payment messaging service SWIFT shows both. After 2001 the United States used its data to trace money going to terrorist groups. In 2012 American and European pressure led it to disconnect Iranian banks.",
      "The question to ask is therefore not only how much two countries trade. Ask who controls the hub, and what the other side could use instead. Using the weapon has a cost too, since it gives others a reason to build their own routes.",
    ],
    tryIt: { label: "Look for sanctions and pressure in the latest events", section: "globe", panel: "latest" },
    sources: [
      {
        label: "Farrell and Newman: summary (Stanford)",
        url: "https://cyberlaw.stanford.edu/publications/weaponized-interdependence-how-global-economic-networks-shape-state-coercion/",
      },
      { label: "Lawfare on the same research", url: "https://www.lawfaremedia.org/article/new-network-literature" },
    ],
  },
  {
    id: "critical-geopolitics",
    level: "advanced",
    title: "Who is telling the story",
    body: [
      "Phrases such as the free world, a buffer state or our backyard do not just describe places. They tell you how to feel about them, and what would be reasonable to do there.",
      "Critical geopolitics studies this. It argues that leaders and experts construct ideas about places, that these ideas support certain policies, and that they shape how ordinary people see the world. It looks at speeches and strategy papers, and also at films, maps and news.",
      "Try it on any article. Whose view is missing? Which country is an actor, and which is only a place where things happen? Would the same act be described differently if a friendly state had done it?",
      "Turn the question on this app too. Its data comes from news that software could read, so well-covered places seem to matter more. Its history maps draw firm borders where there were often none. Knowing the frame does not make every version equally true. Evidence still decides between them.",
    ],
    tryIt: { label: "Look at a history map and ask what its borders hide", section: "history" },
    sources: [{ label: "Critical geopolitics (Wikipedia)", url: "https://en.wikipedia.org/wiki/Critical_geopolitics" }],
  },
];
