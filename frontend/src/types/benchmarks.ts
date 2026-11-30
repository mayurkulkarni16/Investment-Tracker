export interface BenchmarkPoint {
  date: string;
  value: number;
}

export interface BenchmarkData {
  index_name: string;
  symbol: string;
  points: BenchmarkPoint[];
  current: number;
  change_1y: number;
  change_3y: number;
  change_5y: number;
  cagr_3y: number;
  cagr_5y: number;
  as_of: string;
  available: string[]; // which of '1y' | '3y' | '5y' have enough history
}

export interface BenchmarkResponse {
  indices: BenchmarkData[];
}
