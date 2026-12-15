export type UserRole = 'Admin' | 'Staff'
export type CustomerType = 'Individual' | 'Business'
export type Gender = 'Male' | 'Female' | 'Other'
export type CustomerStatus = 'Active' | 'Inactive' | 'Potential'
export type CustomerSource = 'Website' | 'Referral' | 'Event' | 'Other'

export interface PagedResult<T> {
  items: T[]
  page: number
  pageSize: number
  totalCount: number
  totalPages: number
}

export interface PagedQuery {
  page?: number
  pageSize?: number
  search?: string
  sortBy?: string
  sortDir?: 'asc' | 'desc'
}

export interface User {
  id: string
  username: string
  fullName: string
  email: string
  phone: string | null
  role: UserRole
  isActive: boolean
  lastLoginAt: string | null
  createdAt: string
  updatedAt: string
}

export interface UserQuery extends PagedQuery {
  role?: UserRole
  isActive?: boolean
}

export interface UserUpsert {
  username?: string
  password?: string
  fullName: string
  email: string
  phone?: string | null
  role: UserRole
  isActive: boolean
}

export interface LoginResponse {
  accessToken: string
  expiresAt: string
  user: User
}

export interface Customer {
  id: string
  customerCode: string
  customerType: CustomerType
  fullName: string
  taxCode: string | null
  idNumber: string | null
  gender: Gender | null
  dateOfBirth: string | null
  email: string | null
  phone: string
  address: string | null
  ward: string | null
  province: string | null
  contactPerson: string | null
  source: CustomerSource
  status: CustomerStatus
  notes: string | null
  createdAt: string
  createdBy: string | null
  updatedAt: string
  updatedBy: string | null
}

export interface CustomerQuery extends PagedQuery {
  customerType?: CustomerType
  status?: CustomerStatus
  province?: string
}

export type CustomerUpsert = Omit<
  Customer,
  'id' | 'customerCode' | 'createdAt' | 'createdBy' | 'updatedAt' | 'updatedBy'
>
