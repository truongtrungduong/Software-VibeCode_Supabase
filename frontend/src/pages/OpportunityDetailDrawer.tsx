import { Descriptions, Drawer, Tag } from 'antd'
import dayjs from 'dayjs'
import type { Opportunity } from '../api/types'
import { DATE_FORMAT, DATETIME_FORMAT, formatVnd, STAGE_LABEL } from '../constants'

const fmt = (d: string | null, f: string) => (d ? dayjs(d).format(f) : '—')
const val = (v: string | null | undefined) => v || '—'

interface Props {
  opportunity: Opportunity | null
  onClose: () => void
}

export default function OpportunityDetailDrawer({ opportunity: o, onClose }: Props) {
  return (
    <Drawer title={o ? `${o.opportunityCode} – ${o.name}` : ''} open={!!o} onClose={onClose} size="large">
      {o && (
        <Descriptions column={1} bordered size="small" styles={{ label: { width: 170 } }}>
          <Descriptions.Item label="Mã cơ hội">{o.opportunityCode}</Descriptions.Item>
          <Descriptions.Item label="Tên cơ hội">{o.name}</Descriptions.Item>
          <Descriptions.Item label="Khách hàng">
            {o.customerCode} – {o.customerName}
          </Descriptions.Item>
          <Descriptions.Item label="Người phụ trách">{val(o.ownerName)}</Descriptions.Item>
          <Descriptions.Item label="Giai đoạn">
            <Tag color={STAGE_LABEL[o.stage].color}>{STAGE_LABEL[o.stage].text}</Tag>
          </Descriptions.Item>
          {o.stage === 'Lost' && <Descriptions.Item label="Lý do thất bại">{val(o.lostReason)}</Descriptions.Item>}
          <Descriptions.Item label="Giá trị dự kiến">{formatVnd(o.value)}</Descriptions.Item>
          <Descriptions.Item label="Xác suất thành công">{o.probability}%</Descriptions.Item>
          <Descriptions.Item label="Ngày dự kiến chốt">{fmt(o.expectedCloseDate, DATE_FORMAT)}</Descriptions.Item>
          <Descriptions.Item label="Đóng lúc">{fmt(o.closedAt, DATETIME_FORMAT)}</Descriptions.Item>
          <Descriptions.Item label="Ghi chú">
            <span style={{ whiteSpace: 'pre-wrap' }}>{val(o.notes)}</span>
          </Descriptions.Item>
          <Descriptions.Item label="Tạo lúc">
            {fmt(o.createdAt, DATETIME_FORMAT)} bởi {val(o.createdBy)}
          </Descriptions.Item>
          <Descriptions.Item label="Cập nhật lúc">
            {fmt(o.updatedAt, DATETIME_FORMAT)} bởi {val(o.updatedBy)}
          </Descriptions.Item>
        </Descriptions>
      )}
    </Drawer>
  )
}
