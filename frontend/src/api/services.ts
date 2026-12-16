import { api } from './client'
import type {
  Customer, CustomerQuery, CustomerUpsert, LoginResponse, Opportunity, OpportunityOwner, OpportunityQuery,
  OpportunitySummary, OpportunityUpsert, PagedResult, User, UserQuery, UserUpsert,
} from './types'

export const authApi = {
  login: (username: string, password: string) =>
    api.post<LoginResponse>('/auth/login', { username, password }).then((r) => r.data),
  me: () => api.get<User>('/auth/me').then((r) => r.data),
  changePassword: (currentPassword: string, newPassword: string) =>
    api.post('/auth/change-password', { currentPassword, newPassword }),
}

export const usersApi = {
  search: (q: UserQuery) => api.get<PagedResult<User>>('/users', { params: q }).then((r) => r.data),
  create: (body: UserUpsert) => api.post<User>('/users', body).then((r) => r.data),
  update: (id: string, body: UserUpsert) => api.put<User>(`/users/${id}`, body).then((r) => r.data),
  setStatus: (id: string, isActive: boolean) =>
    api.patch<User>(`/users/${id}/status`, { isActive }).then((r) => r.data),
  resetPassword: (id: string, newPassword: string) =>
    api.post(`/users/${id}/reset-password`, { newPassword }),
  remove: (id: string) => api.delete(`/users/${id}`),
}

export const customersApi = {
  search: (q: CustomerQuery) =>
    api.get<PagedResult<Customer>>('/customers', { params: q }).then((r) => r.data),
  get: (id: string) => api.get<Customer>(`/customers/${id}`).then((r) => r.data),
  create: (body: CustomerUpsert) => api.post<Customer>('/customers', body).then((r) => r.data),
  update: (id: string, body: CustomerUpsert) =>
    api.put<Customer>(`/customers/${id}`, body).then((r) => r.data),
  remove: (id: string) => api.delete(`/customers/${id}`),
}

export const opportunitiesApi = {
  search: (q: OpportunityQuery) =>
    api.get<PagedResult<Opportunity>>('/opportunities', { params: q }).then((r) => r.data),
  summary: (q: OpportunityQuery) =>
    api.get<OpportunitySummary>('/opportunities/summary', { params: q }).then((r) => r.data),
  owners: () => api.get<OpportunityOwner[]>('/opportunities/owners').then((r) => r.data),
  create: (body: OpportunityUpsert) => api.post<Opportunity>('/opportunities', body).then((r) => r.data),
  update: (id: string, body: OpportunityUpsert) =>
    api.put<Opportunity>(`/opportunities/${id}`, body).then((r) => r.data),
  remove: (id: string) => api.delete(`/opportunities/${id}`),
}
