import { Alert, Table, Tag } from 'antd'
import dayjs from 'dayjs'
import { useEffect, useState } from 'react'
import { getErrorMessage } from '../api/client'
import { opportunitiesApi } from '../api/services'
import type { Opportunity, PagedResult } from '../api/types'
import { DATE_FORMAT, formatVnd, STAGE_LABEL } from '../constants'

const PAGE_SIZE = 5

/** Danh sách cơ hội kinh doanh của một khách hàng (chỉ xem), hiển thị trong màn hình chi tiết khách hàng. */
export default function CustomerOpportunities({ customerId }: { customerId: string }) {
  const [page, setPage] = useState(1)
  const [data, setData] = useState<PagedResult<Opportunity> | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let active = true
    opportunitiesApi
      .search({ customerId, page, pageSize: PAGE_SIZE })
      .then((r) => active && setData(r))
      .catch((err) => active && setError(getErrorMessage(err)))
    return () => {
      active = false
    }
  }, [customerId, page])

  if (error) return <Alert type="error" title={error} showIcon />
  return (
    <Table<Opportunity>
      rowKey="id"
      size="small"
      loading={!data}
      dataSource={data?.items}
      locale={{ emptyText: 'Chưa có cơ hội kinh doanh' }}
      pagination={{ current: page, pageSize: PAGE_SIZE, total: data?.totalCount, hideOnSinglePage: true, onChange: setPage }}
      columns={[
        { title: 'Mã', dataIndex: 'opportunityCode', width: 95 },
        { title: 'Tên cơ hội', dataIndex: 'name' },
        {
          title: 'Giai đoạn',
          dataIndex: 'stage',
          render: (s: Opportunity['stage']) => <Tag color={STAGE_LABEL[s].color}>{STAGE_LABEL[s].text}</Tag>,
        },
        { title: 'Giá trị', dataIndex: 'value', align: 'right', render: (v: number) => formatVnd(v) },
        {
          title: 'Dự kiến chốt',
          dataIndex: 'expectedCloseDate',
          width: 110,
          render: (d: string) => dayjs(d).format(DATE_FORMAT),
        },
      ]}
    />
  )
}
