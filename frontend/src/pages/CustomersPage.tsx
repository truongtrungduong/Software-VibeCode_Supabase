import { DeleteOutlined, EditOutlined, EyeOutlined, PlusOutlined, ReloadOutlined } from '@ant-design/icons'
import { App, Button, Card, Flex, Input, Popconfirm, Select, Table, Tag, Tooltip, Typography } from 'antd'
import type { TableProps } from 'antd'
import dayjs from 'dayjs'
import { useCallback, useEffect, useState } from 'react'
import { getErrorMessage } from '../api/client'
import { customersApi } from '../api/services'
import type { Customer, CustomerQuery, PagedResult } from '../api/types'
import { CUSTOMER_TYPE_LABEL, DATETIME_FORMAT, PROVINCES, STATUS_LABEL, toOptions } from '../constants'
import CustomerDetailDrawer from './CustomerDetailDrawer'
import CustomerFormModal from './CustomerFormModal'

const SORTABLE: Record<string, string> = {
  customerCode: 'customerCode',
  fullName: 'fullName',
  province: 'province',
  createdAt: 'createdAt',
}

export default function CustomersPage() {
  const { message } = App.useApp()
  const [query, setQuery] = useState<CustomerQuery>({ page: 1, pageSize: 10 })
  const [data, setData] = useState<PagedResult<Customer> | null>(null)
  const [loading, setLoading] = useState(false)
  const [editing, setEditing] = useState<Customer | null>(null)
  const [formOpen, setFormOpen] = useState(false)
  const [viewing, setViewing] = useState<Customer | null>(null)

  const load = useCallback(async () => {
    setLoading(true)
    try {
      setData(await customersApi.search(query))
    } catch (err) {
      message.error(getErrorMessage(err))
    } finally {
      setLoading(false)
    }
  }, [query, message])

  useEffect(() => {
    load()
  }, [load])

  const update = (patch: Partial<CustomerQuery>) => setQuery((q) => ({ ...q, page: 1, ...patch }))

  const remove = async (c: Customer) => {
    try {
      await customersApi.remove(c.id)
      message.success(`Đã xóa khách hàng ${c.customerCode}.`)
      // Lùi về trang trước nếu xóa bản ghi cuối cùng của trang.
      if (data && data.items.length === 1 && (query.page ?? 1) > 1) setQuery((q) => ({ ...q, page: (q.page ?? 2) - 1 }))
      else load()
    } catch (err) {
      message.error(getErrorMessage(err))
    }
  }

  const columns: TableProps<Customer>['columns'] = [
    { title: 'Mã KH', dataIndex: 'customerCode', key: 'customerCode', width: 110, sorter: true },
    {
      title: 'Tên khách hàng',
      dataIndex: 'fullName',
      key: 'fullName',
      sorter: true,
      render: (name: string, c) => (
        <Flex vertical>
          <Typography.Link onClick={() => setViewing(c)}>{name}</Typography.Link>
          {c.taxCode && <Typography.Text type="secondary" style={{ fontSize: 12 }}>MST: {c.taxCode}</Typography.Text>}
        </Flex>
      ),
    },
    {
      title: 'Loại',
      dataIndex: 'customerType',
      width: 120,
      render: (t: Customer['customerType']) => (
        <Tag color={t === 'Business' ? 'purple' : 'cyan'}>{CUSTOMER_TYPE_LABEL[t]}</Tag>
      ),
    },
    { title: 'Điện thoại', dataIndex: 'phone', width: 130 },
    { title: 'Email', dataIndex: 'email', ellipsis: true, render: (e: string | null) => e ?? '—' },
    { title: 'Tỉnh/Thành', dataIndex: 'province', key: 'province', width: 150, sorter: true, render: (p) => p ?? '—' },
    {
      title: 'Trạng thái',
      dataIndex: 'status',
      width: 150,
      render: (s: Customer['status']) => <Tag color={STATUS_LABEL[s].color}>{STATUS_LABEL[s].text}</Tag>,
    },
    {
      title: 'Ngày tạo',
      dataIndex: 'createdAt',
      key: 'createdAt',
      width: 150,
      sorter: true,
      render: (d: string) => dayjs(d).format(DATETIME_FORMAT),
    },
    {
      title: 'Thao tác',
      key: 'actions',
      width: 130,
      fixed: 'right',
      render: (_, c) => (
        <Flex gap={4}>
          <Tooltip title="Xem">
            <Button type="text" icon={<EyeOutlined />} onClick={() => setViewing(c)} />
          </Tooltip>
          <Tooltip title="Sửa">
            <Button
              type="text"
              icon={<EditOutlined />}
              onClick={() => {
                setEditing(c)
                setFormOpen(true)
              }}
            />
          </Tooltip>
          <Popconfirm
            title="Xóa khách hàng"
            description={`Bạn chắc chắn muốn xóa ${c.fullName}?`}
            okText="Xóa"
            cancelText="Hủy"
            okButtonProps={{ danger: true }}
            onConfirm={() => remove(c)}
          >
            <Tooltip title="Xóa">
              <Button type="text" danger icon={<DeleteOutlined />} />
            </Tooltip>
          </Popconfirm>
        </Flex>
      ),
    },
  ]

  return (
    <Card
      title="Danh sách khách hàng"
      extra={
        <Button
          type="primary"
          icon={<PlusOutlined />}
          onClick={() => {
            setEditing(null)
            setFormOpen(true)
          }}
        >
          Thêm khách hàng
        </Button>
      }
    >
      <Flex wrap gap={12} style={{ marginBottom: 16 }}>
        <Input.Search
          placeholder="Tìm theo mã, tên, SĐT, email, MST"
          allowClear
          style={{ width: 320 }}
          onSearch={(search) => update({ search: search || undefined })}
        />
        <Select
          placeholder="Loại khách hàng"
          allowClear
          style={{ width: 170 }}
          options={toOptions(CUSTOMER_TYPE_LABEL)}
          onChange={(customerType) => update({ customerType })}
        />
        <Select
          placeholder="Trạng thái"
          allowClear
          style={{ width: 170 }}
          options={toOptions(STATUS_LABEL)}
          onChange={(status) => update({ status })}
        />
        <Select
          placeholder="Tỉnh/Thành phố"
          allowClear
          showSearch
          style={{ width: 200 }}
          options={PROVINCES.map((p) => ({ value: p, label: p }))}
          onChange={(province) => update({ province })}
        />
        <Tooltip title="Tải lại">
          <Button icon={<ReloadOutlined />} onClick={load} />
        </Tooltip>
      </Flex>

      <Table<Customer>
        rowKey="id"
        size="middle"
        loading={loading}
        columns={columns}
        dataSource={data?.items}
        scroll={{ x: 1200 }}
        pagination={{
          current: query.page,
          pageSize: query.pageSize,
          total: data?.totalCount,
          showSizeChanger: true,
          showTotal: (t) => `Tổng ${t} khách hàng`,
        }}
        onChange={(p, _f, sorter) => {
          const s = Array.isArray(sorter) ? sorter[0] : sorter
          setQuery((q) => ({
            ...q,
            page: p.current,
            pageSize: p.pageSize,
            sortBy: s.order ? SORTABLE[String(s.columnKey)] : undefined,
            sortDir: s.order === 'ascend' ? 'asc' : s.order === 'descend' ? 'desc' : undefined,
          }))
        }}
      />

      <CustomerFormModal
        open={formOpen}
        customer={editing}
        onClose={() => setFormOpen(false)}
        onSaved={() => {
          setFormOpen(false)
          load()
        }}
      />
      <CustomerDetailDrawer customer={viewing} onClose={() => setViewing(null)} />
    </Card>
  )
}
