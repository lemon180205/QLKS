import {
  Link,
  Navigate,
  useLocation,
  useNavigate,
} from 'react-router-dom'

import RegisterForm from '../RegisterForm'

export default function RegisterPage({ auth, onRegistered }) {
  const navigate = useNavigate()
  const location = useLocation()
  const from = location.state?.from

  const destination =
  typeof from === 'string' &&
  /^\/dat-phong\/[1-9][0-9]*$/.test(from)
    ? from
    : '/'
  if (auth) {
    return <Navigate to="/" replace />
  }

  return (
    <>
      <RegisterForm
        onRegistered={(user) => {
          onRegistered(user)
          navigate('/dang-nhap', { replace: true,  state: { from: destination },
 })
        }}
      />

      <div className="container">
        <p>
          Đã có tài khoản?{' '}
          <Link
  to="/dang-nhap"
  state={{ from: destination }}
>
  Đăng nhập
</Link>
        </p>

        <Link to="/">← Về trang chủ</Link>
      </div>
    </>
  )
}