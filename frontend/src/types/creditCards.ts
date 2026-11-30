export interface CardTransaction {
  transaction_id: string;
  date: string;
  description: string;
  amount: number;
  category: string;
  is_emi: boolean;
  emi_reference: string;
}

export interface CardStatement {
  statement_id: string;
  month: string;
  statement_date: string;
  due_date: string;
  total_amount: number;
  minimum_due: number;
  amount_paid: number;
  paid_date?: string;
  transactions: CardTransaction[];
  is_paid: boolean;
  paid_full: boolean;
}

export interface CardEMI {
  emi_id: string;
  description: string;
  merchant_name: string;
  original_amount: number;
  emi_amount: number;
  tenure_months: number;
  remaining_months: number;
  interest_rate: number;
  processing_fee: number;
  start_date: string;
  total_paid: number;
  status: string;
}

export interface CreditScoreEntry {
  score_id: string;
  date: string;
  score: number;
  bureau: string;
  notes: string;
}

export interface CreditCard {
  id: string;
  card_name: string;
  bank_name: string;
  card_network: string;
  last_four_digits: string;
  card_holder_name: string;
  credit_limit: number;
  billing_date: number;
  due_date_offset: number;
  annual_fee: number;
  joining_date: string;
  current_outstanding: number;
  available_credit: number;
  utilization_pct: number;
  reward_points: number;
  reward_point_value: number;
  card_emis: CardEMI[];
  statements: CardStatement[];
  credit_scores: CreditScoreEntry[];
  total_spent_this_month: number;
  spend_by_category: Record<string, number>;
  credit_score_tips: string[];
  status: string;
  notes: string;
  created_at: string;
  updated_at: string;
}

export interface CreateCreditCardRequest {
  card_name: string;
  bank_name: string;
  card_network: string;
  last_four_digits: string;
  card_holder_name: string;
  credit_limit: number;
  billing_date: number;
  due_date_offset: number;
  annual_fee?: number;
  joining_date: string;
  reward_point_value?: number;
  notes?: string;
}

export interface UpdateCreditCardRequest {
  card_name?: string;
  credit_limit?: number;
  billing_date?: number;
  due_date_offset?: number;
  annual_fee?: number;
  reward_points?: number;
  current_outstanding?: number;
  notes?: string;
}

export interface AddCardStatementRequest {
  month: string;
  statement_date: string;
  due_date: string;
  total_amount: number;
  minimum_due: number;
}

export interface PayStatementRequest {
  statement_id: string;
  amount_paid: number;
  paid_date: string;
}

export interface AddCardTransactionRequest {
  statement_id: string;
  date: string;
  description: string;
  amount: number;
  category: string;
}

export interface AddCardEMIRequest {
  description: string;
  merchant_name: string;
  original_amount: number;
  tenure_months: number;
  interest_rate?: number;
  processing_fee?: number;
  start_date: string;
}

export interface AddCreditScoreRequest {
  date: string;
  score: number;
  bureau: string;
  notes?: string;
}
