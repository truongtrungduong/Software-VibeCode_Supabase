import { DeleteOutlined, EditOutlined, KeyOutlined, PlusOutlined, ReloadOutlined } from '@ant-design/icons'
import { App, Button, Card, Flex, Input, Popconfirm, Select, Switch, Table, Tag, Tooltip } from 'antd'
import type { TableProps } from 'antd'
import dayjs from 'dayjs'
import { useCallback, useEffect, useState } from 'react'
import { getErrorMessage } from '../api/client'
import { usersApi } from '../api/services'
import type { PagedResult, User, UserQuery } from '../api/types'
import { useAuth } from '../auth/AuthContext'
import { DATETIME_FORMAT, ROLE_LABEL, toOptions } from '../constants'
import ResetPasswordModal from './ResetPasswordModal'
import UserFormModal from './UserFormModal'

export default function UsersPage() {
  const { message } = App.useApp()
  const { user: me } = useAuth()
  const [query, setQuery] = useState<UserQuery>({ page: 1, pageSize: 10 })
  const [data, setData] = useState<PagedResult<User> | null>(null)
  const [loading, setLoading] = useState(false)
  const [editing, setEditing] = useState<User | null>(null)
  const [formOpen, setFormOpen] = useState(false)
  const [resetting, setResetting] = useState<User | null>(null)

  const load = useCallback(async () => {
    setLoading(true)
    try {
      setData(await usersApi.search(query))
    } catch (err) {
      message.error(getErrorMessage(err))
    } finally {
      setLoading(false)
    }
  }, [query, message])

  useEffect(() => {
    load()
  }, [load])

  const update = (patch: Partial<UserQuery>) => setQuery((q) => ({ ...q, page: 1, ...patch }))

  const run = async (action: () => Promise<unknown>, success: string) => {
    try {
      await action()
      message.success(success)
      load()
    } catch (err) {
      message.error(getErrorMessage(err))
    }
  }

  const columns: TableProps<User>['columns'] = [
    { title: 'Tên đăng nhập', dataIndex: 'username', key: 'username', sorter: true },
    { title: 'Họ và tên', dataIndex: 'fullName', key: 'fullName', sorter: true },
    { title: 'Email', dataIndex: 'email', ellipsis: true },
    { title: 'Điện thoại', dataIndex: 'phone', render: (p) => p ?? '—' },
    {
      title: 'Vai trò',
      dataIndex: 'role',
      width: 140,
      render: (r: User['role']) => <Tag color={r === 'Admin' ? 'gold' : 'blue'}>{ROLE_LABEL[r]}</Tag>,
    },
    {
      title: 'Hoạt động',
      dataIndex: 'isActive',
      width: 110,
      render: (active: boolean, u) => (
        <Switch
          checked={active}
          disabled={u.id === me?.id}
          onChange={(v) => run(() => usersApi.setStatus(u.id, v), v ? `Đã mở khóa ${u.username}.` : `Đã khóa ${u.username}.`)}
        />
      ),
    },
    {
      title: 'Đăng nhập gần nhất',
      dataIndex: 'lastLoginAt',
      key: 'lastLoginAt',
      width: 170,
      sorter: true,
      render: (d: string | null) => (d ? dayjs(d).format(DATETIME_FORMAT) : 'Chưa đăng nhập'),
    },
    {
      title: 'Thao tác',
      key: 'actions',
      width: 130,
      fixed: 'right',
      render: (_, u) => (
        <Flex gap={4}>
          <Tooltip title="Sửa">
            <Button
              type="text"
              icon={<EditOutlined />}
              onClick={() => {
                setEditing(u)
                setFormOpen(true)
              }}
            />
          </Tooltip>
          <Tooltip title="Đặt lại mật khẩu">
            <Button type="text" icon={<KeyOutlined />} onClick={() => setResetting(u)} />
          </Tooltip>
          <Popconfirm
            title="Xóa người dùng"
            description={`Bạn chắc chắn muốn xóa ${u.username}?`}
            okText="Xóa"
            cancelText="Hủy"
            okButtonProps={{ danger: true }}
            disabled={u.id === me?.id}
            onConfirm={() => run(() => usersApi.remove(u.id), `Đã xóa ${u.username}.`)}
          >
            <Tooltip title={u.id === me?.id ? 'Không thể xóa chính mình' : 'Xóa'}>
              <Button type="text" danger icon={<DeleteOutlined />} disabled={u.id === me?.id} />
            </Tooltip>
          </Popconfirm>
        </Flex>
      ),
    },
  ]

  return (
    <Card
      title="Danh sách người dùng"
      extra={
        <Button
          type="primary"
          icon={<PlusOutlined />}
          onClick={() => {
            setEditing(null)
            setFormOpen(true)
          }}
        >
          Thêm người dùng
        </Button>
      }
    >
      <Flex wrap gap={12} style={{ marginBottom: 16 }}>
        <Input.Search
          placeholder="Tìm theo tên đăng nhập, họ tên, email"
          allowClear
          style={{ width: 320 }}
          onSearch={(search) => update({ search: search || undefined })}
        />
        <Select
          placeholder="Vai trò"
          allowClear
          style={{ width: 160 }}
          options={toOptions(ROLE_LABEL)}
          onChange={(role) => update({ role })}
        />
        <Select
          placeholder="Trạng thái"
          allowClear
          style={{ width: 160 }}
          options={[
            { value: true, label: 'Đang hoạt động' },
            { value: false, label: 'Đã khóa' },
          ]}
          onChange={(isActive) => update({ isActive })}
        />
        <Tooltip title="Tải lại">
          <Button icon={<ReloadOutlined />} onClick={load} />
        </Tooltip>
      </Flex>

      <Table<User>
        rowKey="id"
        size="middle"
        loading={loading}
        columns={columns}
        dataSource={data?.items}
        scroll={{ x: 1100 }}
        pagination={{
          current: query.page,
          pageSize: query.pageSize,
          total: data?.totalCount,
          showSizeChanger: true,
          showTotal: (t) => `Tổng ${t} người dùng`,
        }}
        onChange={(p, _f, sorter) => {
          const s = Array.isArray(sorter) ? sorter[0] : sorter
          setQuery((q) => ({
            ...q,
            page: p.current,
            pageSize: p.pageSize,
            sortBy: s.order ? String(s.columnKey) : undefined,
            sortDir: s.order === 'ascend' ? 'asc' : s.order === 'descend' ? 'desc' : undefined,
          }))
        }}
      />

      <UserFormModal
        open={formOpen}
        user={editing}
        isSelf={!!editing && editing.id === me?.id}
        onClose={() => setFormOpen(false)}
        onSaved={() => {
          setFormOpen(false)
          load()
        }}
      />
      <ResetPasswordModal user={resetting} onClose={() => setResetting(null)} />
    </Card>
  )
}
