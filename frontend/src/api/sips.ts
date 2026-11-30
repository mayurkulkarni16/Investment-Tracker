import api from './client';
import type { SIP, CreateSIPRequest, UpdateSIPRequest, RecordSIPInstallmentRequest, ResolveSIPInstallmentRequest, SyncSIPsResponse } from '../types';

export const getSIPs = () => api.get<SIP[]>('/sips');
export const getSIP = (id: string) => api.get<SIP>(`/sips/${id}`);
export const createSIP = (data: CreateSIPRequest) => api.post<SIP>('/sips', data);
export const updateSIP = (id: string, data: UpdateSIPRequest) => api.put<SIP>(`/sips/${id}`, data);
export const deleteSIP = (id: string) => api.delete(`/sips/${id}`);
export const recordSIPInstallment = (id: string, data: RecordSIPInstallmentRequest) => api.post<SIP>(`/sips/${id}/installments`, data);
export const resolveSIPInstallment = (id: string, installmentId: string, data: ResolveSIPInstallmentRequest) =>
  api.put<SIP>(`/sips/${id}/installments/${installmentId}`, data);
export const confirmAllSIPInstallments = (id: string) => api.post<SIP>(`/sips/${id}/installments/confirm-all`);
export const syncDueSIPInstallments = () => api.post<SyncSIPsResponse>('/sips/sync-due');
