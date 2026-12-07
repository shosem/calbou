import { useState } from 'react';

/** 数値入力。空欄は null として扱う */
export function NumField({ label, value, onChange, step = 'any', nullable = false }: {
  label: string; value: number | null; onChange: (v: number | null) => void; step?: string; nullable?: boolean;
}) {
  const [text, setText] = useState<string | null>(null);
  return (
    <div>
      <label>{label}</label>
      <input
        type="number" inputMode="decimal" step={step}
        value={text ?? (value == null ? '' : String(value))}
        onChange={(e) => {
          setText(e.target.value);
          const n = e.target.value === '' ? null : Number(e.target.value);
          if (n == null) { if (nullable) onChange(null); else onChange(0); } else if (!Number.isNaN(n)) onChange(n);
        }}
        // タップで中身を全選択する(「1」を消さずに、そのまま「2」と打ち替えられる)。iOSでは次のtickで選択しないと外れる
        onFocus={(e) => { const el = e.currentTarget; setTimeout(() => el.select(), 0); }}
        onBlur={() => setText(null)}
      />
    </div>
  );
}

/** 進捗バー。large はメイン(カロリー)用で太い */
export function Bar({ value, max, over, large }: { value: number; max: number; over?: boolean; large?: boolean }) {
  const pct = max > 0 ? Math.min(100, (value / max) * 100) : 0;
  return <div className={`bar${large ? ' lg' : ''}${over ? ' over' : ''}`}><i style={{ width: `${pct}%` }} /></div>;
}

export const f1 = (n: number) => String(Math.round(n * 10) / 10);
export const n0 = (n: number) => Math.round(n).toLocaleString('ja-JP');
