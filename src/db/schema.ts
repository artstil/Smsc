import {
  pgTable,
  serial,
  text,
  integer,
  doublePrecision,
  boolean,
  timestamp,
  jsonb,
} from 'drizzle-orm/pg-core';

export const users = pgTable('users', {
  id: serial('id').primaryKey(),
  uid: text('uid').notNull().unique(),
  email: text('email').notNull(),
  displayName: text('display_name').notNull().default(''),
  photoUrl: text('photo_url').notNull().default(''),
  role: text('role').notNull().default('member'), // 'admin' | 'member'
  linkedMemberId: text('linked_member_id'),
  lastLoginAt: timestamp('last_login_at').defaultNow(),
  createdAt: timestamp('created_at').defaultNow(),
});

export const members = pgTable('members', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  cohort: text('cohort'),
  weeklyTally: doublePrecision('weekly_tally').notNull().default(0),
  lifetimeDebt: doublePrecision('lifetime_debt').notNull().default(0),
  storeDebt: doublePrecision('store_debt').notNull().default(0),
  iceCreamDebt: doublePrecision('ice_cream_debt').notNull().default(0),
  creditLimit: doublePrecision('credit_limit').notNull().default(1000),
  isCustom: boolean('is_custom').notNull().default(false),
  sortOrder: integer('sort_order').notNull().default(0),
  updatedAt: timestamp('updated_at').defaultNow(),
});

export const storeItems = pgTable('store_items', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  category: text('category').notNull(),
  subCategory: text('sub_category'),
  description: text('description').notNull().default(''),
  price: doublePrecision('price').notNull().default(0),
  stock: integer('stock').notNull().default(0),
  icon: text('icon').notNull().default('🛒'),
  fund: text('fund').notNull().default('Store'),
  soldCount: integer('sold_count').notNull().default(0),
  restockCount: integer('restock_count').notNull().default(0),
  salesValue: doublePrecision('sales_value').notNull().default(0),
  sortOrder: integer('sort_order').notNull().default(0),
  updatedAt: timestamp('updated_at').defaultNow(),
});

export const orders = pgTable('orders', {
  id: text('id').primaryKey(),
  memberId: text('member_id').notNull(),
  memberName: text('member_name').notNull(),
  items: jsonb('items').$type<
    Array<{
      name: string;
      quantity: number;
      price: number;
      icon: string;
      category: string;
      fund?: 'Store' | 'Ice Cream';
    }>
  >().notNull(),
  totalAmount: doublePrecision('total_amount').notNull().default(0),
  timestamp: text('timestamp').notNull(),
  date: text('date').notNull(),
  fund: text('fund').notNull().default('Store'),
  actorUid: text('actor_uid').default('baseline'),
  actorEmail: text('actor_email').default('system'),
  createdAt: timestamp('created_at').defaultNow(),
});

export const settlements = pgTable('settlements', {
  id: text('id').primaryKey(),
  memberId: text('member_id'),
  memberName: text('member_name').notNull(),
  fund: text('fund').notNull().default('Store'),
  details: text('details').notNull(),
  amount: doublePrecision('amount').notNull().default(0),
  timestamp: text('timestamp').notNull(),
  date: text('date').notNull(),
  method: text('method').default('Cash Payment'),
  actorUid: text('actor_uid').default('baseline'),
  actorEmail: text('actor_email').default('system'),
  createdAt: timestamp('created_at').defaultNow(),
});

export const pastSemesterLedger = pgTable('past_semester_ledger', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  cohort: text('cohort').notNull(),
  amount: doublePrecision('amount').notNull().default(0),
  settled: doublePrecision('settled').notNull().default(0),
  noteDate: text('note_date'),
  sortOrder: integer('sort_order').notNull().default(0),
  updatedAt: timestamp('updated_at').defaultNow(),
});

export const pastSemesterLogs = pgTable('past_semester_logs', {
  id: text('id').primaryKey(),
  timestamp: text('timestamp').notNull(),
  memberName: text('member_name').notNull(),
  cohort: text('cohort').notNull(),
  amountPaid: doublePrecision('amount_paid').notNull().default(0),
  remainingAfter: doublePrecision('remaining_after').notNull().default(0),
  note: text('note').notNull().default(''),
  actorUid: text('actor_uid').default('baseline'),
  actorEmail: text('actor_email').default('system'),
  createdAt: timestamp('created_at').defaultNow(),
});

export const inventoryLogs = pgTable('inventory_logs', {
  id: text('id').primaryKey(),
  date: text('date').notNull(),
  itemName: text('item_name').notNull(),
  change: integer('change').notNull().default(0),
  reason: text('reason').notNull(),
  actorEmail: text('actor_email').default('system'),
  createdAt: timestamp('created_at').defaultNow(),
});

export const actionLogs = pgTable('action_logs', {
  id: text('id').primaryKey(),
  timestamp: text('timestamp').notNull(),
  category: text('category').notNull(), // 'checkout' | 'settlement' | 'past_sem' | 'inventory' | 'catalog' | 'member' | 'notice' | 'auth' | 'system'
  action: text('action').notNull(),
  summary: text('summary').notNull(),
  targetName: text('target_name').notNull().default(''),
  amount: doublePrecision('amount'),
  actorUid: text('actor_uid').notNull().default('system'),
  actorEmail: text('actor_email').notNull().default('system'),
  actorName: text('actor_name').notNull().default('SMSC Counter'),
  createdAt: timestamp('created_at').defaultNow(),
});

export const canteenSettings = pgTable('canteen_settings', {
  key: text('key').primaryKey(),
  value: text('value').notNull(),
  updatedBy: text('updated_by').notNull().default('system'),
  updatedAt: timestamp('updated_at').defaultNow(),
});
