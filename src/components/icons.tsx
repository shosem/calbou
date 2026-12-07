/** 下部タブのアイコン(単色ライン・線幅1.8)。ライブラリは使わず、インラインSVGを自作する */
export type TabKey = 'home' | 'meals' | 'body' | 'graph' | 'settings';

const PATHS: Record<TabKey, React.ReactNode> = {
  home: (<><path d="M4 11.2 12 4l8 7.2" /><path d="M6.5 9.5V20h11V9.5" /><path d="M10 20v-5.5h4V20" /></>),
  meals: (<><path d="M7 3v7" /><path d="M4.5 3v4a2.5 2.5 0 0 0 5 0V3" /><path d="M7 12.5V21" /><path d="M17.5 3c1.8 2 2.4 5.4 1.2 8.2-.4 1-1.2 1.6-1.2 2.8V21" /></>),
  body: (<><rect x="4.5" y="3" width="15" height="18" rx="2.5" /><path d="M9.5 7h5" /><path d="M8.5 15.5h.01M15.5 15.5h.01" strokeWidth="2.4" /></>),
  graph: (<><path d="M4 4v16h16" /><path d="M8.5 16v-5" /><path d="M12.5 16V8" /><path d="M16.5 16v-8.5" /></>),
  settings: (<><circle cx="12" cy="12" r="3.2" /><path d="M12 2.8v3M12 18.2v3M2.8 12h3M18.2 12h3M5.5 5.5l2.1 2.1M16.4 16.4l2.1 2.1M18.5 5.5l-2.1 2.1M7.6 16.4l-2.1 2.1" /></>),
};

export function TabIcon({ name }: { name: TabKey }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {PATHS[name]}
    </svg>
  );
}
