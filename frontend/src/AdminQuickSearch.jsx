import { useEffect, useState } from 'react'
import './admin-quick-search.css'
export default function AdminQuickSearch({ request, onSelect }) {
  const [query, setQuery] = useState('')
  const [includeHistory, setIncludeHistory] = useState(false)
  const [results, setResults] = useState([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [searched, setSearched] = useState(false)
  const [open, setOpen] = useState(false)

  useEffect(() => {
    const search = query.trim()

    if (!search) return

    const controller = new AbortController()

    const timer = window.setTimeout(async () => {
      setLoading(true)
      setError('')

      try {
        const params = new URLSearchParams({ search })

        if (!includeHistory) {
          params.set('scope', 'active')
        }

        const data = await request(`bookings/?${params}`, {
          signal: controller.signal,
        })

        if (!Array.isArray(data)) {
          throw new Error('Dữ liệu tìm kiếm không hợp lệ.')
        }

        if (!controller.signal.aborted) {
          setResults(data)
          setSearched(true)
        }
      } catch (err) {
        if (!controller.signal.aborted) {
          setError(err.message || 'Không tìm được đơn.')
          setResults([])
        }
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false)
        }
      }
    }, 350)

    return () => {
      window.clearTimeout(timer)
      controller.abort()
    }
  }, [query, includeHistory, request])

  function resetResults() {
    setResults([])
    setError('')
    setSearched(false)
    setLoading(false)
  }

  function selectBooking(booking) {
    setOpen(false)
    setQuery('')
    resetResults()
    onSelect(booking.id)
  }

  return (
    <div
      className="admin-quick-search"
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) {
          setOpen(false)
        }
      }}
      onKeyDown={(event) => {
        if (event.key === 'Escape') {
          setOpen(false)
        }
      }}
    >
      <label
        className="admin-quick-search-label"
        htmlFor="admin-quick-search-input"
      >
        Tìm khách / phòng
      </label>

      <div className="admin-quick-search-input">
        <input
          id="admin-quick-search-input"
          type="search"
          autoComplete="off"
          placeholder="Số phòng, tên, email, điện thoại, mã đơn…"
          value={query}
          aria-controls="admin-quick-search-results"
          onFocus={() => setOpen(true)}
          onChange={(event) => {
            setQuery(event.target.value)
            resetResults()
            setOpen(true)
          }}
        />
      </div>

      {open && query.trim() && (
        <div
          className="admin-quick-search-panel"
          id="admin-quick-search-results"
        >
          <label className="admin-quick-search-history">
            <input
              type="checkbox"
              checked={includeHistory}
              onChange={(event) => {
                setIncludeHistory(event.target.checked)
                resetResults()
              }}
            />
            Tìm cả đơn đã trả phòng hoặc đã hủy
          </label>

          {loading && (
            <p role="status">Đang tìm...</p>
          )}

          {error && (
            <p className="admin-alert error" role="alert">
              {error}
            </p>
          )}

          {!loading && !error && searched && results.length === 0 && (
            <p role="status">Không tìm thấy đơn phù hợp.</p>
          )}

          {!loading && !error && results.length > 0 && (
            <>
              <p className="admin-quick-search-caption">
                {includeHistory
                  ? 'Kết quả gồm cả lịch sử'
                  : 'Ưu tiên khách đang lưu trú'}
              </p>

              <ul className="admin-quick-search-results">
                {results.slice(0, 8).map((booking) => (
                  <li key={booking.id}>
                    <button
                      type="button"
                      onClick={() => selectBooking(booking)}
                    >
                      <strong>
                        {booking.assigned_room_number
                          ? `Phòng ${booking.assigned_room_number}`
                          : 'Chưa gán phòng'}
                        {' · '}
                        {booking.guest_name}
                      </strong>

                      <span>
                        {booking.code} · {booking.status_display}
                      </span>

                      <span>
                        {booking.phone || 'Chưa có điện thoại'}
                        {booking.email && ` · ${booking.email}`}
                      </span>

                      <small>
                        {booking.check_in} → {booking.check_out}
                      </small>
                    </button>
                  </li>
                ))}
              </ul>

              {results.length > 8 && (
                <p className="admin-quick-search-caption">
                  Đang hiển thị 8 kết quả đầu. Nhập cụ thể hơn
                  để tìm đúng khách.
                </p>
              )}
            </>
          )}
        </div>
      )}
    </div>
  )
}