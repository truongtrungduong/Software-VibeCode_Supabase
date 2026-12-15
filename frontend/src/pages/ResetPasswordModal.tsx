import { App, Form, Input, Modal } from 'antd'
import { useState } from 'react'
import { getErrorMessage } from '../api/client'
import { usersApi } from '../api/services'
import type { User } from '../api/types'
import { MESSAGES, PATTERNS } from '../constants'

export default function ResetPasswordModal({ user, onClose }: { user: User | null; onClose: () => void }) {
  const [form] = Form.useForm<{ newPassword: string }>()
  const [saving, setSaving] = useState(false)
  const { message } = App.useApp()

  const submit = async () => {
    const { newPassword } = await form.validateFields()
    setSaving(true)
    try {
      await usersApi.resetPassword(user!.id, newPassword)
      message.success(`Đã đặt lại mật khẩu cho ${user!.username}.`)
      onClose()
    } catch (err) {
      message.error(getErrorMessage(err))
    } finally {
      setSaving(false)
    }
  }

  return (
    <Modal
      title={`Đặt lại mật khẩu – ${user?.username ?? ''}`}
      open={!!user}
      onOk={submit}
      onCancel={onClose}
      okText="Đặt lại"
      cancelText="Hủy"
      confirmLoading={saving}
      destroyOnHidden
    >
      <Form form={form} layout="vertical" preserve={false}>
        <Form.Item
          name="newPassword"
          label="Mật khẩu mới"
          rules={[{ required: true, message: 'Vui lòng nhập mật khẩu mới.' }, { pattern: PATTERNS.password, message: MESSAGES.password }]}
        >
          <Input.Password autoComplete="new-password" />
        </Form.Item>
      </Form>
    </Modal>
  )
}
