/** One stroke, one weight, drawn for this app. Always decorative: the control carries the name. */
const Icon = ({ d }: { d: string }) => (
  <svg className="icon" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d={d} />
  </svg>
);

export const CloseIcon = () => <Icon d="M5 5 15 15M15 5 5 15" />;
export const RefreshIcon = () => <Icon d="M16.5 10A6.5 6.5 0 1 1 14.4 5.2L16.5 7.2M16.5 3V7.2H12.3" />;
export const ChevronIcon = () => <Icon d="M5 7.5 10 12.5 15 7.5" />;
export const SearchIcon = () => <Icon d="M9 3.5A5.5 5.5 0 1 1 9 14.5 5.5 5.5 0 0 1 9 3.5M13 13 17 17" />;
export const ListIcon = () => <Icon d="M7.5 5H17M7.5 10H17M7.5 15H17M3 5H3.01M3 10H3.01M3 15H3.01" />;
export const ClockIcon = () => <Icon d="M10 2.75A7.25 7.25 0 1 1 10 17.25 7.25 7.25 0 0 1 10 2.75M10 6V10L12.75 11.75" />;
export const MapIcon = () => <Icon d="M2.75 5 7.5 3 12.5 5 17.25 3V15L12.5 17 7.5 15 2.75 17ZM7.5 3V15M12.5 5V17" />;
export const PlusIcon = () => <Icon d="M10 4V16M4 10H16" />;
export const MinusIcon = () => <Icon d="M4 10H16" />;
export const BackIcon = () => <Icon d="M12.5 5 7.5 10 12.5 15" />;
export const NextIcon = () => <Icon d="M7.5 5 12.5 10 7.5 15" />;
export const PlayIcon = () => <Icon d="M6.5 4V16L16 10Z" />;
export const PauseIcon = () => <Icon d="M7 4.5V15.5M13 4.5V15.5" />;
export const GlobeIcon = () => <Icon d="M10 2.75A7.25 7.25 0 1 1 10 17.25 7.25 7.25 0 0 1 10 2.75M2.75 10H17.25M10 2.75C12.5 5 13 7.5 13 10 13 12.5 12.5 15 10 17.25 7.5 15 7 12.5 7 10 7 7.5 7.5 5 10 2.75" />;
export const FlagIcon = () => <Icon d="M5 17.5V3M5 3.5H15L12.5 7 15 10.5H5" />;
export const NewsIcon = () => <Icon d="M3.5 4H13.5V16H5A1.5 1.5 0 0 1 3.5 14.5ZM13.5 8H16.5V14.5A1.5 1.5 0 0 1 13.5 14.5M6 7H11M6 10H11M6 13H9" />;
export const PairIcon = () => <Icon d="M3 7H16M13 4 16 7 13 10M17 13H4M7 10 4 13 7 16" />;
export const ScalesIcon = () => <Icon d="M10 3V17M6.5 17H13.5M4 5.5H16M4 5.5 1.75 11H6.25ZM16 5.5 13.75 11H18.25Z" />;
export const ColumnsIcon = () => <Icon d="M2.5 7.5 10 3 17.5 7.5ZM5 7.5V14M10 7.5V14M15 7.5V14M2.5 16.75H17.5M3.75 14H16.25" />;
export const CoinIcon = () => <Icon d="M10 2.75A7.25 7.25 0 1 1 10 17.25 7.25 7.25 0 0 1 10 2.75M12.25 7.5C12.25 6.5 11.25 6 10 6S7.75 6.6 7.75 7.9 8.9 9.6 10 9.9 12.25 10.7 12.25 12.1 11.25 14 10 14 7.75 13.5 7.75 12.5M10 4.75V6M10 14V15.25" />;
export const ShieldIcon = () => <Icon d="M10 2.75 16 5V9.5C16 13.25 13.5 16 10 17.25 6.5 16 4 13.25 4 9.5V5Z" />;
export const GemIcon = () => <Icon d="M6 3.5H14L17.5 8 10 17 2.5 8ZM2.5 8H17.5M7.25 8 10 17 12.75 8 10 3.5Z" />;
export const BoltIcon = () => <Icon d="M6 6H14V14H6ZM8 3.25V6M12 3.25V6M8 14V16.75M12 14V16.75M3.25 8H6M3.25 12H6M14 8H16.75M14 12H16.75" />;
export const HourglassIcon = () => <Icon d="M5 3H15M5 17H15M6 3C6 7 9 8.5 9 10S6 13 6 17M14 3C14 7 11 8.5 11 10S14 13 14 17" />;
export const RankIcon = () => <Icon d="M4 17V11H8V17M8 17V4H12V17M12 17V8H16V17M2.5 17H17.5" />;
export const QuestionIcon = () => <Icon d="M10 2.75A7.25 7.25 0 1 1 10 17.25 7.25 7.25 0 0 1 10 2.75M7.75 8A2.25 2.25 0 1 1 10.75 10.1C10.2 10.35 10 10.75 10 11.25M10 13.75H10.01" />;
export const SmileIcon = () => <Icon d="M10 2.75A7.25 7.25 0 1 1 10 17.25 7.25 7.25 0 0 1 10 2.75M7.5 8H7.51M12.5 8H12.51M6.75 11.5C7.5 13 8.7 13.75 10 13.75S12.5 13 13.25 11.5" />;
export const FrownIcon = () => <Icon d="M10 2.75A7.25 7.25 0 1 1 10 17.25 7.25 7.25 0 0 1 10 2.75M7.5 8H7.51M12.5 8H12.51M6.75 13.75C7.5 12.25 8.7 11.5 10 11.5S12.5 12.25 13.25 13.75" />;
export const CrownIcon = () => <Icon d="M3 6.5 6.5 10 10 4 13.5 10 17 6.5 15.5 15H4.5ZM4.5 17.25H15.5" />;
export const PersonIcon = () => <Icon d="M10 3A3.25 3.25 0 1 1 10 9.5 3.25 3.25 0 0 1 10 3M3.75 17.25C3.75 13.75 6.5 12 10 12S16.25 13.75 16.25 17.25" />;
export const PeopleIcon = () => <Icon d="M7.5 4A2.75 2.75 0 1 1 7.5 9.5 2.75 2.75 0 0 1 7.5 4M2.5 16.5C2.5 13.5 4.75 12 7.5 12S12.5 13.5 12.5 16.5M12.75 4.25A2.75 2.75 0 0 1 12.75 9.25M14.5 12.25C16.5 12.75 17.5 14.25 17.5 16.5" />;
export const BallotIcon = () => <Icon d="M3 11H17V17H3ZM6 11V3H14V11M8.25 6.75 9.5 8 12 5.25M7.5 13.75H12.5" />;
export const StarIcon = () => <Icon d="M10 2.75 12.25 7.5 17.5 8.15 13.6 11.7 14.65 16.85 10 14.3 5.35 16.85 6.4 11.7 2.5 8.15 7.75 7.5Z" />;
export const MenuIcon = () => <Icon d="M3 5.5H17M3 10H17M3 14.5H17" />;
export const FilterIcon = () => <Icon d="M3 5.5H17M5.5 10H14.5M8 14.5H12" />;
