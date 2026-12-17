import type { FormEvent } from 'react';
import type { AddDisbursementRequest, AddPrepaymentRequest, ChangeRateRequest, CreateHomeLoanRequest, HomeLoan, HomeLoanEMIRequest } from '../../types';

export interface FormModalProps<T> {
  form: T;
  setForm: (form: T) => void;
  onSubmit: (e: FormEvent) => void;
  onClose: () => void;
  editing?: boolean;
}

export const emptyLoanForm = (): CreateHomeLoanRequest => ({
  bank_name: '', sanctioned_amount: 0, disbursed_amount: 0,
  interest_rate: 0, rate_type: 'floating', tenure_months: 240,
  emi_start_date: '', disbursement_date: '', loan_purpose: 'purchase',
});

export const emptyEmiForm = (): HomeLoanEMIRequest => ({ month: '', paid_date: '' });

export const emptyPrepayForm = (): AddPrepaymentRequest => ({ date: '', amount: 0, type: 'part_payment' });

export const emptyRateForm = (): ChangeRateRequest => ({ effective_date: '', new_rate: 0 });

export const emptyDisbForm = (): AddDisbursementRequest => ({ date: '', amount: 0 });

export function filterHomeLoans(loans: HomeLoan[], search: string, statusFilter: string): HomeLoan[] {
  return loans.filter(l => {
    const matchSearch = !search || l.bank_name.toLowerCase().includes(search.toLowerCase());
    const matchStatus = statusFilter === 'all' || l.status === statusFilter || (statusFilter === 'closed' && l.status === 'foreclosed');
    return matchSearch && matchStatus;
  });
}
