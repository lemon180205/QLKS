import './hotel-highlights.css'
const highlights = [
  {
    number: '01',
    eyebrow: 'KHÔNG GIAN CỦA BẠN',
    title: 'Khép lại ngày dài, mở ra một khoảng nghỉ.',
    description:
      'Dành cho mình một không gian riêng để nghỉ ngơi sau hành trình. Xem hình ảnh, sức chứa và thông tin từng loại phòng để tìm nơi dừng chân phù hợp.',
    note:
      'Thông tin phòng và quyền lợi đi kèm được trình bày rõ trước khi bạn gửi yêu cầu.',
    image:
      'https://images.unsplash.com/photo-1611892440504-42a792e24d32?auto=format&fit=crop&w=1200&q=85',
    alt: 'Không gian phòng nghỉ — ảnh minh họa',
    action: 'Khám phá phòng nghỉ',
  },
  {
    number: '02',
    eyebrow: 'NHỮNG KHOẢNH KHẮC BÊN NHAU',
    title: 'Đi cùng nhau, lưu giữ nhiều hơn.',
    description:
      'Một chuyến đi đôi, kỳ nghỉ gia đình hay cuộc hẹn cùng bạn bè đều bắt đầu từ những lựa chọn nhỏ. Chọn ngày và số khách để tìm loại phòng phù hợp với nhóm của bạn.',
    note:
      'Sức chứa được ghi riêng cho từng loại phòng, giúp bạn dễ đối chiếu trước khi đặt.',
    image:
      'https://images.unsplash.com/photo-1511895426328-dc8714191300?auto=format&fit=crop&w=1200&q=85',
    alt: 'Gia đình dành thời gian bên nhau — ảnh minh họa',
    action: 'Tìm phòng cho chuyến đi',
  },
  {
    number: '03',
    eyebrow: 'CHỦ ĐỘNG LÊN KẾ HOẠCH',
    title: 'Một kỳ nghỉ vừa vặn với bạn.',
    description:
      'Bắt đầu bằng gói phòng phù hợp, sau đó chọn thêm những dịch vụ bạn cần. Quyền lợi đã bao gồm và các khoản mua thêm được tách riêng để bạn dễ theo dõi chi phí.',
    note:
      'Tổng tiền dự kiến được hiển thị trước khi gửi yêu cầu; khách sạn xác nhận tình trạng phòng sau đó.',
    image:
      'https://images.unsplash.com/photo-1455390582262-044cdead277a?auto=format&fit=crop&w=1200&q=85',
    alt: 'Sổ tay lên kế hoạch chuyến đi — ảnh minh họa',
    action: 'Lên kế hoạch lưu trú',
  },
]

export default function HotelHighlights() {
  return (
    <section
      className="hotel-highlights"
      aria-label="Trải nghiệm lưu trú tại An Nhiên"
    >
      <div className="container">
        {highlights.map((item, index) => (
          <article
            className={
              `hotel-highlight${index % 2 === 1
                ? ' hotel-highlight-reverse'
                : ''}`
            }
            key={item.number}
          >
            <figure className="hotel-highlight-photo">
              <img
                src={item.image}
                alt={item.alt}
                width="1200"
                height="900"
                loading="lazy"
                onError={(event) => {
                  event.currentTarget.style.display = 'none'
                }}
              />

              <figcaption>Ảnh minh họa</figcaption>
            </figure>

            <div className="hotel-highlight-content">
              <span
                className="hotel-highlight-number"
                aria-hidden="true"
              >
                {item.number}
              </span>

              <p className="eyebrow">{item.eyebrow}</p>
              <h2>{item.title}</h2>

              <p className="hotel-highlight-description">
                {item.description}
              </p>

              <p className="hotel-highlight-note">
                {item.note}
              </p>

              <a
                className="hotel-highlight-link"
                href="#tim-phong"
              >
                {item.action}
                <span aria-hidden="true"> →</span>
              </a>
            </div>
          </article>
        ))}
      </div>
    </section>
  )
}