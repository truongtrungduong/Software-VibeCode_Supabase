import { DeleteOutlined, EditOutlined, EyeOutlined, PlusOutlined, ReloadOutlined } from '@ant-design/icons'
import {
  App, Button, Card, Col, Flex, Input, Popconfirm, Row, Select, Statistic, Table, Tag, Tooltip, Typography,
} from 'antd'
import type { TableProps } from 'antd'
import dayjs from 'dayjs'
import { useCallback, useEffect, useState } from 'react'
import { getErrorMessage } from '../api/client'
import { opportunitiesApi } from '../api/services'
import type { Opportunity, OpportunityOwner, OpportunityQuery, OpportunitySummary, PagedResult } from '../api/types'
import { DATE_FORMAT, formatVnd, isClosedStage, STAGE_LABEL, toOptions } from '../constants'
import OpportunityDetailDrawer from './OpportunityDetailDrawer'
import OpportunityFormModal from './OpportunityFormModal'

const isOverdue = (o: Opportunity) => !isClosedStage(o.stage) && dayjs(o.expectedCloseDate).isBefore(dayjs(), 'day')

export default function OpportunitiesPage() {
  const { message } = App.useApp()
  const [query, setQuery] = useState<OpportunityQuery>({ page: 1, pageSize: 10 })
  const [data, setData] = useState<PagedResult<Opportunity> | null>(null)
  const [summary, setSummary] = useState<OpportunitySummary | null>(null)
  const [owners, setOwners] = useState<OpportunityOwner[]>([])
  const [loading, setLoading] = useState(false)
  const [editing, setEditing] = useState<Opportunity | null>(null)
  const [formOpen, setFormOpen] = useState(false)
  const [viewing, setViewing] = useState<Opportunity | null>(null)

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const { search, stage, ownerId } = query
      const [list, stats] = await Promise.all([
        opportunitiesApi.search(query),
        opportunitiesApi.summary({ search, stage, ownerId }),
      ])
      setData(list)
      setSummary(stats)
    } catch (err) {
      message.error(getErrorMessage(err))
    } finally {
      setLoading(false)
    }
  }, [query, message])

  useEffect(() => {
    load()
  }, [load])

  useEffect(() => {
    opportunitiesApi
      .owners()
      .then(setOwners)
      .catch((err) => message.error(getErrorMessage(err)))
  }, [message])

  const update = (patch: Partial<OpportunityQuery>) => setQuery((q) => ({ ...q, page: 1, ...patch }))

  const openForm = (o: Opportunity | null) => {
    setEditing(o)
    setFormOpen(true)
  }

  const remove = async (o: Opportunity) => {
    try {
      await opportunitiesApi.remove(o.id)
      message.success(`Đã xóa cơ hội ${o.opportunityCode}.`)
      // Lùi về trang trước nếu xóa bản ghi cuối cùng của trang.
      if (data && data.items.length === 1 && (query.page ?? 1) > 1) setQuery((q) => ({ ...q, page: (q.page ?? 2) - 1 }))
      else load()
    } catch (err) {
      message.error(getErrorMessage(err))
    }
  }

  // key của cột có sorter phải trùng với khóa ORDER trong routes/opportunities.ts (không phân biệt hoa thường).
  const columns: TableProps<Opportunity>['columns'] = [
    { title: 'Mã', dataIndex: 'opportunityCode', key: 'opportunityCode', width: 110, sorter: true },
    {
      title: 'Tên cơ hội',
      dataIndex: 'name',
      key: 'name',
      sorter: true,
      render: (name: string, o) => <Typography.Link onClick={() => setViewing(o)}>{name}</Typography.Link>,
    },
    {
      title: 'Khách hàng',
      dataIndex: 'customerName',
      key: 'customerName',
      sorter: true,
      render: (name: string, o) => (
        <Flex vertical>
          <span>{name}</span>
          <Typography.Text type="secondary" style={{ fontSize: 12 }}>{o.customerCode}</Typography.Text>
        </Flex>
      ),
    },
    {
      title: 'Giai đoạn',
      dataIndex: 'stage',
      width: 170,
      render: (s: Opportunity['stage']) => <Tag color={STAGE_LABEL[s].color}>{STAGE_LABEL[s].text}</Tag>,
    },
    {
      title: 'Giá trị',
      dataIndex: 'value',
      key: 'value',
      width: 160,
      align: 'right',
      sorter: true,
      render: (v: number) => formatVnd(v),
    },
    { title: 'Xác suất', dataIndex: 'probability', width: 90, align: 'right', render: (p: number) => `${p}%` },
    {
      title: 'Dự kiến chốt',
      dataIndex: 'expectedCloseDate',
      key: 'expectedCloseDate',
      width: 140,
      sorter: true,
      render: (d: string, o) =>
        isOverdue(o) ? (
          <Tooltip title="Đã quá ngày dự kiến chốt">
            <Typography.Text type="danger">{dayjs(d).format(DATE_FORMAT)}</Typography.Text>
          </Tooltip>
        ) : (
          dayjs(d).format(DATE_FORMAT)
        ),
    },
    { title: 'Người phụ trách', dataIndex: 'ownerName', width: 150, render: (n: string | null) => n ?? '—' },
    {
      title: 'Thao tác',
      key: 'actions',
      width: 130,
      fixed: 'right',
      render: (_, o) => (
        <Flex gap={4}>
          <Tooltip title="Xem">
            <Button type="text" icon={<EyeOutlined />} onClick={() => setViewing(o)} />
          </Tooltip>
          <Tooltip title="Sửa">
            <Button type="text" icon={<EditOutlined />} onClick={() => openForm(o)} />
          </Tooltip>
          <Popconfirm
            title="Xóa cơ hội"
            description={`Bạn chắc chắn muốn xóa ${o.name}?`}
            okText="Xóa"
            cancelText="Hủy"
            okButtonProps={{ danger: true }}
            onConfirm={() => remove(o)}
          >
            <Tooltip title="Xóa">
              <Button type="text" danger icon={<DeleteOutlined />} />
            </Tooltip>
          </Popconfirm>
        </Flex>
      ),
    },
  ]

  const stats = [
    { title: 'Cơ hội đang mở', value: summary ? String(summary.openCount) : '—' },
    { title: 'Tổng giá trị đang mở', value: summary ? formatVnd(summary.openValue) : '—' },
    {
      title: 'Doanh thu dự báo',
      value: summary ? formatVnd(summary.weightedValue) : '—',
      hint: 'Tổng giá trị × xác suất của các cơ hội đang mở',
    },
    {
      title: summary ? `Đã thành công (${summary.wonCount})` : 'Đã thành công',
      value: summary ? formatVnd(summary.wonValue) : '—',
    },
  ]

  return (
    <Flex vertical gap={16}>
      <Row gutter={[16, 16]}>
        {stats.map((s) => (
          <Col key={s.title} xs={24} sm={12} xl={6}>
            <Card size="small">
              <Tooltip title={s.hint}>
                <Statistic title={s.title} value={s.value} styles={{ content: { fontSize: 20 } }} />
              </Tooltip>
            </Card>
          </Col>
        ))}
      </Row>

      <Card
        title="Danh sách cơ hội kinh doanh"
        extra={
          <Button type="primary" icon={<PlusOutlined />} onClick={() => openForm(null)}>
            Thêm cơ hội
          </Button>
        }
      >
        <Flex wrap gap={12} style={{ marginBottom: 16 }}>
          <Input.Search
            placeholder="Tìm theo mã, tên cơ hội, khách hàng"
            allowClear
            style={{ width: 320 }}
            onSearch={(search) => update({ search: search || undefined })}
          />
          <Select
            placeholder="Giai đoạn"
            allowClear
            style={{ width: 200 }}
            options={toOptions(STAGE_LABEL)}
            onChange={(stage) => update({ stage })}
          />
          <Select
            placeholder="Người phụ trách"
            allowClear
            showSearch={{ optionFilterProp: 'label' }}
            style={{ width: 200 }}
            options={owners.map((o) => ({ value: o.id, label: o.fullName }))}
            onChange={(ownerId) => update({ ownerId })}
          />
          <Tooltip title="Tải lại">
            <Button icon={<ReloadOutlined />} onClick={load} />
          </Tooltip>
        </Flex>

        <Table<Opportunity>
          rowKey="id"
          size="middle"
          loading={loading}
          columns={columns}
          dataSource={data?.items}
          scroll={{ x: 1350 }}
          pagination={{
            current: query.page,
            pageSize: query.pageSize,
            total: data?.totalCount,
            showSizeChanger: true,
            showTotal: (t) => `Tổng ${t} cơ hội`,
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
      </Card>

      <OpportunityFormModal
        open={formOpen}
        opportunity={editing}
        owners={owners}
        onClose={() => setFormOpen(false)}
        onSaved={() => {
          setFormOpen(false)
          load()
        }}
      />
      <OpportunityDetailDrawer opportunity={viewing} onClose={() => setViewing(null)} />
    </Flex>
  )
}
