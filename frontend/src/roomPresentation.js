import singleStandard1 from './assets/rooms/standard-single-1.webp'
import singleStandard2 from './assets/rooms/standard-single-2.webp'
import singleStandard3 from './assets/rooms/standard-single-3.webp'
import doubleStandard1 from './assets/rooms/standard-double-1.webp'
import doubleStandard2 from './assets/rooms/standard-double-2.webp'
import doubleStandard3 from './assets/rooms/standard-double-3.webp'
import familyStandard1 from './assets/rooms/family-standard-1.webp'
import familyStandard2 from './assets/rooms/family-standard-2.webp'
import familyStandard3 from './assets/rooms/family-standard-3.webp'
import familyStandard4 from './assets/rooms/family-standard-4.webp'
import deluxeVip1 from './assets/rooms/deluxe-vip-1.webp'
import deluxeVip2 from './assets/rooms/deluxe-vip-2.webp'
import deluxeVip3 from './assets/rooms/deluxe-vip-3.webp'
import suiteVip1 from './assets/rooms/suite-vip-1.webp'
import suiteVip2 from './assets/rooms/suite-vip-2.webp'
import suiteVip3 from './assets/rooms/suite-vip-3.webp'

const roomPresentations = {
  'Phòng đơn tiêu chuẩn': {
    description:
      'Phòng nghỉ ấm cúng dành cho một khách, với giường ngủ thoải mái và khu vực làm việc gọn gàng.',
    images: [singleStandard1, singleStandard2, singleStandard3],
  },
  'Phòng đôi tiêu chuẩn': {
    description:
      'Không gian nghỉ ngơi thoải mái cho hai khách, phù hợp cho chuyến đi đôi hoặc kỳ nghỉ ngắn ngày.',
    images: [doubleStandard1, doubleStandard2, doubleStandard3],
  },
  'Phòng gia đình tiêu chuẩn': {
    description:
      'Phòng rộng rãi cho gia đình hoặc nhóm nhỏ, bố trí hai giường và sức chứa tối đa bốn khách.',
    images: [
      familyStandard1,
      familyStandard2,
      familyStandard3,
      familyStandard4,
    ],
  },
  'Phòng Deluxe VIP': {
    description:
      'Không gian VIP dành cho hai khách, kết hợp nội thất gỗ ấm áp với điểm nhấn trang trí hoa sen.',
    images: [deluxeVip1, deluxeVip2, deluxeVip3],
  },
  'Phòng Suite VIP': {
    description:
      'Phòng Suite rộng rãi cho tối đa bốn khách, kết hợp khu vực nghỉ ngơi và không gian tiếp khách.',
    images: [suiteVip1, suiteVip2, suiteVip3],
  },
}

export function getRoomPresentation(room) {
  return room ? roomPresentations[room.name] || null : null
}

export function getRoomImage(room) {
  return room?.image || getRoomPresentation(room)?.images[0] || null
}

export function getRoomDescription(room) {
  return (
    room?.description?.trim() ||
    getRoomPresentation(room)?.description ||
    ''
  )
}
