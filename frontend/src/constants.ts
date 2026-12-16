import type { CustomerSource, CustomerStatus, CustomerType, Gender, OpportunityStage, UserRole } from './api/types'

/** 34 tỉnh, thành phố trực thuộc trung ương (từ 01/7/2025). */
export const PROVINCES = [
  'Hà Nội', 'TP. Hồ Chí Minh', 'Hải Phòng', 'Đà Nẵng', 'Cần Thơ', 'Huế',
  'An Giang', 'Bắc Ninh', 'Cà Mau', 'Cao Bằng', 'Đắk Lắk', 'Điện Biên', 'Đồng Nai', 'Đồng Tháp',
  'Gia Lai', 'Hà Tĩnh', 'Hưng Yên', 'Khánh Hòa', 'Lai Châu', 'Lâm Đồng', 'Lạng Sơn', 'Lào Cai',
  'Nghệ An', 'Ninh Bình', 'Phú Thọ', 'Quảng Ngãi', 'Quảng Ninh', 'Quảng Trị', 'Sơn La', 'Tây Ninh',
  'Thái Nguyên', 'Thanh Hóa', 'Tuyên Quang', 'Vĩnh Long',
]

export const ROLE_LABEL: Record<UserRole, string> = { Admin: 'Quản trị viên', Staff: 'Nhân viên' }

export const CUSTOMER_TYPE_LABEL: Record<CustomerType, string> = {
  Individual: 'Cá nhân',
  Business: 'Doanh nghiệp',
}

export const GENDER_LABEL: Record<Gender, string> = { Male: 'Nam', Female: 'Nữ', Other: 'Khác' }

export const STATUS_LABEL: Record<CustomerStatus, { text: string; color: string }> = {
  Active: { text: 'Đang giao dịch', color: 'green' },
  Potential: { text: 'Tiềm năng', color: 'blue' },
  Inactive: { text: 'Ngừng giao dịch', color: 'default' },
}

export const SOURCE_LABEL: Record<CustomerSource, string> = {
  Website: 'Website',
  Referral: 'Giới thiệu',
  Event: 'Sự kiện',
  Other: 'Khác',
}

export const STAGE_LABEL: Record<OpportunityStage, { text: string; color: string }> = {
  New: { text: 'Mới', color: 'default' },
  Qualified: { text: 'Đã xác định nhu cầu', color: 'cyan' },
  Proposal: { text: 'Đã gửi báo giá', color: 'blue' },
  Negotiation: { text: 'Đang đàm phán', color: 'gold' },
  Won: { text: 'Thành công', color: 'green' },
  Lost: { text: 'Thất bại', color: 'red' },
}

/** Xác suất mặc định theo giai đoạn, đồng bộ với back-end. Won/Lost luôn là 100/0. */
export const STAGE_PROBABILITY: Record<OpportunityStage, number> = {
  New: 10,
  Qualified: 25,
  Proposal: 50,
  Negotiation: 75,
  Won: 100,
  Lost: 0,
}

export const isClosedStage = (s: OpportunityStage | undefined) => s === 'Won' || s === 'Lost'

const VND = new Intl.NumberFormat('vi-VN')
export const formatVnd = (v: number) => `${VND.format(v)} ₫`

export const toOptions = <K extends string>(map: Record<K, string | { text: string }>) =>
  (Object.keys(map) as K[]).map((value) => {
    const v = map[value]
    return { value, label: typeof v === 'string' ? v : v.text }
  })

/** Quy tắc nhập liệu, đồng bộ với back-end. */
export const PATTERNS = {
  username: /^[a-zA-Z0-9_.]{3,50}$/,
  password: /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d).{8,100}$/,
  phone: /^(0|\+84)\d{9,10}$/,
  taxCode: /^\d{10}(-\d{3})?$/,
  idNumber: /^\d{12}$/,
}

export const MESSAGES = {
  username: 'Tên đăng nhập 3–50 ký tự, chỉ gồm chữ, số, dấu _ hoặc dấu chấm.',
  password: 'Mật khẩu tối thiểu 8 ký tự, gồm chữ hoa, chữ thường và chữ số.',
  phone: 'Số điện thoại không hợp lệ (bắt đầu bằng 0 hoặc +84, 10–11 chữ số).',
  taxCode: 'Mã số thuế gồm 10 chữ số hoặc 10 chữ số kèm -XXX.',
  idNumber: 'Số CCCD gồm 12 chữ số.',
}

export const DATE_FORMAT = 'DD/MM/YYYY'
export const DATETIME_FORMAT = 'DD/MM/YYYY HH:mm'
