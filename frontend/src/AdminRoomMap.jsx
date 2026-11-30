import { useEffect, useState } from 'react'
import './room-map.css'
export default function AdminRoomMap({ request, onOpenBooking }) {
  const [data, setData] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [reloadKey, setReloadKey] = useState(0)
  const [selectedRoomId, setSelectedRoomId] = useState(null)

  useEffect(() => {
    const controller = new AbortController()

    async function loadMap() {
      setLoading(true)
      setError('')

      try {
        const result = await request('room-map/', {
          signal: controller.signal,
        })

        if (!controller.signal.aborted) {
          setData(result)
        }
      } catch (err) {
        if (!controller.signal.aborted) {
          setError(err.message || 'Không tải được sơ đồ phòng.')
        }
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false)
        }
      }
    }

    loadMap()

    return () => controller.abort()
  }, [request, reloadKey])

  const selectedRoom = data?.floors
    .flatMap((floor) => floor.rooms)
    .find((room) => room.id === selectedRoomId)

  function reload() {
    setReloadKey((previous) => previous + 1)
  }

  return (
    <>
      <div className="admin-page-title">
        <div>
          <p className="admin-eyebrow">TÌNH TRẠNG LƯU TRÚ</p>
          <h1>Sơ đồ phòng</h1>
          <p className="admin-muted">
            Tình trạng hiện tại theo tầng. Bấm phòng để xem thông tin.
          </p>
        </div>

        <button
          className="admin-button subtle"
          type="button"
          disabled={loading}
          onClick={reload}
        >
          {loading ? 'Đang tải…' : 'Làm mới'}
        </button>
      </div>

      {error && (
        <div className="admin-alert error" role="alert">
          {error}
          <button
            className="admin-button subtle"
            type="button"
            disabled={loading}
            onClick={reload}
          >
            Thử lại
          </button>
        </div>
      )}

      {loading && !data && (
        <p role="status">Đang tải sơ đồ phòng...</p>
      )}

      {data && (
        <>
          <section className="admin-panel room-map-overview">
            <p className="admin-muted">
              Ngày {data.today.split('-').reverse().join('/')}
              {' · '}
              Tổng cộng {data.total_rooms} phòng
            </p>

            <div className="room-map-legend">
              {data.legend.map((item) => (
                <span key={item.state}>
                  <i
                    className={`room-map-dot ${item.state}`}
                    aria-hidden="true"
                  />
                  {item.label}: <strong>{item.count}</strong>
                </span>
              ))}
            </div>
          </section>

          {data.unassigned_count > 0 && (
            <p className="admin-alert warning" role="status">
              Có {data.unassigned_count} đơn giữ chỗ hoặc đang lưu trú
              chưa được gán phòng. Cần kiểm tra tại mục Đặt phòng.
            </p>
          )}

          {selectedRoom && (
            <section className="admin-panel room-map-detail">
              <div className="admin-panel-heading">
                <div>
                  <h2>Phòng {selectedRoom.number}</h2>
                  <p>
                    {selectedRoom.room_type_name}
                    {' · '}
                    {selectedRoom.label}
                  </p>
                </div>

                <button
                  className="admin-button subtle"
                  type="button"
                  onClick={() => setSelectedRoomId(null)}
                >
                  Đóng
                </button>
              </div>

              {selectedRoom.warning && (
                <p className="admin-alert warning">
                  {selectedRoom.warning}
                </p>
              )}

              {selectedRoom.bookings.length > 0 ? (
                <div className="room-map-bookings">
                  {selectedRoom.bookings.map((booking) => (
                    <button
                      className="admin-button subtle"
                      type="button"
                      key={booking.id}
                      onClick={() => onOpenBooking(booking.id)}
                    >
                      Đơn {booking.code} · {booking.status_display} →
                    </button>
                  ))}
                </div>
              ) : (
                <p className="admin-muted">
                  Không có đơn lưu trú hoặc giữ chỗ liên quan hôm nay.
                </p>
              )}
            </section>
          )}

          {data.floors.length === 0 && (
            <div className="admin-empty">
              <p>Chưa có phòng. Hãy thêm phòng trong mục Phòng.</p>
            </div>
          )}

          {data.floors.map((floor) => (
            <section className="admin-panel room-map-floor" key={floor.floor}>
              <h2>Tầng {floor.floor}</h2>

              <div className="room-map-grid">
                {floor.rooms.map((room) => (
                  <button
                    className={`room-map-tile ${room.state}`}
                    type="button"
                    key={room.id}
                    aria-pressed={selectedRoomId === room.id}
                    onClick={() => setSelectedRoomId(room.id)}
                  >
                    <strong>{room.number}</strong>
                    <span>{room.room_type_name}</span>
                    <small>{room.label}</small>

                    {room.warning && (
                      <small className="room-map-warning">
                        Cần kiểm tra
                      </small>
                    )}
                  </button>
                ))}
              </div>
            </section>
          ))}
        </>
      )}
    </>
  )
}