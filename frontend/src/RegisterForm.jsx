import { useState } from 'react'

export default function RegisterForm({ onRegistered }) {
  const [values, setValues] = useState({
    username: '',
    first_name: '',
    last_name: '',
    email: '',
    phone: '',
    password1: '',
    password2: '',
  })

  const [showPasswords, setShowPasswords] = useState(false)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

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

    if (!values.username.trim()) {
      setError('Bạn hãy nhập tên đăng nhập.')
      return
    }

    if (values.password1 !== values.password2) {
      setError('Hai mật khẩu chưa giống nhau.')
      return
    }

    setLoading(true)
    setError('')

    try {
      const response = await fetch('/api/auth/register/', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
        body: JSON.stringify({
          ...values,
          username: values.username.trim(),
          first_name: values.first_name.trim(),
          last_name: values.last_name.trim(),
          email: values.email.trim(),
          phone: values.phone.trim(),
        }),
      })

      const data = await response.json()

      if (!response.ok) {
        const message =
          data && typeof data === 'object'
            ? Object.values(data).flat().join(' ')
            : ''

        throw new Error(message || 'Không đăng ký được tài khoản.')
      }

      setValues((previous) => ({
        ...previous,
        password1: '',
        password2: '',
      }))

      onRegistered(data)
    } catch (err) {
      setError(
        err instanceof TypeError
          ? 'Không kết nối được máy chủ. Vui lòng thử lại.'
          : err.message || 'Không thể đăng ký. Vui lòng thử lại.'
      )
    } finally {
      setLoading(false)
    }
  }

  const fields = [
    {
      name: 'username',
      label: 'Tên đăng nhập',
      type: 'text',
      autoComplete: 'username',
      placeholder: 'Chọn tên đăng nhập',
      required: true,
      wide: true,
    },
    {
      name: 'last_name',
      label: 'Họ',
      type: 'text',
      autoComplete: 'family-name',
      placeholder: 'Nguyễn',
    },
    {
      name: 'first_name',
      label: 'Tên',
      type: 'text',
      autoComplete: 'given-name',
      placeholder: 'Minh Anh',
    },
    {
      name: 'email',
      label: 'Email',
      type: 'email',
      autoComplete: 'email',
      placeholder: 'ban@example.com',
      required: true,
      wide: true,
    },
    {
      name: 'phone',
      label: 'Số điện thoại',
      type: 'tel',
      autoComplete: 'tel',
      placeholder: 'Nhập số điện thoại',
      wide: true,
    },
    {
      name: 'password1',
      label: 'Mật khẩu',
      type: 'password',
      autoComplete: 'new-password',
      placeholder: 'Tạo mật khẩu',
      required: true,
    },
    {
      name: 'password2',
      label: 'Nhập lại mật khẩu',
      type: 'password',
      autoComplete: 'new-password',
      placeholder: 'Xác nhận mật khẩu',
      required: true,
    },
  ]

  return (
    <section aria-labelledby="register-title">
      <h2 id="register-title">Tạo tài khoản</h2>

      <p className="auth-description">
        Chào bạn đến với An Nhiên. Điền thông tin để bắt đầu.
        Các mục có dấu * là bắt buộc.
      </p>

      <form
        className="stacked-form"
        onSubmit={handleSubmit}
        aria-busy={loading}
      >
        <div className="auth-register-grid">
          {fields.map((field) => (
            <div
              className={`form-field${field.wide ? ' auth-field-wide' : ''}`}
              key={field.name}
            >
              <label htmlFor={`register-${field.name}`}>
                {field.label}
                {field.required && ' *'}
              </label>

              <input
                id={`register-${field.name}`}
                name={field.name}
                type={
                  field.type === 'password' && showPasswords
                    ? 'text'
                    : field.type
                }
                autoComplete={field.autoComplete}
                autoCapitalize={
                  field.name === 'username' ? 'none' : undefined
                }
                spellCheck={
                  field.name === 'username' ? false : undefined
                }
                placeholder={field.placeholder}
                value={values[field.name]}
                onChange={handleChange}
                required={Boolean(field.required)}
                disabled={loading}
                aria-describedby={
                  field.type === 'password'
                    ? 'register-password-help'
                    : undefined
                }
              />
            </div>
          ))}
        </div>

        <label
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '8px',
            fontSize: '14px',
            cursor: 'pointer',
          }}
        >
          <input
            type="checkbox"
            checked={showPasswords}
            onChange={(event) => setShowPasswords(event.target.checked)}
            disabled={loading}
          />
          Hiện mật khẩu
        </label>

        <p
          id="register-password-help"
          className="muted"
          style={{ margin: 0, fontSize: '13px' }}
        >
          Chọn mật khẩu đủ mạnh, tránh chỉ dùng chữ số hoặc
          thông tin cá nhân dễ đoán.
        </p>

        {error && (
          <p className="form-errors" role="alert">
            {error}
          </p>
        )}

        <button
          className="button"
          type="submit"
          disabled={loading}
        >
          {loading ? 'Đang tạo tài khoản...' : 'Tạo tài khoản'}
        </button>
      </form>
    </section>
  )
}