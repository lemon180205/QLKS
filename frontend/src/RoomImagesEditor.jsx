import { useEffect, useRef, useState } from 'react'

export default function RoomImagesEditor({
  request,
  roomTypeId,
  disabled = false,
}) {
  const [images, setImages] = useState([])
  const [files, setFiles] = useState([])
  const [loading, setLoading] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [reloadKey, setReloadKey] = useState(0)
  const inputRef = useRef(null)

  useEffect(() => {
    if (!roomTypeId) return

    const controller = new AbortController()

    async function loadImages() {
      setLoading(true)
      setError('')

      try {
        const data = await request(
          `room-types/${roomTypeId}/images/`,
          { signal: controller.signal }
        )

        if (!Array.isArray(data)) {
          throw new Error('Danh sách ảnh không hợp lệ.')
        }

        if (!controller.signal.aborted) {
          setImages(data)
        }
      } catch (err) {
        if (!controller.signal.aborted) {
          setError(err.message || 'Không tải được thư viện ảnh.')
        }
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false)
        }
      }
    }

    loadImages()

    return () => controller.abort()
  }, [request, roomTypeId, reloadKey])

  function updateImage(id, field, value) {
    setImages((previous) =>
      previous.map((image) =>
        image.id === id
          ? { ...image, [field]: value }
          : image
      )
    )
  }

  async function uploadImages() {
    if (busy || files.length === 0) return

    setBusy(true)
    setError('')

    try {
      const body = new FormData()

      files.forEach((file) => body.append('images', file))

      await request(`room-types/${roomTypeId}/images/`, {
        method: 'POST',
        body,
      })

      setFiles([])

      if (inputRef.current) {
        inputRef.current.value = ''
      }

      setReloadKey((previous) => previous + 1)
    } catch (err) {
      setError(err.message || 'Không tải ảnh lên được.')
    } finally {
      setBusy(false)
    }
  }

  async function saveImage(image) {
    if (busy) return

    const sortOrder = Number(image.sort_order)

    if (
      String(image.sort_order).trim() === '' ||
      !Number.isSafeInteger(sortOrder) ||
      sortOrder < 0 ||
      sortOrder > 2147483647
    ) {
      setError('Thứ tự phải là số nguyên từ 0 đến 2147483647.')
      return
    }

    setBusy(true)
    setError('')

    try {
      await request(
        `room-types/${roomTypeId}/images/${image.id}/`,
        {
          method: 'PATCH',
          body: JSON.stringify({
            caption: image.caption,
            sort_order: sortOrder,
          }),
        }
      )

      setReloadKey((previous) => previous + 1)
    } catch (err) {
      setError(err.message || 'Không lưu được thông tin ảnh.')
    } finally {
      setBusy(false)
    }
  }

  async function deleteImage(image) {
    if (busy) return

    if (!window.confirm('Xóa ảnh này khỏi thư viện loại phòng?')) {
      return
    }

    setBusy(true)
    setError('')

    try {
      await request(
        `room-types/${roomTypeId}/images/${image.id}/`,
        { method: 'DELETE' }
      )

      setImages((previous) =>
        previous.filter((item) => item.id !== image.id)
      )
    } catch (err) {
      setError(err.message || 'Không xóa được ảnh.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className="admin-subsection">
      <h3>Thư viện ảnh phòng</h3>

      <p className="admin-muted">
        Ảnh đại diện vẫn được quản lý ở phía trên.
        Các ảnh bổ sung sẽ xuất hiện trong thư viện ảnh cho khách xem.
      </p>
      <p className="admin-muted">
        Chọn tệp rồi bấm “Tải ảnh lên”; chú thích và thứ tự chỉ có hiệu lực
        sau khi bấm nút lưu trên từng ảnh.
      </p>

      {!roomTypeId ? (
        <p className="admin-muted">
          Hãy lưu loại phòng trước, sau đó mở lại để tải thêm ảnh.
        </p>
      ) : (
        <fieldset
          disabled={disabled || busy || loading}
          style={{ minWidth: 0, margin: 0, padding: 0, border: 0 }}
        >
          {error && (
            <div>
              <p className="admin-alert error" role="alert">
                {error}
              </p>

              <button
                className="admin-button subtle"
                type="button"
                onClick={() => setReloadKey((previous) => previous + 1)}
              >
                Tải lại danh sách
              </button>
            </div>
          )}

          {loading && (
            <p role="status">Đang tải danh sách ảnh...</p>
          )}

          {busy && (
            <p role="status">Đang lưu thay đổi ảnh...</p>
          )}

          <label>
            Chọn ảnh bổ sung
            <input
              ref={inputRef}
              type="file"
              accept="image/*"
              multiple
              onChange={(event) =>
                setFiles(Array.from(event.target.files || []))
              }
            />
          </label>

          <button
            className="admin-button subtle"
            type="button"
            disabled={files.length === 0}
            style={{ marginTop: '12px' }}
            onClick={uploadImages}
          >
            Tải ảnh lên {files.length > 0 ? `${files.length} ảnh` : ''}
          </button>

          {!loading && images.length === 0 && (
            <p className="admin-muted">Chưa có ảnh bổ sung.</p>
          )}

          {images.map((image) => (
            <div
              key={image.id}
              style={{
                marginTop: '18px',
                padding: '16px',
                border: '1px solid #e1e9f0',
                borderRadius: '10px',
              }}
            >
              <img
                src={image.image}
                alt={image.caption || 'Ảnh bổ sung của phòng'}
                loading="lazy"
                style={{
                  display: 'block',
                  width: '100%',
                  height: '180px',
                  objectFit: 'cover',
                  borderRadius: '8px',
                  marginBottom: '14px',
                }}
              />

              <div className="admin-form-grid">
                <label>
                  Chú thích ảnh
                  <input
                    value={image.caption || ''}
                    maxLength={200}
                    onChange={(event) =>
                      updateImage(image.id, 'caption', event.target.value)
                    }
                  />
                </label>

                <label>
                  Thứ tự hiển thị
                  <input
                    type="number"
                    min="0"
                    max="2147483647"
                    step="1"
                    value={image.sort_order}
                    onChange={(event) =>
                      updateImage(
                        image.id,
                        'sort_order',
                        event.target.value
                      )
                    }
                  />
                </label>
              </div>

              <div className="booking-actions">
                <button
                  className="admin-button subtle"
                  type="button"
                  onClick={() => saveImage(image)}
                >
                  Lưu chú thích và thứ tự
                </button>

                <button
                  className="admin-button danger"
                  type="button"
                  onClick={() => deleteImage(image)}
                >
                  Xóa ảnh
                </button>
              </div>
            </div>
          ))}
        </fieldset>
      )}
    </section>
  )
}