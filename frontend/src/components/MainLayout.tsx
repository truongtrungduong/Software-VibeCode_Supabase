import { ContactsOutlined, FundOutlined, KeyOutlined, LogoutOutlined, TeamOutlined, UserOutlined } from '@ant-design/icons'
import { Avatar, Dropdown, Flex, Layout, Menu, Tag, Typography } from 'antd'
import { useState } from 'react'
import { Outlet, useLocation, useNavigate } from 'react-router-dom'
import { useAuth } from '../auth/AuthContext'
import { ROLE_LABEL } from '../constants'
import ChangePasswordModal from './ChangePasswordModal'

const { Sider, Header, Content } = Layout

export default function MainLayout() {
  const { user, isAdmin, logout } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const [collapsed, setCollapsed] = useState(false)
  const [pwdOpen, setPwdOpen] = useState(false)

  const menuItems = [
    { key: '/customers', icon: <ContactsOutlined />, label: 'Khách hàng' },
    { key: '/opportunities', icon: <FundOutlined />, label: 'Cơ hội kinh doanh' },
    ...(isAdmin ? [{ key: '/users', icon: <TeamOutlined />, label: 'Người dùng' }] : []),
  ]
  const selected = menuItems.find((m) => location.pathname.startsWith(m.key))?.key ?? '/customers'

  return (
    <Layout style={{ minHeight: '100%' }}>
      <Sider collapsible collapsed={collapsed} onCollapse={setCollapsed} breakpoint="lg">
        <div className="app-logo">
          <ContactsOutlined style={{ fontSize: 22 }} />
          {!collapsed && <span>Quản lý khách hàng</span>}
        </div>
        <Menu theme="dark" mode="inline" selectedKeys={[selected]} items={menuItems} onClick={(e) => navigate(e.key)} />
      </Sider>
      <Layout>
        <Header style={{ background: '#fff', padding: '0 24px', boxShadow: '0 1px 4px rgba(0,0,0,0.08)' }}>
          <Flex justify="end" align="center" style={{ height: '100%' }}>
            <Dropdown
              menu={{
                items: [
                  { key: 'pwd', icon: <KeyOutlined />, label: 'Đổi mật khẩu', onClick: () => setPwdOpen(true) },
                  { type: 'divider' },
                  { key: 'logout', icon: <LogoutOutlined />, label: 'Đăng xuất', danger: true, onClick: logout },
                ],
              }}
            >
              <Flex align="center" gap={8} style={{ cursor: 'pointer' }}>
                <Avatar icon={<UserOutlined />} style={{ background: '#1677ff' }} />
                <Typography.Text strong>{user?.fullName}</Typography.Text>
                {user && <Tag color={isAdmin ? 'gold' : 'blue'}>{ROLE_LABEL[user.role]}</Tag>}
              </Flex>
            </Dropdown>
          </Flex>
        </Header>
        <Content style={{ margin: 24 }}>
          <Outlet />
        </Content>
      </Layout>
      <ChangePasswordModal open={pwdOpen} onClose={() => setPwdOpen(false)} />
    </Layout>
  )
}
