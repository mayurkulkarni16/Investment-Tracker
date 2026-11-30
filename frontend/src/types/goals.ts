export interface LinkedInvestment {
  investment_type: string;
  investment_id: string;
  investment_name: string;
  allocated_pct: number;
}

export interface GoalProjection {
  month: number;
  value: number;
}

export interface Goal {
  id: string;
  name: string;
  category: string;
  icon: string;
  priority: string;
  target_amount: number;
  target_date: string;
  assumed_return_rate: number;
  inflation_rate: number;
  linked_investments: LinkedInvestment[];
  current_value: number;
  inflated_target: number;
  effective_return_rate: number;
  monthly_contribution: number;
  projected_value: number;
  progress_pct: number;
  monthly_needed: number;
  additional_monthly_needed: number;
  months_remaining: number;
  on_track: boolean;
  projected_date?: string;
  shortfall: number;
  projection_points?: GoalProjection[];
  status: string;
  notes: string;
  created_at: string;
  updated_at: string;
}

export interface CreateGoalRequest {
  name: string;
  category: string;
  icon?: string;
  priority?: string;
  target_amount: number;
  target_date: string;
  assumed_return_rate: number;
  inflation_rate?: number;
  notes?: string;
}

export interface UpdateGoalRequest {
  name?: string;
  category?: string;
  icon?: string;
  priority?: string;
  target_amount?: number;
  target_date?: string;
  assumed_return_rate?: number;
  inflation_rate?: number;
  status?: string;
  notes?: string;
}

export interface LinkInvestmentRequest {
  investment_type: string;
  investment_id: string;
  investment_name: string;
  allocated_pct: number;
}
