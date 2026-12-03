import { useCallback, useEffect, useRef, useState } from 'react'
import HomePage from './pages/HomePage'
import MyBookings from './MyBookings'
import { refreshAuth, restoreAuth, logout } from './auth'
import { Navigate, Route, Routes, useLocation, useNavigate } from 'react-router-dom'
import LoginPage from './pages/LoginPage'
import RegisterPage from './pages/RegisterPage'
import RoomDetailPage from './pages/RoomDetailPage'
import BookingPage from './pages/BookingPage'
import BookingDetailPage from './pages/BookingDetailPage'
import BookingConfirmationPage from './pages/BookingConfirmationPage'
import SiteHeader from './SiteHeader'
import SiteFooter from './SiteFooter'
import AdminPortal from './AdminPortal'

function localDateString(date = new Date()) {
  const offset = date.getTimezoneOffset()
  return new Date(date.getTime() - offset * 60_000)
    .toISOString()
    .slice(0, 10)
}

function isValidDate(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false
  const [year, month, day] = value.split('-').map(Number)
  const date = new Date(year, month - 1, day)
  return date.getFullYear() === year
    && date.getMonth() === month - 1
    && date.getDate() === day
}

function restoreSearchCriteria() {
  try {
    const saved = JSON.parse(
      sessionStorage.getItem('anNhienSearchCriteria') || '{}'
    )
    if (!saved || typeof saved !== 'object' || Array.isArray(saved)) return {}

    const guestCount = String(saved.guest_count ?? '')
    const restored = /^[1-9]\d*$/.test(guestCount)
      ? { guest_count: guestCount }
      : {}
    const { check_in: checkIn, check_out: checkOut } = saved

    if (
      typeof checkIn === 'string'
      && typeof checkOut === 'string'
      && isValidDate(checkIn)
      && isValidDate(checkOut)
      && checkIn >= localDateString()
      && checkOut > checkIn
    ) {
      restored.check_in = checkIn
      restored.check_out = checkOut
    }

    return restored
  } catch {
    return {}
  }
}

export default function App() {
  const [restoringAuth, setRestoringAuth] = useState(true)
  const navigate = useNavigate()
  const location = useLocation()
  const isAdminPath = location.pathname.startsWith('/quan-tri')
  const [searchCriteria, setSearchCriteria] = useState(restoreSearchCriteria)
  const [searchResetKey, setSearchResetKey] = useState(0)
  const [rooms, setRooms] = useState([])
  const [loading, setLoading] = useState(false)
  const [hasSearched, setHasSearched] = useState(() => Boolean(
    searchCriteria.check_in && searchCriteria.check_out
  ))
  const [error, setError] = useState('')
  const [auth, setAuth] = useState(null)
  const [authNotice, setAuthNotice] = useState('')
  const restoredSearchStarted = useRef(false)
  const searchRequestId = useRef(0)
  useEffect(() => {
    try {
      sessionStorage.setItem(
        'anNhienSearchCriteria',
        JSON.stringify(searchCriteria)
      )
    } catch {
      // Trình duyệt không cho lưu thì vẫn dùng được biểu mẫu.
    }
  }, [searchCriteria])
  useEffect(() => {
    let cancelled = false

    async function restoreSession() {
      try {
        const restored = await restoreAuth()
        if (!cancelled) {
          setAuth(restored)
        }
      } catch {
        if (!cancelled) {
          setAuthNotice(
            'Không thể khôi phục phiên đăng nhập. Bạn hãy đăng nhập lại.'
          )
        }
      } finally {
        if (!cancelled) {
          setRestoringAuth(false)
        }
      }
    }

    restoreSession()

    return () => {
      cancelled = true
    }
  }, [])

  const handleSearch = useCallback(async (criteria) => {
    if (loading) return

    const requestId = ++searchRequestId.current
    restoredSearchStarted.current = true
    setHasSearched(true)
    setLoading(true)
    setError('')

    try {
      const query = new URLSearchParams(criteria)

      const response = await fetch(`/api/room-types/?${query}`, {
        headers: {
          Accept: 'application/json',
        },
      })

      const data = await response.json()

      if (!response.ok) {
        const message =
          data && typeof data === 'object'
            ? Object.values(data).flat().join(' ')
            : ''

        throw new Error(message || 'Không tìm được phòng. Vui lòng thử lại.')
      }

      if (!Array.isArray(data)) {
        throw new Error('Dữ liệu danh sách phòng không hợp lệ.')
      }

      if (requestId !== searchRequestId.current) return

      setRooms(data)
      setSearchCriteria(criteria)
    } catch (err) {
      if (requestId !== searchRequestId.current) return

      setError(
        err instanceof TypeError
          ? 'Không kết nối được máy chủ. Kiểm tra Django đang chạy.'
          : err.message
      )
    } finally {
      if (requestId === searchRequestId.current) {
        setLoading(false)
      }
    }
  }, [loading])

  const resetSearch = useCallback(() => {
    searchRequestId.current += 1
    restoredSearchStarted.current = true
    setSearchCriteria({})
    setSearchResetKey((current) => current + 1)
    setRooms([])
    setLoading(false)
    setHasSearched(false)
    setError('')
  }, [])

  useEffect(() => {
    if (
      location.pathname !== '/'
      || restoredSearchStarted.current
      || !searchCriteria.check_in
      || !searchCriteria.check_out
    ) {
      return
    }

    handleSearch(searchCriteria)
  }, [handleSearch, location.pathname, searchCriteria])

  useEffect(() => {
    if (!auth) return

    let canceled = false
    let refreshing = false
    let timer
    let expiresAt = 0

    function endSession(message) {
      if (canceled) return

      setAuth(null)
      setAuthNotice(message)
    }

    async function renew() {
      if (canceled || refreshing) return

      refreshing = true

      try {
        const updatedAuth = await refreshAuth(auth)

        if (!canceled) {
          setAuth(updatedAuth)
        }
      } catch {
        endSession(
          'Không làm mới được phiên đăng nhập. Vui lòng đăng nhập lại.'
        )
      } finally {
        refreshing = false
      }
    }

    function handleVisibilityChange() {
      if (
        document.visibilityState === 'visible' &&
        Date.now() >= expiresAt - 60_000
      ) {
        renew()
      }
    }

    try {
      const encoded = auth.accessToken
        .split('.')[1]
        .replace(/-/g, '+')
        .replace(/_/g, '/')

      const padded = encoded.padEnd(
        Math.ceil(encoded.length / 4) * 4,
        '='
      )

      const payload = JSON.parse(atob(padded))

      if (!Number.isFinite(payload.exp)) {
        throw new Error('Token không có thời hạn hợp lệ.')
      }

      expiresAt = payload.exp * 1000

      // Xin token mới trước khi token hiện tại hết hạn 1 phút.
      const delay = Math.max(0, expiresAt - Date.now() - 60_000)

      timer = window.setTimeout(renew, delay)

      document.addEventListener(
        'visibilitychange',
        handleVisibilityChange
      )
    } catch {
      timer = window.setTimeout(() => {
        endSession('Phiên đăng nhập không hợp lệ. Vui lòng đăng nhập lại.')
      }, 0)
    }

    return () => {
      canceled = true
      window.clearTimeout(timer)

      document.removeEventListener(
        'visibilitychange',
        handleVisibilityChange
      )
    }
  }, [auth])

  if (restoringAuth) {
    return (
      <main className="container">
        <p role="status">Đang kiểm tra phiên đăng nhập...</p>
      </main>
    )
  }

  return (
    <>
{!isAdminPath && <SiteHeader
  auth={auth}
  onHome={resetSearch}
  onLogout={async () => {
    await logout()
    setAuth(null)
    setAuthNotice('')

    navigate('/dang-nhap', { replace: true })
  }}
/>}

<main className={isAdminPath ? 'admin-app-main' : undefined}>
        <Routes>
    <Route path="/quan-tri/*" element={<AdminPortal />} />
          <Route
            path="/dat-phong/:roomId"
            element={
              <BookingPage
                auth={auth}
                criteria={searchCriteria}
              />
            }
          />
          <Route
            path="/dat-phong/xac-nhan/:referenceCode"
            element={<BookingConfirmationPage />}
          />
          <Route
            path="/phong/:roomId"
            element={
              <RoomDetailPage
                onSelectRoom={(room) => {
                  navigate(`/dat-phong/${room.id}`)
                  window.scrollTo({ top: 0, behavior: 'smooth' })
                }}
              />
            }
          />
          <Route
            path="/"
            element={<HomePage
              rooms={rooms}
              loading={loading}
              hasSearched={hasSearched}
              searchResetKey={searchResetKey}
              error={error}
              criteria={searchCriteria}
              onSearch={handleSearch}
              onClearSearch={resetSearch}
              onViewRoom={(roomId) => {
                navigate(`/phong/${roomId}`)
                window.scrollTo({ top: 0, behavior: 'smooth' })
              }}
              onSelectRoom={(room) => {
                navigate(`/dat-phong/${room.id}`)
                window.scrollTo({ top: 0, behavior: 'smooth' })
              }}
            />}
          />

          <Route
            path="/dang-nhap"
            element={
              <LoginPage
                auth={auth}
                notice={authNotice}
                onLogin={(result) => {
                  setAuth(result)
                  setAuthNotice('')
                }}
              />
            }
          />

          <Route
            path="/dang-ky"
            element={
              <RegisterPage
                auth={auth}
                onRegistered={(user) => {
                  setAuthNotice(
                    `Đã tạo tài khoản ${user.username}. Bạn có thể đăng nhập.`
                  )
                }}
              />
            }
          />

          <Route
            path="/dat-phong-cua-toi"
            element={
              auth ? (
                <MyBookings
                  key={auth.user.id}
                  accessToken={auth.accessToken}
                />
              ) : (
                <Navigate
  to="/dang-nhap"
  replace
  state={{ from: '/dat-phong-cua-toi' }}
/>
              )
            }
          />
          <Route
            path="/dat-phong-cua-toi/:bookingId"
            element={<BookingDetailPage auth={auth} />}
          />
          <Route
            path="*"
            element={<Navigate to="/" replace />}
          />
        </Routes>
      </main>

{!isAdminPath && <SiteFooter />}
    </>
  )
}