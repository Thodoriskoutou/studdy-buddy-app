import Svg, { Path } from 'react-native-svg';

/** Stroke icons (24 × 24) used across the designs. */
const paths = {
  back: 'M15 6l-6 6 6 6',
  forward: 'M5 12h14M13 6l6 6-6 6',
  /** "You learn": arrow down, amber. */
  learn: 'M12 5v14M5 12l7 7 7-7',
  /** "You teach": arrow up, moss green. */
  teach: 'M12 19V5M5 12l7-7 7 7',
  swap: 'M7 4 3 8l4 4M3 8h14M17 20l4-4-4-4M21 16H7',
  close: 'M6 6l12 12M18 6 6 18',
  plus: 'M12 5v14M5 12h14',
  check: 'M5 12.5l4.5 4.5L19 7.5',
  search: 'M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14zM20 20l-3.5-3.5',
  pin: 'M12 21s-7-6-7-11a7 7 0 0 1 14 0c0 5-7 11-7 11zM12 12a2 2 0 1 0 0-4 2 2 0 0 0 0 4z',
  shield: 'M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6zM8.5 12l2.5 2.5 4.5-5',
  info: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 11v5M12 8h.01',
  alert: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 7v6M12 16.5h.01',
  camera: 'M4 8h3l2-3h6l2 3h3v11H4zM12 17a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7z',
  lock: 'M6 11h12v10H6zM8.5 11V8a3.5 3.5 0 0 1 7 0v3',
  more: 'M5 12h.01M12 12h.01M19 12h.01',
  calendar: 'M3.5 5h17v15h-17zM3.5 10h17M8 3v4M16 3v4',
  clock: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 7v5l3 2',
  send: 'M12 19V5M5 12l7-7 7 7',
  filters: 'M4 7h10M18 7h2M4 17h4M12 17h8M16 5v4M10 15v4',
  flag: 'M5 21V4M5 4h11l-2 4 2 4H5',
  block: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM5.6 5.6l12.8 12.8',
  edit: 'M4 20h4L19 9l-4-4L4 16zM13.5 6.5l4 4',
  refresh: 'M20 11a8 8 0 1 0-2.3 5.7M20 4v7h-7',
  // Tab bar
  discover: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM15.5 8.5l-2 5-5 2 2-5z',
  requests: 'M3 13l3-8h12l3 8v6H3zM3 13h5l1 3h6l1-3h5',
  chats: 'M20 12a8 8 0 0 1-11.6 7.1L4 20l1-4.2A8 8 0 1 1 20 12z',
  profile: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 20c1.5-3.5 4.5-5 8-5s6.5 1.5 8 5',
  // School types
  university: 'M2 9l10-5 10 5-10 5zM6 11v5c3 2 9 2 12 0v-5',
  college: 'M4 21V8l8-5 8 5v13M9 21v-6h6v6M3 21h18',
  vocational: 'M3 8h18v12H3zM8 8V5h8v3M3 13h18',
  online: 'M4 5h16v11H4zM9 20h6M12 16v4',
  bootcamp: 'M12 3l9 5-9 5-9-5zM3 13l9 5 9-5',
  other: 'M5 12h.01M12 12h.01M19 12h.01',
} as const;

export type IconName = keyof typeof paths;

type Props = {
  name: IconName;
  size?: number;
  color: string;
  strokeWidth?: number;
  /** Give a label only when the icon is the only content of a control. */
  accessibilityLabel?: string;
};

export function Icon({ name, size = 20, color, strokeWidth = 2.4, accessibilityLabel }: Props) {
  return (
    <Svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke={color}
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      accessible={!!accessibilityLabel}
      accessibilityLabel={accessibilityLabel}
      importantForAccessibility={accessibilityLabel ? 'yes' : 'no-hide-descendants'}>
      <Path d={paths[name]} />
    </Svg>
  );
}
