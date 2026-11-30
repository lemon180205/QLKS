import { useEffect, useId, useRef, useState } from 'react'
import './hotel-amenities.css'
const iconPaths = {
  internet: 'M3 8a15 15 0 0 1 18 0M6 12a10 10 0 0 1 12 0M9 16a5 5 0 0 1 6 0M12 20h.01',
  parking: 'M9 18V6h4a4 4 0 0 1 0 8H9',
  reception: 'M4 17h16M6 17v-3a6 6 0 0 1 12 0v3M12 6V4M10 4h4',
  dining: 'M5 3v6a3 3 0 0 0 6 0V3M8 3v18M19 3v18M19 3c-4 3-4 9 0 9',
  cleaning: 'M8 3h8l5 5-3 3-2-2v12H8V9l-2 2-3-3 5-5M9 3a3 3 0 0 0 6 0',
  safety: 'M12 3 3 7v5c0 5 9 9 9 9s9-4 9-9V7l-9-4M8 12l3 3 5-6',
  common: 'M3 21h18M5 21V3h14v18M9 7h1M14 7h1M9 11h1M14 11h1M10 21v-6h4v6',
  transport: 'M3 15h18l-2-7H5l-2 7M5 8l2-4h10l2 4M3 15v5h3v-3h12v3h3v-5M6 13h.01M18 13h.01',
  wellness: 'M12 21c-5-3-8-7-8-11a4 4 0 0 1 8-1 4 4 0 0 1 8 1c0 4-3 8-8 11',
}

function AmenityItem({ item, detailed = false }) {
  return (
    <div className="hotel-amenity-item">
      <svg
        width="24"
        height="24"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <path d={iconPaths[item.category] || 'M5 12l4 4L19 6'} />
      </svg>

      <div>
        <span className="hotel-amenity-name">{item.name}</span>
        {' '}
        <span className={`hotel-amenity-fee ${item.fee_policy}`}>
          {item.fee_policy_display}
        </span>

        {detailed && item.description && (
          <p className="hotel-amenity-description">
            {item.description}
          </p>
        )}
      </div>
    </div>
  )
}

export default function HotelAmenities() {
  const [amenities, setAmenities] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [reloadKey, setReloadKey] = useState(0)

  const dialogRef = useRef(null)
  const titleId = useId()
  const dialogTitleId = useId()

  useEffect(() => {
    const controller = new AbortController()

    async function loadAmenities() {
      setLoading(true)
      setError('')

      try {
        const response = await fetch('/api/amenities/', {
          headers: { Accept: 'application/json' },
          signal: controller.signal,
        })

        if (!response.ok) {
          throw new Error('Không tải được tiện nghi khách sạn.')
        }

        const data = await response.json()

        if (!Array.isArray(data)) {
          throw new Error('Dữ liệu tiện nghi không hợp lệ.')
        }

        if (!controller.signal.aborted) {
          setAmenities(data)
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

    loadAmenities()

    return () => controller.abort()
  }, [reloadKey])

  const featured = amenities.filter((item) => item.is_featured)
  const preview = (
    featured.length > 0 ? featured : amenities
  ).slice(0, 6)

  const groups = new Map()

  for (const item of amenities) {
    if (!groups.has(item.category)) {
      groups.set(item.category, {
        title: item.category_display,
        items: [],
      })
    }

    groups.get(item.category).items.push(item)
  }

  if (!loading && !error && amenities.length === 0) {
    return null
  }

  return (
    <section
      className="room-detail-card hotel-amenities"
      aria-labelledby={titleId}
    >
      <h2 id={titleId}>Tiện nghi &amp; dịch vụ chung</h2>

      <p className="hotel-amenities-intro">
        Tiện nghi khách sạn cung cấp. Phí sử dụng áp dụng theo
        từng mục; quyền lợi đã bao gồm trong gói phòng được ghi riêng.
      </p>

      {loading && (
        <p role="status">Đang tải tiện nghi...</p>
      )}

      {error && (
        <div>
          <p className="form-errors" role="alert">{error}</p>

          <button
            className="button button-secondary"
            type="button"
            onClick={() => setReloadKey((previous) => previous + 1)}
          >
            Thử lại
          </button>
        </div>
      )}

      {!loading && !error && preview.length > 0 && (
        <>
          <div className="hotel-amenities-preview">
            {preview.map((item) => (
              <AmenityItem key={item.id} item={item} />
            ))}
          </div>

          <button
            className="hotel-amenities-view-all"
            type="button"
            onClick={() => dialogRef.current?.showModal()}
          >
            Xem tất cả tiện nghi →
          </button>
        </>
      )}

      <dialog
        className="hotel-amenities-dialog"
        ref={dialogRef}
        aria-labelledby={dialogTitleId}
        onClick={(event) => {
          if (event.target !== event.currentTarget) return

          const rect = event.currentTarget.getBoundingClientRect()
          const outside =
            event.clientX < rect.left ||
            event.clientX > rect.right ||
            event.clientY < rect.top ||
            event.clientY > rect.bottom

          if (outside) dialogRef.current?.close()
        }}
      >
        <div className="hotel-amenities-dialog-header">
          <h2 id={dialogTitleId}>Tiện nghi &amp; dịch vụ</h2>

          <button
            className="hotel-amenities-close"
            type="button"
            aria-label="Đóng bảng tiện nghi"
            onClick={() => dialogRef.current?.close()}
          >
            ×
          </button>
        </div>

        <div className="hotel-amenities-groups">
          {Array.from(groups.entries()).map(([key, group]) => (
            <section key={key}>
              <h3>{group.title}</h3>

              {group.items.map((item) => (
                <AmenityItem
                  key={item.id}
                  item={item}
                  detailed
                />
              ))}
            </section>
          ))}
        </div>
      </dialog>
    </section>
  )
}