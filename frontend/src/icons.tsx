/** One stroke, one weight, drawn for this app. Always decorative: the control carries the name. */
const Icon = ({ d }: { d: string }) => (
  <svg className="icon" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d={d} />
  </svg>
);

export const CloseIcon = () => <Icon d="M5 5 15 15M15 5 5 15" />;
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
export const BookIcon = () => <Icon d="M10 5.5C8 4 5.5 3.75 2.75 4V15.5C5.5 15.25 8 15.5 10 17 12 15.5 14.5 15.25 17.25 15.5V4C14.5 3.75 12 4 10 5.5ZM10 5.5V17" />;
export const StarIcon = () => <Icon d="M10 2.75 12.25 7.5 17.5 8.15 13.6 11.7 14.65 16.85 10 14.3 5.35 16.85 6.4 11.7 2.5 8.15 7.75 7.5Z" />;
export const NoteIcon = () => <Icon d="M11.5 4.5H4.5V16H15.5V9M8 12.5 8.4 10 15 3.4 17 5.4 10.5 12Z" />;
export const PathIcon = () => <Icon d="M5.5 16.5H12.5A3 3 0 0 0 12.5 10.5H7.5A3 3 0 0 1 7.5 4.5H14.5M3.5 14.5V18.5M16.5 2.5V6.5" />;
export const CheckIcon = () => <Icon d="M4.5 10.5 8.5 14.5 15.5 6" />;
export const FlagIcon = () => <Icon d="M5 17.5V3M5 3.5H15L12.5 7 15 10.5H5" />;
export const NewsIcon = () => <Icon d="M3.5 4H13.5V16H5A1.5 1.5 0 0 1 3.5 14.5ZM13.5 8H16.5V14.5A1.5 1.5 0 0 1 13.5 14.5M6 7H11M6 10H11M6 13H9" />;
export const PairIcon = () => <Icon d="M3 7H16M13 4 16 7 13 10M17 13H4M7 10 4 13 7 16" />;
export const ScalesIcon = () => <Icon d="M10 3V17M6.5 17H13.5M4 5.5H16M4 5.5 1.75 11H6.25ZM16 5.5 13.75 11H18.25Z" />;
export const StampIcon = () => <Icon d="M10 2.75A7.25 7.25 0 1 1 10 17.25 7.25 7.25 0 0 1 10 2.75M4.9 4.9 15.1 15.1" />;
export const ShipIcon = () => <Icon d="M3 12.5H17L15 16.5H5ZM5.5 12.5V8.5H14.5V12.5M10 8.5V4" />;
export const GaugeIcon = () => <Icon d="M3 14.5A7.25 7.25 0 1 1 17 14.5M10 12.5 13.5 7.5" />;
export const FlaskIcon = () => <Icon d="M7.5 3H12.5M8.5 3V8L4 15.5A1.25 1.25 0 0 0 5.1 17.25H14.9A1.25 1.25 0 0 0 16 15.5L11.5 8V3M6.25 12.5H13.75" />;
export const BellIcon = () => <Icon d="M10 3A4.5 4.5 0 0 1 14.5 7.5C14.5 12 16.5 13.5 16.5 13.5H3.5S5.5 12 5.5 7.5A4.5 4.5 0 0 1 10 3M8.5 16.5A1.75 1.75 0 0 0 11.5 16.5" />;
export const TargetIcon = () => <Icon d="M10 2.75A7.25 7.25 0 1 1 10 17.25 7.25 7.25 0 0 1 10 2.75M10 6.5A3.5 3.5 0 1 1 10 13.5 3.5 3.5 0 0 1 10 6.5M10 10H10.01" />;
