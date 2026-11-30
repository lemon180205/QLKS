import { useEffect, useState } from 'react'

export default function IncludedServicesEditor({
  request,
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
        const data = await request('services/', {
          signal: controller.signal,
        })

        if (!Array.isArray(data)) {
          throw new Error('Danh sách dịch vụ không hợp lệ.')
        }

        if (!controller.signal.aborted) {
          setServices(data)
        }
      } catch (err) {
        if (!controller.signal.aborted) {
          setError(err.message || 'Không tải được dịch vụ.')
        }
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false)
        }
      }
    }

    loadServices()

    return () => controller.abort()
  }, [request, reloadKey])

  function updateRow(index, field, nextValue) {
    onChange(
      value.map((item, position) =>
        position === index
          ? { ...item, [field]: nextValue }
          : item
      )
    )
  }

  return (
    <section
      className="admin-subsection"
      aria-labelledby="included-services-title"
    >
      <h3 id="included-services-title">
        Dịch vụ đã bao gồm trong giá phòng
      </h3>

      <p className="admin-muted">
        Những dịch vụ này nằm trong giá mỗi đêm,
        không cộng thêm giá lẻ vào tiền phòng.
      </p>

      {loading && (
        <p role="status">Đang tải danh mục dịch vụ...</p>
      )}

      {error && (
        <div>
          <p className="admin-alert error" role="alert">
            {error}
          </p>

          <button
            className="admin-button subtle"
            type="button"
            disabled={disabled || loading}
            onClick={() => setReloadKey((previous) => previous + 1)}
          >
            Thử lại
          </button>
        </div>
      )}

      {value.map((item, index) => (
        <div
          key={index}
          style={{
            padding: '16px',
            marginBottom: '12px',
            border: '1px solid #e1e9f0',
            borderRadius: '10px',
          }}
        >
          <div className="admin-form-grid">
            <label className="span-2">
              Dịch vụ
              <select
                required
                value={item.service}
                disabled={disabled || loading || Boolean(error)}
                onChange={(event) =>
                  updateRow(index, 'service', event.target.value)
                }
              >
                <option value="">Chọn dịch vụ</option>

                {services.map((service) => (
                  <option
                    key={service.id}
                    value={service.id}
                    disabled={
                      (!service.is_available &&
                        Number(item.service) !== service.id) ||
                      value.some(
                        (other, position) =>
                          position !== index &&
                          Number(other.service) === service.id
                      )
                    }
                  >
                    {service.name}
                    {!service.is_available ? ' — Tạm ngưng' : ''}
                  </option>
                ))}
              </select>
            </label>

            <label>
              Số lượng đã bao gồm
              <input
                type="number"
                min="1"
                max="2147483647"
                step="1"
                required
                value={item.quantity}
                disabled={disabled}
                onChange={(event) =>
                  updateRow(index, 'quantity', event.target.value)
                }
              />
            </label>

            <label>
              Áp dụng
              <select
                value={item.allowance_scope}
                disabled={disabled}
                onChange={(event) =>
                  updateRow(
                    index,
                    'allowance_scope',
                    event.target.value
                  )
                }
              >
                <option value="guest_night">
                  Mỗi khách / mỗi đêm
                </option>
                <option value="room_night">
                  Mỗi phòng / mỗi đêm
                </option>
                <option value="stay">
                  Mỗi kỳ lưu trú
                </option>
              </select>
            </label>
          </div>

          <button
            className="admin-button danger"
            type="button"
            disabled={disabled}
            style={{ marginTop: '12px' }}
            onClick={() =>
              onChange(value.filter((_, position) => position !== index))
            }
          >
            Bỏ khỏi gói phòng
          </button>
        </div>
      ))}

      {!loading && !error && (
        <button
          className="admin-button subtle"
          type="button"
          disabled={disabled || !services.some((service) =>
            service.is_available &&
            !value.some((item) => Number(item.service) === service.id)
          )}
          onClick={() =>
            onChange([
              ...value,
              {
                service: '',
                quantity: 1,
                allowance_scope: 'stay',
              },
            ])
          }
        >
          + Thêm dịch vụ đi kèm
        </button>
      )}

      {!loading && !error && services.length === 0 && (
        <p className="admin-muted">
          Chưa có dịch vụ. Hãy tạo tại mục Dịch vụ trước.
        </p>
      )}
    </section>
  )
}