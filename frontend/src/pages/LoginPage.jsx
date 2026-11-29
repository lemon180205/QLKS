import {
  Link,
  Navigate,
  useLocation,
  useNavigate,
} from 'react-router-dom'

import LoginForm from '../LoginForm'

export default function LoginPage({ auth, onLogin, notice }) {
  const navigate = useNavigate()
  const location = useLocation()

  const from = location.state?.from

  // Chỉ cho quay về đường dẫn đặt phòng nội bộ hợp lệ.
const destination =
  typeof from === 'string' &&
  (
    /^\/dat-phong\/[1-9][0-9]*$/.test(from) ||
    from === '/dat-phong-cua-toi'
  )
    ? from
    : '/'

  if (auth) {
    return <Navigate to={destination} replace />
  }

  return (
    <>
      <div className="container">
        {notice && (
          <p className="message" role="status">
            {notice}
          </p>
        )}
      </div>

      <LoginForm
        onLogin={(result) => {
          onLogin(result)
          navigate(destination, { replace: true })
        }}
      />

      <div className="container">
        <p>
          Chưa có tài khoản?{' '}
          <Link
  to="/dang-ky"
  state={{ from: destination }}
>
  Đăng ký
</Link>
        </p>

        <Link to="/">← Về trang chủ</Link>
      </div>
    </>
  )
}