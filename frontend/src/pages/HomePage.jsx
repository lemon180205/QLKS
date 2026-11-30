import RoomSearchForm from '../RoomSearchForm'
import ServiceList from '../ServiceList'
const formatPrice = (value) =>
  new Intl.NumberFormat('vi-VN', {
    style: 'currency',
    currency: 'VND',
  }).format(Number(value))

export default function HomePage({
  rooms,
  loading,
  hasSearched,
  error,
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
            Tìm cảm hứng cho kỳ nghỉ của bạn, khám phá dịch vụ
            tại An Nhiên và chọn phòng theo ngày lưu trú.
          </p>

          <a className="button" href="#tim-phong">
            Lên kế hoạch lưu trú
          </a>

          <RoomSearchForm
            onSearch={onSearch}
            loading={loading}
            criteria={criteria}
          />
        </div>
      </section>

      <section className="section inspiration-section">
        <div className="container">
          <div className="section-heading">
            <div>
              <p className="eyebrow">GÓC CẢM HỨNG</p>
              <h2>Mỗi chuyến đi, một cách tận hưởng riêng</h2>
              <p className="muted">
                Một vài gợi ý nhỏ để bạn bắt đầu lên kế hoạch
                cho kỳ nghỉ của mình.
              </p>
            </div>
          </div>

          <div className="inspiration-grid">
            <article className="inspiration-card">
              <span className="inspiration-number">01</span>
              <p className="inspiration-label">NGHỈ NGƠI</p>
              <h3>Chậm lại một nhịp</h3>
              <p>
                Để dành khoảng trống trong lịch trình, tận hưởng
                thời gian nghỉ ngơi và chọn ngày lưu trú phù hợp
                với bạn.
              </p>
            </article>

            <article className="inspiration-card inspiration-card-together">
              <span className="inspiration-number">02</span>
              <p className="inspiration-label">BÊN NHAU</p>
              <h3>Đi cùng những người thân yêu</h3>
              <p>
                Nhập đúng số khách để tham khảo loại phòng có
                sức chứa phù hợp cho cả nhóm.
              </p>
            </article>

            <article className="inspiration-card inspiration-card-explore">
              <span className="inspiration-number">03</span>
              <p className="inspiration-label">KHÁM PHÁ</p>
              <h3>Lên lịch theo cách của bạn</h3>
              <p>
                Tham khảo các dịch vụ tại khách sạn rồi kết hợp
                cùng những hoạt động bạn yêu thích.
              </p>
            </article>
          </div>
        </div>
      </section>

      <section className="section stay-section">
        <div className="container">
          <div className="section-heading">
            <div>
              <p className="eyebrow">LƯU TRÚ TẠI AN NHIÊN</p>
              <h2>Lên kế hoạch dễ dàng, từng bước rõ ràng</h2>
              <p className="muted">
                Từ lúc chọn ngày đến khi gửi yêu cầu, bạn có thể
                chủ động xem thông tin cần thiết cho chuyến đi.
              </p>
            </div>
          </div>

          <div className="booking-steps">
            <article className="booking-step">
              <span className="booking-step-number">01</span>
              <h3>Chọn ngày và số khách</h3>
              <p>
                Tìm phòng theo thời gian lưu trú và số người
                để xem những lựa chọn phù hợp.
              </p>
            </article>

            <article className="booking-step">
              <span className="booking-step-number">02</span>
              <h3>Xem thông tin phòng</h3>
              <p>
                Tham khảo sức chứa, mô tả và giá phòng tính
                theo mỗi đêm trước khi lựa chọn.
              </p>
            </article>

            <article className="booking-step">
              <span className="booking-step-number">03</span>
              <h3>Gửi yêu cầu đặt phòng</h3>
              <p>
                Đăng nhập hoặc đăng ký để gửi yêu cầu. Khách
                sạn sẽ xác nhận thông tin đặt phòng sau đó.
              </p>
            </article>
          </div>

          <p className="booking-note">
            <strong>Lưu ý:</strong> Yêu cầu gửi đi chưa phải là
            xác nhận lưu trú hoặc thanh toán thành công.
          </p>
        </div>
      </section>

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

      <ServiceList />
    </>
  )
}