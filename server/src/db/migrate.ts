import type BetterSqlite3 from 'better-sqlite3';

/**
 * Migraciones versionadas con `PRAGMA user_version`.
 *
 * Es deliberadamente de andar por casa: sin drizzle-kit, sin archivos sueltos,
 * sin CLI extra que instalar en el server. Para una app de dos usuarios el
 * costo de una herramienta de migraciones supera al beneficio.
 *
 * Para agregar una migración: empujá un string más al final del array.
 * NUNCA edites ni reordenes las existentes: ya corrieron en tu base.
 */
const MIGRATIONS: string[] = [
  // v1 — esquema inicial
  `
  CREATE TABLE households (
    id             TEXT PRIMARY KEY,
    name           TEXT NOT NULL,
    base_currency  TEXT NOT NULL DEFAULT 'ARS',
    fx_rate_type   TEXT NOT NULL DEFAULT 'blue',
    created_at     INTEGER
  );

  CREATE TABLE users (
    id            TEXT PRIMARY KEY,
    household_id  TEXT NOT NULL REFERENCES households(id),
    email         TEXT NOT NULL,
    password_hash TEXT NOT NULL,
    display_name  TEXT NOT NULL,
    created_at    INTEGER
  );
  CREATE UNIQUE INDEX users_email_idx ON users(email);

  CREATE TABLE sessions (
    id         TEXT PRIMARY KEY,
    user_id    TEXT NOT NULL REFERENCES users(id),
    expires_at INTEGER NOT NULL,
    created_at INTEGER
  );
  CREATE INDEX sessions_user_idx ON sessions(user_id);

  CREATE TABLE accounts (
    id                     TEXT PRIMARY KEY,
    household_id           TEXT NOT NULL REFERENCES households(id),
    name                   TEXT NOT NULL,
    type                   TEXT NOT NULL,
    currency               TEXT NOT NULL DEFAULT 'ARS',
    opening_balance_minor  INTEGER NOT NULL DEFAULT 0,
    archived               INTEGER NOT NULL DEFAULT 0,
    sort_order             INTEGER NOT NULL DEFAULT 0,
    created_at             INTEGER
  );
  CREATE INDEX accounts_household_idx ON accounts(household_id);

  CREATE TABLE categories (
    id           TEXT PRIMARY KEY,
    household_id TEXT NOT NULL REFERENCES households(id),
    name         TEXT NOT NULL,
    kind         TEXT NOT NULL DEFAULT 'gasto',
    parent_id    TEXT,
    is_fixed     INTEGER NOT NULL DEFAULT 0,
    color        TEXT NOT NULL DEFAULT '#64748b',
    icon         TEXT NOT NULL DEFAULT '.',
    archived     INTEGER NOT NULL DEFAULT 0,
    created_at   INTEGER
  );
  CREATE INDEX categories_household_idx ON categories(household_id);

  CREATE TABLE merchants (
    id                  TEXT PRIMARY KEY,
    household_id        TEXT NOT NULL REFERENCES households(id),
    name                TEXT NOT NULL,
    normalized_name     TEXT NOT NULL,
    default_category_id TEXT,
    created_at          INTEGER
  );
  CREATE UNIQUE INDEX merchants_household_name_idx ON merchants(household_id, normalized_name);

  CREATE TABLE transactions (
    id                 TEXT PRIMARY KEY,
    household_id       TEXT NOT NULL REFERENCES households(id),
    type               TEXT NOT NULL,
    date               TEXT NOT NULL,
    account_id         TEXT NOT NULL REFERENCES accounts(id),
    amount_minor       INTEGER NOT NULL,
    currency           TEXT NOT NULL DEFAULT 'ARS',
    to_account_id      TEXT,
    amount_to_minor    INTEGER,
    currency_to        TEXT,
    category_id        TEXT,
    merchant_id        TEXT,
    note               TEXT,
    paid_by_user_id    TEXT,
    created_by_user_id TEXT,
    recurring_rule_id  TEXT,
    usd_rate_minor     INTEGER,
    created_at         INTEGER,
    updated_at         INTEGER
  );
  CREATE INDEX tx_household_date_idx ON transactions(household_id, date);
  CREATE INDEX tx_merchant_idx ON transactions(merchant_id);
  CREATE INDEX tx_category_idx ON transactions(category_id);
  CREATE INDEX tx_account_idx ON transactions(account_id);

  CREATE TABLE recurring_rules (
    id                    TEXT PRIMARY KEY,
    household_id          TEXT NOT NULL REFERENCES households(id),
    description           TEXT NOT NULL,
    amount_minor          INTEGER NOT NULL,
    currency              TEXT NOT NULL DEFAULT 'ARS',
    account_id            TEXT NOT NULL,
    category_id           TEXT,
    merchant_id           TEXT,
    day_of_month          INTEGER NOT NULL DEFAULT 1,
    active                INTEGER NOT NULL DEFAULT 1,
    last_generated_period TEXT,
    created_at            INTEGER
  );
  CREATE INDEX recurring_household_idx ON recurring_rules(household_id);

  CREATE TABLE fx_rates (
    date       TEXT NOT NULL,
    type       TEXT NOT NULL,
    buy_minor  INTEGER NOT NULL,
    sell_minor INTEGER NOT NULL,
    source     TEXT NOT NULL DEFAULT 'dolarapi',
    fetched_at INTEGER
  );
  CREATE UNIQUE INDEX fx_date_type_idx ON fx_rates(date, type);

  CREATE TABLE holdings (
    id             TEXT PRIMARY KEY,
    household_id   TEXT NOT NULL REFERENCES households(id),
    account_id     TEXT NOT NULL REFERENCES accounts(id),
    ticker         TEXT NOT NULL,
    quantity       INTEGER NOT NULL DEFAULT 0,
    avg_cost_minor INTEGER NOT NULL DEFAULT 0,
    currency       TEXT NOT NULL DEFAULT 'ARS',
    updated_at     INTEGER
  );
  CREATE INDEX holdings_household_idx ON holdings(household_id);
  `,

  // v2 — quién paga un gasto fijo
  //
  // Los fijos materializados nacían sin `paid_by_user_id`, así que el alquiler,
  // las expensas y la prepaga —lo más pesado del mes— quedaban afuera de
  // "Quién pagó qué". La regla es el único lugar donde esa información puede
  // vivir: el gasto lo genera el sistema, no la persona que abre la app.
  // Nullable a propósito: un fijo que sale de la cuenta conjunta no es de nadie.
  `
  ALTER TABLE recurring_rules ADD COLUMN paid_by_user_id TEXT;
  `,
  // v3 - independent statement ledger; existing transactions are untouched.
  `
  CREATE TABLE card_statements (
    id TEXT PRIMARY KEY,
    household_id TEXT NOT NULL REFERENCES households(id),
    source_hash TEXT NOT NULL,
    source_name TEXT NOT NULL,
    account_id TEXT REFERENCES accounts(id),
    close_date TEXT,
    status TEXT NOT NULL CHECK(status IN ('draft','confirmed')),
    revision INTEGER NOT NULL DEFAULT 1,
    document_json TEXT NOT NULL,
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL,
    UNIQUE(household_id, source_hash)
  );
  CREATE UNIQUE INDEX card_statement_period ON card_statements(household_id, account_id, close_date)
    WHERE status = 'confirmed';
  CREATE TABLE card_settlements (
    id TEXT PRIMARY KEY,
    statement_id TEXT NOT NULL REFERENCES card_statements(id),
    holder TEXT NOT NULL,
    currency TEXT NOT NULL CHECK(currency IN ('ARS','USD')),
    amount_minor INTEGER NOT NULL CHECK(amount_minor > 0),
    kind TEXT NOT NULL CHECK(kind IN ('payment','assumed')),
    date TEXT NOT NULL,
    note TEXT NOT NULL,
    created_at INTEGER NOT NULL
  );
  CREATE INDEX card_settlements_statement ON card_settlements(statement_id);
  `,
  // v4: explicit household membership and one movement per allocated source line.
  `
  CREATE TABLE card_movement_users (
    household_id TEXT NOT NULL REFERENCES households(id),
    holder TEXT NOT NULL,
    user_id TEXT REFERENCES users(id),
    PRIMARY KEY (household_id, holder)
  );
  CREATE TABLE card_movement_links (
    statement_id TEXT NOT NULL REFERENCES card_statements(id),
    line_id TEXT NOT NULL,
    holder TEXT NOT NULL,
    transaction_id TEXT NOT NULL UNIQUE REFERENCES transactions(id),
    PRIMARY KEY (statement_id, line_id, holder)
  );
  `,
  // v5: event labels are metadata; no existing financial rows are rewritten.
  `
  CREATE TABLE events (
    id TEXT PRIMARY KEY,
    household_id TEXT NOT NULL REFERENCES households(id),
    name TEXT NOT NULL,
    extraordinary INTEGER NOT NULL DEFAULT 1 CHECK(extraordinary IN (0,1)),
    archived INTEGER NOT NULL DEFAULT 0 CHECK(archived IN (0,1)),
    created_at INTEGER NOT NULL
  );
  CREATE INDEX events_household_idx ON events(household_id);
  CREATE TABLE event_transactions (
    transaction_id TEXT PRIMARY KEY REFERENCES transactions(id) ON DELETE CASCADE,
    event_id TEXT NOT NULL REFERENCES events(id)
  );
  CREATE INDEX event_transactions_event_idx ON event_transactions(event_id);
  CREATE TABLE card_event_rules (
    household_id TEXT NOT NULL REFERENCES households(id),
    purchase_key TEXT NOT NULL,
    event_id TEXT NOT NULL REFERENCES events(id),
    PRIMARY KEY(household_id, purchase_key)
  );
  `,
  // v6: shopping metadata and durable idempotency receipts. No financial writes.
  `
  CREATE TABLE shopping_items (
    household_id TEXT NOT NULL REFERENCES households(id),
    id TEXT NOT NULL,
    data_json TEXT NOT NULL,
    revision INTEGER NOT NULL,
    created_at INTEGER NOT NULL,
    PRIMARY KEY(household_id, id)
  );
  CREATE TABLE shopping_operations (
    sequence INTEGER PRIMARY KEY AUTOINCREMENT,
    household_id TEXT NOT NULL REFERENCES households(id),
    operation_id TEXT NOT NULL,
    payload TEXT NOT NULL,
    UNIQUE(household_id, operation_id)
  );
  `,
  // v7: store preferences and reusable product links; no shopping/financial writes.
  `
  CREATE TABLE store_settings (
    household_id TEXT NOT NULL REFERENCES households(id),
    store TEXT NOT NULL, sales_channel TEXT NOT NULL, seller_id TEXT NOT NULL,
    label TEXT NOT NULL, updated_at INTEGER NOT NULL,
    PRIMARY KEY(household_id, store)
  );
  CREATE TABLE store_product_links (
    household_id TEXT NOT NULL REFERENCES households(id), store TEXT NOT NULL,
    item_key TEXT NOT NULL, sku TEXT NOT NULL, ean TEXT NOT NULL,
    product_name TEXT NOT NULL, pack_qty INTEGER NOT NULL DEFAULT 1 CHECK(pack_qty BETWEEN 1 AND 99),
    updated_by TEXT NOT NULL REFERENCES users(id), updated_at INTEGER NOT NULL,
    PRIMARY KEY(household_id, store, item_key)
  );
  `,
  // v8: external store accounts (encrypted OAuth tokens) and short-lived OAuth
  // state. No shopping/financial writes.
  `
  CREATE TABLE store_accounts (
    household_id TEXT NOT NULL REFERENCES households(id), store TEXT NOT NULL,
    user_id TEXT NOT NULL REFERENCES users(id), external_user_id TEXT NOT NULL,
    access_token_enc TEXT NOT NULL, refresh_token_enc TEXT NOT NULL,
    expires_at INTEGER NOT NULL, scope TEXT NOT NULL, updated_at INTEGER NOT NULL,
    PRIMARY KEY(household_id, store)
  );
  CREATE TABLE store_oauth_pending (
    state TEXT PRIMARY KEY, store TEXT NOT NULL,
    household_id TEXT NOT NULL REFERENCES households(id), user_id TEXT NOT NULL REFERENCES users(id),
    code_verifier_enc TEXT NOT NULL, created_at INTEGER NOT NULL
  );
  `,
  // v9: optional descriptions and splits. Original financial rows stay intact.
  `
  CREATE TABLE expense_details (
    transaction_id TEXT PRIMARY KEY REFERENCES transactions(id) ON DELETE CASCADE,
    data_json TEXT NOT NULL,
    updated_at INTEGER NOT NULL
  );
  CREATE TABLE card_concept_rules (
    household_id TEXT NOT NULL REFERENCES households(id),
    purchase_key TEXT NOT NULL,
    data_json TEXT NOT NULL,
    PRIMARY KEY(household_id, purchase_key)
  );
  `,
  // v10: keep operation receipts even if a movement is later removed.
  `
  CREATE TABLE capture_receipts (
    household_id TEXT NOT NULL REFERENCES households(id),
    user_id TEXT NOT NULL REFERENCES users(id),
    operation_id TEXT NOT NULL,
    request_hash TEXT NOT NULL,
    result_json TEXT NOT NULL,
    created_at INTEGER NOT NULL,
    PRIMARY KEY (household_id,user_id,operation_id)
  );
  `,
  // v11
  `
  CREATE TABLE statement_sources (
    statement_id TEXT PRIMARY KEY REFERENCES card_statements(id),
    source_json TEXT NOT NULL
  );
  `,
  // v12
  `
  CREATE TABLE assistant_preferences (
    user_id TEXT PRIMARY KEY REFERENCES users(id), enabled INTEGER NOT NULL,
    at_time TEXT NOT NULL, updated_at INTEGER NOT NULL
  );
  CREATE TABLE daily_digests (
    user_id TEXT NOT NULL REFERENCES users(id), household_id TEXT NOT NULL REFERENCES households(id),
    day TEXT NOT NULL, created_at INTEGER NOT NULL, facts_json TEXT NOT NULL,
    PRIMARY KEY(user_id,day)
  );
  CREATE TABLE daily_checkins (
    user_id TEXT NOT NULL REFERENCES users(id), day TEXT NOT NULL, PRIMARY KEY(user_id,day)
  );
  `,
  // v13
  `
  CREATE TABLE card_manual_matches (
    transaction_id TEXT PRIMARY KEY REFERENCES transactions(id),
    original_date TEXT NOT NULL, original_rate INTEGER, actor TEXT, matched_at INTEGER NOT NULL
  );
  ALTER TABLE assistant_preferences ADD COLUMN next_day TEXT;
  UPDATE assistant_preferences SET next_day=date('now','-3 hours') WHERE enabled=1;
  CREATE TABLE daily_attempts (
    user_id TEXT NOT NULL, day TEXT NOT NULL, attempts INTEGER NOT NULL,
    last_attempt INTEGER NOT NULL, PRIMARY KEY(user_id,day)
  );
  `,
  // v14
  `
    CREATE TABLE assistant_reminders (
      user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
      at_time TEXT NOT NULL
    );
  `,
  // v15 · originals remain in transactions, only explicit settlements enter analytics
  `
    CREATE TABLE fixed_confirmations (
      transaction_id TEXT PRIMARY KEY REFERENCES transactions(id) ON DELETE CASCADE,
      confirmed_by TEXT REFERENCES users(id), confirmed_at INTEGER NOT NULL
    );
    CREATE INDEX tx_match ON transactions(household_id,account_id,currency,amount_minor,date);
    CREATE VIEW confirmed_transactions AS SELECT t.* FROM transactions t
      WHERE t.recurring_rule_id IS NULL
        OR EXISTS(SELECT 1 FROM fixed_confirmations f WHERE f.transaction_id=t.id)
        OR EXISTS(SELECT 1 FROM card_movement_links l WHERE l.transaction_id=t.id);
    CREATE VIEW effective_transactions AS SELECT * FROM confirmed_transactions
      WHERE date<=date('now','-3 hours');
  `,
  // v16 · a bill belongs to its due month even when paid in a different month.
  `
    CREATE TABLE fixed_payments (
      household_id TEXT NOT NULL REFERENCES households(id),
      rule_id TEXT NOT NULL, period TEXT NOT NULL,
      transaction_id TEXT NOT NULL UNIQUE REFERENCES transactions(id) ON DELETE CASCADE,
      planned_date TEXT NOT NULL, planned_minor INTEGER NOT NULL,
      paid_date TEXT NOT NULL, paid_minor INTEGER NOT NULL CHECK(paid_minor>0),
      legacy_id TEXT, confirmed_by TEXT NOT NULL REFERENCES users(id), confirmed_at INTEGER NOT NULL,
      PRIMARY KEY(household_id,rule_id,period)
    );
  `,
];

export function runMigrations(db: BetterSqlite3.Database): { from: number; to: number } {
  const current = db.pragma('user_version', { simple: true }) as number;
  const target = MIGRATIONS.length;

  // Two development branches used v3 for different features. Refuse an
  // incompatible schema instead of accepting user_version alone.
  if (current >= 3 && (!db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='card_statements'").get()
    || !db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='card_settlements'").get())) {
    throw new Error('Esquema de tarjeta incompatible: esta base pertenece a otra rama. No intercambiar versiones sin una migracion explicita.');
  }

  if (current > target) {
    throw new Error(
      `La base está en la versión ${current} pero este código solo conoce hasta la ${target}. ` +
      `Estás corriendo un binario más viejo que la base. Actualizá el código.`
    );
  }

  for (let v = current; v < target; v++) {
    const sql = MIGRATIONS[v];
    // Cada migración es atómica: o entra entera o no entra.
    db.exec('BEGIN');
    try {
      db.exec(sql);
      db.pragma(`user_version = ${v + 1}`);
      db.exec('COMMIT');
    } catch (err) {
      db.exec('ROLLBACK');
      throw new Error(`Falló la migración v${v + 1}: ${(err as Error).message}`);
    }
  }

  return { from: current, to: target };
}
