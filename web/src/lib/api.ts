/**
 * Cliente de la API.
 *
 * `credentials: 'include'` en todas: la sesión va en una cookie httpOnly,
 * así que el token nunca queda expuesto a JavaScript. En desarrollo el proxy
 * de Vite manda /api al server en :3001; en producción es el mismo origen.
 */

/**
 * `import.meta.env.BASE_URL` lo inyecta Vite desde la opción `base`: vale '/'
 * en desarrollo y '/hormiga/' en el VPS. Así las llamadas salen a la ruta
 * correcta sin condicionales ni variables duplicadas.
 *
 * nginx recorta el prefijo antes de pasarle la request al backend, o sea que
 * el servidor sigue viendo '/api/...' y no necesita enterarse de nada.
 */
const BASE = `${import.meta.env.BASE_URL}api`.replace(/\/{2,}/g, '/');

export class ApiError extends Error {
  constructor(message: string, public status: number, public match?:{token:string;matches:string[];candidates?:{id:string;label:string;allowed:boolean}[]}) {
    super(message);
  }
}

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const res = await fetch(`${BASE}${path}`, {
    credentials: 'include',
    headers: options.body ? { 'Content-Type': 'application/json' } : undefined,
    ...options,
    cache:'no-store',
  });

  if (!res.ok) {
    const body = await res.json().catch(() => ({ error: 'Error de conexión' }));
    throw new ApiError(body.error ?? `Error ${res.status}`, res.status,body.token&&Array.isArray(body.matches)?body:undefined);
  }

  if (res.status === 204) return undefined as T;
  return res.json() as Promise<T>;
}

const get = <T>(path: string) => request<T>(path);
const post = <T>(path: string, body?: unknown) =>
  request<T>(path, { method: 'POST', body: body ? JSON.stringify(body) : undefined });
const patch = <T>(path: string, body: unknown) =>
  request<T>(path, { method: 'PATCH', body: JSON.stringify(body) });
const del = <T>(path: string) => request<T>(path, { method: 'DELETE' });

// --- Tipos -----------------------------------------------------------------

export interface Me {
  user: { id: string; email: string; displayName: string };
  household: {
    id: string;
    name: string;
    baseCurrency: string;
    fxRateType: string;
    inviteCode: string;
  };
  members: Array<{ id: string; displayName: string; email: string }>;
}

export interface Account {
  accountId: string;
  name: string;
  type: string;
  currency: string;
  openingBalanceMinor?: number;
  balanceMinor: number;
}

export type Dimension = 'category'|'subcategory'|'concept'|'merchant'|'recipient'|'payer';
export type SpendingFilter = {field:Dimension; key:string|null};
export type SpendingQuery = {
  period:string; currency:'ARS'|'USD'; basis:'booked'|'consumed';
  filters:SpendingFilter[]; pending:boolean; groupBy:Dimension; offset:number;
};
interface Amounts {count:number; totalMinor:number; positiveMinor:number; refundMinor:number}
export interface Answer extends Pick<Amounts,'count'|'totalMinor'> {
  scope:string;warning:string;query:SpendingQuery;
  groups:Array<Amounts & {key:string|null;name:string}>;
}
export type PeriodQuery={from:string;to:string;currency:'ARS'|'USD';scope:'personal'|'all'|'home'};
export type Evidence={id:string;date:string;label:string;amountMinor:number};
export interface Report {
  page:number;pages:number;
  query:PeriodQuery;total:number;count:number;activeDays:number;start:string;end:string;reason:string;
  missing:number;previous:number|null;payments:number;next:string;commitments:number;
  merchants:{name:string;total:number;count:number}[];
  categories:{name:string;total:number;delta:number|null;months:{month:string;total:number}[];current:Evidence[];previous:Evidence[]}[];
  signals:{label:string;median:number|null;items:Evidence[]}[];
}
export interface Daily {
  remindAt:string|null;notice:{day:string}|null;
  enabled:boolean;at:string;day:string;checked:boolean;
  reports:Array<{day:string;createdAt:number;facts:Array<{
    currency:'ARS'|'USD';today:Amounts;pending:Amounts;count:number;totalMinor:number;
    top:{name:string;totalMinor:number}|null;
  }>}>;
}
export interface Spending extends Amounts {
  ranking:Array<Amounts & {key:string|null;name:string}>;
  details:Array<{id:string;date:string;movementMinor:number;amountMinor:number;parts:Array<ExpenseItem & {merchantName:string|null}>}>;
  pending:Amounts; today:Amounts; excludedInstallments:number;
  sources:{manual:number;fixed:number;card:number};
}

export interface Category {
  parentId?: string|null;
  id: string;
  name: string;
  kind: 'gasto' | 'ingreso';
  isFixed: boolean;
  color: string;
  icon: string;
  archived: boolean;
}

export interface ExpenseDetails {
 concept:string;recipient:string;categoryId:string|null;quantity:number|null;unit:string;reviewed:boolean;
 parts:Array<{concept:string;recipient:string;categoryId:string|null;quantity:number|null;unit:string;amountMinor:number}>;
}
export interface ExpenseItem {
 transactionId:string;date:string;bookedDate:string;purchaseDate:string;concept:string;recipient:string;categoryId:string|null;
 categoryName:string;amountMinor:number;quantity:number|null;unit:string;reviewed:boolean;needsReview:boolean;
 statementId:string|null;originalDescription:string|null;originalCategory:string|null;installment:{n:number;of:number}|null;paidBy:string;habitual:boolean;
}
export interface ExpenseGroup {name:string;amountMinor:number;count:number}
export interface ExpenseOverview {
 period:string;currency:'ARS'|'USD';basis:'booked'|'consumed';items:ExpenseItem[];totalMinor:number;count:number;pending:number;
 categories:ExpenseGroup[];concepts:ExpenseGroup[];recipients:ExpenseGroup[];payers:ExpenseGroup[];repeated:ExpenseGroup[];
 excludedInstallments:number;coverage:Array<{period:string;manual:number;card:number}>;
 balances:Array<{currency:'ARS'|'USD';incomeMinor:number;expenseMinor:number}>;
}
export interface Transaction {
  fixedPeriod?:string|null;
  effective?:boolean;
  expense: ExpenseDetails | null;
  eventId: string | null;
  eventName: string | null;
  canApplyEventToPurchase: boolean;
  statementId?: string | null;
  id: string;
  type: 'gasto' | 'ingreso' | 'transferencia';
  date: string;
  amountMinor: number;
  currency: string;
  amountToMinor: number | null;
  currencyTo: string | null;
  note: string | null;
  categoryId: string | null;
  categoryName: string | null;
  categoryColor: string | null;
  categoryIcon: string | null;
  merchantName: string | null;
  accountName: string | null;
  paidByUserId: string | null;
}

/** Lo que la pantalla de edición puede cambiar. El tipo y la cuenta no
 *  se tocan: ver el comentario del PATCH en el server. */
export interface TransactionEdit {
  expense?: ExpenseDetails;
  conceptAllInstallments?: boolean;
  eventId?: string | null;
  eventAllInstallments?: boolean;
  amount?: string;
  date?: string;
  categoryId?: string | null;
  merchantName?: string | null;
  note?: string | null;
  paidByUserId?: string | null;
}

export interface Summary {
  habitualExpenseMinor: number;
  habitualExpenseUsdCents: number | null;
  period: string;
  incomeMinor: number;
  expenseMinor: number;
  fixedExpenseMinor: number;
  variableExpenseMinor: number;
  balanceMinor: number;
  savingsRatePct: number | null;
  incomeUsdCents: number | null;
  expenseUsdCents: number | null;
  txCount: number;
}

export interface CategoryTrend {
  habitualMinor: number;
  categoryId: string | null;
  categoryName: string;
  color: string;
  currentMinor: number;
  baselineMinor: number;
  baselinePeriods: string[];
  changePct: number | null;
  shareOfIncomePct: number | null;
  baselineShareOfIncomePct: number | null;
}

export interface HormigaItem {
  merchantId: string | null;
  merchantName: string;
  categoryName: string | null;
  count: number;
  totalMinor: number;
  avgMinor: number;
  monthlyAvgMinor: number;
  annualizedMinor: number;
  annualizedUsdCents: number | null;
  timesPerMonth: number;
  firstDate: string;
  lastDate: string;
}

export interface SubscriptionItem {
  merchantId: string | null;
  merchantName: string;
  amountMinor: number;
  currency: string;
  cadence: 'mensual' | 'anual';
  occurrences: number;
  lastDate: string;
  nextExpectedDate: string;
  monthlyEquivalentMinor: number;
  annualMinor: number;
  priceChangePct: number | null;
  daysSinceLast: number;
  isDeclaredFixed: boolean;
}

export interface SavingsSummary {
  usdHeldCents: number;
  arsLiquidMinor: number;
  arsSpentBuyingUsdMinor: number;
  avgPurchaseRateMinor: number | null;
  currentRateMinor: number | null;
  usdValueInArsMinor: number | null;
  unrealizedArsMinor: number | null;
  unrealizedPct: number | null;
  netWorthArsMinor: number | null;
  netWorthUsdCents: number | null;
}

export interface FxRate {
  type: string;
  buyMinor: number;
  sellMinor: number;
  date: string;
}

export interface MemberSpend {
  userId: string | null;
  expenseMinor: number;
  incomeMinor: number;
  txCount: number;
}

export interface Dashboard {
  period: string;
  summary: Summary;
  previous: Summary;
  trends: CategoryTrend[];
  byMember: MemberSpend[];
  savings: SavingsSummary;
  usdBought: { usdCents: number; arsMinor: number };
  balances: Account[];
  rates: FxRate[];
}

export interface InstallmentForecast {
  incomeReference: { period: string; amountMinor: number } | null;
  sources: { statementId: string; accountName: string; closeDate: string; dueDate: string; hasHouseholdMovements: boolean }[];
  months: {
    period: string; arsMinor: number; usdCents: number; shareOfIncomePct: number | null;
    items: { statementId: string; lineId: string; accountName: string; description: string;
      userId: string; userName: string | null; amountMinor: number; currency: 'ARS' | 'USD';
      eventId: string | null; eventName: string | null;
      n: number; of: number; lastPeriod: string }[];
  }[];
}

export interface HouseholdEvent {
  id: string; name: string; extraordinary: boolean; archived: boolean;
  arsMinor: number; usdCents: number; expenseCount: number;
}

export interface Flow {
  result:number;planned:number;cutoff:string;currency:string;available:number;cardSpent:number;debtPaid:number;
  today:string;period:string;income:number;spent:number;scheduled:number;next:string;installments:number;
  fixed:{stamp:string;legacy:number;description:string;date:string;amountMinor:number;accountId:string;paidByUserId:string|null}[];
}
export interface RecurringRule {
  id: string;
  description: string;
  amountMinor: number;
  currency: string;
  accountId: string;
  categoryId: string | null;
  dayOfMonth: number;
  active: boolean;
  lastGeneratedPeriod: string | null;
  /** Quién pone la plata para este fijo. Null = sale de la cuenta conjunta. */
  paidByUserId: string | null;
}

// --- Endpoints -------------------------------------------------------------

export const api = {
  events: () => get<HouseholdEvent[]>('/events'),
  createEvent: (name: string, extraordinary = true) => post<HouseholdEvent>('/events', { name, extraordinary }),
  updateEvent: (id: string, data: { name?: string; extraordinary?: boolean; archived?: boolean }) => patch<{ ok: true }>(`/events/${id}`, data),
  assignEvent: (transactionIds: string[], eventId: string | null, allInstallments = false) =>
    post<{ updated: number }>('/events/assign', { transactionIds, eventId, allInstallments }),
  installments: (period: string, months = 6, paidBy = '', eventId?: string | null) => {
    const q = new URLSearchParams({ period, months: String(months), paidBy });
    if (eventId !== undefined) q.set('eventId', eventId ?? '');
    return get<InstallmentForecast>(`/analytics/installments?${q}`);
  },
  me: () => get<Me>('/auth/me'),
  login: (email: string, password: string) =>
    post<{ user: Me['user'] }>('/auth/login', { email, password }),
  register: (data: {
    email: string;
    password: string;
    displayName: string;
    householdName?: string;
    inviteCode?: string;
    registrationCode?: string;
  }) => post<{ user: Me['user'] }>('/auth/register', data),
  logout: () => post<{ ok: true }>('/auth/logout'),

  dashboard: (period?: string) =>
    get<Dashboard>(`/analytics/dashboard${period ? `?period=${period}` : ''}`),
  history: (months = 6) => get<Summary[]>(`/analytics/history?months=${months}`),
  hormiga: (months = 3) => get<HormigaItem[]>(`/analytics/hormiga?months=${months}`),
  subscriptions: (months = 6) => get<SubscriptionItem[]>(`/analytics/subscriptions?months=${months}`),
  savings: () => get<SavingsSummary>('/analytics/savings'),
  refreshFx: () => post<FxRate[]>('/analytics/fx/refresh'),
  setFxManual: (data: { sell: string; buy?: string; type?: string; date?: string }) =>
    post<FxRate[]>('/analytics/fx/manual', data),

  accounts: () => get<Account[]>('/accounts'),
  setOpening:(id:string,openingBalance:string,expectedOpeningMinor:number)=>patch<unknown>(`/accounts/${id}`,{openingBalance,expectedOpeningMinor}),
  createAccount: (data: { name: string; type: string; currency: string; openingBalance?: string }) =>
    post<unknown>('/accounts', data),
  categories: (includeArchived = false) =>
    get<Category[]>(`/categories${includeArchived ? '?includeArchived=1' : ''}`),
  createCategory: (data: {
    parentId?: string|null;
    name: string;
    kind: 'gasto' | 'ingreso';
    isFixed: boolean;
    color: string;
    icon: string;
  }) => post<Category>('/categories', data),
  updateCategory: (id: string, data: Partial<Omit<Category, 'id'>>) =>
    patch<Category>(`/categories/${id}`, data),
  deleteCategory: (id: string) =>
    del<{ accion: 'archivada' | 'borrada' }>(`/categories/${id}`),

  expenseOptions: () => get<{concepts:{concept:string;categoryId:string|null}[];recipients:string[]}>('/analytics/expense-options'),
  interpret:(message:string)=>post<{tool:'monthly'|'draft'}|{tool:'period';query:PeriodQuery}>('/assistant/interpret',{message}),
  report:(query:PeriodQuery,verified=false,page=0)=>post<Report>('/assistant/report',{query,verified,page}),
  reminder:(at:string|null)=>post<Daily>('/assistant/reminder',{at}),
  ask:(message:string)=>post<Answer>('/assistant/ask',{message}),
  daily:()=>get<Daily>('/assistant/daily'),
  setDaily:(enabled:boolean,at:string)=>post<Daily>('/assistant/daily',{enabled,at}),
  checkin:(day:string,checked:boolean)=>post<Daily>('/assistant/checkin',{day,checked}),
  confirmCapture: (operationId:string,drafts:import('./capture').Confirmation[],expectedUser:string,decisions:string[]=[]) =>
    post<{ids:string[];totals:{ARS:number;USD:number}}>('/capture/confirm',{operationId,drafts,expectedUser,decisions}),
  spending: (query:SpendingQuery) => post<Spending>('/analytics/spending',query),
  expenses: (period:string,currency:string,basis:string) => get<ExpenseOverview>('/analytics/expenses?'+new URLSearchParams({period,currency,basis})),
  merchants: () => get<Array<{ id: string; name: string }>>('/merchants'),

  transactions: (params: { id?: string; period?: string; type?: string; limit?: number; paidBy?: string; categoryId?: string | null; eventId?: string | null; offset?: number } = {}) => {
    const q = new URLSearchParams();
    if (params.id) q.set('id',params.id);
    if (params.period) q.set('period', params.period);
    if (params.type) q.set('type', params.type);
    if (params.limit) q.set('limit', String(params.limit));
    if (params.paidBy) q.set('paidBy', params.paidBy);
    if (params.categoryId !== undefined) q.set('categoryId', params.categoryId ?? '');
    if (params.eventId !== undefined) q.set('eventId', params.eventId ?? '');
    if (params.offset !== undefined) q.set('offset', String(params.offset));
    const qs = q.toString();
    return get<Transaction[]>(`/transactions${qs ? `?${qs}` : ''}`);
  },
  createTransaction: (data: Record<string, unknown>) => post<Transaction>('/transactions', data),
  updateTransaction: (id: string, data: TransactionEdit) =>
    patch<Transaction>(`/transactions/${id}`, data),
  deleteTransaction: (id: string,period?:string|null) => del<{ ok: true }>(`/transactions/${id}`+(period?'?reopenFixed='+encodeURIComponent(period):'')),

  recurring: () => get<RecurringRule[]>('/recurring'),
  createRecurring: (data: {
    currency:string;
    description: string;
    amount: string;
    accountId: string;
    categoryId?: string | null;
    dayOfMonth: number;
    paidByUserId?: string | null;
  }) => post<RecurringRule>('/recurring', data),
  updateRecurring: (id: string, data: Record<string, unknown>) =>
    patch<RecurringRule>(`/recurring/${id}`, data),
  deleteRecurring: (id: string) => del<{ ok: true }>(`/recurring/${id}`),
  flow:(period:string,currency:string)=>get<Flow>('/recurring/cashflow?'+new URLSearchParams({period,currency})),
  confirmFixed:(period:string,currency:string,stamp:string,expectedUser:string,actual:{date:string;amountMinor:number;link?:string},decision?:string)=>
    post<{ok:true}>('/recurring/confirm',{period,currency,stamp,expectedUser,actual,decision}),
};
