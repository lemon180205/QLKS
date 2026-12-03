import { useEffect, useRef, useState } from 'react'
import { Link, Navigate, useParams } from 'react-router-dom'

const formatPrice = (value) =>
  new Intl.NumberFormat('vi-VN', {
    style: 'currency',
    currency: 'VND',
  }).format(Number(value))

const formatDate = (value) => {
  if (!value) return '—'
  const [year, month, day] = value.split('-')
  return `${day}/${month}/${year}`
}

export default function BookingConfirmationPage() {
  const { referenceCode } = useParams()
  const [booking, setBooking] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [refreshError, setRefreshError] = useState('')
  const [reloadKey, setReloadKey] = useState(0)
  const statusRef = useRef(null)

  const validReference = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
    referenceCode || ''
  )

  useEffect(() => {
    if (!validReference) return

    const controller = new AbortController()
    let requestInFlight = false

    async function refreshBooking(initial = false) {
      if (requestInFlight || controller.signal.aborted) return
      requestInFlight = true
      if (initial) setLoading(true)

      try {
        const response = await fetch(
          `/api/bookings/status/${referenceCode}/`,
          {
            headers: { Accept: 'application/json' },
            cache: 'no-store',
            signal: controller.signal,
          }
        )

        if (response.status === 404) {
          throw new Error('Không tìm thấy mã đặt phòng này.')
        }
        if (!response.ok) {
          throw new Error(`Không cập nhật được trạng thái (${response.status}).`)
        }

        const data = await response.json()
        if (
          typeof data !== 'object'
          || typeof data.status !== 'string'
          || typeof data.status_display !== 'string'
        ) {
          throw new Error('Dữ liệu trạng thái đặt phòng không hợp lệ.')
        }

        setBooking(data)
        statusRef.current = data.status
        setError('')
        setRefreshError('')
      } catch (err) {
        if (err.name !== 'AbortError') {
          const message = err instanceof TypeError
            ? 'Không kết nối được máy chủ.'
            : err.message
          if (initial) setError(message)
          else setRefreshError(message)
        }
      } finally {
        requestInFlight = false
        if (initial && !controller.signal.aborted) setLoading(false)
      }
    }

    refreshBooking(true)
    const timer = window.setInterval(() => {
      if (
        document.visibilityState === 'visible'
        && !['checked_out', 'cancelled'].includes(statusRef.current)
      ) {
        refreshBooking()
      }
    }, 5000)
    const refreshWhenVisible = () => {
      if (
        document.visibilityState === 'visible'
        && !['checked_out', 'cancelled'].includes(statusRef.current)
      ) {
        refreshBooking()
      }
    }
    document.addEventListener('visibilitychange', refreshWhenVisible)

    return () => {
      controller.abort()
      window.clearInterval(timer)
      document.removeEventListener('visibilitychange', refreshWhenVisible)
    }
  }, [referenceCode, validReference, reloadKey])

  if (!validReference) return <Navigate to="/" replace />

  return (
    <section className="section">
      <div className="container narrow-container">
        <article className="confirmation-card">
          <p className="eyebrow">YÊU CẦU ĐẶT PHÒNG</p>
          <h1>Khách sạn đã nhận thông tin của bạn</h1>
          <p className="muted">
            Bạn không cần đăng nhập. Hãy lưu đường dẫn trang này hoặc đánh dấu
            trang trong trình duyệt để xem lại trạng thái đặt phòng.
            Mã đặt phòng bên dưới dùng để đối chiếu với khách sạn.
          </p>
            <p className="muted">
              Đường dẫn này cho phép xem thông tin đặt phòng.
              Chỉ chia sẻ với người bạn muốn cho phép truy cập.
            </p>
          {loading && <p role="status">Đang tải trạng thái đặt phòng...</p>}
          {error && (
            <div>
              <p className="form-errors" role="alert">{error}</p>
              <button
                className="button button-secondary"
                type="button"
                onClick={() => setReloadKey((previous) => previous + 1)}
              >
                Thử lại
              </button>
            </div>
          )}

          {refreshError && (
            <p className="muted" role="status">
              Chưa cập nhật được trạng thái mới nhất. Hệ thống sẽ thử lại.
            </p>
          )}

          {!loading && !error && booking && (
            <>
              <div className="confirmation-reference">
                <span>Mã đặt phòng</span>
                <strong>{booking.code}</strong>
              </div>
              <div className="booking-details confirmation-details">
                <p><span>Loại phòng</span><strong>{booking.room_type_name}</strong></p>
                <p><span>Nhận phòng</span><strong>{formatDate(booking.check_in)}</strong></p>
                <p><span>Trả phòng</span><strong>{formatDate(booking.check_out)}</strong></p>
                <p><span>Số khách</span><strong>{booking.guest_count}</strong></p>
                <p>
                  <span>Trạng thái</span>
                  <strong className={`status-pill status-${booking.status}`} aria-live="polite">
                    {booking.status_display}
                  </strong>
                </p>
                <p><span>Tổng dự kiến</span><strong>{formatPrice(booking.estimated_total)}</strong></p>
              </div>
              {!['checked_out', 'cancelled'].includes(booking.status) && (
                <p className="muted" role="status">
                  Trạng thái tiếp tục được kiểm tra tự động mỗi 5 giây khi
                  trang đang mở; cập nhật dừng sau khi đơn đã kết thúc.
                </p>
              )}
            </>
          )}

          <div className="confirmation-actions">
            <Link className="button" to="/">Khám phá thêm phòng</Link>
            <Link className="button button-secondary" to="/dang-nhap">
              Đăng nhập
            </Link>
          </div>
        </article>
      </div>
    </section>
  )
}
