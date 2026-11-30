import { useEffect, useState } from 'react'
import './room-detail.css'
import HotelAmenities from './HotelAmenities'
const formatPrice = (value) =>
  new Intl.NumberFormat('vi-VN', {
    style: 'currency',
    currency: 'VND',
  }).format(Number(value))

export default function RoomDetail({ roomId, onBack, onBook }) {
  const [room, setRoom] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [reloadKey, setReloadKey] = useState(0)

  useEffect(() => {
    const controller = new AbortController()

    async function loadRoom() {
      setLoading(true)
      setError('')
      setRoom(null)

      try {
        const response = await fetch(`/api/room-types/${roomId}/`, {
          headers: { Accept: 'application/json' },
          signal: controller.signal,
        })

        if (response.status === 404) {
          throw new Error('Loại phòng không còn tồn tại.')
        }

        if (!response.ok) {
          throw new Error('Không tải được thông tin phòng.')
        }

        const data = await response.json()

        if (!controller.signal.aborted) {
          setRoom(data)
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

    loadRoom()

    return () => controller.abort()
  }, [roomId, reloadKey])

  const benefits = room?.included_services || []

  return (
    <section className="room-detail-page">
      <div className="container">
        <button
          className="room-detail-back"
          type="button"
          onClick={onBack}
        >
          <svg
            width="18"
            height="18"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <path d="M19 12H5M12 19l-7-7 7-7" />
          </svg>
          Tất cả phòng nghỉ
        </button>

        {loading && (
          <p role="status">Đang tải thông tin phòng...</p>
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

        {!loading && !error && room && (
          <article>
            <header className="room-detail-heading">
              <p className="eyebrow">AN NHIÊN HOTEL &amp; RETREAT</p>
              <h1>{room.name}</h1>

              <div className="room-detail-tags">
                <span className="room-detail-tag">
                  {room.tier_display}
                </span>

                <span className="room-detail-tag">
                  Tối đa {room.capacity} khách
                </span>

                {benefits.length > 0 && (
                  <span className="room-detail-tag">
                    Có dịch vụ đi kèm
                  </span>
                )}
              </div>
            </header>

            <div className="room-detail-layout">
              <div className="room-detail-main">
                {room.image ? (
                  <img
                    className="room-detail-photo"
                    src={room.image}
                    alt={`Không gian ${room.name}`}
                  />
                ) : (
                  <div className="room-detail-photo-empty">
                    Hình ảnh phòng đang được cập nhật
                  </div>
                )}

                <section
                  className="room-detail-card"
                  aria-labelledby="room-overview-title"
                >
                  <h2 id="room-overview-title">
                    Không gian nghỉ ngơi
                  </h2>

                  <p className="room-detail-description">
                    {room.description?.trim() ||
                      'Thông tin chi tiết phòng đang được cập nhật.'}
                  </p>
                </section>

                {benefits.length > 0 && (
                  <section
                    className="room-detail-card"
                    aria-labelledby="room-benefits-title"
                  >
                    <h2 id="room-benefits-title">
                      Quyền lợi trong gói phòng
                    </h2>

                    <ul className="room-detail-benefits">
                      {benefits.map((item) => (
                        <li key={item.service}>
                          <span
                            className="room-detail-benefit-icon"
                            aria-hidden="true"
                          >
                            ✓
                          </span>

                          <div>
                            <strong>{item.service_name}</strong>
                            <small>
                              Số lượng: {item.quantity}
                              {' · '}
                              {item.allowance_scope_display}
                            </small>
                          </div>
                        </li>
                      ))}
                    </ul>

                    <p className="room-detail-note">
                      Đã bao gồm trong giá mỗi đêm. Dịch vụ mua
                      thêm hoặc sử dụng ngoài hạn mức được tính riêng.
                    </p>
                  </section>
                )}
                <HotelAmenities />
                <section
                  className="room-detail-card"
                  aria-labelledby="room-booking-info-title"
                >
                  <h2 id="room-booking-info-title">
                    Thông tin đặt phòng
                  </h2>

                  <p className="room-detail-description">
                    Bạn sẽ chọn ngày lưu trú, số khách và các dịch vụ
                    mua thêm ở bước tiếp theo. Hệ thống kiểm tra lại
                    phòng trống khi nhận yêu cầu.
                  </p>

                  <p className="room-detail-note">
                    Yêu cầu đặt phòng cần được khách sạn xác nhận.
                    Gửi yêu cầu chưa đồng nghĩa với giữ phòng
                    hoặc thanh toán thành công.
                  </p>
                </section>
              </div>

              <aside
                className="room-detail-reservation"
                aria-label="Giá và đặt phòng"
              >
                <p className="eyebrow">GÓI PHÒNG CỦA BẠN</p>
                <h2>{room.name}</h2>

                <p className="room-detail-price-label">
                  Giá gói phòng
                </p>

                <p className="room-detail-price">
                  {formatPrice(room.price_per_night)}
                  {' '}
                  <small>/ đêm</small>
                </p>

                <div className="room-detail-summary">
                  <span>Tối đa {room.capacity} khách / phòng</span>

                  {benefits.length > 0 ? (
                    <span>
                      Bao gồm: {benefits
                        .map((item) => item.service_name)
                        .join(', ')}
                    </span>
                  ) : (
                    <span>
                      Chưa có dịch vụ đi kèm được công bố.
                    </span>
                  )}

                  <span>
                    Có thể chọn thêm dịch vụ khi đặt phòng
                  </span>
                </div>

                <button
                  className="button"
                  type="button"
                  onClick={() => onBook(room)}
                >
                  Chọn ngày và đặt phòng
                </button>

                <p className="room-detail-note">
                  Tổng tiền được tính theo số đêm và dịch vụ
                  mua thêm bạn chọn.
                </p>
              </aside>
            </div>
          </article>
        )}
      </div>
    </section>
  )
}