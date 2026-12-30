import type {ReactNode} from 'react';

type Props = {checked: boolean; label: string; onChange: (on: boolean) => void; off?: ReactNode; on?: ReactNode};

/** Thanh trượt bật/tắt. Có thể đặt biểu tượng ở hai đầu, như mặt trời và mặt trăng. */
export const Switch = ({checked, label, onChange, off, on}: Props) => (
  <label className={`switch ${off ? 'wide' : ''}`} title={label}>
    <input type="checkbox" role="switch" aria-label={label} checked={checked} onChange={(e) => onChange(e.target.checked)} />
    {off && <span className="end">{off}</span>}
    {on && <span className="end">{on}</span>}
  </label>
);
