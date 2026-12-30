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
