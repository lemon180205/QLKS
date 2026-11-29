import { useEffect, useState } from 'react'
import { Link, Navigate, useNavigate, useParams } from 'react-router-dom'

import BookingForm from '../BookingForm'

export default function BookingPage({
  auth,
  criteria,
}) {
  const { roomId } = useParams()
  const navigate = useNavigate()

  const [room, setRoom] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const validRoomId = /^[1-9][0-9]*$/.test(roomId || '')

  useEffect(() => {
    if (!validRoomId) return

    const controller = new AbortController()

    async function loadRoom() {
      setLoading(true)
      setError('')

      try {
        const response = await fetch(`/api/room-types/${roomId}/`, {
          headers: { Accept: 'application/json' },
          signal: controller.signal,
        })

        if (response.status === 404) {
          throw new Error('Loại phòng không còn tồn tại.')
        }

        if (!response.ok) {
          throw new Error('Không tải được thông tin phòng.')
        }

        setRoom(await response.json())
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

    loadRoom()

    return () => controller.abort()
  }, [roomId, validRoomId])

  if (!validRoomId) {
    return <Navigate to="/" replace />
  }

  return (
    <>
      <div className="container">
<Link
  className="booking-back"
  to={`/phong/${roomId}`}
  aria-label="Quay lại thông tin phòng"
  title="Quay lại thông tin phòng"
>
  <svg
    width="20"
    height="20"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.8"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    <path d="M19 12H5M12 19l-7-7 7-7" />
  </svg>
</Link>

        {loading && (
          <p role="status">Đang tải thông tin phòng...</p>
        )}

        {error && (
          <p className="form-errors" role="alert">
            {error}
          </p>
        )}
      </div>

      {!loading && !error && room && (
        <BookingForm
          key={`${auth?.user.id || 'guest'}-${room.id}`}
          room={room}
          auth={auth}
          criteria={criteria}
          onBooked={(booking) => {
            if (auth) {
              navigate(`/dat-phong-cua-toi/${booking.id}`, {
                state: {
                  bookingCreated: true,
                  emailSent: booking.email_sent,
                },
              })
            } else {
              navigate(`/dat-phong/xac-nhan/${booking.reference_code}`)
            }
            window.scrollTo({ top: 0, behavior: 'smooth' })
          }}
          onCancel={() => navigate(`/phong/${roomId}`)}
        />
      )}
    </>
  )
}