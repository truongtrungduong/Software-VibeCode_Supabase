import { App, Col, Form, Input, Modal, Row, Select, Switch } from 'antd'
import { useEffect, useState } from 'react'
import { applyFormErrors, getErrorMessage } from '../api/client'
import { usersApi } from '../api/services'
import type { User, UserUpsert } from '../api/types'
import { MESSAGES, PATTERNS, ROLE_LABEL, toOptions } from '../constants'

interface Props {
  open: boolean
  user: User | null
  isSelf: boolean
  onClose: () => void
  onSaved: () => void
}

export default function UserFormModal({ open, user, isSelf, onClose, onSaved }: Props) {
  const [form] = Form.useForm<UserUpsert>()
  const [saving, setSaving] = useState(false)
  const { message } = App.useApp()

  useEffect(() => {
    if (!open) return
    form.resetFields()
    form.setFieldsValue(user ?? { role: 'Staff', isActive: true })
  }, [open, user, form])

  const submit = async () => {
    const v = await form.validateFields()
    setSaving(true)
    try {
      if (user) await usersApi.update(user.id, v)
      else await usersApi.create(v)
      message.success(user ? 'Đã cập nhật người dùng.' : `Đã tạo người dùng ${v.username}.`)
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
      title={user ? `Sửa người dùng ${user.username}` : 'Thêm người dùng'}
      open={open}
      onOk={submit}
      onCancel={onClose}
      okText="Lưu"
      cancelText="Hủy"
      confirmLoading={saving}
      width={640}
      forceRender
    >
      <Form form={form} layout="vertical">
        <Row gutter={16}>
          <Col xs={24} md={12}>
            <Form.Item
              name="username"
              label="Tên đăng nhập"
              rules={user ? [] : [{ required: true, message: 'Vui lòng nhập tên đăng nhập.' }, { pattern: PATTERNS.username, message: MESSAGES.username }]}
            >
              <Input disabled={!!user} autoComplete="off" />
            </Form.Item>
          </Col>
          {!user && (
            <Col xs={24} md={12}>
              <Form.Item
                name="password"
                label="Mật khẩu"
                rules={[{ required: true, message: 'Vui lòng nhập mật khẩu.' }, { pattern: PATTERNS.password, message: MESSAGES.password }]}
              >
                <Input.Password autoComplete="new-password" />
              </Form.Item>
            </Col>
          )}
          <Col xs={24} md={12}>
            <Form.Item name="fullName" label="Họ và tên" rules={[{ required: true, whitespace: true, message: 'Vui lòng nhập họ tên.' }, { max: 100 }]}>
              <Input />
            </Form.Item>
          </Col>
          <Col xs={24} md={12}>
            <Form.Item
              name="email"
              label="Email"
              rules={[{ required: true, message: 'Vui lòng nhập email.' }, { type: 'email', message: 'Email không hợp lệ.' }]}
            >
              <Input />
            </Form.Item>
          </Col>
          <Col xs={24} md={12}>
            <Form.Item name="phone" label="Số điện thoại" rules={[{ pattern: PATTERNS.phone, message: MESSAGES.phone }]}>
              <Input />
            </Form.Item>
          </Col>
          <Col xs={24} md={6}>
            <Form.Item name="role" label="Vai trò" rules={[{ required: true }]}>
              <Select options={toOptions(ROLE_LABEL)} disabled={isSelf} />
            </Form.Item>
          </Col>
          <Col xs={24} md={6}>
            <Form.Item name="isActive" label="Hoạt động" valuePropName="checked">
              <Switch disabled={isSelf} />
            </Form.Item>
          </Col>
        </Row>
      </Form>
    </Modal>
  )
}
