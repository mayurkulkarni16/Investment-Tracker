import api from './client';
import type {
  HomeLoan,
  CreateHomeLoanRequest,
  UpdateHomeLoanRequest,
  HomeLoanEMIRequest,
  AddPrepaymentRequest,
  ChangeRateRequest,
  AddDisbursementRequest,
  MarkConstructionCompleteRequest,
  AmortizationEntry,
  ImportStatementRequest,
  ImportStatementResponse,
} from '../types';

export const getHomeLoans = () => api.get<HomeLoan[]>('/home-loans');
export const getHomeLoan = (id: string) => api.get<HomeLoan>(`/home-loans/${id}`);
export const createHomeLoan = (data: CreateHomeLoanRequest) => api.post<HomeLoan>('/home-loans', data);
export const updateHomeLoan = (id: string, data: UpdateHomeLoanRequest) => api.put<HomeLoan>(`/home-loans/${id}`, data);
export const deleteHomeLoan = (id: string) => api.delete(`/home-loans/${id}`);
export const recordEMI = (id: string, data: HomeLoanEMIRequest) => api.post<HomeLoan>(`/home-loans/${id}/emi`, data);
export const updateEMI = (id: string, emiId: string, data: HomeLoanEMIRequest) => api.put<HomeLoan>(`/home-loans/${id}/emi/${emiId}`, data);
export const deleteEMI = (id: string, emiId: string) => api.delete<HomeLoan>(`/home-loans/${id}/emi/${emiId}`);
export const addPrepayment = (id: string, data: AddPrepaymentRequest) => api.post<HomeLoan>(`/home-loans/${id}/prepayment`, data);
export const updatePrepayment = (id: string, prepaymentId: string, data: AddPrepaymentRequest) => api.put<HomeLoan>(`/home-loans/${id}/prepayment/${prepaymentId}`, data);
export const deletePrepayment = (id: string, prepaymentId: string) => api.delete<HomeLoan>(`/home-loans/${id}/prepayment/${prepaymentId}`);
export const changeRate = (id: string, data: ChangeRateRequest) => api.post<HomeLoan>(`/home-loans/${id}/rate-change`, data);
export const updateRateChange = (id: string, rateChangeId: string, data: ChangeRateRequest) => api.put<HomeLoan>(`/home-loans/${id}/rate-change/${rateChangeId}`, data);
export const deleteRateChange = (id: string, rateChangeId: string) => api.delete<HomeLoan>(`/home-loans/${id}/rate-change/${rateChangeId}`);
export const getAmortization = (id: string) => api.get<AmortizationEntry[]>(`/home-loans/${id}/amortization`);
export const addDisbursement = (id: string, data: AddDisbursementRequest) => api.post<HomeLoan>(`/home-loans/${id}/disbursement`, data);
export const updateDisbursement = (id: string, disbursementId: string, data: AddDisbursementRequest) => api.put<HomeLoan>(`/home-loans/${id}/disbursement/${disbursementId}`, data);
export const deleteDisbursement = (id: string, disbursementId: string) => api.delete<HomeLoan>(`/home-loans/${id}/disbursement/${disbursementId}`);
export const markConstructionComplete = (id: string, data?: MarkConstructionCompleteRequest) => api.post<HomeLoan>(`/home-loans/${id}/mark-complete`, data || {});
export const recalculateLoan = (id: string) => api.post<HomeLoan>(`/home-loans/${id}/recalculate`);
export const importLoanStatement = (id: string, data: ImportStatementRequest) => api.post<ImportStatementResponse>(`/home-loans/${id}/import-statement`, data);
