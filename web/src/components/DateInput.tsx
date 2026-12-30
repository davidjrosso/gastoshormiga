import type { InputHTMLAttributes } from 'react';
import { dayLabel } from '../lib/format';

// El selector del sistema recibe ISO y conserva sus límites y validación.
export default function DateInput({value, className, ...props}: InputHTMLAttributes<HTMLInputElement>) {
  return <span className={'relative block ' + className}>
    <input {...props} type="date" value={value}
      className="peer absolute inset-0 h-full w-full cursor-pointer opacity-0 focus-visible:opacity-100"
      onClick={e => {
        try { e.currentTarget.showPicker?.(); } catch { /* Selector nativo por defecto. */ }
      }}/>
    <span aria-hidden="true" className="pointer-events-none block truncate peer-focus-visible:invisible">
      {dayLabel(String(value || '')) || 'DD/MM/AA'}
    </span>
  </span>;
}
