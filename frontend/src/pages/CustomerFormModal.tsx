import { App, Col, DatePicker, Divider, Form, Input, Modal, Radio, Row, Select } from 'antd'
import dayjs, { type Dayjs } from 'dayjs'
import { useEffect, useState } from 'react'
import { applyFormErrors, getErrorMessage } from '../api/client'
import { customersApi } from '../api/services'
import type { Customer, CustomerUpsert } from '../api/types'
import {
  CUSTOMER_TYPE_LABEL, DATE_FORMAT, GENDER_LABEL, MESSAGES, PATTERNS, PROVINCES, SOURCE_LABEL, STATUS_LABEL, toOptions,
} from '../constants'

type FormValues = Omit<CustomerUpsert, 'dateOfBirth'> & { dateOfBirth?: Dayjs | null }

interface Props {
  open: boolean
  customer: Customer | null
  onClose: () => void
  onSaved: (c: Customer) => void
}

const DEFAULTS: Partial<FormValues> = { customerType: 'Individual', status: 'Active', source: 'Other' }

export default function CustomerFormModal({ open, customer, onClose, onSaved }: Props) {
  const [form] = Form.useForm<FormValues>()
  const [saving, setSaving] = useState(false)
  const { message } = App.useApp()
  const type = Form.useWatch('customerType', form)
  const isBusiness = type === 'Business'

  useEffect(() => {
    if (!open) return
    form.resetFields()
    form.setFieldsValue(
      customer ? { ...customer, dateOfBirth: customer.dateOfBirth ? dayjs(customer.dateOfBirth) : null } : DEFAULTS,
    )
  }, [open, customer, form])

  const submit = async () => {
    const v = await form.validateFields()
    const body: CustomerUpsert = {
      ...v,
      dateOfBirth: v.dateOfBirth ? v.dateOfBirth.format('YYYY-MM-DD') : null,
    }
    setSaving(true)
    try {
      const saved = customer ? await customersApi.update(customer.id, body) : await customersApi.create(body)
      message.success(customer ? 'Đã cập nhật khách hàng.' : `Đã thêm khách hàng ${saved.customerCode}.`)
      onSaved(saved)
    } catch (err) {
      if (applyFormErrors(form, err)) message.error('Vui lòng kiểm tra lại dữ liệu.')
      else message.error(getErrorMessage(err))
    } finally {
      setSaving(false)
    }
  }

  return (
    <Modal
      title={customer ? `Sửa khách hàng ${customer.customerCode}` : 'Thêm khách hàng'}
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
        <Form.Item name="customerType" label="Loại khách hàng">
          <Radio.Group options={toOptions(CUSTOMER_TYPE_LABEL)} optionType="button" buttonStyle="solid" />
        </Form.Item>
        <Row gutter={16}>
          <Col xs={24} md={16}>
            <Form.Item
              name="fullName"
              label={isBusiness ? 'Tên công ty' : 'Họ và tên'}
              rules={[{ required: true, whitespace: true, message: 'Vui lòng nhập tên khách hàng.' }, { max: 200 }]}
            >
              <Input />
            </Form.Item>
          </Col>
          <Col xs={24} md={8}>
            <Form.Item
              name="taxCode"
              label="Mã số thuế"
              rules={[{ required: isBusiness, message: 'Khách hàng doanh nghiệp bắt buộc có mã số thuế.' }, { pattern: PATTERNS.taxCode, message: MESSAGES.taxCode }]}
            >
              <Input placeholder="0101234567" />
            </Form.Item>
          </Col>
        </Row>

        {isBusiness ? (
          <Form.Item name="contactPerson" label="Người liên hệ" rules={[{ max: 100 }]}>
            <Input />
          </Form.Item>
        ) : (
          <Row gutter={16}>
            <Col xs={24} md={8}>
              <Form.Item name="gender" label="Giới tính">
                <Select allowClear options={toOptions(GENDER_LABEL)} />
              </Form.Item>
            </Col>
            <Col xs={24} md={8}>
              <Form.Item name="dateOfBirth" label="Ngày sinh">
                <DatePicker
                  format={DATE_FORMAT}
                  style={{ width: '100%' }}
                  disabledDate={(d) => d.isAfter(dayjs(), 'day')}
                />
              </Form.Item>
            </Col>
            <Col xs={24} md={8}>
              <Form.Item name="idNumber" label="Số CCCD" rules={[{ pattern: PATTERNS.idNumber, message: MESSAGES.idNumber }]}>
                <Input maxLength={12} />
              </Form.Item>
            </Col>
          </Row>
        )}

        <Divider titlePlacement="start" plain>
          Liên hệ & địa chỉ
        </Divider>
        <Row gutter={16}>
          <Col xs={24} md={12}>
            <Form.Item
              name="phone"
              label="Số điện thoại"
              rules={[{ required: true, message: 'Vui lòng nhập số điện thoại.' }, { pattern: PATTERNS.phone, message: MESSAGES.phone }]}
            >
              <Input placeholder="0901234567" />
            </Form.Item>
          </Col>
          <Col xs={24} md={12}>
            <Form.Item name="email" label="Email" rules={[{ type: 'email', message: 'Email không hợp lệ.' }]}>
              <Input />
            </Form.Item>
          </Col>
          <Col xs={24}>
            <Form.Item name="address" label="Địa chỉ (số nhà, đường)" rules={[{ max: 255 }]}>
              <Input />
            </Form.Item>
          </Col>
          <Col xs={24} md={12}>
            <Form.Item name="ward" label="Phường/Xã" rules={[{ max: 100 }]}>
              <Input />
            </Form.Item>
          </Col>
          <Col xs={24} md={12}>
            <Form.Item name="province" label="Tỉnh/Thành phố">
              <Select allowClear showSearch options={PROVINCES.map((p) => ({ value: p, label: p }))} />
            </Form.Item>
          </Col>
        </Row>

        <Divider titlePlacement="start" plain>
          Phân loại
        </Divider>
        <Row gutter={16}>
          <Col xs={24} md={12}>
            <Form.Item name="status" label="Trạng thái">
              <Select options={toOptions(STATUS_LABEL)} />
            </Form.Item>
          </Col>
          <Col xs={24} md={12}>
            <Form.Item name="source" label="Nguồn khách hàng">
              <Select options={toOptions(SOURCE_LABEL)} />
            </Form.Item>
          </Col>
        </Row>
        <Form.Item name="notes" label="Ghi chú" rules={[{ max: 1000 }]}>
          <Input.TextArea rows={3} showCount maxLength={1000} />
        </Form.Item>
      </Form>
    </Modal>
  )
}
