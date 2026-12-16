import { Descriptions, Divider, Drawer, Tag } from 'antd'
import dayjs from 'dayjs'
import type { Customer } from '../api/types'
import { CUSTOMER_TYPE_LABEL, DATE_FORMAT, DATETIME_FORMAT, GENDER_LABEL, SOURCE_LABEL, STATUS_LABEL } from '../constants'
import CustomerOpportunities from './CustomerOpportunities'

const fmt = (d: string | null, f: string) => (d ? dayjs(d).format(f) : '—')
const val = (v: string | null | undefined) => v || '—'

export default function CustomerDetailDrawer({ customer, onClose }: { customer: Customer | null; onClose: () => void }) {
  const c = customer
  const isBusiness = c?.customerType === 'Business'
  return (
    <Drawer title={c ? `${c.customerCode} – ${c.fullName}` : ''} open={!!c} onClose={onClose} size="large">
      {c && (
        <>
          <Descriptions column={1} bordered size="small" styles={{ label: { width: 170 } }}>
            <Descriptions.Item label="Mã khách hàng">{c.customerCode}</Descriptions.Item>
            <Descriptions.Item label="Loại">{CUSTOMER_TYPE_LABEL[c.customerType]}</Descriptions.Item>
            <Descriptions.Item label={isBusiness ? 'Tên công ty' : 'Họ và tên'}>{c.fullName}</Descriptions.Item>
            <Descriptions.Item label="Mã số thuế">{val(c.taxCode)}</Descriptions.Item>
            {isBusiness ? (
              <Descriptions.Item label="Người liên hệ">{val(c.contactPerson)}</Descriptions.Item>
            ) : (
              <>
                <Descriptions.Item label="Giới tính">{c.gender ? GENDER_LABEL[c.gender] : '—'}</Descriptions.Item>
                <Descriptions.Item label="Ngày sinh">{fmt(c.dateOfBirth, DATE_FORMAT)}</Descriptions.Item>
                <Descriptions.Item label="Số CCCD">{val(c.idNumber)}</Descriptions.Item>
              </>
            )}
            <Descriptions.Item label="Số điện thoại">{c.phone}</Descriptions.Item>
            <Descriptions.Item label="Email">{val(c.email)}</Descriptions.Item>
            <Descriptions.Item label="Địa chỉ">
              {[c.address, c.ward, c.province].filter(Boolean).join(', ') || '—'}
            </Descriptions.Item>
            <Descriptions.Item label="Trạng thái">
              <Tag color={STATUS_LABEL[c.status].color}>{STATUS_LABEL[c.status].text}</Tag>
            </Descriptions.Item>
            <Descriptions.Item label="Nguồn">{SOURCE_LABEL[c.source]}</Descriptions.Item>
            <Descriptions.Item label="Ghi chú">
              <span style={{ whiteSpace: 'pre-wrap' }}>{val(c.notes)}</span>
            </Descriptions.Item>
            <Descriptions.Item label="Tạo lúc">
              {fmt(c.createdAt, DATETIME_FORMAT)} bởi {val(c.createdBy)}
            </Descriptions.Item>
            <Descriptions.Item label="Cập nhật lúc">
              {fmt(c.updatedAt, DATETIME_FORMAT)} bởi {val(c.updatedBy)}
            </Descriptions.Item>
          </Descriptions>
          <Divider titlePlacement="start">Cơ hội kinh doanh</Divider>
          <CustomerOpportunities key={c.id} customerId={c.id} />
        </>
      )}
    </Drawer>
  )
}
