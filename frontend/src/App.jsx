import { useEffect, useState } from 'react'
import HomePage from './pages/HomePage'
import BookingForm from './BookingForm'
import MyBookings from './MyBookings'
import { refreshAuth, restoreAuth, logout } from './auth'
import RoomDetail from './RoomDetail'
import { Link, Navigate, Route, Routes, useNavigate, } from 'react-router-dom'
import LoginPage from './pages/LoginPage'
import RegisterPage from './pages/RegisterPage'
import RoomDetailPage from './pages/RoomDetailPage'
import BookingPage from './pages/BookingPage'

const formatPrice = (value) =>
  new Intl.NumberFormat('vi-VN', {
    style: 'currency',
    currency: 'VND',
  }).format(Number(value))

export default function App() {
  const [restoringAuth, setRestoringAuth] = useState(true)
  const navigate = useNavigate()
  const [rooms, setRooms] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [auth, setAuth] = useState(null)
  const [authNotice, setAuthNotice] = useState('')
  const [selectedRoom, setSelectedRoom] = useState(null)
  const [detailRoomId, setDetailRoomId] = useState(null)
  const [bookingResult, setBookingResult] = useState(null)
  const [searchCriteria, setSearchCriteria] = useState({})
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

  async function handleSearch(criteria) {
    if (loading) return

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

      setRooms(data)
      setSearchCriteria(criteria)
      setSelectedRoom(null)
    } catch (err) {
      setError(
        err instanceof TypeError
          ? 'Không kết nối được máy chủ. Kiểm tra Django đang chạy.'
          : err.message
      )
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    const controller = new AbortController()

    async function loadRooms() {
      try {
        const response = await fetch('/api/room-types/', {
          headers: { Accept: 'application/json' },
          signal: controller.signal,
        })

        if (!response.ok) {
          throw new Error(
            `Không tải được danh sách phòng (${response.status}).`
          )
        }

        const data = await response.json()

        if (!Array.isArray(data)) {
          throw new Error('Dữ liệu API chưa đúng định dạng danh sách.')
        }

        setRooms(data)
      } catch (err) {
        if (err.name !== 'AbortError') {
          setError(err.message)
        }
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false)
        }
      }
    }

    loadRooms()

    return () => controller.abort()
  }, [])
  useEffect(() => {
    if (!auth) return

    let canceled = false
    let refreshing = false
    let timer
    let expiresAt = 0

    function endSession(message) {
      if (canceled) return

      setAuth(null)
      setSelectedRoom(null)
      setBookingResult(null)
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
      <header className="header">
        <div className="container header-inner">
          <Link className="brand" to="/">
            <span className="brand-mark" aria-hidden="true">A</span>
            <span>
              An Nhiên
              <small>HOTEL &amp; RETREAT</small>
            </span>
          </Link>

          <nav className="nav-links" aria-label="Điều hướng chính">
            <Link className="nav-link" to="/">
              Phòng nghỉ
            </Link>

            {auth ? (
              <>
                <Link className="nav-link" to="/dat-phong-cua-toi">
                  Đặt phòng của tôi
                </Link>

                <span>
                  Xin chào, {auth.user.first_name || auth.user.username}
                </span>

               <button
  className="nav-link nav-button"
  type="button"
  onClick={async (event) => {
    const button = event.currentTarget
    button.disabled = true

    try {
      await logout()

      setAuth(null)
      setSelectedRoom(null)
      setBookingResult(null)
      setDetailRoomId(null)
      setAuthNotice('')
      navigate('/dang-nhap', { replace: true })
    } catch (error) {
      window.alert(error.message || 'Không thể đăng xuất. Vui lòng thử lại.')
    } finally {
      button.disabled = false
    }
  }}
>
  Đăng xuất
</button>
              </>
            ) : (
              <>
                <Link className="nav-link" to="/dang-nhap">
                  Đăng nhập
                </Link>

                <Link className="nav-link" to="/dang-ky">
                  Đăng ký
                </Link>
              </>
            )}
          </nav>
        </div>
      </header>

      <main>
        <Routes>
          <Route
            path="/dat-phong/:roomId"
            element={
              <BookingPage
                auth={auth}
                criteria={searchCriteria}
                onBooked={(booking) => {
                  setBookingResult(booking)
                }}
              />
            }
          />
          <Route
            path="/phong/:roomId"
            element={
              <RoomDetailPage
                auth={auth}
                    onSelectRoom={(room) => {
                      setSelectedRoom(null)
                      setDetailRoomId(null)
                      setBookingResult(null)
                      navigate(`/dat-phong/${room.id}`)
                      window.scrollTo({
                        top: 0,
                        behavior: 'smooth',
                      })
                    }}
              />
            }
          />
          <Route
            path="/"
            element={
              <>
                {auth && selectedRoom && (
                  <BookingForm
                    key={selectedRoom.id}
                    room={selectedRoom}
                    auth={auth}
                    criteria={searchCriteria}
                    onBooked={(booking) => {
                      setBookingResult(booking)
                      setSelectedRoom(null)
                      window.scrollTo({ top: 0, behavior: 'smooth' })
                    }}
                    onCancel={() => setSelectedRoom(null)}
                  />
                )}

                {auth && bookingResult && (
                  <section className="section">
                    <div className="container">
                      <div
                        className="message message-success"
                        role="status"
                      >
                        <h2>Đã gửi yêu cầu đặt phòng</h2>

                        <p>
                          Mã đặt phòng:{' '}
                          <strong>{bookingResult.code}</strong>
                        </p>

                        <p>
                          Loại phòng: {bookingResult.room_type_name}
                        </p>

                        <p>
                          Tổng tiền dự kiến:{' '}
                          {formatPrice(bookingResult.total_price)}
                        </p>

                        <p>
                          Trạng thái: {bookingResult.status_display}.
                          Yêu cầu chưa phải xác nhận giữ phòng
                          hoặc thanh toán.
                        </p>

                        <Link to="/dat-phong-cua-toi">
                          Xem đặt phòng của tôi
                        </Link>
                      </div>
                    </div>
                  </section>
                )}

                {detailRoomId !== null ? (
                  <RoomDetail
                    key={detailRoomId}
                    roomId={detailRoomId}
                    canBook={Boolean(auth)}
                    onBack={() => setDetailRoomId(null)}
                    onBook={(room) => {
                      setSelectedRoom(room)
                      setBookingResult(null)
                      setDetailRoomId(null)
                      window.scrollTo({ top: 0, behavior: 'smooth' })
                    }}
                  />
                ) : (
                  <HomePage
                    rooms={rooms}
                    loading={loading}
                    error={error}
                    auth={auth}
                    onSearch={handleSearch}
                    onViewRoom={(roomId) => {
                      setSelectedRoom(null)
                      setBookingResult(null)
                      navigate(`/phong/${roomId}`)
                      window.scrollTo({
                        top: 0,
                        behavior: 'smooth',
                      })
                    }}
                    onSelectRoom={(room) => {
                      setSelectedRoom(null)
                      setDetailRoomId(null)
                      setBookingResult(null)
                      navigate(`/dat-phong/${room.id}`)
                      window.scrollTo({
                        top: 0,
                        behavior: 'smooth',
                      })
                    }}
                  />
                )}
              </>
            }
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
                  refreshKey={bookingResult?.id ?? 0}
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
            path="*"
            element={<Navigate to="/" replace />}
          />
        </Routes>
      </main>

      <footer className="footer">
        <div className="container footer-inner">
          <span className="footer-brand">An Nhiên Hotel</span>
          <p>Không gian nghỉ dưỡng dành cho những ngày thật an nhiên.</p>
          <span>© {new Date().getFullYear()} An Nhiên Hotel</span>
        </div>
      </footer>
    </>
  )
}