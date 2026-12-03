import { useCallback, useEffect, useState } from 'react'
import RoomImagesEditor from './RoomImagesEditor'
import IncludedServicesEditor from './IncludedServicesEditor'
import {
  adminFetch,
  adminLogin,
  adminLogout,
  restoreAdmin,
} from './adminAuth'
import './admin.css'
import AdminRoomMap from './AdminRoomMap'
import AdminQuickSearch from './AdminQuickSearch'
const sections = [
  ['dashboard', 'Tổng quan', '⌂'],
  ['room-map', 'Sơ đồ phòng', '▦'],
  ['bookings', 'Đặt phòng', '▤'],
  ['rooms', 'Phòng', '▦'],
  ['room-types', 'Loại phòng', '◇'],
  ['services', 'Dịch vụ', '✦'],
  ['reports', 'Doanh thu', '▥'],
  ['amenities', 'Tiện nghi chung', '♧'],
]

const formatMoney = (value) => new Intl.NumberFormat('vi-VN', {
  style: 'currency',
  currency: 'VND',
  maximumFractionDigits: 0,
}).format(Number(value || 0))

const statusNames = {
  pending: 'Chờ xác nhận',
  confirmed: 'Đã xác nhận',
  checked_in: 'Đang lưu trú',
  checked_out: 'Đã trả phòng',
  cancelled: 'Đã hủy',
  ready: 'Sẵn sàng',
  cleaning: 'Đang dọn',
  maintenance: 'Bảo trì',
  unpaid: 'Chưa thanh toán',
  paid: 'Đã thanh toán',
  at_hotel: 'Tại khách sạn',
  failed: 'Thất bại',
  processing: 'Đang xử lý',
}

function AdminLogin({ onLogin }) {
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  async function submit(event) {
    event.preventDefault()
    setBusy(true)
    setError('')
    try {
      await onLogin(username, password)
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="admin-login-page">
      <form className="admin-login-card" onSubmit={submit}>
        <div className="admin-brand-mark">A</div>
        <p className="admin-eyebrow">AN NHIÊN HOTEL</p>
        <h1>Đăng nhập quản trị</h1>
        <p className="admin-muted">Sử dụng tài khoản nhân viên đã được cấp quyền.</p>
        {error && <p className="admin-alert error" role="alert">{error}</p>}
        <label>Tên đăng nhập
          <input autoComplete="username" required value={username} onChange={(e) => setUsername(e.target.value)} />
        </label>
        <label>Mật khẩu
          <input type="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} />
        </label>
        <button className="admin-button primary full" disabled={busy}>
          {busy ? 'Đang đăng nhập…' : 'Đăng nhập'}
        </button>
        <a className="admin-back-link" href="/">← Về trang khách</a>
      </form>
    </div>
  )
}

function AdminPortal() {
  const [auth, setAuth] = useState(null)
  const [restoring, setRestoring] = useState(true)
  const [section, setSection] = useState('dashboard')
  const [quickBookingId, setQuickBookingId] = useState(null)
  const [mapBookingId, setMapBookingId] = useState(null)
  const [mapRefreshKey, setMapRefreshKey] = useState(0)
  const [error, setError] = useState('')

  useEffect(() => {
    restoreAdmin()
      .then(setAuth)
      .catch((err) => setError(err.message))
      .finally(() => setRestoring(false))
  }, [])

  const request = useCallback(async (path, options) => {
    if (!auth) throw new Error('Phiên nhân viên không còn hiệu lực.')
    return adminFetch(auth, path, options)
  }, [auth])

  async function logout() {
    try {
      await adminLogout()
      setAuth(null)
    } catch (err) {
      setError(err.message)
    }
  }

  if (restoring) return <div className="admin-loading">Đang kiểm tra phiên nhân viên…</div>
  if (!auth) return <AdminLogin onLogin={async (...args) => setAuth(await adminLogin(...args))} />

  return (
    <div className="admin-shell">
      <aside className="admin-sidebar">
        <a className="admin-brand" href="/quan-tri">
          <span className="admin-brand-mark">A</span>
          <span>An Nhiên <small>HOTEL MANAGEMENT</small></span>
        </a>
        <div className="admin-nav-label">QUẢN LÝ</div>
        <nav aria-label="Điều hướng quản trị">
          {sections.filter(([key]) => {
            const permissions = auth.user.permissions || {}
            const can = (model, action = 'view') =>
              permissions[`${model}_${action}`]
            if (key === 'dashboard' || key === 'room-map') {
              return can('bookingrequest') && can('room')
            }
            if (key === 'bookings' || key === 'reports') {
              return can('bookingrequest')
            }
            if (key === 'rooms') return can('room')
            if (key === 'room-types') return can('roomtype')
            if (key === 'services') return can('service')
            if (key === 'amenities') return can('hotelamenity')
            return false
          }).map(([key, title, icon]) => (
            <button key={key} className={`admin-nav-item ${section === key ? 'active' : ''}`} onClick={() => { setSection(key); setError('') }}>
              <span className="admin-nav-icon">{icon}</span>{title}
            </button>
          ))}
        </nav>
        <a className="admin-sidebar-link" href="/admin/" target="_blank" rel="noreferrer">Mở Django Admin ↗</a>
        <a className="admin-sidebar-link" href="/">Về trang khách ↗</a>
        <div className="admin-sidebar-user">
          <span className="admin-avatar">{(auth.user.first_name || auth.user.username).slice(0, 1).toUpperCase()}</span>
          <span><strong>{auth.user.first_name || auth.user.username}</strong><small>Nhân viên</small></span>
          <button title="Đăng xuất" onClick={logout}>↪</button>
        </div>
      </aside>
      <div className="admin-main">
        <header className="admin-topbar">
          <div className="admin-mobile-brand">AN NHIÊN <span>ADMIN</span></div>
          {auth.user.permissions?.bookingrequest_view && <AdminQuickSearch
          request={request}
          onSelect={(bookingId) => {
            setMapBookingId(null)
            setQuickBookingId(bookingId)
          }}
        />}
          <div className="admin-topbar-user">Xin chào, <strong>{auth.user.first_name || auth.user.username}</strong></div>
        </header>
        <div className="admin-content">
          {quickBookingId !== null && (
  <BookingDetails
    key={quickBookingId}
    bookingId={quickBookingId}
    request={request}
    canChange={Boolean(auth.user.permissions?.bookingrequest_change)}
    onError={setError}
    onUpdated={() => {
      setMapRefreshKey((previous) => previous + 1)
    }}
    onClose={() => {
      setQuickBookingId(null)
      setMapRefreshKey((previous) => previous + 1)
    }}
  />
)}
          {error && <div className="admin-alert error" role="alert">{error}<button onClick={() => setError('')}>×</button></div>}
          {section === 'dashboard' && auth.user.permissions?.bookingrequest_view && auth.user.permissions?.room_view && <Dashboard request={request} onOpen={setSection} onError={setError} />}
          {section === 'dashboard' && !(auth.user.permissions?.bookingrequest_view && auth.user.permissions?.room_view) && <p role="status">Chọn một mục bạn được cấp quyền trong thanh điều hướng.</p>}
          {section === 'room-map' && auth.user.permissions?.bookingrequest_view && auth.user.permissions?.room_view && (
  <>
    <AdminRoomMap
      key={mapRefreshKey}
      request={request}
      onOpenBooking={(bookingId) => setMapBookingId(bookingId)}
    />

    {mapBookingId !== null && (
      <BookingDetails
        key={mapBookingId}
        bookingId={mapBookingId}
        request={request}
        canChange={Boolean(auth.user.permissions?.bookingrequest_change)}
        onError={setError}
        onUpdated={() => {
          setMapRefreshKey((previous) => previous + 1)
        }}
        onClose={() => {
          setMapBookingId(null)
          setMapRefreshKey((previous) => previous + 1)
        }}
      />
    )}
  </>
)}
          {section === 'bookings' && auth.user.permissions?.bookingrequest_view && <Bookings request={request} onError={setError} permissions={auth.user.permissions} />}
          {section === 'rooms' && auth.user.permissions?.room_view && <Catalog request={request} onError={setError} kind="rooms" permissions={auth.user.permissions} />}
          {section === 'room-types' && auth.user.permissions?.roomtype_view && <Catalog request={request} onError={setError} kind="room-types" permissions={auth.user.permissions} />}
          {section === 'services' && auth.user.permissions?.service_view && <Catalog request={request} onError={setError} kind="services" permissions={auth.user.permissions} />}
          {section === 'amenities' && (
            auth.user.permissions?.hotelamenity_view &&
            <Catalog
              request={request}
              onError={setError}
              kind="amenities"
              permissions={auth.user.permissions}
            />
          )}
          {section === 'reports' && auth.user.permissions?.bookingrequest_view && <RevenueReport request={request} onError={setError} />}
        </div>
      </div>
    </div>
  )
}

function PageTitle({ eyebrow, title, description, children }) {
  return (
    <div className="admin-page-title">
      <div><p className="admin-eyebrow">{eyebrow}</p><h1>{title}</h1>{description && <p className="admin-muted">{description}</p>}</div>
      {children}
    </div>
  )
}

function Dashboard({ request, onOpen, onError }) {
  const [data, setData] = useState(null)
  const [loading, setLoading] = useState(true)
  const load = useCallback(() => request('dashboard/').then(setData).catch((err) => onError(err.message)).finally(() => setLoading(false)), [request, onError])
  useEffect(() => { load() }, [load])
  if (loading) return <div className="admin-loading">Đang tải tổng quan…</div>
  if (!data) return <EmptyState text="Không tải được dữ liệu tổng quan." onRetry={load} />
  const cards = [
    ['Đơn chờ xác nhận', data.pending_bookings, 'Cần xử lý', 'bookings'],
    ['Nhận phòng hôm nay', data.today_checkins, 'Khách đến hôm nay', 'bookings'],
    ['Trả phòng hôm nay', data.today_checkouts, 'Khách rời đi hôm nay', 'bookings'],
    ['Phòng sẵn sàng', `${data.ready_rooms}/${data.room_count}`, 'Đang sẵn sàng đón khách', 'rooms'],
  ]
  return <>
    <PageTitle eyebrow="BẢNG ĐIỀU KHIỂN" title="Tổng quan" description="Tình hình hoạt động khách sạn hôm nay." />
    <div className="admin-stat-grid">
      {cards.map(([label, value, note, target]) => <button className="admin-stat-card" key={label} onClick={() => onOpen(target)}>
        <span>{label}</span><strong>{value}</strong><small>{note} <b>→</b></small>
      </button>)}
    </div>
    <section className="admin-panel">
      <div className="admin-panel-heading"><div><h2>Đơn đặt phòng mới</h2><p>Các yêu cầu vừa được gửi gần đây</p></div><button className="admin-button subtle" onClick={() => onOpen('bookings')}>Tất cả đơn →</button></div>
      <BookingTable bookings={data.recent_bookings} onSelect={() => onOpen('bookings')} compact />
    </section>
    <div className="admin-room-status">
      <div className="admin-status-card"><span className="status-dot ready" />Sẵn sàng <strong>{data.ready_rooms}</strong></div>
      <div className="admin-status-card"><span className="status-dot cleaning" />Đang dọn <strong>{data.cleaning_rooms}</strong></div>
      <div className="admin-status-card"><span className="status-dot maintenance" />Bảo trì <strong>{data.maintenance_rooms}</strong></div>
    </div>
  </>
}

function EmptyState({ text, onRetry }) {
  return <div className="admin-empty"><span>◇</span><p>{text}</p>{onRetry && <button className="admin-button subtle" onClick={onRetry}>Tải lại</button>}</div>
}

function BookingTable({ bookings, onSelect, compact = false }) {
  if (!bookings?.length) return <EmptyState text="Chưa có đơn đặt phòng." />
  return <div className="admin-table-wrap"><table className="admin-table">
    <thead><tr><th>Mã đơn / Khách</th><th>Ngày lưu trú</th><th>Loại phòng</th><th>Tổng dự kiến</th><th>Trạng thái</th>{!compact && <th />}</tr></thead>
    <tbody>{bookings.map((item) => <tr key={item.id} onClick={() => onSelect(item)} className="clickable-row">
      <td><strong>{item.code}</strong><small>{item.guest_name} · {item.phone}</small></td>
      <td>{item.check_in} → {item.check_out}</td><td>{item.room_type_name}</td><td>{formatMoney(item.estimated_total)}</td>
      <td><StatusPill value={item.status} label={item.status_display} /></td>{!compact && <td><button className="table-action" onClick={(event) => { event.stopPropagation(); onSelect(item) }}>Chi tiết</button></td>}
    </tr>)}</tbody>
  </table></div>
}

function StatusPill({ value, label }) {
  return <span className={`status-pill ${value}`}>{label || statusNames[value] || value}</span>
}

function Bookings({ request, onError, permissions }) {
  const [bookings, setBookings] = useState([])
  const [search, setSearch] = useState('')
  const [status, setStatus] = useState('')
  const [selected, setSelected] = useState(null)
  const [loading, setLoading] = useState(true)
  const [creating, setCreating] = useState(false)
  const [notice, setNotice] = useState('')
  const load = useCallback(() => {
    const params = new URLSearchParams()
    if (search.trim()) params.set('search', search.trim())
    if (status) params.set('status', status)
    request(`bookings/?${params}`).then(setBookings).catch((err) => onError(err.message)).finally(() => setLoading(false))
  }, [request, search, status, onError])
  useEffect(() => { load() }, [load])
  return <>
    <PageTitle eyebrow="LỄ TÂN" title="Đơn đặt phòng" description="Theo dõi yêu cầu, phân phòng và xử lý lưu trú.">
      {permissions.bookingrequest_add && <button className="admin-button primary" onClick={() => setCreating(true)}>＋ Đặt hộ qua điện thoại</button>}
    </PageTitle>
    {notice && <div className="admin-alert success" role="status">{notice}<button onClick={() => setNotice('')}>×</button></div>}
    <section className="admin-panel">
      <div className="admin-toolbar">
        <label className="admin-search"><span>⌕</span><input aria-label="Tìm đơn" placeholder="Tìm mã đơn, tên hoặc điện thoại…" value={search} onChange={(e) => setSearch(e.target.value)} /></label>
        <select aria-label="Lọc trạng thái đơn" value={status} onChange={(e) => setStatus(e.target.value)}>
          <option value="">Tất cả trạng thái</option>
          {Object.entries({ pending: 'Chờ xác nhận', confirmed: 'Đã xác nhận', checked_in: 'Đang lưu trú', checked_out: 'Đã trả phòng', cancelled: 'Đã hủy' }).map(([key, value]) => <option key={key} value={key}>{value}</option>)}
        </select>
        <button className="admin-button subtle" onClick={load}>Làm mới</button>
      </div>
      {loading ? <div className="admin-loading">Đang tải danh sách đơn…</div> : <BookingTable bookings={bookings} onSelect={setSelected} />}
    </section>
    {selected && <BookingDetails bookingId={selected.id} request={request} canChange={permissions.bookingrequest_change} onClose={() => setSelected(null)} onUpdated={load} onError={onError} />}
    {creating && permissions.bookingrequest_add && <PhoneBookingForm
      request={request}
      onClose={() => setCreating(false)}
      onCreated={(result) => {
        setCreating(false)
        setNotice(result.email_sent
          ? `Đã tạo đơn ${result.booking.code}; email thông báo đã được gửi.`
          : `Đã tạo đơn ${result.booking.code}. ${result.booking.email ? 'Email chưa gửi được; kiểm tra cấu hình SMTP.' : 'Khách chưa cung cấp email.'}`)
        load()
      }}
      onError={onError}
    />}
  </>
}

function PhoneBookingForm({ request, onClose, onCreated, onError }) {
  const today = new Date()
  const dateValue = (date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
  const tomorrow = new Date(today)
  tomorrow.setDate(tomorrow.getDate() + 1)
  const [roomTypes, setRoomTypes] = useState([])
  const [form, setForm] = useState({
    guest_name: '', email: '', phone: '', room_type: '',
    check_in: dateValue(today), check_out: dateValue(tomorrow), guest_count: 1,
  })
  const [saving, setSaving] = useState(false)
  useEffect(() => {
    request('room-types/').then(setRoomTypes).catch((err) => onError(err.message))
  }, [request, onError])
  const field = (name, value) => setForm((current) => ({ ...current, [name]: value }))
  async function submit(event) {
    event.preventDefault()
    setSaving(true)
    try {
      const result = await request('bookings/', {
        method: 'POST',
        body: JSON.stringify({ ...form, room_type: Number(form.room_type), guest_count: Number(form.guest_count) }),
      })
      onCreated(result)
    } catch (err) { onError(err.message) } finally { setSaving(false) }
  }
  return <div className="admin-modal-backdrop" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose() }}>
    <form className="admin-modal admin-edit-modal" onSubmit={submit}>
      <header className="admin-modal-heading"><div><p className="admin-eyebrow">TIẾP NHẬN TẠI QUẦY</p><h2>Đặt hộ qua điện thoại</h2></div><button type="button" className="admin-icon-button" onClick={onClose}>×</button></header>
      <div className="admin-form-grid">
        <label>Tên khách<input required maxLength="120" value={form.guest_name} onChange={(e) => field('guest_name', e.target.value)} /></label>
        <label>Số điện thoại<input required maxLength="20" value={form.phone} onChange={(e) => field('phone', e.target.value)} /></label>
        <label className="span-2">Email (không bắt buộc)<input type="email" value={form.email} onChange={(e) => field('email', e.target.value)} /></label>
        <label>Loại phòng<select required value={form.room_type} onChange={(e) => field('room_type', e.target.value)}><option value="">Chọn loại phòng</option>{roomTypes.map((item) => <option key={item.id} value={item.id}>{item.name} · {formatMoney(item.price_per_night)}/đêm</option>)}</select></label>
        <label>Số khách<input required type="number" min="1" value={form.guest_count} onChange={(e) => field('guest_count', e.target.value)} /></label>
        <label>Ngày nhận<input required type="date" min={dateValue(today)} value={form.check_in} onChange={(e) => field('check_in', e.target.value)} /></label>
        <label>Ngày trả<input required type="date" min={form.check_in || dateValue(today)} value={form.check_out} onChange={(e) => field('check_out', e.target.value)} /></label>
      </div>
      <p className="admin-muted">Đơn tạo mới ở trạng thái chờ xác nhận; chưa xác nhận giữ phòng hoặc thanh toán.</p>
      <div className="admin-modal-footer"><button type="button" className="admin-button subtle" onClick={onClose}>Hủy</button><button className="admin-button primary" disabled={saving || !roomTypes.length}>{saving ? 'Đang tạo…' : 'Tạo yêu cầu đặt phòng'}</button></div>
    </form>
  </div>
}

function BookingDetails({ bookingId, request, onClose, onUpdated, onError, canChange = true }) {
  const [data, setData] = useState(null)
  const [paymentMethod, setPaymentMethod] = useState('cash')
  const [service, setService] = useState('')
  const [quantity, setQuantity] = useState(1)
  const [roomId, setRoomId] = useState('')
  const [busy, setBusy] = useState(false)
  const load = useCallback(() => request(`bookings/${bookingId}/`).then((result) => {
    setData(result)
    setRoomId(result.booking.assigned_room || '')
  }).catch((err) => onError(err.message)), [request, bookingId, onError])
  useEffect(() => { load() }, [load])

  async function action(payload, path = `bookings/${bookingId}/actions/`) {
    setBusy(true)
    try {
      await request(path, { method: 'POST', body: JSON.stringify(payload) })
      await load()
      onUpdated()
    } catch (err) {
      onError(err.message)
    } finally { setBusy(false) }
  }

  async function addService(event) {
    event.preventDefault()
    setBusy(true)
    try {
      await request(`bookings/${bookingId}/services/`, { method: 'POST', body: JSON.stringify({ service, quantity: Number(quantity) }) })
      await load()
    } catch (err) { onError(err.message) } finally { setBusy(false) }
  }

  const booking = data?.booking
    async function editService(usage) {
    if (busy) return

    const entered = window.prompt(
      `Số lượng mới cho ${usage.service_name}:`,
      String(usage.quantity)
    )

    if (entered === null) return

    const newQuantity = Number(entered)

    if (!Number.isSafeInteger(newQuantity) || newQuantity < 1) {
      window.alert('Số lượng phải là số nguyên lớn hơn 0.')
      return
    }

    if (newQuantity === usage.quantity) return

    setBusy(true)

    try {
      await request(
        `bookings/${bookingId}/services/${usage.id}/`,
        {
          method: 'PATCH',
          body: JSON.stringify({ quantity: newQuantity }),
        }
      )

      await load()
      onUpdated()
    } catch (err) {
      window.alert(err.message || 'Không sửa được dịch vụ.')
    } finally {
      setBusy(false)
    }
  }

  async function deleteService(usage) {
    if (busy) return

    if (!window.confirm(
      `Xóa ${usage.service_name} × ${usage.quantity} khỏi đơn?`
    )) return

    setBusy(true)

    try {
      await request(
        `bookings/${bookingId}/services/${usage.id}/`,
        { method: 'DELETE' }
      )

      await load()
      onUpdated()
    } catch (err) {
      window.alert(err.message || 'Không xóa được dịch vụ.')
    } finally {
      setBusy(false)
    }
  }
  return <div className="admin-modal-backdrop" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose() }}>
    <section className="admin-modal" role="dialog" aria-modal="true" aria-labelledby="booking-modal-title">
      <header className="admin-modal-heading">
        <div><p className="admin-eyebrow">CHI TIẾT ĐẶT PHÒNG</p><h2 id="booking-modal-title">{booking ? `${booking.code} · ${booking.guest_name}` : 'Đang tải đơn…'}</h2></div>
        <button className="admin-icon-button" aria-label="Đóng" onClick={onClose}>×</button>
      </header>
      {booking && <>
        <div className="admin-detail-grid">
          <div><small>Trạng thái</small><StatusPill value={booking.status} label={booking.status_display} /></div>
          <div><small>Thanh toán</small><StatusPill value={booking.payment_status} label={booking.payment_status_display} /></div>
          <div><small>Khách / Liên hệ</small><strong>{booking.guest_name}</strong><span>{booking.phone}{booking.email && ` · ${booking.email}`}</span></div>
          <div><small>Lưu trú</small><strong>{booking.check_in} → {booking.check_out}</strong><span>{booking.guest_count} khách · {booking.room_type_name}</span></div>
        </div>
        {canChange && <div className="admin-assign-row">
          <label>Phòng được gán
            <select value={roomId} onChange={(e) => setRoomId(e.target.value)}>
              <option value="">Chưa gán phòng</option>
              {data.rooms.map((room) => <option key={room.id} value={room.id}>{room.number} · {room.status_display}</option>)}
            </select>
          </label>
          {booking.status !== 'checked_in' && booking.status !== 'checked_out' && <button className="admin-button subtle" disabled={busy || !roomId} onClick={() => action({ action: 'assign_room', room_id: Number(roomId) })}>Lưu phòng</button>}
        </div>}
        {canChange && <div className="admin-action-row">
          {booking.status === 'pending' && <><button className="admin-button primary" disabled={busy} onClick={() => action({ action: 'confirm' })}>Xác nhận đơn</button><button className="admin-button danger" disabled={busy} onClick={() => action({ action: 'cancel' })}>Hủy đơn</button></>}
          {booking.status === 'confirmed' && <button className="admin-button primary" disabled={busy} onClick={() => action({ action: 'check_in' })}>Check-in</button>}
        </div>}
        {booking.included_services_snapshot?.length > 0 && (
  <section className="admin-subsection">
    <h3>Quyền lợi đã bao gồm trong giá phòng</h3>

    <div className="admin-usage-list">
      {booking.included_services_snapshot.map((item) => (
        <div
          key={item.service_id}
          style={{
            alignItems: 'flex-start',
            flexWrap: 'wrap',
            gap: '12px',
          }}
        >
          <span>
            <strong>{item.service_name}</strong>

            <small
              style={{
                display: 'block',
                marginTop: '4px',
                color: '#667d90',
              }}
            >
              {item.quantity} · {item.allowance_scope_display}
            </small>
          </span>

          <strong>
            Tổng hạn mức: {item.total_quantity}
          </strong>
        </div>
      ))}
    </div>

    <p className="admin-muted">
      Đã nằm trong giá phòng. Không ghi lại thành dịch vụ
      phát sinh có tính phí khi khách sử dụng trong hạn mức.
    </p>
  </section>
)}
        <section className="admin-subsection">
          <h3>Dịch vụ phát sinh</h3>
          {data.service_usages.length > 0 ? (
  <div className="admin-usage-list">
    {data.service_usages.map((usage) => (
      <div
        key={usage.id}
        style={{ flexWrap: 'wrap', gap: '12px' }}
      >
        <span>
          {usage.service_name} × {usage.quantity}

          <small
            style={{
              display: 'block',
              marginTop: '4px',
              color: '#667d90',
              fontSize: '12px',
            }}
          >
            {usage.source_display}
          </small>
        </span>

        <strong>{formatMoney(usage.total)}</strong>

        {canChange && booking.status === 'checked_in' && (
          <span
            style={{
              display: 'inline-flex',
              gap: '8px',
              marginLeft: 'auto',
            }}
          >
            <button
              className="admin-button subtle"
              type="button"
              disabled={
                busy ||
                data.checkout.has_pending_momo ||
                booking.payment_status === 'pending'
              }
              onClick={() => editService(usage)}
            >
              Sửa số lượng
            </button>

            <button
              className="admin-button danger"
              type="button"
              disabled={
                busy ||
                data.checkout.has_pending_momo ||
                booking.payment_status === 'pending'
              }
              onClick={() => deleteService(usage)}
            >
              Xóa
            </button>
          </span>
        )}
      </div>
    ))}
  </div>
) : (
  <p className="admin-muted">Chưa ghi nhận dịch vụ.</p>
)}
          {canChange && booking.status === 'checked_in' && <form className="admin-inline-form" onSubmit={addService}>
            <select required value={service} onChange={(e) => setService(e.target.value)}><option value="">Chọn dịch vụ</option>{data.available_services.map((item) => <option key={item.id} value={item.id}>{item.name} · {formatMoney(item.price)}</option>)}</select>
            <input aria-label="Số lượng dịch vụ" type="number" min="1" value={quantity} onChange={(e) => setQuantity(e.target.value)} />
            <button className="admin-button subtle" disabled={busy || !service}>Ghi dịch vụ</button>
          </form>}
        </section>
        {canChange && booking.status === 'checked_in' && <section className="admin-checkout">
          <h3>Chốt hóa đơn</h3>
          <div><span>Tiền phòng</span><strong>{formatMoney(data.checkout.room_total)}</strong></div>
          <div><span>Dịch vụ</span><strong>{formatMoney(data.checkout.service_total)}</strong></div>
          <div><span>Đã thanh toán MoMo</span><strong>{formatMoney(data.checkout.momo_paid)}</strong></div>
          <div className="checkout-due"><span>Cần thu tại quầy</span><strong>{formatMoney(data.checkout.amount_due)}</strong></div>
          {data.checkout.has_pending_momo && <p className="admin-alert warning">Đang có giao dịch MoMo, chờ giao dịch hoàn tất trước khi checkout.</p>}
          <div className="admin-inline-form">
            <select value={paymentMethod} onChange={(e) => setPaymentMethod(e.target.value)}><option value="cash">Tiền mặt</option><option value="bank_transfer">Chuyển khoản</option><option value="card">Thẻ</option></select>
            <button className="admin-button primary" disabled={busy || data.checkout.has_pending_momo} onClick={() => action({ action: 'check_out', expected_amount: String(data.checkout.amount_due), payment_method: paymentMethod })}>Xác nhận checkout</button>
          </div>
        </section>}
      </>}
    </section>
  </div>
}

const catalogConfig = {
  amenities: {
    title: 'Tiện nghi chung',
    endpoint: 'amenities/',
    noun: 'tiện nghi',
    columns: [
      ['name', 'Tên tiện nghi'],
      ['category_display', 'Nhóm'],
      ['fee_policy_display', 'Chính sách phí'],
      ['is_available', 'Tình trạng'],
    ],
    fields: [
      
      {
        name: 'linked_service',
        label: 'Dịch vụ tính phí liên quan (không bắt buộc)',
        type: 'select',
        source: 'services/',
      },
      
      {
        name: 'name',
        label: 'Tên tiện nghi',
        required: true,
      },
      {
        name: 'category',
        label: 'Nhóm tiện nghi',
        type: 'select',
        required: true,
        options: [
          ['internet', 'Internet'],
          ['parking', 'Chỗ đỗ xe'],
          ['reception', 'Lễ tân'],
          ['dining', 'Ăn uống'],
          ['cleaning', 'Vệ sinh và giặt ủi'],
          ['safety', 'An toàn và an ninh'],
          ['common', 'Khu vực chung'],
          ['transport', 'Đưa đón'],
          ['wellness', 'Thư giãn và giải trí'],
          ['other', 'Tiện nghi khác'],
        ],
      },
      {
        name: 'fee_policy',
        label: 'Chính sách phí',
        type: 'select',
        required: true,
        options: [
          ['free', 'Miễn phí'],
          ['paid', 'Có phụ phí'],
          ['conditional', 'Theo điều kiện áp dụng'],
        ],
      },
      {
        name: 'description',
        label: 'Mô tả và điều kiện sử dụng',
        type: 'textarea',
      },
      {
        name: 'sort_order',
        label: 'Thứ tự hiển thị',
        type: 'number',
        min: 0,
        required: true,
      },
      {
        name: 'is_featured',
        label: 'Hiện trong tiện nghi nổi bật',
        type: 'checkbox',
      },
      {
        name: 'is_available',
        label: 'Đang cung cấp',
        type: 'checkbox',
      },
    ],
  },
  rooms: {
    title: 'Quản lý phòng', endpoint: 'rooms/', noun: 'phòng',
    columns: [['number', 'Số phòng'], ['room_type_name', 'Loại phòng'], ['floor', 'Tầng'], ['status_display', 'Trạng thái']],
    fields: [
      { name: 'number', label: 'Số phòng', required: true },
      { name: 'room_type', label: 'Loại phòng', type: 'select', source: 'room-types/', required: true },
      { name: 'floor', label: 'Tầng', type: 'number', min: 1, required: true },
      { name: 'status', label: 'Trạng thái', type: 'select', options: [['ready', 'Sẵn sàng'], ['cleaning', 'Đang dọn'], ['maintenance', 'Bảo trì']], required: true },
    ],
  },
  'room-types': {
    title: 'Loại phòng', endpoint: 'room-types/', noun: 'loại phòng',
    columns: [['name', 'Tên loại'], ['tier_display', 'Phân hạng'], ['capacity', 'Sức chứa'], ['price_per_night', 'Giá / đêm']],
    fields: [
      { name: 'name', label: 'Tên loại phòng', required: true },
      { name: 'tier', label: 'Phân hạng', type: 'select', options: [['standard', 'Phòng thường'], ['vip', 'Phòng VIP']], required: true },
      { name: 'capacity', label: 'Số khách tối đa', type: 'number', min: 1, required: true },
      { name: 'price_per_night', label: 'Giá mỗi đêm (VNĐ)', type: 'number', min: 1, required: true },
      { name: 'description', label: 'Mô tả', type: 'textarea' },
      { name: 'image', label: 'Ảnh đại diện', type: 'file' },
    ],
  },
  services: {
    title: 'Quản lý dịch vụ', endpoint: 'services/', noun: 'dịch vụ',
    columns: [['name', 'Tên dịch vụ'], ['category_display', 'Danh mục'], ['price', 'Đơn giá'], ['is_available', 'Trạng thái']],
    fields: [
      { name: 'name', label: 'Tên dịch vụ', required: true },
      { name: 'category', label: 'Danh mục', type: 'select', options: [['dining', 'Ăn uống'], ['laundry', 'Giặt ủi'], ['other', 'Khác']], required: true },
      { name: 'price', label: 'Giá (VNĐ)', type: 'number', min: 0, required: true },
      { name: 'description', label: 'Mô tả', type: 'textarea' },
      { name: 'is_available', label: 'Đang phục vụ', type: 'checkbox' },
    ],
  },
}

function Catalog({ request, onError, kind, permissions = {} }) {
  const config = catalogConfig[kind]
  const model = {
    rooms: 'room',
    'room-types': 'roomtype',
    services: 'service',
    amenities: 'hotelamenity',
  }[kind]
  const canAdd = Boolean(permissions[`${model}_add`])
  const canChange = Boolean(permissions[`${model}_change`])
  const canDelete = Boolean(permissions[`${model}_delete`])
  const canCreate = canAdd && (kind !== 'room-types' || canChange)
  const [rows, setRows] = useState([])
  const [roomTypes, setRoomTypes] = useState([])
  const [amenityServices, setAmenityServices] = useState([])
  const [editing, setEditing] = useState(null)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const load = useCallback(() => request(config.endpoint)
    .then((result) => {
      setRows(result)
      if (kind === 'rooms') {
        return request('room-types/').then(setRoomTypes)
      }
      if (kind === 'amenities') {
        return request('services/').then(setAmenityServices)
      }
      return undefined
    })
    .catch((err) => onError(err.message))
    .finally(() => setLoading(false)), [request, config.endpoint, kind, onError])
  useEffect(() => { load() }, [load])
  function startEdit(row = null) {
    const values = row ? { ...row } : Object.fromEntries(config.fields.map((field) => [
      field.name,
      field.type === 'checkbox' ? field.name === 'is_available' : '',
    ]))
    setEditing({ id: row?.id || null, values })
  }
  async function save(event) {
    event.preventDefault()

    if (saving) return

    setSaving(true)

    let savedId = editing.id
    let roomTypeSaved = false

    try {
      let includedServices = []

      if (kind === 'room-types') {
        includedServices = (
          editing.values.included_services || []
        ).map((item) => ({
          service: Number(item.service),
          quantity: Number(item.quantity),
          allowance_scope: item.allowance_scope,
        }))

        for (const item of includedServices) {
          if (
            !Number.isSafeInteger(item.service) ||
            item.service < 1 ||
            !Number.isSafeInteger(item.quantity) ||
            item.quantity < 1 ||
            item.quantity > 2147483647 ||
            !['guest_night', 'room_night', 'stay'].includes(
              item.allowance_scope
            )
          ) {
            throw new Error(
              'Hãy chọn dịch vụ, số lượng nguyên lớn hơn 0 và phạm vi áp dụng.'
            )
          }
        }

        const ids = includedServices.map((item) => item.service)

        if (new Set(ids).size !== ids.length) {
          throw new Error(
            'Mỗi dịch vụ chỉ được thêm một lần trong gói phòng.'
          )
        }
      }

      const values = Object.fromEntries(
        config.fields.map((field) => [
          field.name,
          editing.values[field.name] ?? (
            field.type === 'checkbox' ? false : ''
          ),
        ])
      )

      if (kind === 'rooms') {
        values.room_type = Number(values.room_type)
      }
            if (kind === 'amenities') {
        values.linked_service = values.linked_service
          ? Number(values.linked_service)
          : null
      }

      let body

      if (kind === 'room-types') {
        const image = values.image
        delete values.image

        if (image instanceof File) {
          const formData = new FormData()

          Object.entries(values).forEach(([key, value]) => {
            formData.append(key, value)
          })

          formData.append('image', image)
          body = formData
        } else {
          body = JSON.stringify(values)
        }
      } else {
        body = JSON.stringify(values)
      }

      const saved = await request(
        `${config.endpoint}${savedId ? `${savedId}/` : ''}`,
        {
          method: savedId ? 'PATCH' : 'POST',
          body,
        }
      )

      if (kind === 'room-types') {
        savedId = saved.id
        roomTypeSaved = true

        // Nếu bước lưu dịch vụ lỗi, lần thử lại sẽ cập nhật
        // loại phòng vừa tạo thay vì tạo thêm một loại trùng.
        setEditing((previous) => (
          previous ? { ...previous, id: savedId } : previous
        ))

        await request(
          `room-types/${savedId}/included-services/`,
          {
            method: 'PUT',
            body: JSON.stringify(includedServices),
          }
        )
      }

      setEditing(null)
      await load()
    } catch (err) {
      const message = roomTypeSaved
        ? (
            'Thông tin loại phòng đã lưu, nhưng dịch vụ đi kèm '
            + 'chưa lưu được. Hãy giữ cửa sổ này và thử lưu lại. '
            + err.message
          )
        : err.message || 'Không lưu được dữ liệu.'

      onError(message)
      window.alert(message)
    } finally {
      setSaving(false)
    }
  }
  async function remove(row) {
    if (!window.confirm(`Xóa ${config.noun} này?`)) return
    try { await request(`${config.endpoint}${row.id}/`, { method: 'DELETE' }); await load() } catch (err) { onError(err.message) }
  }
  async function finishCleaning(row) {
    try { await request(`rooms/${row.id}/actions/`, { method: 'POST', body: JSON.stringify({ action: 'finish_cleaning' }) }); await load() } catch (err) { onError(err.message) }
  }
  return <>
    <PageTitle eyebrow="DANH MỤC" title={config.title} description={`Tạo, cập nhật và quản lý ${config.noun} trong khách sạn.`}>
      {canCreate && <button className="admin-button primary" onClick={() => startEdit()}>＋ Thêm {config.noun}</button>}
    </PageTitle>
    <section className="admin-panel">
      {loading ? <div className="admin-loading">Đang tải dữ liệu…</div> : rows.length ? <div className="admin-table-wrap"><table className="admin-table">
        <thead><tr>{config.columns.map(([, title]) => <th key={title}>{title}</th>)}<th /></tr></thead>
        <tbody>{rows.map((row) => <tr key={row.id}>
          {config.columns.map(([key]) => <td key={key}>{key === 'price' || key === 'price_per_night' ? formatMoney(row[key]) : key === 'is_available' ? <StatusPill value={row[key] ? 'ready' : 'maintenance'} label={row[key] ? 'Đang phục vụ' : 'Tạm ngưng'} /> : key === 'status_display' ? <StatusPill value={row.status} label={row[key]} /> : row[key]}</td>)}
          <td className="row-actions">
            {kind === 'rooms' && canChange && row.status === 'cleaning' && <button className="table-action" onClick={() => finishCleaning(row)}>Dọn xong</button>}
            {canChange && <button className="table-action" onClick={() => startEdit(row)}>Sửa</button>}
            {canDelete && <button className="table-action danger-text" onClick={() => remove(row)}>Xóa</button>}
          </td>
        </tr>)}</tbody>
      </table></div> : <EmptyState text={`Chưa có ${config.noun} nào.`} onRetry={load} />}
    </section>
    {editing && (canCreate || canChange) && <div className="admin-modal-backdrop" onMouseDown={(e) => { if (e.target === e.currentTarget) setEditing(null) }}>
      <form className="admin-modal admin-edit-modal" onSubmit={save}>
        <header className="admin-modal-heading"><div><p className="admin-eyebrow">CẤU HÌNH</p><h2>{editing.id ? `Cập nhật ${config.noun}` : `Thêm ${config.noun}`}</h2></div><button type="button" className="admin-icon-button" onClick={() => setEditing(null)}>×</button></header>
        <div className="admin-form-grid">{config.fields.map((field) => {
          const value = editing.values[field.name] ?? ''
          const setValue = (next) => setEditing({ ...editing, values: { ...editing.values, [field.name]: next } })
          if (field.type === 'file') return <label className="span-2" key={field.name}>{field.label}<input type="file" accept="image/*" onChange={(e) => setValue(e.target.files?.[0] || '')} />{typeof value === 'string' && value && <small>Đang có ảnh. Chọn tệp mới để thay.</small>}</label>
          if (field.type === 'textarea') return <label className="span-2" key={field.name}>{field.label}<textarea rows="3" value={value} onChange={(e) => setValue(e.target.value)} /></label>
          if (field.type === 'checkbox') return <label className="admin-checkbox span-2" key={field.name}><input type="checkbox" checked={Boolean(value)} onChange={(e) => setValue(e.target.checked)} />{field.label}</label>
          if (field.type === 'select') {
            const options =
  field.source === 'room-types/'
    ? roomTypes.map((item) => [item.id, item.name])
    : field.source === 'services/'
      ? amenityServices.map((item) => [
          item.id,
          `${item.name}${item.is_available ? '' : ' — Tạm ngưng'}`,
        ])
      : field.options || []
            return <label key={field.name}>{field.label}<select required={field.required} value={value} onChange={(e) => setValue(e.target.value)}><option value="">Chọn…</option>{options.map(([option, title]) => <option key={option} value={option}>{title}</option>)}</select></label>
          }
          return <label key={field.name}>{field.label}<input required={field.required} type={field.type || 'text'} min={field.min} value={value} onChange={(e) => setValue(e.target.value)} /></label>
        })}</div>
        {kind === 'room-types' && (
  <IncludedServicesEditor
    request={request}
    value={editing.values.included_services || []}
    disabled={saving || !canChange}
    onChange={(items) => {
      setEditing((previous) => ({
        ...previous,
        values: {
          ...previous.values,
          included_services: items,
        },
      }))
    }}
  />
)}
{kind === 'room-types' && (
  <RoomImagesEditor
    key={editing.id || 'new'}
    request={request}
    roomTypeId={editing.id}
    disabled={saving || !canChange}
  />
)}
        <div className="admin-modal-footer"><button type="button" className="admin-button subtle" onClick={() => setEditing(null)}>Hủy</button><button className="admin-button primary" disabled={saving || (editing.id ? !canChange : !canAdd)}>{saving ? 'Đang lưu…' : kind === 'room-types' ? 'Lưu loại phòng' : 'Lưu thay đổi'}</button></div>
      </form>
    </div>}
  </>
}

function RevenueReport({ request, onError }) {
  const now = new Date()
  const [month, setMonth] = useState(now.getMonth() + 1)
  const [year, setYear] = useState(now.getFullYear())
  const [report, setReport] = useState(null)
  const [loading, setLoading] = useState(false)
  const load = useCallback(() => {
    request(`reports/monthly-revenue/?month=${month}&year=${year}`).then(setReport).catch((err) => onError(err.message)).finally(() => setLoading(false))
  }, [month, year, request, onError])
  useEffect(() => { load() }, [load])
  return <>
    <PageTitle eyebrow="TÀI CHÍNH" title="Báo cáo doanh thu" description="Doanh thu ghi nhận theo thời điểm thực nhận." />
    <section className="admin-panel">
      <div className="admin-toolbar report-toolbar">
        <label>Tháng<select value={month} onChange={(e) => setMonth(Number(e.target.value))}>{Array.from({ length: 12 }, (_, i) => <option key={i + 1} value={i + 1}>{i + 1}</option>)}</select></label>
        <label>Năm<input type="number" min="2000" max="9998" value={year} onChange={(e) => setYear(Number(e.target.value))} /></label>
        <button className="admin-button primary" onClick={load}>Xem báo cáo</button>
      </div>
      {loading ? <div className="admin-loading">Đang tổng hợp doanh thu…</div> : report && <>
        <div className="admin-revenue-total"><span>Tổng doanh thu · {report.month}/{report.year}</span><strong>{formatMoney(report.total_revenue)}</strong><small>Chỉ tính khoản thanh toán đã ghi nhận thành công.</small></div>
        <div className="admin-stat-grid three">
          <div className="admin-stat-card static"><span>Tiền phòng</span><strong>{formatMoney(report.room_revenue)}</strong><small>MoMo + thu tại quầy</small></div>
          <div className="admin-stat-card static"><span>Dịch vụ</span><strong>{formatMoney(report.service_revenue)}</strong><small>Khoản đã thu tại quầy</small></div>
          <div className="admin-stat-card static"><span>MoMo thành công</span><strong>{formatMoney(report.momo_revenue)}</strong><small>Thu tại quầy: {formatMoney(report.counter_revenue)}</small></div>
        </div>
        <h3 className="admin-section-heading">Đơn còn dư nợ</h3>
        {report.unpaid_bookings.length ? <SimpleTable headings={['Mã đơn', 'Khách', 'Ngày nhận', 'Còn phải thu']} rows={report.unpaid_bookings.map((item) => [item.booking_code, item.guest_name, item.check_in, formatMoney(item.amount_due)])} /> : <p className="admin-muted">Không có đơn còn dư nợ.</p>}
        <h3 className="admin-section-heading">Giao dịch MoMo thất bại</h3>
        {report.failed_transactions.length ? <SimpleTable headings={['Mã đơn', 'Khách', 'Số tiền', 'Thời điểm thất bại']} rows={report.failed_transactions.map((item) => [item.booking_code, item.guest_name, formatMoney(item.amount), item.failed_at ? new Date(item.failed_at).toLocaleString('vi-VN') : '—'])} /> : <p className="admin-muted">Không có giao dịch thất bại trong kỳ.</p>}
      </>}
    </section>
  </>
}

function SimpleTable({ headings, rows }) {
  return <div className="admin-table-wrap"><table className="admin-table"><thead><tr>{headings.map((item) => <th key={item}>{item}</th>)}</tr></thead><tbody>{rows.map((row, i) => <tr key={i}>{row.map((cell, j) => <td key={j}>{cell}</td>)}</tr>)}</tbody></table></div>
}

export default AdminPortal
