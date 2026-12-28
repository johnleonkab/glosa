import type { SVGProps } from 'react';

/*
 * Glosa's own small icon set (no icon library): 16px grid, 1.5px stroke, round joins,
 * drawn in the current text color. Decorative by default; the control carries the label.
 */

type IconProps = SVGProps<SVGSVGElement>;

function Icon({ children, ...props }: IconProps) {
  return (
    <svg
      width="16"
      height="16"
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
      {...props}
    >
      {children}
    </svg>
  );
}

/** A page with a folded corner and two lines of text. */
export function DocumentIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M4 1.75h5.25L12.5 5v8.25a1 1 0 0 1-1 1h-7.5a1 1 0 0 1-1-1V2.75a1 1 0 0 1 1-1Z" />
      <path d="M9 1.75V5.25h3.5" />
      <path d="M5.5 8.5h5M5.5 11h3.5" />
    </Icon>
  );
}

/** A folder with a tab. */
export function FolderIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M1.75 4.25a1 1 0 0 1 1-1h3.1l1.5 1.75h5.9a1 1 0 0 1 1 1v6.75a1 1 0 0 1-1 1H2.75a1 1 0 0 1-1-1V4.25Z" />
    </Icon>
  );
}

export function PlusIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M8 3v10M3 8h10" />
    </Icon>
  );
}

/** An open folder: the front flap tilts down. */
export function FolderOpenIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M1.75 12.25V4.25a1 1 0 0 1 1-1h3.1l1.5 1.75h4.4a1 1 0 0 1 1 1v1.25" />
      <path d="M1.75 12.25 3.6 7.9a1 1 0 0 1 .92-.65h9.2a.75.75 0 0 1 .69 1.04l-1.7 4.06a1.5 1.5 0 0 1-1.38.9H1.75Z" />
    </Icon>
  );
}

/** Disclosure arrow pointing right; rotate 90° when expanded. */
export function ChevronIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M6 3.5 10.5 8 6 12.5" />
    </Icon>
  );
}

/** A clock face with a counter-clockwise arrow: going back in time. */
export function HistoryIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M2.4 6.2A5.75 5.75 0 1 1 2.25 8" />
      <path d="M2.25 3v3.25H5.5" />
      <path d="M8 5v3.25l2.25 1.5" />
    </Icon>
  );
}

export function CloseIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M4 4l8 8M12 4l-8 8" />
    </Icon>
  );
}

/** An arrow leaving a box: opens somewhere else (github.com). */
export function ExternalIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M9.5 2.5h4v4M13.5 2.5 7.5 8.5" />
      <path d="M12 9.5v3a1 1 0 0 1-1 1H3.5a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1h3" />
    </Icon>
  );
}

/** A speech bubble: comments. */
export function CommentIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M2.75 3.25a1 1 0 0 1 1-1h8.5a1 1 0 0 1 1 1v6.5a1 1 0 0 1-1 1H7l-3 2.75v-2.75h-.25a1 1 0 0 1-1-1v-6.5Z" />
    </Icon>
  );
}

/** A bell: news about the space. */
export function BellIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M4 11.25V7a4 4 0 0 1 8 0v4.25l1.25 1.25H2.75L4 11.25Z" />
      <path d="M6.5 14.25a1.6 1.6 0 0 0 3 0" />
    </Icon>
  );
}

/** An arrow into a tray: keep this version. */
export function SaveIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M8 2.5v7" />
      <path d="M5 6.75 8 9.75l3-3" />
      <path d="M2.75 10.25v2a1 1 0 0 0 1 1h8.5a1 1 0 0 0 1-1v-2" />
    </Icon>
  );
}

/** Two sheets, one over the other: drafts of the same space. */
export function DraftsIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <rect x="2.75" y="4.75" width="8" height="8.5" rx="1" />
      <path d="M5.25 2.75h6.5a1 1 0 0 1 1 1v7" />
    </Icon>
  );
}

/** A pencil: rename. */
export function PencilIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M10.5 2.75 13.25 5.5l-7.5 7.5-3.25.5.5-3.25 7.5-7.5Z" />
      <path d="M9 4.25 11.75 7" />
    </Icon>
  );
}

/** A bin: delete. */
export function TrashIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M2.75 4.25h10.5" />
      <path d="M6.25 4.25v-1.5h3.5v1.5" />
      <path d="m4 4.25.6 8.6a1 1 0 0 0 1 .9h4.8a1 1 0 0 0 1-.9l.6-8.6" />
      <path d="M6.75 7v4M9.25 7v4" />
    </Icon>
  );
}

/** Two sliders: settings. */
export function SettingsIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M2.5 4.75h6M11.5 4.75h2M2.5 11.25h2M7.5 11.25h6" />
      <circle cx="10" cy="4.75" r="1.5" />
      <circle cx="6" cy="11.25" r="1.5" />
    </Icon>
  );
}

/** Leaving through a door: sign out. */
export function SignOutIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M6.5 2.75H3.75a1 1 0 0 0-1 1v8.5a1 1 0 0 0 1 1H6.5" />
      <path d="M10.25 5.25 13 8l-2.75 2.75" />
      <path d="M13 8H6.25" />
    </Icon>
  );
}

/** An arrow up to a line: publish. */
export function PublishIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M8 13V5.25" />
      <path d="M5 8.25 8 5.25l3 3" />
      <path d="M3 2.75h10" />
    </Icon>
  );
}

/** One path joining another: bring changes. */
export function BringIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M4.5 2.5v11" />
      <path d="M11.5 2.5v2.75a3.5 3.5 0 0 1-3.5 3.5H4.5" />
    </Icon>
  );
}

/** Two columns with marks: compare changes. */
export function ReviewIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <rect x="2.25" y="2.75" width="11.5" height="10.5" rx="1" />
      <path d="M8 2.75v10.5M4.25 6h2M4.25 8.5h2M9.75 6h2M9.75 8.5h1" />
    </Icon>
  );
}

/** A key cap: keyboard shortcuts. */
export function KeyboardIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <rect x="1.75" y="4" width="12.5" height="8" rx="1" />
      <path d="M4.5 6.5h.01M7 6.5h.01M9.5 6.5h.01M12 6.5h.01M5.5 9.5h5" />
    </Icon>
  );
}

/** Name: value lines: properties. */
export function PropertiesIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M2.75 4.5h2.5M7.25 4.5h6M2.75 8h2.5M7.25 8h6M2.75 11.5h2.5M7.25 11.5h4" />
    </Icon>
  );
}

/** Lines of text with a rule in the margin: the gist of what changed. */
export function RecapIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M2.75 2.75v10.5" />
      <path d="M6 4h7.25M6 8h7.25M6 12h4" />
    </Icon>
  );
}

/** A curved arrow back: discard unsaved changes. */
export function UndoIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M5.5 3.75 2.75 6.5 5.5 9.25" />
      <path d="M2.75 6.5h6.5a3.5 3.5 0 0 1 0 7H7" />
    </Icon>
  );
}

/** A magnifier: search and quick open. */
export function SearchIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <circle cx="7" cy="7" r="4.25" />
      <path d="m10.25 10.25 3 3" />
    </Icon>
  );
}

/** A sun and a moon halves: appearance. */
export function ThemeIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <circle cx="8" cy="8" r="5.25" />
      <path d="M8 2.75v10.5a5.25 5.25 0 0 0 0-10.5Z" fill="currentColor" stroke="none" />
    </Icon>
  );
}

/** A small house: back to the spaces list. */
export function HomeIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M2.75 7.25 8 2.75l5.25 4.5" />
      <path d="M4.25 6v6.75a.5.5 0 0 0 .5.5h6.5a.5.5 0 0 0 .5-.5V6" />
    </Icon>
  );
}

/** A window with a column on its left: the file list. */
export function SidebarIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <rect x="1.75" y="2.75" width="12.5" height="10.5" rx="1" />
      <path d="M6 2.75v10.5" />
    </Icon>
  );
}

/** A grid with a header row: a table view. */
export function TableIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <rect x="2" y="2.75" width="12" height="10.5" rx="1" />
      <path d="M2 6.25h12M6.5 6.25v7" />
    </Icon>
  );
}

/** Three columns of cards: a board view. */
export function BoardIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <rect x="2" y="2.75" width="3.25" height="10.5" rx="0.75" />
      <rect x="6.375" y="2.75" width="3.25" height="7" rx="0.75" />
      <rect x="10.75" y="2.75" width="3.25" height="8.75" rx="0.75" />
    </Icon>
  );
}

/** A funnel: filters. */
export function FilterIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M2.5 3.25h11l-4.25 5v4.5l-2.5-1.25V8.25Z" />
    </Icon>
  );
}

/** Two arrows, up and down: order. */
export function SortIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M5 12.75V3.25M2.75 5.5 5 3.25 7.25 5.5M11 3.25v9.5M8.75 10.5 11 12.75l2.25-2.25" />
    </Icon>
  );
}

/** Three dots: more actions. */
export function MoreIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M3.5 8h.01M8 8h.01M12.5 8h.01" strokeWidth="2.25" />
    </Icon>
  );
}

/** A tick: the chosen option. */
export function CheckIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M3.25 8.5 6.5 11.75l6.25-7.5" />
    </Icon>
  );
}
