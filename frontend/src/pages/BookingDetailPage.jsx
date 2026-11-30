import { useEffect, useRef, useState } from 'react'
import {
  Link,
  Navigate,
  useLocation,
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

const canRefreshBooking = (status) =>
  !status || ['pending', 'confirmed', 'checked_in'].includes(status)

export default function BookingDetailPage({ auth }) {
  const { bookingId } = useParams()
  const location = useLocation()

  const [booking, setBooking] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [refreshError, setRefreshError] = useState('')
  const [reloadKey, setReloadKey] = useState(0)
  const statusRef = useRef(null)

  const accessToken = auth?.accessToken
  const validId = /^[1-9][0-9]*$/.test(bookingId || '')

  useEffect(() => {
    if (!accessToken || !validId) return

    const controller = new AbortController()
    let requestInFlight = false

    async function loadBooking(initial = false) {
      if (requestInFlight || controller.signal.aborted) return
      requestInFlight = true
      if (initial) {
        setLoading(true)
        setError('')
        setBooking(null)
        setRefreshError('')
        statusRef.current = null
      }

      try {
        const response = await fetch(
          `/api/bookings/${bookingId}/`,
          {
            headers: {
              Accept: 'application/json',
              Authorization: `Bearer ${accessToken}`,
            },
            cache: 'no-store',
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
          statusRef.current = data.status
          setRefreshError('')
        }
      } catch (err) {
        if (!controller.signal.aborted) {
          const message = err instanceof TypeError
            ? 'Không kết nối được máy chủ. Vui lòng thử lại.'
            : err.message
          if (initial) setError(message)
          else setRefreshError(message)
        }
      } finally {
        requestInFlight = false
        if (initial && !controller.signal.aborted) setLoading(false)
      }
    }

    loadBooking(true)
    const timer = window.setInterval(() => {
      if (
        document.visibilityState === 'visible'
        && canRefreshBooking(statusRef.current)
      ) {
        loadBooking()
      }
    }, 5000)
    const refreshWhenVisible = () => {
      if (
        document.visibilityState === 'visible'
        && canRefreshBooking(statusRef.current)
      ) {
        loadBooking()
      }
    }
    document.addEventListener('visibilitychange', refreshWhenVisible)

    return () => {
      controller.abort()
      window.clearInterval(timer)
      document.removeEventListener('visibilitychange', refreshWhenVisible)
    }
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
          {location.state?.bookingCreated && booking && !error && (
            <div className="message message-success" role="status">
              <h2>Đã gửi yêu cầu đặt phòng</h2>
              <p>Mã đặt phòng: <strong>{booking.code}</strong></p>
              <p>
                {location.state.emailSent
                  ? 'Email xác nhận yêu cầu đã được gửi.'
                  : 'Đơn đã được tạo nhưng email chưa gửi được. Vui lòng kiểm tra lại với khách sạn.'}
              </p>
              <p>
                Yêu cầu đã được gửi thành công. Bạn có thể theo dõi trạng thái
                hiện tại trong thông tin đặt phòng bên dưới.
              </p>
            </div>
          )}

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

          {refreshError && (
            <p className="muted" role="status">
              Chưa cập nhật được trạng thái mới nhất. Hệ thống sẽ thử lại.
            </p>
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
{booking.included_services_snapshot?.length > 0 && (
  <section
    aria-labelledby="booking-benefits-title"
    style={{
      marginTop: '28px',
      padding: '20px',
      border: '1px solid #cbdfee',
      borderRadius: '12px',
      background: '#edf5fc',
    }}
  >
    <h2
      id="booking-benefits-title"
      style={{ margin: '0 0 14px' }}
    >
      Quyền lợi đã bao gồm
    </h2>

    <ul
      style={{
        display: 'grid',
        gap: '12px',
        margin: 0,
        paddingLeft: '20px',
      }}
    >
      {booking.included_services_snapshot.map((item) => (
        <li key={item.service_id}>
          <strong>{item.service_name}</strong>

          <div>
            Hạn mức: {item.quantity}
            {' · '}
            {item.allowance_scope_display}
          </div>

          <div>
            Tổng số lượng cho kỳ lưu trú:{' '}
            <strong>{item.total_quantity}</strong>
          </div>
        </li>
      ))}
    </ul>

    <p
      className="muted"
      style={{ margin: '14px 0 0', fontSize: '13px' }}
    >
      Đã nằm trong giá phòng, không cộng thêm vào phí dịch vụ.
      Quyền lợi được lưu theo cấu hình tại thời điểm đặt.
    </p>
  </section>
)}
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
              {booking.extra_services?.length > 0 && (
  <section style={{ marginTop: '28px' }}>
    <h2>Dịch vụ có tính phí</h2>

    <div className="booking-list">
      {booking.extra_services.map((item) => (
        <div
          key={item.id}
          style={{
            padding: '16px',
            border: '1px solid #e1e9f0',
            borderRadius: '10px',
          }}
        >
          <strong>{item.service_name}</strong>

          <p
            className="muted"
            style={{ margin: '4px 0 12px', fontSize: '13px' }}
          >
            {item.source_display}
          </p>

          <div
            style={{
              display: 'flex',
              flexWrap: 'wrap',
              justifyContent: 'space-between',
              gap: '8px 16px',
            }}
          >
            <span>
              {formatPrice(item.unit_price)} × {item.quantity}
            </span>

            <strong>{formatPrice(item.total)}</strong>
          </div>
        </div>
      ))}
    </div>

    <p className="muted" style={{ fontSize: '13px' }}>
      Các khoản này đã được tính trong tổng kết thanh toán
      bên dưới, không cộng thêm lần nữa.
    </p>
  </section>
)}
              {booking.payment_summary && (
                <>
                  <h2 style={{ marginTop: '28px' }}>
                    Tổng kết thanh toán
                  </h2>
                  <div className="booking-details">
                    <p>
                      <span>Dịch vụ phát sinh</span>
                      <strong>{formatPrice(booking.payment_summary.service_total)}</strong>
                    </p>
                    <p>
                      <span>Tổng chi phí hiện tại</span>
                      <strong>{formatPrice(booking.payment_summary.total)}</strong>
                    </p>
                    <p>
                      <span>Đã thanh toán</span>
                      <strong>{formatPrice(booking.payment_summary.paid_total)}</strong>
                    </p>
                    <p>
                      <span>Còn phải thanh toán</span>
                      <strong>{formatPrice(booking.payment_summary.amount_due)}</strong>
                    </p>
                  </div>
                </>
              )}

              {booking.status === 'pending' && (
                <p className="message" style={{ marginTop: '20px' }}>
                  Yêu cầu đang chờ khách sạn xác nhận.
                  Trạng thái này chưa đồng nghĩa với giữ phòng
                  hoặc thanh toán thành công.
                  {' '}Trạng thái được kiểm tra tự động mỗi 5 giây khi trang đang mở.
                </p>
              )}

              {import.meta.env.DEV
                && ['pending', 'confirmed', 'checked_in'].includes(booking.status)
                && ['unpaid', 'partial', 'failed'].includes(booking.payment_status)
                && <DemoPaymentPanel booking={booking} auth={auth} />}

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

function DemoPaymentPanel({ booking, auth }) {
  const [open, setOpen] = useState(false)
  const [attempt, setAttempt] = useState(null)
  const [method, setMethod] = useState('momo')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  async function send(payload, methodType = 'POST') {
    const response = await fetch(
      `/api/bookings/${booking.id}/demo-payment/`,
      {
        method: methodType,
        headers: {
          Accept: 'application/json',
          ...(methodType === 'POST' ? { 'Content-Type': 'application/json' } : {}),
          Authorization: `Bearer ${auth.accessToken}`,
        },
        ...(methodType === 'POST' ? { body: JSON.stringify(payload) } : {}),
      }
    )
    const data = await response.json()
    if (!response.ok) {
      const message = Object.values(data).flat(Infinity)
        .filter((value) => typeof value === 'string').join(' ')
      throw new Error(message || `Không tải được mô phỏng (${response.status}).`)
    }
    setAttempt(data.attempt)
  }

  async function openDemo() {
    setOpen(true)
    setLoading(true)
    setError('')
    try {
      await send(null, 'GET')
    } catch (err) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }

  async function submit(payload) {
    setLoading(true)
    setError('')
    try {
      await send(payload)
    } catch (err) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }

  if (!open) {
    return (
      <button
        className="button button-secondary"
        type="button"
        style={{ marginTop: '18px' }}
        onClick={openDemo}
        disabled={loading}
      >
        Mở thanh toán mô phỏng (DEMO)
      </button>
    )
  }

  return (
    <section className="message" style={{ marginTop: '20px' }}>
      <h2>Thanh toán mô phỏng</h2>
      <p>
        DEMO — không thu tiền thật; kết quả thử không thay đổi trạng thái
        thanh toán hoặc doanh thu của đơn.
      </p>
      {error && <p className="form-errors" role="alert">{error}</p>}
      {loading && <p role="status">Đang xử lý mô phỏng…</p>}
      {!loading && !attempt && (
        <form onSubmit={(event) => {
          event.preventDefault()
          submit({ action: 'start', method })
        }}>
          <label>
            Phương thức
            <select value={method} onChange={(event) => setMethod(event.target.value)}>
              <option value="momo">Ví MoMo</option>
              <option value="zalopay">Ví ZaloPay</option>
              <option value="card">Thẻ Visa / Mastercard</option>
            </select>
          </label>
          <button className="button" type="submit">Bắt đầu thử thanh toán</button>
        </form>
      )}
      {!loading && attempt?.status === 'pending' && (
        <>
          <p>
            {attempt.method_label} · {formatPrice(attempt.amount)}
          </p>
          <div className="booking-actions">
            {[
              ['success', 'Thử thành công'],
              ['failed', 'Thử thất bại'],
              ['expired', 'Thử hết hạn'],
            ].map(([outcome, label]) => (
              <button
                className="button button-secondary"
                key={outcome}
                type="button"
                onClick={() => submit({
                  action: 'simulate',
                  token: attempt.token,
                  outcome,
                })}
              >
                {label}
              </button>
            ))}
          </div>
        </>
      )}
      {!loading && attempt && attempt.status !== 'pending' && (
        <>
          <p role="status">{{
            success: 'Mô phỏng thành công.',
            failed: 'Mô phỏng thất bại.',
            expired: 'Phiên mô phỏng đã hết hạn.',
          }[attempt.status]}</p>
          <button
            className="button button-secondary"
            type="button"
            onClick={() => submit({ action: 'reset' })}
          >
            Thử lại
          </button>
        </>
      )}
    </section>
  )
}