import RoomSearchForm from '../RoomSearchForm'
import { Link } from 'react-router-dom'
import ServiceList from '../ServiceList'
const formatPrice = (value) =>
  new Intl.NumberFormat('vi-VN', {
    style: 'currency',
    currency: 'VND',
  }).format(Number(value))

export default function HomePage({
  rooms,
  loading,
  error,
  auth,
  criteria,
  onSearch,
  onViewRoom,
  onSelectRoom,
}) {
  return (
    <>
      <section className="hero">
        <div className="container">
          <p className="eyebrow">
            CHÀO MỪNG ĐẾN VỚI AN NHIÊN
          </p>

          <h1>
            Một nơi dừng chân,
            <br />
            một khoảng trời bình yên.
          </h1>

          <p className="hero-copy">
            Khám phá các loại phòng và lựa chọn không gian
            phù hợp cho kỳ nghỉ của bạn.
          </p>

          <a className="button" href="#rooms">
            Khám phá phòng nghỉ
          </a>

          <RoomSearchForm
            onSearch={onSearch}
            loading={loading}
            criteria={criteria}
          />
        </div>
      </section>

      <section className="section" id="rooms">
        <div className="container">
          <div className="section-heading">
            <div>
              <p className="eyebrow">KHÔNG GIAN NGHỈ NGƠI</p>

              <h2>Chọn phòng cho kỳ nghỉ của bạn</h2>

              <p className="muted">
                Giá tham khảo mỗi đêm. Tình trạng phòng cần
                được kiểm tra theo ngày lưu trú.
              </p>
            </div>
          </div>

          {loading && (
            <p role="status">Đang tải phòng...</p>
          )}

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

          {!loading && !error && (
            <div className="room-grid">
              {rooms.map((room) => (
                <article className="room-card" key={room.id}>
                  {room.image ? (
                    <img
                      className="room-image"
                      src={room.image}
                      alt={`Không gian ${room.name}`}
                      loading="lazy"
                    />
                  ) : (
                    <div className="room-placeholder">
                      Ảnh phòng đang được cập nhật
                    </div>
                  )}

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
                      {room.description ||
                        'Thông tin phòng đang được cập nhật.'}
                    </p>

                    <div
                      className="room-actions"
                      style={{ display: 'flex', gap: '10px' }}
                    >
                      <button
                        className="button button-secondary"
                        type="button"
                        style={{ flex: 1 }}
                        onClick={() => onViewRoom(room.id)}
                      >
                        Xem chi tiết
                      </button>
                      {auth ? (
                        <button
                          className="button"
                          type="button"
                          style={{ flex: 1 }}
                          onClick={() => onSelectRoom(room)}
                        >
                          Chọn phòng
                        </button>
                      ) : (
                        <Link
                          className="button"
                          style={{ flex: 1 }}
                          to="/dang-nhap"
                          state={{
                            from: `/dat-phong/${room.id}`,
                          }}
                        >
                          Đăng nhập để đặt
                        </Link>
                      )}
                    </div>
                  </div>
                </article>
              ))}
            </div>
          )}
        </div>
      </section>

      <ServiceList />
    </>
  )
}