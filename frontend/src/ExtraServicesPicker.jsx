import { useEffect, useState } from 'react'

const formatPrice = (value) =>
  new Intl.NumberFormat('vi-VN', {
    style: 'currency',
    currency: 'VND',
  }).format(Number(value))

export default function ExtraServicesPicker({
  value = [],
  onChange,
  disabled = false,
}) {
  const [services, setServices] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [reloadKey, setReloadKey] = useState(0)

  useEffect(() => {
    const controller = new AbortController()

    async function loadServices() {
      setLoading(true)
      setError('')

      try {
        const response = await fetch('/api/services/', {
          headers: { Accept: 'application/json' },
          signal: controller.signal,
        })

        if (!response.ok) {
          throw new Error('Không tải được dịch vụ bổ sung.')
        }

        const data = await response.json()

        if (!Array.isArray(data)) {
          throw new Error('Danh sách dịch vụ không hợp lệ.')
        }

        if (!controller.signal.aborted) {
          setServices(data)
        }
      } catch (err) {
        if (!controller.signal.aborted) {
          setError(
            err instanceof TypeError
              ? 'Không kết nối được máy chủ.'
              : err.message
          )
        }
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false)
        }
      }
    }

    loadServices()

    return () => controller.abort()
  }, [reloadKey])

  function toggleService(service, checked) {
    if (checked) {
      onChange([
        ...value,
        {
          service: service.id,
          service_name: service.name,
          quantity: 1,
          unit_price: service.price,
        },
      ])
    } else {
      onChange(
        value.filter((item) => item.service !== service.id)
      )
    }
  }

  return (
    <fieldset disabled={disabled}>
      <legend>Dịch vụ mua thêm</legend>

      <p className="muted" style={{ marginTop: 0 }}>
        Không bắt buộc. Các dịch vụ được chọn sẽ tính phí riêng,
        ngoài quyền lợi đã bao gồm trong gói phòng.
      </p>

      {loading && (
        <p role="status">Đang tải dịch vụ...</p>
      )}

      {error && (
        <div>
          <p className="form-errors" role="alert">{error}</p>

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

      {!loading && !error && services.length === 0 && (
        <p className="muted">
          Hiện chưa có dịch vụ bổ sung.
        </p>
      )}

      {!loading && !error && services.map((service) => {
        const selected = value.find(
          (item) => item.service === service.id
        )

        return (
          <div
            key={service.id}
            style={{
              marginBottom: '12px',
              padding: '16px',
              border: '1px solid #dce6ef',
              borderRadius: '10px',
            }}
          >
            <label
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '10px',
                cursor: 'pointer',
              }}
            >
              <input
                type="checkbox"
                checked={Boolean(selected)}
                onChange={(event) =>
                  toggleService(service, event.target.checked)
                }
              />

              <strong>{service.name}</strong>
            </label>

            {service.description && (
              <p className="muted">{service.description}</p>
            )}

            <p style={{ margin: '10px 0' }}>
              Đơn giá: <strong>{formatPrice(service.price)}</strong>
            </p>

            {selected && (
              <div className="form-field">
                <label htmlFor={`extra-service-${service.id}`}>
                  Số lượng
                </label>

                <input
                  id={`extra-service-${service.id}`}
                  type="number"
                  min="1"
                  max="2147483647"
                  step="1"
                  required
                  value={selected.quantity}
                  onChange={(event) => {
                    const quantity = event.target.value

                    onChange(
                      value.map((item) =>
                        item.service === service.id
                          ? { ...item, quantity }
                          : item
                      )
                    )
                  }}
                />

                <small>
                  Tính theo số lượng bạn chọn,
                  không tự nhân theo số đêm lưu trú.
                </small>
              </div>
            )}
          </div>
        )
      })}
    </fieldset>
  )
}