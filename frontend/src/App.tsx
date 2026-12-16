import { Navigate, Route, Routes } from 'react-router-dom'
import MainLayout from './components/MainLayout'
import RequireAuth from './components/RequireAuth'
import CustomersPage from './pages/CustomersPage'
import LoginPage from './pages/LoginPage'
import OpportunitiesPage from './pages/OpportunitiesPage'
import UsersPage from './pages/UsersPage'

export default function App() {
  return (
    <Routes>
      <Route path="/login" element={<LoginPage />} />
      <Route
        element={
          <RequireAuth>
            <MainLayout />
          </RequireAuth>
        }
      >
        <Route path="/customers" element={<CustomersPage />} />
        <Route path="/opportunities" element={<OpportunitiesPage />} />
        <Route
          path="/users"
          element={
            <RequireAuth adminOnly>
              <UsersPage />
            </RequireAuth>
          }
        />
      </Route>
      <Route path="*" element={<Navigate to="/customers" replace />} />
    </Routes>
  )
}
