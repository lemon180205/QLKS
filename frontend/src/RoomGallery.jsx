import { useState } from 'react'
import './room-gallery.css'
import { getRoomPresentation } from './roomPresentation'

export default function RoomGallery({ room, compact = false }) {
  const [selectedSrc, setSelectedSrc] = useState(null)
  const [failedSources, setFailedSources] = useState([])

  const photos = []
  const seen = new Set()

  function addPhoto(src, caption) {
    if (
      typeof src !== 'string' ||
      !src ||
      seen.has(src) ||
      failedSources.includes(src)
    ) {
      return
    }

    seen.add(src)
    photos.push({
      src,
      caption: caption || `Không gian ${room.name}`,
    })
  }

  addPhoto(room.image, room.name)

  for (const image of room.gallery_images || []) {
    addPhoto(image.image, image.caption)
  }

  if (photos.length === 0) {
    for (const [index, image] of (
      getRoomPresentation(room)?.images || []
    ).entries()) {
      addPhoto(image, `${room.name} - Ảnh ${index + 1}`)
    }
  }

  const activePhoto =
    photos.find((photo) => photo.src === selectedSrc) ||
    photos[0]

  function markFailed(src) {
    setFailedSources((previous) =>
      previous.includes(src) ? previous : [...previous, src]
    )
  }

  if (!activePhoto) {
    return (
      <div
        className={`room-gallery-empty${compact
          ? ' room-gallery-empty--compact'
          : ''}`}
      >
        Hình ảnh phòng đang được cập nhật
      </div>
    )
  }

  return (
    <section
      className={`room-gallery${compact ? ' room-gallery--compact' : ''}`}
      aria-label={`Thư viện ảnh ${room.name}`}
    >
      <figure className="room-gallery-main">
        <img
          className="room-gallery-main-image"
          src={activePhoto.src}
          alt={activePhoto.caption}
          onError={() => markFailed(activePhoto.src)}
        />

        <figcaption
          className="room-gallery-counter"
          aria-live="polite"
          aria-atomic="true"
        >
          Ảnh {photos.indexOf(activePhoto) + 1} / {photos.length}
        </figcaption>
      </figure>

      {photos.length > 0 && (
        <div
          className="room-gallery-thumbnails"
          role="group"
          aria-label="Chọn ảnh khác"
        >
          {photos.map((photo) => (
            <button
              className={`room-gallery-thumbnail${photo.src === activePhoto.src
                ? ' is-active'
                : ''}`}
              type="button"
              key={photo.src}
              aria-label={`Xem ảnh: ${photo.caption}`}
              aria-pressed={photo.src === activePhoto.src}
              onClick={() => setSelectedSrc(photo.src)}
            >
              <img
                src={photo.src}
                alt=""
                loading="lazy"
                onError={() => markFailed(photo.src)}
              />
            </button>
          ))}
        </div>
      )}
    </section>
  )
}