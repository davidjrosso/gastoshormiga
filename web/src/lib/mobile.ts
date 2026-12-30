import type { Account, Me } from './api';

export type Preferences = { account: string; quickStart: boolean };
export function mobileKey(me: Me) {
  return 'hormiga:mobile:' + me.household.id + ':' + me.user.id;
}

export function preferences(key: string): Preferences {
  try {
    const value = JSON.parse(localStorage.getItem(key) || '{}');
    return { account: typeof value.account === 'string' ? value.account : '', quickStart: value.quickStart === true };
  } catch {
    return { account: '', quickStart: false };
  }
}

type Choice = Pick<Account, 'accountId' | 'type' | 'currency'>;
export function defaultAccount(accounts: Choice[], preferred: string, currency = '') {
  const selected = accounts.find(a => a.accountId === preferred)
    ?? accounts.find(a => a.type === 'banco' && a.currency === 'ARS')
    ?? (accounts.length === 1 ? accounts[0] : undefined);
  return selected && (!currency || selected.currency === currency) ? selected.accountId : '';
}

export function launchExpense(path: string, search: string, quickStart: boolean) {
  return path === '/' && (new URLSearchParams(search).get('accion') === 'gasto' || (!search && quickStart));
}
