import { Link } from 'react-router-dom'
import './site-footer.css'

export default function SiteFooter() {
  return (
    <footer className="site-footer">
      <div className="container">
        <div className="site-footer-grid">
          <div className="site-footer-brand">
            <Link className="brand" to="/">
              <span className="brand-mark" aria-hidden="true">
                A
              </span>

              <span>
                An Nhiên
                <small>HOTEL &amp; RETREAT</small>
              </span>
            </Link>

            <p>
              Một nơi dừng chân, một khoảng trời bình yên.
              Tìm không gian nghỉ ngơi phù hợp cho kỳ nghỉ
              của bạn.
            </p>
          </div>

          <nav aria-labelledby="footer-explore-title">
            <h2 id="footer-explore-title">Khám phá</h2>

            <ul className="site-footer-links">
              <li>
                <Link to="/">Phòng nghỉ</Link>
              </li>
              <li>
                <Link to="/dat-phong-cua-toi">
                  Đặt phòng của tôi
                </Link>
              </li>
            </ul>
          </nav>

          <div>
            <h2>Lưu ý khi đặt phòng</h2>

            <p>
              Giá phòng được tính theo đêm. Bạn hãy chọn ngày
              lưu trú để kiểm tra tình trạng phòng.
            </p>

            <p>
              Yêu cầu đặt phòng cần được khách sạn xác nhận
              trước khi hoàn tất giữ phòng.
            </p>
          </div>
        </div>

        <div className="site-footer-bottom">
          <small>
            © {new Date().getFullYear()} An Nhiên Hotel.
          </small>

          <span>Trân trọng từng khoảnh khắc nghỉ ngơi.</span>
        </div>
      </div>
    </footer>
  )
}