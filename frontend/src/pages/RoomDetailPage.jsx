import {
  Navigate,
  useNavigate,
  useParams,
} from 'react-router-dom'

import RoomDetail from '../RoomDetail'

export default function RoomDetailPage({ auth, onSelectRoom }) {
  const { roomId } = useParams()
  const navigate = useNavigate()

  if (!/^[1-9][0-9]*$/.test(roomId || '')) {
    return <Navigate to="/" replace />
  }

  return (
    <RoomDetail
      key={roomId}
      roomId={roomId}
      canBook={Boolean(auth)}
      onBack={() => navigate('/')}
      onBook={(room) => {
        onSelectRoom(room)
      }}
    />
  )
}