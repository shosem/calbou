import { useEffect, useState } from 'react';
import type { AppSettings } from './types';
import { suggestActivityFactor } from './lib/calc';
import { addDays, toLocalDate } from './lib/dates';
import { useAppData } from './components/useAppData';
import { ProfileGoalForm } from './components/ProfileGoalForm';
import { saveSettings, SettingsScreen } from './components/SettingsScreen';
import { HomeScreen } from './components/HomeScreen';
import { MealsScreen } from './components/MealsScreen';
import { BodyScreen } from './components/BodyScreen';
import { GraphScreen } from './components/GraphScreen';
import { AiBanner } from './components/AiBanner';
import { setActiveTab } from './lib/aiTask';
import { InstallScreen, KeyStep, TermsScreen } from './components/Guide';
import { TabIcon } from './components/icons';
import { installGate } from './lib/platform';
import { termsStore } from './lib/legalText';

type Tab = 'home' | 'meals' | 'body' | 'graph' | 'settings';
const TABS: [Tab, string][] = [['home', 'ホーム'], ['meals', '食事'], ['body', '体組成'], ['graph', 'グラフ'], ['settings', '設定']];

const defaultSettings = (): AppSettings => {
  const today = toLocalDate();
  return {
    id: 'main',
    profile: { sex: 'male', age: 30, heightCm: 170, activityFactor: suggestActivityFactor('desk', 3) },
    goal: { targetWeightKg: 70, targetBodyFatPercent: 15, startDate: today, targetDate: addDays(today, 180), mode: 'recomp', calorieAdjustmentKcal: 0 },
    jobActivity: 'desk', trainingPerWeek: 3, proteinCoef: 2.2, onboarded: false, lastBackupAt: null,
  };
};

const isStandalone = () =>
  window.matchMedia('(display-mode: standalone)').matches || (navigator as unknown as { standalone?: boolean }).standalone === true;

export default function App() {
  const data = useAppData();
  const [tab, setTab] = useState<Tab>('home');
  const [persisted, setPersisted] = useState<boolean | null>(null);
  const [termsOk, setTermsOk] = useState(termsStore.accepted());
  const [keyStepDone, setKeyStepDone] = useState(false);

  useEffect(() => {
    (async () => {
      try {
        setPersisted((await navigator.storage?.persisted?.()) || (await navigator.storage?.persist?.()) || false);
      } catch { setPersisted(false); }
    })();
  }, []);

  useEffect(() => { setActiveTab(tab); }, [tab]);

  // iPhone/iPad のSafariタブ・アプリ内ブラウザでは使わせない(保存領域が別になるため)。既存ユーザーにも適用
  const gate = installGate(navigator.userAgent, navigator.maxTouchPoints, isStandalone());
  if (gate !== 'ok') return <InstallScreen kind={gate} />;

  if (!data.ready) return <div className="app muted">読み込み中…</div>;

  if (!data.settings?.onboarded || !data.latest) {
    // 新規: (ホーム画面から起動 →) 規約への同意 → APIキー(任意) → プロフィール
    if (!termsOk) return <TermsScreen onAccept={() => setTermsOk(true)} />;
    if (!keyStepDone) return <div className="app"><KeyStep onDone={() => setKeyStepDone(true)} /></div>;
    return (
      <div className="app">
        <h1>初期設定</h1>
        <ProfileGoalForm initial={data.settings ?? defaultSettings()} currentWeight={data.latest?.weightKg ?? null} submitLabel="はじめる"
          onSubmit={async ({ settings, weightKg }) => { await saveSettings(settings, weightKg, data.latest?.weightKg ?? null); }} />
      </div>
    );
  }

  // 既存ユーザーも、規約に未同意なら一度だけ同意画面を表示する
  if (!termsOk) return <TermsScreen onAccept={() => setTermsOk(true)} />;

  return (
    <div className="app">
      {/* 全画面を常に配置し、非表示にするだけにする。画面を切り替えても入力中の内容やAI処理の状態が失われない */}
      <div hidden={tab !== 'home'}><HomeScreen data={data} go={setTab} /></div>
      <div hidden={tab !== 'meals'}><MealsScreen data={data} /></div>
      <div hidden={tab !== 'body'}><BodyScreen data={data} /></div>
      <div hidden={tab !== 'graph'}><GraphScreen data={data} /></div>
      <div hidden={tab !== 'settings'}><SettingsScreen active={tab === 'settings'} data={data} persisted={persisted} /></div>
      <AiBanner go={setTab} />
      <nav>{TABS.map(([k, l]) => (
        <button key={k} className={tab === k ? 'on' : ''} aria-current={tab === k ? 'page' : undefined} onClick={() => setTab(k)}>
          <TabIcon name={k} />{l}
        </button>
      ))}</nav>
    </div>
  );
}
