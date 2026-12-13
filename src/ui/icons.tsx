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
