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
