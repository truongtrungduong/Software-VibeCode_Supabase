import { App, Col, DatePicker, Form, Input, InputNumber, Modal, Row, Select } from 'antd'
import dayjs, { type Dayjs } from 'dayjs'
import { useEffect, useRef, useState } from 'react'
import { applyFormErrors, getErrorMessage } from '../api/client'
import { customersApi, opportunitiesApi } from '../api/services'
import type { Opportunity, OpportunityOwner, OpportunityStage, OpportunityUpsert } from '../api/types'
import { useAuth } from '../auth/AuthContext'
import { DATE_FORMAT, isClosedStage, STAGE_LABEL, STAGE_PROBABILITY, toOptions } from '../constants'

type FormValues = Omit<OpportunityUpsert, 'expectedCloseDate'> & { expectedCloseDate: Dayjs }
type Option = { value: string; label: string }

interface Props {
  open: boolean
  opportunity: Opportunity | null
  owners: OpportunityOwner[]
  onClose: () => void
  onSaved: () => void
}

const MAX_VALUE = 999_999_999_999_999

export default function OpportunityFormModal({ open, opportunity, owners, onClose, onSaved }: Props) {
  const [form] = Form.useForm<FormValues>()
  const [saving, setSaving] = useState(false)
  const [customers, setCustomers] = useState<Option[]>([])
  const [searching, setSearching] = useState(false)
  const searchTimer = useRef<number | undefined>(undefined)
  const searchSeq = useRef(0)
  const { message } = App.useApp()
  const { user } = useAuth()
  const stage = Form.useWatch('stage', form)

  const searchCustomers = async (search?: string) => {
    const seq = ++searchSeq.current
    setSearching(true)
    try {
      const r = await customersApi.search({ search: search || undefined, pageSize: 20 })
      // Bỏ qua kết quả của lần tìm cũ trả về muộn.
      if (seq === searchSeq.current) {
        setCustomers(r.items.map((c) => ({ value: c.id, label: `${c.customerCode} – ${c.fullName}` })))
      }
    } catch (err) {
      if (seq === searchSeq.current) message.error(getErrorMessage(err))
    } finally {
      if (seq === searchSeq.current) setSearching(false)
    }
  }

  useEffect(() => {
    if (!open) return
    form.resetFields()
    if (opportunity) {
      form.setFieldsValue({ ...opportunity, expectedCloseDate: dayjs(opportunity.expectedCloseDate) })
    } else {
      form.setFieldsValue({ stage: 'New', probability: STAGE_PROBABILITY.New, ownerId: user?.id })
    }
  }, [open, opportunity, form, user?.id])

  // Luôn có khách hàng hiện tại trong danh sách để ô chọn hiển thị tên thay vì id.
  const customerOptions =
    opportunity && !customers.some((c) => c.value === opportunity.customerId)
      ? [{ value: opportunity.customerId, label: `${opportunity.customerCode} – ${opportunity.customerName}` }, ...customers]
      : customers
  const ownerOptions = owners
    .filter((o) => o.isActive || o.id === opportunity?.ownerId)
    .map((o) => ({ value: o.id, label: o.isActive ? o.fullName : `${o.fullName} (đã khóa)` }))

  const submit = async () => {
    const v = await form.validateFields().catch(() => null) // lỗi đã hiển thị dưới từng ô nhập
    if (!v) return
    const body: OpportunityUpsert = {
      ...v,
      ownerId: v.ownerId ?? null,
      expectedCloseDate: v.expectedCloseDate.format('YYYY-MM-DD'),
    }
    setSaving(true)
    try {
      const saved = opportunity
        ? await opportunitiesApi.update(opportunity.id, body)
        : await opportunitiesApi.create(body)
      message.success(opportunity ? 'Đã cập nhật cơ hội.' : `Đã thêm cơ hội ${saved.opportunityCode}.`)
      onSaved()
    } catch (err) {
      if (applyFormErrors(form, err)) message.error('Vui lòng kiểm tra lại dữ liệu.')
      else message.error(getErrorMessage(err))
    } finally {
      setSaving(false)
    }
  }

  return (
    <Modal
      title={opportunity ? `Sửa cơ hội ${opportunity.opportunityCode}` : 'Thêm cơ hội kinh doanh'}
      open={open}
      onOk={submit}
      onCancel={onClose}
      okText="Lưu"
      cancelText="Hủy"
      confirmLoading={saving}
      width={760}
      forceRender
    >
      <Form form={form} layout="vertical">
        <Form.Item
          name="name"
          label="Tên cơ hội"
          rules={[
            { required: true, whitespace: true, message: 'Vui lòng nhập tên cơ hội.' },
            { max: 200, message: 'Tên cơ hội tối đa 200 ký tự.' },
          ]}
        >
          <Input placeholder="Ví dụ: Cung cấp phần mềm quản lý kho" />
        </Form.Item>
        <Row gutter={16}>
          <Col xs={24} md={14}>
            <Form.Item
              name="customerId"
              label="Khách hàng"
              rules={[{ required: true, message: 'Vui lòng chọn khách hàng.' }]}
            >
              <Select
                placeholder="Gõ để tìm theo mã, tên, SĐT, MST"
                showSearch={{
                  filterOption: false,
                  onSearch: (s) => {
                    window.clearTimeout(searchTimer.current)
                    searchTimer.current = window.setTimeout(() => searchCustomers(s), 300)
                  },
                }}
                onOpenChange={(o) => o && searchCustomers()}
                loading={searching}
                notFoundContent={searching ? 'Đang tìm...' : 'Không có khách hàng phù hợp'}
                options={customerOptions}
              />
            </Form.Item>
          </Col>
          <Col xs={24} md={10}>
            <Form.Item name="ownerId" label="Người phụ trách">
              <Select allowClear showSearch={{ optionFilterProp: 'label' }} options={ownerOptions} />
            </Form.Item>
          </Col>
          <Col xs={24} md={14}>
            <Form.Item
              name="value"
              label="Giá trị dự kiến (VND)"
              rules={[{ required: true, message: 'Vui lòng nhập giá trị dự kiến.' }]}
            >
              <InputNumber<number>
                style={{ width: '100%' }}
                min={0}
                max={MAX_VALUE}
                precision={0}
                step={1_000_000}
                formatter={(v) => `${v ?? ''}`.replace(/\B(?=(\d{3})+(?!\d))/g, '.')}
                parser={(v) => (v ? Number(v.replace(/\D/g, '')) : 0)}
              />
            </Form.Item>
          </Col>
          <Col xs={24} md={10}>
            <Form.Item
              name="expectedCloseDate"
              label="Ngày dự kiến chốt"
              rules={[{ required: true, message: 'Vui lòng chọn ngày dự kiến chốt.' }]}
            >
              <DatePicker format={DATE_FORMAT} style={{ width: '100%' }} />
            </Form.Item>
          </Col>
          <Col xs={24} md={14}>
            <Form.Item name="stage" label="Giai đoạn">
              <Select
                options={toOptions(STAGE_LABEL)}
                onChange={(s: OpportunityStage) => form.setFieldValue('probability', STAGE_PROBABILITY[s])}
              />
            </Form.Item>
          </Col>
          <Col xs={24} md={10}>
            <Form.Item
              name="probability"
              label="Xác suất thành công (%)"
              rules={[{ required: true, message: 'Vui lòng nhập xác suất.' }]}
            >
              <InputNumber style={{ width: '100%' }} min={0} max={100} precision={0} disabled={isClosedStage(stage)} />
            </Form.Item>
          </Col>
        </Row>
        {stage === 'Lost' && (
          <Form.Item
            name="lostReason"
            label="Lý do thất bại"
            rules={[{ required: true, whitespace: true, message: 'Vui lòng nhập lý do thất bại.' }]}
          >
            <Input.TextArea rows={2} showCount maxLength={500} />
          </Form.Item>
        )}
        <Form.Item name="notes" label="Ghi chú">
          <Input.TextArea rows={3} showCount maxLength={1000} />
        </Form.Item>
      </Form>
    </Modal>
  )
}
