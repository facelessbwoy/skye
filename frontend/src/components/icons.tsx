// Material Icons (Apache-2.0) — inline SVGs so the UI uses real Material
// glyphs instead of emoji/ASCII stand-ins. Sized in `em` to inherit the
// surrounding text metrics.

type IconProps = { className?: string };

function svg(path: d, props: IconProps = {}) {
  return (
    <svg
      className={props.className}
      viewBox="0 0 24 24"
      width="1em"
      height="1em"
      fill="currentColor"
      aria-hidden="true"
      focusable="false"
    >
      <path d={path} />
    </svg>
  );
}

type d = string;

export function MenuIcon(props: IconProps) {
  return svg("M3 18h18v-2H3v2zm0-5h18v-2H3v2zm0-7v2h18V6H3z", props);
}

export function LogoIcon(props: IconProps) {
  return svg(
    "M19 9l1.25-2.75L23 5l-2.75-1.25L19 1l-1.25 2.75L15 5l2.75 1.25L19 9zm-7.5.5L9 4 6.5 9.5 1 12l5.5 2.5L9 20l2.5-5.5L17 12l-5.5-2.5zM19 15l-1.25 2.75L15 19l2.75 1.25L19 23l1.25-2.75L23 19l-2.75-1.25L19 15z",
    props,
  );
}

export function ArrowUpwardIcon(props: IconProps) {
  return svg("M4 12l1.41 1.41L11 7.83V20h2V7.83l5.58 5.59L20 12l-8-8-8 8z", props);
}

export function ArrowDropDownIcon(props: IconProps) {
  return svg("M7 10l5 5 5-5z", props);
}

export function CloseIcon(props: IconProps) {
  return svg(
    "M19 6.41 17.59 5 12 10.59 6.41 5 5 6.41 10.59 12 5 17.59 6.41 19 12 13.41 17.59 19 19 17.59 13.41 12z",
    props,
  );
}

export function CheckIcon(props: IconProps) {
  return svg("M9 16.17 4.83 12l-1.42 1.41L9 19 21 7l-1.41-1.41z", props);
}

export function RefreshIcon(props: IconProps) {
  return svg(
    "M17.65 6.35A7.958 7.958 0 0 0 12 4c-4.42 0-7.99 3.58-7.99 8s3.57 8 7.99 8c3.73 0 6.84-2.55 7.73-6h-2.08A5.99 5.99 0 0 1 12 18c-3.31 0-6-2.69-6-6s2.69-6 6-6c1.66 0 3.14.69 4.22 1.78L13 11h7V4l-2.35 2.35z",
    props,
  );
}

export function ExpandMoreIcon(props: IconProps) {
  return svg("M16.59 8.59 12 13.17 7.41 8.59 6 10l6 6 6-6z", props);
}

export function ChevronRightIcon(props: IconProps) {
  return svg("M10 6 8.59 7.41 13.17 12l-4.58 4.59L10 18l6-6z", props);
}
