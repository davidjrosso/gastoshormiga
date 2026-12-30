import {useState} from 'react';
import {useAuth} from '../App';
import type {Account} from '../lib/api';
import {defaultAccount, mobileKey, preferences, type Preferences} from '../lib/mobile';

export default function MobileSettings({accounts}: {accounts: Account[]}) {
  const {me} = useAuth();
  const key = mobileKey(me!);
  const [prefs, setPrefs] = useState(() => preferences(key));
  const [error, setError] = useState(false);
  function update(next: Preferences) {
    try {
      localStorage.setItem(key, JSON.stringify(next));
      setPrefs(next);
      setError(false);
    } catch { setError(true); }
  }
  const automatic = accounts.find(a => a.accountId === defaultAccount(accounts, ''));
  return <section className="card space-y-3">
    <h2 className="font-semibold">Carga rápida</h2>
    <label className="block text-sm">Cuenta para nuevos gastos
      <select className="input mt-1" disabled={!accounts.length}
        value={accounts.some(a => a.accountId === prefs.account) ? prefs.account : ''}
        onChange={e => update({...prefs, account:e.target.value})}>
        <option value="">Automática{automatic ? ' · ' + automatic.name + ' · ' + automatic.currency : ''}</option>
        {accounts.map(a => <option key={a.accountId} value={a.accountId}>{a.name} · {a.currency}</option>)}
      </select>
    </label>
    <label className="flex items-center gap-3 py-1 text-sm">
      <input type="checkbox" className="h-5 w-5 accent-ant" checked={prefs.quickStart}
        onChange={e => update({...prefs, quickStart:e.target.checked})}/>
      Abrir en Nuevo gasto
    </label>
    <p className="text-xs text-ink-mute">Solo para tu usuario en este dispositivo. Podés cambiar la cuenta en cada gasto.</p>
    {error && <p role="alert">No se pudo guardar la preferencia en este dispositivo.</p>}
  </section>;
}
