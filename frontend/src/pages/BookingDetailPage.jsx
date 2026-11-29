import { useEffect, useState } from 'react'
import {
  Link,
  Navigate,
  useParams,
} from 'react-router-dom'

const formatPrice = (value) =>
  new Intl.NumberFormat('vi-VN', {
    style: 'currency',
    currency: 'VND',
  }).format(Number(value))

function formatDate(value) {
  if (!value) return '—'

  const [year, month, day] = value.split('-')
  return `${day}/${month}/${year}`
}

export default function BookingDetailPage({ auth }) {
  const { bookingId } = useParams()

  const [booking, setBooking] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [reloadKey, setReloadKey] = useState(0)

  const accessToken = auth?.accessToken
  const validId = /^[1-9][0-9]*$/.test(bookingId || '')

  useEffect(() => {
    if (!accessToken || !validId) return

    const controller = new AbortController()

    async function loadBooking() {
      setLoading(true)
      setError('')
      setBooking(null)

      try {
        const response = await fetch(
          `/api/bookings/${bookingId}/`,
          {
            headers: {
              Accept: 'application/json',
              Authorization: `Bearer ${accessToken}`,
            },
            signal: controller.signal,
          }
        )

        if (response.status === 404) {
          throw new Error(
            'Không tìm thấy đơn đặt phòng trong tài khoản của bạn.'
          )
        }

        if (response.status === 401) {
          throw new Error(
            'Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.'
          )
        }

        if (!response.ok) {
          throw new Error('Không tải được chi tiết đặt phòng.')
        }

        const data = await response.json()

        if (!controller.signal.aborted) {
          setBooking(data)
        }
      } catch (err) {
        if (!controller.signal.aborted) {
          setError(
            err instanceof TypeError
              ? 'Không kết nối được máy chủ. Vui lòng thử lại.'
              : err.message
          )
        }
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false)
        }
      }
    }

    loadBooking()

    return () => controller.abort()
  }, [accessToken, bookingId, validId, reloadKey])

  if (!validId) {
    return <Navigate to="/dat-phong-cua-toi" replace />
  }

  if (!auth) {
    return (
      <Navigate
        to="/dang-nhap"
        replace
        state={{ from: '/dat-phong-cua-toi' }}
      />
    )
  }

  return (
    <section className="section booking-detail-page">
      <div className="container narrow-container">
        <Link
          className="back-link"
          to="/dat-phong-cua-toi"
        >
          ← Đặt phòng của tôi
        </Link>

        <div style={{ marginTop: '24px' }}>
          {loading && (
            <p role="status">Đang tải chi tiết đặt phòng...</p>
          )}

          {error && (
            <div>
              <p className="form-errors" role="alert">
                {error}
              </p>

              <button
                className="button button-secondary"
                type="button"
                style={{ marginTop: '12px' }}
                onClick={() => setReloadKey((previous) => previous + 1)}
              >
                Thử lại
              </button>
            </div>
          )}

          {!loading && !error && booking && (
            <article className="form-panel">
              <div className="booking-card-header">
                <div>
                  <p className="eyebrow">
                    MÃ ĐẶT PHÒNG {booking.code}
                  </p>

                  <h1 style={{ margin: '0 0 12px' }}>
                    {booking.room_type_name}
                  </h1>
                </div>

                <span
                  className={`status-pill status-${booking.status}`}
                >
                  {booking.status_display}
                </span>
              </div>

              <h2 style={{ marginTop: '28px' }}>
                Thông tin lưu trú
              </h2>

              <div className="booking-details">
                <p>
                  <span>Ngày nhận phòng</span>
                  <strong>{formatDate(booking.check_in)}</strong>
                </p>

                <p>
                  <span>Ngày trả phòng</span>
                  <strong>{formatDate(booking.check_out)}</strong>
                </p>

                <p>
                  <span>Số khách</span>
                  <strong>{booking.guest_count}</strong>
                </p>
              </div>

              <h2 style={{ marginTop: '28px' }}>
                Thông tin liên hệ
              </h2>

              <div className="booking-details">
                <p>
                  <span>Họ và tên</span>
                  <strong>{booking.guest_name}</strong>
                </p>

                <p>
                  <span>Email</span>
                  <strong style={{ overflowWrap: 'anywhere' }}>
                    {booking.email || '—'}
                  </strong>
                </p>

                <p>
                  <span>Số điện thoại</span>
                  <strong>{booking.phone || '—'}</strong>
                </p>
              </div>

              <h2 style={{ marginTop: '28px' }}>
                Tiền phòng
              </h2>

              <div className="booking-details">
                <p>
                  <span>Đơn giá mỗi đêm khi đặt</span>
                  <strong>{formatPrice(booking.nightly_rate)}</strong>
                </p>

                <p>
                  <span>Tổng tiền phòng</span>
                  <strong>{formatPrice(booking.total_price)}</strong>
                </p>

                <p>
                  <span>Thanh toán</span>
                  <strong>{booking.payment_status_display}</strong>
                </p>
              </div>

              {booking.status === 'pending' && (
                <p className="message" style={{ marginTop: '20px' }}>
                  Yêu cầu đang chờ khách sạn xác nhận.
                  Trạng thái này chưa đồng nghĩa với giữ phòng
                  hoặc thanh toán thành công.
                </p>
              )}

              <p className="muted">
                Tiền dịch vụ phát sinh trong thời gian lưu trú
                được khách sạn đối soát riêng.
              </p>
            </article>
          )}
        </div>
      </div>
    </section>
  )
}