import { useState } from 'react'
import HotelIntroduction from '../HotelIntroduction'
import RoomSearchForm from '../RoomSearchForm'
import ServiceList from '../ServiceList'
import HotelHighlights from '../HotelHighlights'
import {
  getRoomDescription,
  getRoomImage,
  getRoomPresentation,
} from '../roomPresentation'

const formatPrice = (value) =>
  new Intl.NumberFormat('vi-VN', {
    style: 'currency',
    currency: 'VND',
  }).format(Number(value))

function RoomCardImage({ room }) {
  const image = getRoomImage(room)
  const fallbackImage = getRoomPresentation(room)?.images[0] || null
  const [imageFailed, setImageFailed] = useState(false)
  const [fallbackFailed, setFallbackFailed] = useState(false)
  const useFallback =
    imageFailed && fallbackImage && image !== fallbackImage
  const visibleImage = useFallback ? fallbackImage : image

  if (!visibleImage || (imageFailed && !useFallback) || fallbackFailed) {
    return (
      <div className="room-placeholder">
        Ảnh phòng đang được cập nhật
      </div>
    )
  }

  return (
    <img
      className="room-image"
      src={visibleImage}
      alt={`Không gian ${room.name}`}
      loading="lazy"
      onError={() => {
        if (!imageFailed) {
          setImageFailed(true)
        } else {
          setFallbackFailed(true)
        }
      }}
    />
  )
}

export default function HomePage({
  rooms,
  loading,
  hasSearched,
  searchResetKey,
  error,
  criteria,
  onSearch,
  onClearSearch,
  onViewRoom,
  onSelectRoom,
}) {
  return (
    <>
      <section
  className={`hero home-hero${hasSearched ? ' home-hero-results' : ''}`}
>
        <div className="container">
          {!hasSearched && (
            <>
              <p className="eyebrow">
                CHÀO MỪNG ĐẾN VỚI AN NHIÊN
              </p>

              <h1>
                Một nơi dừng chân,
                <br />
                một khoảng trời bình yên.
              </h1>

              <p className="hero-copy">
                Tìm cảm hứng cho kỳ nghỉ của bạn, khám phá dịch vụ
                tại An Nhiên và chọn phòng theo ngày lưu trú.
              </p>

              <a className="button" href="#tim-phong">
                Lên kế hoạch lưu trú
              </a>
            </>
          )}

          <RoomSearchForm
            key={searchResetKey}
            onSearch={onSearch}
            loading={loading}
            criteria={criteria}
          />
        </div>
      </section>

      {!hasSearched && (
        <>
          <HotelIntroduction />
          <HotelHighlights />
        </>
)}

      {hasSearched && (
        <section className="section" id="rooms" aria-live="polite">
          <div className="container">
            <div className="section-heading">
              <div>
                <p className="eyebrow">KHÔNG GIAN NGHỈ NGƠI</p>
                <h2>Kết quả tìm phòng</h2>
                <p className="muted">
                  Giá tham khảo mỗi đêm. Tình trạng phòng được
                  kiểm tra theo ngày lưu trú bạn đã chọn.
                </p>
              </div>
              <button
                className="button button-secondary"
                type="button"
                onClick={onClearSearch}
              >
                Xóa bộ lọc
              </button>
            </div>

            {loading && <p role="status">Đang tìm phòng phù hợp...</p>}

            {error && (
              <p className="form-errors" role="alert">
                {error}
              </p>
            )}

            {!loading && !error && rooms.length === 0 && (
              <p>
                Không tìm thấy loại phòng phù hợp.
                Bạn có thể thử ngày hoặc số khách khác.
              </p>
            )}

            {!loading && !error && rooms.length > 0 && (
              <div className="room-grid">
                {rooms.map((room) => (
                  <article className="room-card" key={room.id}>
                    <RoomCardImage
                      key={`${room.id}-${room.image || ''}`}
                      room={room}
                    />

                    <div className="room-content">
                      <h3>{room.name}</h3>

                      <p className="room-meta">
                        {room.tier_display}
                        {' · '}
                        Tối đa {room.capacity} khách
                      </p>

                      <p className="price">
                        {formatPrice(room.price_per_night)}
                        {' '}
                        <span>/ đêm</span>
                      </p>

                      <p className="muted">
                        {getRoomDescription(room) ||
                          'Thông tin phòng đang được cập nhật.'}
                      </p>

                      <div className="room-actions">
                        <button
                          className="button button-secondary"
                          type="button"
                          onClick={() => onViewRoom(room.id)}
                        >
                          Xem chi tiết
                        </button>
                        <button
                          className="button"
                          type="button"
                          onClick={() => onSelectRoom(room)}
                        >
                          Chọn phòng
                        </button>
                      </div>
                    </div>
                  </article>
                ))}
              </div>
            )}
          </div>
        </section>
      )}

      {!hasSearched && <ServiceList />}
    </>
  )
}
