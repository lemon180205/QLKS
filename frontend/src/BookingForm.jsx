import { useState } from 'react'
import './booking.css'
import ExtraServicesPicker from './ExtraServicesPicker'

const formatPrice = (value) =>
  new Intl.NumberFormat('vi-VN', {
    style: 'currency',
    currency: 'VND',
  }).format(Number(value))

function getToday() {
  const now = new Date()
  const year = now.getFullYear()
  const month = String(now.getMonth() + 1).padStart(2, '0')
  const day = String(now.getDate()).padStart(2, '0')

  return `${year}-${month}-${day}`
}

function getNights(checkIn, checkOut) {
  if (!checkIn || !checkOut) return 0

  const start = Date.parse(`${checkIn}T00:00:00Z`)
  const end = Date.parse(`${checkOut}T00:00:00Z`)
  const nights = (end - start) / 86_400_000

  return Number.isInteger(nights) && nights > 0 ? nights : 0
}

export default function BookingForm({
  room,
  auth,
  criteria = {},
  onBooked,
  onCancel,
}) {
  const [values, setValues] = useState({
    guest_name:
      [auth?.user.last_name, auth?.user.first_name]
        .filter(Boolean)
        .join(' ') || auth?.user.username || '',
    email: auth?.user.email || '',
    phone: auth?.user.phone || '',
    check_in: criteria.check_in || '',
    check_out: criteria.check_out || '',
    guest_count: criteria.guest_count || '1',
  })

  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [extraServices, setExtraServices] = useState([])
  const today = getToday()
  const nights = getNights(values.check_in, values.check_out)
  const estimatedRoomTotal = nights * Number(room.price_per_night)

  const estimatedServicesTotal = extraServices.reduce((total, item) => {
  const quantity = Number(item.quantity)

  if (!Number.isInteger(quantity) || quantity < 1) return total

  return total + Number(item.unit_price) * quantity
}, 0)

const estimatedTotal = estimatedRoomTotal + estimatedServicesTotal

  function handleChange(event) {
    const { name, value } = event.target

    setValues((previous) => ({
      ...previous,
      [name]: value,
    }))
  }

  async function handleSubmit(event) {
    event.preventDefault()

    if (loading) return

    if (!values.guest_name.trim()) {
      setError('Bạn hãy nhập họ và tên khách.')
      return
    }

    if (values.check_in < getToday()) {
      setError('Ngày nhận phòng không được trước hôm nay.')
      return
    }

    if (!nights) {
      setError('Ngày trả phòng phải sau ngày nhận phòng.')
      return
    }

    const guestCount = Number(values.guest_count)

    if (
      !Number.isInteger(guestCount) ||
      guestCount < 1 ||
      guestCount > room.capacity
    ) {
      setError(`Phòng này dành cho tối đa ${room.capacity} khách.`)
      return
    }

    setLoading(true)
    setError('')

    try {
      const response = await fetch('/api/bookings/', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
          ...(auth
            ? { Authorization: `Bearer ${auth.accessToken}` }
            : {}),
        },
        body: JSON.stringify({
          ...values,
          guest_name: values.guest_name.trim(),
          email: values.email.trim(),
          phone: values.phone.trim(),
          room_type: room.id,
          guest_count: guestCount,
          extra_services: extraServices.map((item) => ({
          service: item.service,
          quantity: Number(item.quantity),
})),
        }),
      })

      if (response.status === 401 && auth) {
        throw new Error(
          'Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.'
        )
      }

      const data = await response.json()

      if (!response.ok) {
        const message =
          data && typeof data === 'object'
            ? Object.values(data).flat().join(' ')
            : ''

        throw new Error(
          message || 'Chưa gửi được yêu cầu đặt phòng.'
        )
      }

      onBooked(data)
    } catch (err) {
      setError(
        err instanceof TypeError
          ? 'Không kết nối được máy chủ. Vui lòng thử lại.'
          : err.message || 'Không thể gửi yêu cầu đặt phòng.'
      )
    } finally {
      setLoading(false)
    }
  }

  return (
    <section
      className="section booking-page"
      id="booking-form"
      aria-labelledby="booking-title"
    >
      <div className="container">
        <div className="booking-heading">
          <p className="eyebrow">KỲ NGHỈ CỦA BẠN</p>
          <h2 id="booking-title">Hoàn tất yêu cầu đặt phòng</h2>
          <p className="muted">
            Kiểm tra thông tin trước khi gửi yêu cầu đến An Nhiên.
          </p>
        </div>

        <div className="booking-layout">
          <form
            className="booking-panel"
            onSubmit={handleSubmit}
            aria-busy={loading}
          >
            <fieldset disabled={loading}>
              <legend>Thông tin khách lưu trú</legend>

              <div className="booking-input-grid">
                <div className="form-field booking-input-wide">
                  <label htmlFor="booking-guest-name">
                    Họ và tên
                  </label>
                  <input
                    id="booking-guest-name"
                    name="guest_name"
                    autoComplete="name"
                    placeholder="Nhập họ và tên khách"
                    value={values.guest_name}
                    onChange={handleChange}
                    required
                  />
                </div>

                <div className="form-field">
                  <label htmlFor="booking-email">Email</label>
                  <input
                    id="booking-email"
                    name="email"
                    type="email"
                    autoComplete="email"
                    placeholder="ban@example.com"
                    value={values.email}
                    onChange={handleChange}
                    required
                  />
                </div>

                <div className="form-field">
                  <label htmlFor="booking-phone">
                    Số điện thoại
                  </label>
                  <input
                    id="booking-phone"
                    name="phone"
                    type="tel"
                    autoComplete="tel"
                    placeholder="Nhập số điện thoại"
                    value={values.phone}
                    onChange={handleChange}
                    required
                  />
                </div>
              </div>
            </fieldset>

            <fieldset disabled={loading}>
              <legend>Thời gian lưu trú</legend>

              <div className="booking-input-grid">
                <div className="form-field">
                  <label htmlFor="booking-check-in">
                    Ngày nhận phòng
                  </label>
                  <input
                    id="booking-check-in"
                    name="check_in"
                    type="date"
                    min={today}
                    value={values.check_in}
                    onChange={handleChange}
                    required
                  />
                </div>

                <div className="form-field">
                  <label htmlFor="booking-check-out">
                    Ngày trả phòng
                  </label>
                  <input
                    id="booking-check-out"
                    name="check_out"
                    type="date"
                    min={values.check_in || today}
                    value={values.check_out}
                    onChange={handleChange}
                    required
                  />
                </div>

                <div className="form-field booking-input-wide">
                  <label htmlFor="booking-guest-count">
                    Số khách
                  </label>
                  <input
                    id="booking-guest-count"
                    name="guest_count"
                    type="number"
                    min={1}
                    max={room.capacity}
                    step={1}
                    value={values.guest_count}
                    onChange={handleChange}
                    aria-describedby="booking-capacity"
                    required
                  />
                  <small id="booking-capacity">
                    Loại phòng này dành cho tối đa {room.capacity} khách.
                  </small>
                </div>
              </div>
            </fieldset>
              <ExtraServicesPicker
                value={extraServices}
                onChange={setExtraServices}
                disabled={loading}
              />
            {error && (
              <p className="form-errors" role="alert">
                {error}
              </p>
            )}

            <div className="booking-submit-actions">
              <button
                className="button"
                type="submit"
                disabled={loading}
              >
                {loading ? 'Đang gửi...' : 'Gửi yêu cầu đặt phòng'}
              </button>

              <button
                className="button button-secondary"
                type="button"
                onClick={onCancel}
                disabled={loading}
              >
                Quay lại
              </button>
            </div>
          </form>

          <aside
            className="booking-room-summary"
            aria-label="Tóm tắt đặt phòng"
          >
            {room.image ? (
              <img
                className="booking-summary-image"
                src={room.image}
                alt={`Không gian ${room.name}`}
              />
            ) : (
              <div className="booking-summary-placeholder">
                An Nhiên Hotel &amp; Retreat
              </div>
            )}

            <div className="booking-summary-content">
              <p className="eyebrow">PHÒNG BẠN ĐÃ CHỌN</p>
              <h3>{room.name}</h3>

              <p className="muted">
                {room.tier_display} · Tối đa {room.capacity} khách
              </p>

              <div className="booking-cost-row">
                <span>Giá mỗi đêm</span>
                <strong>{formatPrice(room.price_per_night)}</strong>
              </div>

              <div className="booking-cost-row">
                <span>Thời gian lưu trú</span>
                <strong>
                  {nights ? `${nights} đêm` : 'Chưa chọn ngày hợp lệ'}
                </strong>
              </div>

                <div className="booking-cost-row">
  <span>Gói phòng</span>
  <strong>
    {nights ? formatPrice(estimatedRoomTotal) : '—'}
  </strong>
</div>

{extraServices.map((item) => (
  <div className="booking-cost-row" key={item.service}>
    <span>
      {item.service_name} × {item.quantity || '—'}
    </span>
    <strong>
      {Number.isInteger(Number(item.quantity)) &&
      Number(item.quantity) > 0
        ? formatPrice(Number(item.unit_price) * Number(item.quantity))
        : '—'}
    </strong>
  </div>
))}

<div
  className="booking-cost-row booking-cost-total"
  aria-live="polite"
  aria-atomic="true"
>
  <span>Tổng dự kiến</span>
  <strong>
    {nights ? formatPrice(estimatedTotal) : '—'}
  </strong>
</div>

              <p className="muted">
                Đã tính dịch vụ mua thêm được chọn.
                Chưa bao gồm các khoản phát sinh khác trong lúc lưu trú.
              </p>

              <p className="booking-summary-note">
                Gửi yêu cầu chưa phải thanh toán hoặc xác nhận giữ
                phòng. Khách sạn sẽ kiểm tra tình trạng phòng và
                xác nhận sau.
              </p>
            </div>
          </aside>
        </div>
      </div>
    </section>
  )
}