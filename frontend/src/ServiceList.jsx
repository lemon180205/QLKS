import { useEffect, useState } from 'react'

const formatPrice = (value) =>
  new Intl.NumberFormat('vi-VN', {
    style: 'currency',
    currency: 'VND',
  }).format(Number(value))

export default function ServiceList() {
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
          throw new Error(
            `Không tải được dịch vụ (${response.status}).`
          )
        }

        const data = await response.json()

        if (!Array.isArray(data)) {
          throw new Error('Dữ liệu dịch vụ không hợp lệ.')
        }

        setServices(data)
      } catch (err) {
        if (err.name !== 'AbortError') {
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

  return (
    <section className="section" id="services">
      <div className="container">
        <p className="eyebrow">TRẢI NGHIỆM TẠI AN NHIÊN</p>
        <h2>Dịch vụ tại khách sạn</h2>

        <p className="muted">
          Tham khảo các dịch vụ đang phục vụ.
          Liên hệ lễ tân để được hỗ trợ khi lưu trú.
        </p>

        {loading && (
          <p role="status">Đang tải dịch vụ...</p>
        )}

        {error && (
          <div>
            <p className="form-errors" role="alert">
              {error}
            </p>

            <button
              className="button button-secondary"
              type="button"
              onClick={() => setReloadKey((value) => value + 1)}
            >
              Thử lại
            </button>
          </div>
        )}

        {!loading && !error && services.length === 0 && (
          <p>Thông tin dịch vụ đang được cập nhật.</p>
        )}

        {!loading && !error && (
          <div className="service-grid">
            {services.map((service) => (
              <article className="service-card" key={service.id}>
                <p className="eyebrow">
                  {service.category_display}
                </p>

                <h3>{service.name}</h3>

                <p
                  className="muted"
                  style={{ whiteSpace: 'pre-line' }}
                >
                  {service.description ||
                    'Liên hệ lễ tân để biết thêm chi tiết.'}
                </p>

                <p className="price">
                  {formatPrice(service.price)}
                  {' '}
                  <span>/ dịch vụ</span>
                </p>
              </article>
            ))}
          </div>
        )}
      </div>
    </section>
  )
}