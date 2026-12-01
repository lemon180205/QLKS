import './hotel-introduction.css'
const experiences = [
  {
    number: '01',
    category: 'THƯ GIÃN',
    title: 'Một khoảng nghỉ bên làn nước',
    description:
      'Không gian hồ bơi mang đến cảm hứng cho những buổi sáng nhẹ nhàng và khoảng thời gian nghỉ ngơi trong ngày.',
    image:
      'https://images.unsplash.com/photo-1576013551627-0cc20b96c2a7?auto=format&fit=crop&w=1000&q=85',
    alt: 'Hồ bơi ngoài trời — ảnh minh họa',
  },
  {
    number: '02',
    category: 'ẨM THỰC',
    title: 'Thưởng thức theo cách của bạn',
    description:
      'Khám phá lựa chọn ăn uống và buffet. Kiểm tra quyền lợi bữa ăn trong gói phòng hoặc chọn thêm dịch vụ phù hợp.',
    image:
      'https://images.unsplash.com/photo-1414235077428-338989a2e8c0?auto=format&fit=crop&w=1000&q=85',
    alt: 'Không gian nhà hàng — ảnh minh họa',
  },
  {
    number: '03',
    category: 'KHÁM PHÁ',
    title: 'Dành thời gian cho những trải nghiệm mới',
    description:
      'Kết hợp kỳ nghỉ với những buổi dạo phố, mua sắm và khám phá các điểm đến xung quanh theo lịch trình của bạn.',
    image:
      'https://images.unsplash.com/photo-1519567241046-7f570eee3ce6?auto=format&fit=crop&w=1000&q=85',
    alt: 'Không gian mua sắm — ảnh minh họa',
  },
]

export default function HotelIntroduction() {
  return (
    <section
      className="hotel-introduction"
      aria-labelledby="hotel-introduction-title"
    >
      <div className="container">
        <div className="hotel-introduction-heading">
          <div>
            <p className="eyebrow">KỲ NGHỈ TẠI AN NHIÊN</p>

            <h2 id="hotel-introduction-title">
              Nghỉ ngơi trọn vẹn,
              <br />
              tận hưởng từng khoảnh khắc.
            </h2>
          </div>

          <p className="hotel-introduction-copy">
            Một kỳ nghỉ không chỉ có căn phòng. Đó còn là
            thời gian dành cho bản thân, những bữa ăn và
            trải nghiệm cùng người bạn yêu quý.
          </p>
        </div>

        <div className="hotel-experience-grid">
          {experiences.map((item) => (
            <article
              className="hotel-experience-card"
              key={item.number}
            >
              <figure className="hotel-experience-photo">
                <img
                  src={item.image}
                  alt={item.alt}
                  loading="lazy"
                  width="1000"
                  height="750"
                  onError={(event) => {
                    event.currentTarget.style.display = 'none'
                  }}
                />

                <figcaption>Ảnh minh họa</figcaption>
              </figure>

              <div className="hotel-experience-content">
                <div className="hotel-experience-heading">
                  <p className="eyebrow">{item.category}</p>

                  <span aria-hidden="true">
                    {item.number}
                  </span>
                </div>

                <h3>{item.title}</h3>
                <p>{item.description}</p>
              </div>
            </article>
          ))}
        </div>

        <div className="hotel-introduction-bottom">
          <p>
            Chọn ngày lưu trú để khám phá phòng và quyền lợi
            trong từng gói.
          </p>

          <a className="button" href="#tim-phong">
            Tìm phòng cho kỳ nghỉ
          </a>
        </div>
      </div>
    </section>
  )
}