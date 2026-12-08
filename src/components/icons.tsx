/** 下部タブのアイコン(単色ライン・線幅1.8)。ライブラリは使わず、インラインSVGを自作する */
export type TabKey = 'home' | 'meals' | 'body' | 'graph' | 'settings';

const PATHS: Record<TabKey, React.ReactNode> = {
  home: (<><path d="M4 11.2 12 4l8 7.2" /><path d="M6.5 9.5V20h11V9.5" /><path d="M10 20v-5.5h4V20" /></>),
  meals: (<><path d="M7 3v7" /><path d="M4.5 3v4a2.5 2.5 0 0 0 5 0V3" /><path d="M7 12.5V21" /><path d="M17.5 3c1.8 2 2.4 5.4 1.2 8.2-.4 1-1.2 1.6-1.2 2.8V21" /></>),
  body: (<><rect x="4.5" y="3" width="15" height="18" rx="2.5" /><path d="M9.5 7h5" /><path d="M8.5 15.5h.01M15.5 15.5h.01" strokeWidth="2.4" /></>),
  graph: (<><path d="M4 4v16h16" /><path d="M8.5 16v-5" /><path d="M12.5 16V8" /><path d="M16.5 16v-8.5" /></>),
  settings: (<><path d="M10.08 4.85 L10.50 2.52 L13.50 2.52 L13.92 4.85 L15.70 5.59 L17.64 4.23 L19.77 6.36 L18.41 8.30 L19.15 10.08 L21.48 10.50 L21.48 13.50 L19.15 13.92 L18.41 15.70 L19.77 17.64 L17.64 19.77 L15.70 18.41 L13.92 19.15 L13.50 21.48 L10.50 21.48 L10.08 19.15 L8.30 18.41 L6.36 19.77 L4.23 17.64 L5.59 15.70 L4.85 13.92 L2.52 13.50 L2.52 10.50 L4.85 10.08 L5.59 8.30 L4.23 6.36 L6.36 4.23 L8.30 5.59 Z" /><circle cx="12" cy="12" r="3" /></>),
};

export function TabIcon({ name }: { name: TabKey }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {PATHS[name]}
    </svg>
  );
}

/** 日付切替などの矢印(単色ライン) */
export function ChevronIcon({ dir }: { dir: 'left' | 'right' }) {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" style={{ display: 'block', margin: '0 auto' }}>
      <path d={dir === 'left' ? 'M14.5 5.5 8 12l6.5 6.5' : 'M9.5 5.5 16 12l-6.5 6.5'} />
    </svg>
  );
}

/** 写真の読み取りボタン用のカメラ(絵文字の代わり) */
export function CameraIcon() {
  return (
    <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" style={{ display: 'inline-block', verticalAlign: '-3px', marginRight: 6 }}>
      <path d="M4 8.5A1.5 1.5 0 0 1 5.5 7H8l1.2-2h5.6L16 7h2.5A1.5 1.5 0 0 1 20 8.5v9a1.5 1.5 0 0 1-1.5 1.5h-13A1.5 1.5 0 0 1 4 17.5z" />
      <circle cx="12" cy="13" r="3.2" />
    </svg>
  );
}

/** 注意ボックス用の警告アイコン(単色ライン) */
export function AlertIcon() {
  return (
    <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" style={{ flex: 'none', marginTop: 1 }}>
      <path d="M12 3.8 21 19.5H3z" /><path d="M12 10v4.2" /><path d="M12 16.9h.01" strokeWidth="2.4" />
    </svg>
  );
}
