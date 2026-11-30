export type Occupation =
  | 'salaried_private' | 'salaried_govt' | 'professional' | 'business' | 'pensioner'
  | 'homemaker' | 'student' | 'minor' | 'unemployed' | 'other';

export const OCCUPATION_LABELS: Record<Occupation, string> = {
  salaried_private: 'Salaried (private)',
  salaried_govt: 'Salaried (government)',
  professional: 'Self-employed professional',
  business: 'Business owner',
  pensioner: 'Pensioner / retired',
  homemaker: 'Homemaker',
  student: 'Student',
  minor: 'Minor child',
  unemployed: 'Not working',
  other: 'Other',
};

export interface Profile {
  id: string;
  name: string;
  relationship: string;
  color: string;
  is_default: boolean;
  occupation?: Occupation | '';
  date_of_birth?: string;
  residential_status?: 'resident' | 'nri' | '';
  disability?: 'disabled' | 'severe' | '';
  spouse_profile_id?: string;
  preferred_regime?: 'old' | 'new' | '';
  metro_city?: boolean;
  age?: number;
  created_at: string;
  updated_at: string;
}

export interface ProfileTaxFields {
  occupation?: string;
  date_of_birth?: string;
  residential_status?: string;
  disability?: string;
  spouse_profile_id?: string;
  preferred_regime?: string;
  metro_city?: boolean;
}

export interface CreateProfileRequest extends ProfileTaxFields {
  name: string;
  relationship: string;
  color: string;
  is_default?: boolean;
}

export interface UpdateProfileRequest extends ProfileTaxFields {
  name?: string;
  relationship?: string;
  color?: string;
}
