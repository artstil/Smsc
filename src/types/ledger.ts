export type StageOfFormation = 
  | 'Propedeutic'
  | 'Discipleship (Philosophy)'
  | 'Configuration (Theology)'
  | 'Pastoral / Regency';

export type TransactionCategory =
  | 'allowance'
  | 'canteen'
  | 'laundry'
  | 'books'
  | 'medical'
  | 'transpo'
  | 'hygiene'
  | 'contribution'
  | 'other';

export interface Seminarian {
  id: string;
  name: string; // e.g. "Adolfo, Lennard Tura"
  stage: StageOfFormation;
  yearLevel: string; // e.g. "Philosophy II"
  diocese: string; // e.g. "Archdiocese of Cebu"
  roomNumber: string; // e.g. "Rm 204 - Vianney Hall"
  studentId: string; // e.g. "SEM-2026-016"
  weeklyAllowanceQuota: number; // e.g. 200
  status: 'active' | 'leave' | 'alumni';
  contactNumber?: string;
  avatarColor?: string;
}

export interface Transaction {
  id: string;
  seminarianId: string;
  date: string; // YYYY-MM-DD
  type: 'credit' | 'debit'; // credit: allowance/deposit; debit: canteen/laundry/books deduction
  category: TransactionCategory;
  amount: number; // in PHP
  description: string;
  voucherRef: string;
  authorizedBy: string;
  weekIdentifier: string; // e.g. "2026-W46"
}

export interface WeeklySummaryItem {
  seminarianId: string;
  seminarianName: string;
  stage: StageOfFormation;
  diocese: string;
  weeklyTotal: number; // Net weekly allowance/balance in PHP (e.g. 16 for Lennard Adolfo)
  totalCredits: number;
  totalDebits: number;
  transactionCount: number;
}
