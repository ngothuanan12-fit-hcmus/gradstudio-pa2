import { useEffect, useRef, useState } from 'react';
import { api } from '../api/client.js';
import Button from '../components/Button.jsx';
import DataState from '../components/DataState.jsx';
import EmptyState from '../components/EmptyState.jsx';
import Icon from '../components/Icon.jsx';
import PreviewImage from '../components/PreviewImage.jsx';
import StatusBadge from '../components/StatusBadge.jsx';
import useAction from '../forms/useAction.js';
import useApi from '../hooks/useApi.js';
import AdminLayout from '../layouts/AdminLayout.jsx';
import { vnWeekdayAndDate } from '../utils/date.js';
import { formatMoment } from '../utils/moment.js';
import { JOB_TONE } from '../utils/status.js';
import '../styles/admin-pages.css';

const JOB_STATUSES = ['Chưa bắt đầu', 'Đang làm', 'Hoàn thành'];
const STATUS_FILTERS = [{ id: 'all', label: 'Tất cả' }, ...JOB_STATUSES.map((s) => ({ id: s, label: s }))];
const ALLOWED_PREVIEW_MIME = new Set(['image/jpeg', 'image/png', 'image/webp']);
const MAX_PREVIEW_BYTES = 20 * 1024 * 1024;
const MAX_VISIBLE_PREVIEWS = 8;
const LIGHTBOX_STRIP_WINDOW = 11;

function formatFileSize(bytes) {
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  if (bytes >= 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${bytes} B`;
}

function validatePreviewFile(file) {
  if (!file || file.size === 0) return 'Chọn ảnh xem trước.';
  if (!ALLOWED_PREVIEW_MIME.has(file.type)) return 'Chỉ chấp nhận ảnh JPEG, PNG hoặc WebP.';
  if (file.size > MAX_PREVIEW_BYTES) return 'Ảnh xem trước tối đa 20 MB.';
  return null;
}

function isSameFile(a, b) {
  return a.name === b.name && a.size === b.size && a.lastModified === b.lastModified;
}

function formatExtras(extras) {
  if (!extras?.length) return 'Không';
  return extras
    .map((x) => {
      const parts = [x.name];
      if (x.modelName) parts.push(x.modelName);
      if (x.size) parts.push(`size ${x.size}`);
      const base = parts.join(' · ');
      return x.quantity > 1 ? `${base} × ${x.quantity}` : base;
    })
    .join(', ');
}

function JobCard({ job, onJobUpdated }) {
  const statusAction = useAction();
  const [statusFeedback, setStatusFeedback] = useState('');
  const isCancelledBooking = job.bookingStatus === 'Đã hủy';
  const canUpdate = job.canUpdate !== false && !isCancelledBooking;
  const lockMessage =
    job.lockReason || (isCancelledBooking ? 'Booking đã hủy, không thể cập nhật trạng thái công việc.' : '');

  function handleStatusUpdate(nextStatus) {
    if (!canUpdate || nextStatus === job.status || statusAction.busy) return;
    setStatusFeedback('');
    statusAction.run(async () => {
      const updated = await api(`/jobs/${job.id}`, {
        method: 'PATCH',
        body: { status: nextStatus },
      });
      onJobUpdated(updated);
      setStatusFeedback(
        `Đã cập nhật trạng thái công việc thành "${updated.status}". Trạng thái booking không thay đổi.`,
      );
    });
  }

  return (
    <article className="panel job-card" aria-labelledby={`job-title-${job.id}`}>
      <div className="panel-head">
        <div>
          <h3 id={`job-title-${job.id}`} className="job-title">
            {job.title}
          </h3>
          <p className="meta-line">
            {job.bookingId} · {job.customerName}
          </p>
        </div>
        <div className="badge-pair">
          {isCancelledBooking ? <StatusBadge tone="conflict">Booking đã hủy</StatusBadge> : null}
          <StatusBadge tone={JOB_TONE[job.status] || 'neutral'}>{job.status}</StatusBadge>
        </div>
      </div>

      <dl className="detail-grid">
        <div className="detail-row">
          <dt>Thời gian</dt>
          <dd>
            {vnWeekdayAndDate(job.date)} ·{' '}
            <span className="gs-tnum">
              {job.from}–{job.to}
            </span>
          </dd>
        </div>
        <div className="detail-row">
          <dt>Địa điểm</dt>
          <dd>{job.roomName || 'Tại studio (không dùng phòng chụp)'}</dd>
        </div>
        <div className="detail-row">
          <dt>Khách &amp; số người</dt>
          <dd>
            {job.customerName} · {job.people} người
          </dd>
        </div>
        <div className="detail-row">
          <dt>Dịch vụ thêm</dt>
          <dd>{formatExtras(job.extras)}</dd>
        </div>
      </dl>

      <div className="job-status-actions">
        <p className="field-label" id={`job-status-label-${job.id}`}>
          Cập nhật trạng thái công việc
        </p>
        <div className="filter-group" role="group" aria-labelledby={`job-status-label-${job.id}`}>
          {JOB_STATUSES.map((s) => (
            <button
              key={s}
              type="button"
              className="filter-pill"
              aria-pressed={job.status === s}
              aria-disabled={!canUpdate || statusAction.busy ? 'true' : undefined}
              aria-describedby={!canUpdate && lockMessage ? `job-lock-${job.id}` : undefined}
              onClick={() => handleStatusUpdate(s)}
            >
              {s}
            </button>
          ))}
        </div>
        {!canUpdate && lockMessage ? (
          <p id={`job-lock-${job.id}`} className="field-hint">
            {lockMessage}
          </p>
        ) : null}
        <p className="meta-line">Cập nhật trạng thái công việc không làm thay đổi trạng thái booking.</p>
        {statusAction.error ? (
          <p className="form-error" role="alert">
            {statusAction.error}
          </p>
        ) : null}
        <p className="form-done" role="status">
          {statusFeedback}
        </p>
      </div>
    </article>
  );
}

function PreviewLightbox({ bookingId, previews, lightbox, onMove, onSelect, onClose }) {
  const swipeStart = useRef(null);
  if (!lightbox || !previews.length) return null;

  const index = Math.max(0, Math.min(lightbox.index, previews.length - 1));
  const current = previews[index];
  const halfWindow = Math.floor(LIGHTBOX_STRIP_WINDOW / 2);
  const stripStart = Math.max(0, Math.min(index - halfWindow, previews.length - LIGHTBOX_STRIP_WINDOW));
  const stripEnd = Math.min(previews.length, stripStart + LIGHTBOX_STRIP_WINDOW);
  const stripItems = previews.slice(stripStart, stripEnd);

  function handleKeyDown(event) {
    if (event.key === 'ArrowLeft') {
      event.preventDefault();
      onMove(-1);
    } else if (event.key === 'ArrowRight') {
      event.preventDefault();
      onMove(1);
    }
  }

  return (
    <dialog
      ref={(el) => {
        if (el && !el.open) {
          el.showModal();
          el.querySelector('.staff-lightbox-close')?.focus();
        }
      }}
      className="staff-lightbox"
      aria-labelledby="staff-lightbox-title"
      onClose={onClose}
      onKeyDown={handleKeyDown}
    >
      <h2 id="staff-lightbox-title" className="sr-only">
        Xem ảnh xem trước của booking {bookingId}
      </h2>

      <div className="staff-lightbox-top">
        <div className="staff-lightbox-info">
          <span className="staff-lightbox-counter gs-tnum">
            {index + 1} / {previews.length}
          </span>
          <span className="staff-lightbox-meta">
            {current.filename} · {current.uploadedBy?.name || 'Studio'} · {formatMoment(current.uploadedAt)}
          </span>
        </div>
        <form method="dialog">
          <button type="submit" className="staff-lightbox-close" aria-label="Đóng trình xem ảnh">
            <Icon name="close" />
          </button>
        </form>
      </div>

      <div className="staff-lightbox-body">
        <button
          type="button"
          className="staff-lightbox-nav is-prev"
          aria-label="Ảnh trước"
          aria-disabled={index === 0 ? 'true' : undefined}
          onClick={() => onMove(-1)}
        >
          <Icon name="chevron-left" />
        </button>

        <div
          className="staff-lightbox-stage"
          onDragStart={(event) => event.preventDefault()}
          onPointerDown={(event) => {
            swipeStart.current = event.clientX;
          }}
          onPointerUp={(event) => {
            const dx = swipeStart.current === null ? 0 : event.clientX - swipeStart.current;
            swipeStart.current = null;
            if (Math.abs(dx) > 50) onMove(dx < 0 ? 1 : -1);
          }}
        >
          <div key={`${current.id}-${lightbox.tick}`} className={`staff-lightbox-media is-${lightbox.dir}`}>
            <PreviewImage url={current.url} alt={`Ảnh xem trước ${index + 1} của ${bookingId}: ${current.filename}`} />
          </div>
        </div>

        <button
          type="button"
          className="staff-lightbox-nav is-next"
          aria-label="Ảnh sau"
          aria-disabled={index === previews.length - 1 ? 'true' : undefined}
          onClick={() => onMove(1)}
        >
          <Icon name="chevron-right" />
        </button>
      </div>

      <ul className="staff-lightbox-strip" aria-label="Danh sách ảnh xem trước">
        {stripItems.map((p, offset) => {
          const realIndex = stripStart + offset;
          return (
            <li key={p.id}>
              <button
                type="button"
                className="staff-lightbox-thumb"
                aria-current={realIndex === index ? 'true' : undefined}
                aria-label={`Ảnh ${realIndex + 1}: ${p.filename}`}
                onClick={() => onSelect(realIndex)}
              >
                <PreviewImage url={p.url} alt="" />
              </button>
            </li>
          );
        })}
      </ul>
    </dialog>
  );
}

// Loads and uploads preview photos for one assigned booking using ONLY /bookings/:id/previews (never /bookings/:id).
function BookingPreviewsCard({ bookingId, bookingStatus, customerName, packageName }) {
  const previewsQuery = useApi(`/bookings/${bookingId}/previews`);
  const uploadAction = useAction();
  const fileInputRef = useRef(null);
  const queueRef = useRef(null);
  const lastTriggerRef = useRef(null);
  const dragDepthRef = useRef(0);
  const nextQueueIdRef = useRef(1);
  const selectedItemsRef = useRef([]);
  const [fileError, setFileError] = useState(null);
  const [uploadDone, setUploadDone] = useState('');
  const [uploadProgress, setUploadProgress] = useState(null);
  const [expanded, setExpanded] = useState(false);
  const [lightbox, setLightbox] = useState(null);
  const [isDragging, setIsDragging] = useState(false);
  const [selectedItems, setSelectedItems] = useState([]);
  const isCancelled = bookingStatus === 'Đã hủy';

  const fileInputId = `preview-upload-${bookingId}`;
  const fileErrorId = `preview-upload-error-${bookingId}`;

  useEffect(() => {
    selectedItemsRef.current = selectedItems;
  }, [selectedItems]);

  useEffect(
    () => () => {
      for (const item of selectedItemsRef.current) {
        URL.revokeObjectURL(item.url);
      }
    },
    [],
  );

  function clearQueuedItems() {
    for (const item of selectedItemsRef.current) {
      URL.revokeObjectURL(item.url);
    }
    selectedItemsRef.current = [];
    setSelectedItems([]);
    setFileError(null);
    if (fileInputRef.current) fileInputRef.current.value = '';
  }

  // Removing a photo takes its button away, so focus would fall to <body>: it goes to the next photo's remove button
  // (the previous one at the end of the queue), and to the file input when the queue is empty.
  function removeQueuedItem(itemId) {
    const index = selectedItemsRef.current.findIndex((item) => item.id === itemId);
    const remaining = selectedItemsRef.current.length - 1;
    setSelectedItems((prev) => {
      const target = prev.find((item) => item.id === itemId);
      if (target) URL.revokeObjectURL(target.url);
      const next = prev.filter((item) => item.id !== itemId);
      selectedItemsRef.current = next;
      return next;
    });
    setFileError(null);
    requestAnimationFrame(() => {
      const buttons = queueRef.current?.querySelectorAll('.staff-queue-remove');
      if (remaining > 0 && buttons?.length) buttons[Math.min(index, buttons.length - 1)].focus();
      else fileInputRef.current?.focus();
    });
  }

  function addPickedFiles(fileList, { append }) {
    const incoming = Array.from(fileList || []);
    setFileError(null);
    setUploadDone('');

    if (!incoming.length) {
      if (!append) clearQueuedItems();
      return;
    }

    const baseItems = append ? selectedItemsRef.current : [];
    if (!append) {
      for (const item of selectedItemsRef.current) {
        URL.revokeObjectURL(item.url);
      }
    }

    const added = [];
    const rejected = [];
    for (const file of incoming) {
      const err = validatePreviewFile(file);
      if (err) {
        rejected.push({ name: file.name, err });
        continue;
      }
      const alreadyQueued =
        baseItems.some((item) => isSameFile(item.file, file)) || added.some((item) => isSameFile(item.file, file));
      if (alreadyQueued) continue;
      added.push({
        id: `${bookingId}-q-${nextQueueIdRef.current++}`,
        file,
        url: URL.createObjectURL(file),
      });
    }

    const nextItems = [...baseItems, ...added];
    selectedItemsRef.current = nextItems;
    setSelectedItems(nextItems);

    if (rejected.length) {
      if (incoming.length === 1) {
        setFileError(rejected[0].err);
      } else {
        const names = rejected.map((r) => r.name || 'tệp không tên').join(', ');
        setFileError(`Đã bỏ qua ${names}: ${rejected[0].err}`);
      }
    }
  }

  function handleFileChange(event) {
    addPickedFiles(event.target.files, { append: selectedItemsRef.current.length > 0 });
  }

  function handleDragEnter(event) {
    event.preventDefault();
    if (isCancelled || uploadAction.busy) return;
    dragDepthRef.current += 1;
    setIsDragging(true);
  }

  function handleDragOver(event) {
    event.preventDefault();
    if (isCancelled || uploadAction.busy) return;
    event.dataTransfer.dropEffect = 'copy';
  }

  function handleDragLeave(event) {
    event.preventDefault();
    dragDepthRef.current = Math.max(0, dragDepthRef.current - 1);
    if (dragDepthRef.current === 0) setIsDragging(false);
  }

  function handleDrop(event) {
    event.preventDefault();
    dragDepthRef.current = 0;
    setIsDragging(false);
    if (isCancelled || uploadAction.busy) return;

    const files = event.dataTransfer?.files;
    if (!files?.length) return;
    addPickedFiles(files, { append: true });
  }

  function openLightbox(index, triggerEl) {
    lastTriggerRef.current = triggerEl || null;
    setLightbox((prev) => ({ index, dir: 'fade', tick: (prev?.tick || 0) + 1 }));
  }

  function moveLightbox(step) {
    const total = previewsQuery.data?.previews?.length || 0;
    if (!total) return;
    setLightbox((prev) => {
      if (!prev) return prev;
      const next = prev.index + step;
      if (next < 0 || next >= total) return prev;
      return { index: next, dir: step > 0 ? 'next' : 'prev', tick: prev.tick + 1 };
    });
  }

  function selectLightbox(nextIndex) {
    setLightbox((prev) => {
      if (!prev || nextIndex === prev.index) return prev;
      return {
        index: nextIndex,
        dir: nextIndex > prev.index ? 'next' : 'prev',
        tick: prev.tick + 1,
      };
    });
  }

  function closeLightbox() {
    setLightbox(null);
    lastTriggerRef.current?.focus();
  }

  function handleUpload(event) {
    event.preventDefault();
    if (isCancelled || uploadAction.busy) return;
    setFileError(null);
    setUploadDone('');

    const queue = [...selectedItemsRef.current];
    if (!queue.length) {
      const fallbackFile = fileInputRef.current?.files?.[0] || null;
      const err = validatePreviewFile(fallbackFile);
      setFileError(err || 'Chọn ảnh xem trước.');
      fileInputRef.current?.focus();
      return;
    }

    uploadAction.run(async () => {
      let uploadedCount = 0;
      let lastCreated = null;
      setUploadProgress({ done: 0, total: queue.length });
      try {
        for (const item of queue) {
          const body = new FormData();
          body.append('file', item.file);
          const created = await api(`/bookings/${bookingId}/previews`, {
            method: 'POST',
            body,
          });
          uploadedCount += 1;
          lastCreated = created;
          previewsQuery.setData((prev) =>
            prev
              ? { ...prev, previews: [...(prev.previews || []), created] }
              : { bookingId, limit: null, locked: false, selected: [], savedAt: null, previews: [created] },
          );
          setExpanded(true);
          removeQueuedItem(item.id);
          setUploadProgress({ done: uploadedCount, total: queue.length });
        }
        if (fileInputRef.current) fileInputRef.current.value = '';
        setUploadDone(
          uploadedCount === 1 && lastCreated
            ? `Đã tải ảnh ${lastCreated.filename} lên booking ${bookingId}.`
            : `Đã tải ${uploadedCount} ảnh lên booking ${bookingId}.`,
        );
      } catch (err) {
        if (err.fields?.file) {
          setFileError(err.fields.file);
          return;
        }
        throw err;
      } finally {
        setUploadProgress(null);
      }
    });
  }

  return (
    <article className="panel preview-booking-card" aria-labelledby={`preview-booking-${bookingId}`}>
      <div className="panel-head">
        <div>
          <h3 id={`preview-booking-${bookingId}`} className="job-title">
            Booking {bookingId}
          </h3>
          <p className="meta-line">
            {customerName} · {packageName}
          </p>
        </div>
        {isCancelled ? <StatusBadge tone="conflict">Booking đã hủy</StatusBadge> : null}
      </div>

      <DataState
        query={previewsQuery}
        isEmpty={(g) => !g}
        emptyText={`Chưa có dữ liệu ảnh xem trước cho ${bookingId}.`}
        loadingLabel={`Đang tải ảnh xem trước ${bookingId}…`}
      >
        {(gallery) => {
          const previews = gallery.previews || [];
          const hasOverflow = previews.length > MAX_VISIBLE_PREVIEWS;
          const visiblePreviews = expanded || !hasOverflow ? previews : previews.slice(0, MAX_VISIBLE_PREVIEWS);
          const remainingCount = previews.length - visiblePreviews.length;

          return previews.length ? (
            <div className="staff-previews-wrap">
              <div className="staff-previews-meta-row">
                <p className="meta-line">Hiện có {previews.length} ảnh xem trước.</p>
                {hasOverflow ? (
                  <button
                    type="button"
                    className="staff-previews-toggle"
                    aria-expanded={expanded}
                    onClick={() => setExpanded((v) => !v)}
                  >
                    {expanded ? 'Thu gọn' : `Xem tất cả ${previews.length} ảnh`}
                  </button>
                ) : null}
              </div>

              <ul className="staff-preview-grid">
                {visiblePreviews.map((p, idx) => {
                  const isMoreTile = !expanded && hasOverflow && idx === visiblePreviews.length - 1;
                  return (
                    <li key={p.id} className="staff-preview-item">
                      {isMoreTile ? (
                        <button
                          type="button"
                          className="staff-preview-btn is-more"
                          aria-label={`Xem thêm ${remainingCount} ảnh xem trước của ${bookingId}`}
                          onClick={() => setExpanded(true)}
                        >
                          <PreviewImage url={p.url} alt="" />
                          <span className="staff-preview-more" aria-hidden="true">
                            +{remainingCount}
                          </span>
                        </button>
                      ) : (
                        <button
                          type="button"
                          className="staff-preview-btn"
                          onClick={(e) => openLightbox(idx, e.currentTarget)}
                        >
                          <PreviewImage url={p.url} alt={`Ảnh xem trước ${idx + 1} của ${bookingId}: ${p.filename}`} />
                        </button>
                      )}
                    </li>
                  );
                })}
              </ul>

              <PreviewLightbox
                bookingId={bookingId}
                previews={previews}
                lightbox={lightbox}
                onMove={moveLightbox}
                onSelect={selectLightbox}
                onClose={closeLightbox}
              />
            </div>
          ) : (
            <EmptyState>Chưa có ảnh xem trước nào cho booking {bookingId}.</EmptyState>
          );
        }}
      </DataState>

      <form className="upload-form" noValidate onSubmit={handleUpload}>
        <div className="field">
          <label className="field-label" htmlFor={fileInputId}>
            Tải ảnh xem trước lên {bookingId}
          </label>
          <div
            className={[
              'staff-dropzone',
              isDragging ? 'is-dragging' : '',
              isCancelled ? 'is-disabled' : '',
              fileError ? 'is-invalid' : '',
              selectedItems.length ? 'has-file' : '',
            ]
              .filter(Boolean)
              .join(' ')}
            onDragEnter={handleDragEnter}
            onDragOver={handleDragOver}
            onDragLeave={handleDragLeave}
            onDrop={handleDrop}
          >
            <input
              ref={fileInputRef}
              id={fileInputId}
              className="staff-dropzone-input"
              type="file"
              accept="image/jpeg,image/png,image/webp"
              multiple
              disabled={isCancelled}
              aria-invalid={fileError ? 'true' : undefined}
              aria-describedby={`${fileInputId}-hint${fileError ? ` ${fileErrorId}` : ''}`}
              onChange={handleFileChange}
            />
            <span className="staff-dropzone-body">
              <span className="staff-dropzone-icon">
                <Icon name="upload" />
              </span>
              <span className="staff-dropzone-title">
                {isCancelled
                  ? 'Booking đã hủy, tạm khóa tải ảnh'
                  : isDragging
                    ? 'Thả các ảnh vào đây để thêm'
                    : selectedItems.length
                      ? `Đã chọn ${selectedItems.length} ảnh · Nhấn hoặc kéo thả để thêm`
                      : 'Nhấn để chọn nhiều ảnh hoặc kéo thả vào đây'}
              </span>
              <span className="staff-dropzone-hint" id={`${fileInputId}-hint`}>
                Chấp nhận JPEG, PNG hoặc WebP, tối đa 20 MB mỗi ảnh.
              </span>
            </span>
          </div>

          {selectedItems.length ? (
            <ul ref={queueRef} className="staff-upload-queue" aria-label="Ảnh chờ tải lên">
              {selectedItems.map((item) => (
                <li key={item.id} className="staff-queue-item">
                  <img className="staff-dropzone-thumb" src={item.url} alt="" />
                  <div className="staff-dropzone-file">
                    <span className="staff-dropzone-filename">{item.file.name}</span>
                    <span className="staff-dropzone-hint">{formatFileSize(item.file.size)}</span>
                  </div>
                  <button
                    type="button"
                    className="staff-queue-remove"
                    disabled={uploadAction.busy}
                    aria-label={`Bỏ ảnh ${item.file.name}`}
                    onClick={() => removeQueuedItem(item.id)}
                  >
                    <Icon name="close" />
                  </button>
                </li>
              ))}
            </ul>
          ) : null}

          {fileError ? (
            <span className="field-error" id={fileErrorId} role="alert">
              {fileError}
            </span>
          ) : null}
        </div>

        {uploadAction.error ? (
          <p className="form-error" role="alert">
            {uploadAction.error}
          </p>
        ) : null}

        <p className="form-done" role="status">
          {uploadDone}
        </p>

        <div className="upload-actions">
          {selectedItems.length && !isCancelled ? (
            <Button variant="secondary" disabled={uploadAction.busy} onClick={clearQueuedItems}>
              Bỏ chọn tất cả
            </Button>
          ) : null}
          <Button
            variant="primary"
            type="submit"
            aria-disabled={isCancelled || uploadAction.busy ? 'true' : undefined}
            aria-describedby={isCancelled ? `preview-lock-${bookingId}` : undefined}
          >
            {uploadAction.busy
              ? uploadProgress && uploadProgress.total > 1
                ? `Đang tải ${uploadProgress.done}/${uploadProgress.total} ảnh…`
                : 'Đang tải ảnh lên…'
              : selectedItems.length > 1
                ? `Tải ${selectedItems.length} ảnh xem trước`
                : 'Tải ảnh xem trước'}
          </Button>
        </div>
        {isCancelled ? (
          <p id={`preview-lock-${bookingId}`} className="field-hint">
            Booking đã hủy, không thể tải ảnh xem trước.
          </p>
        ) : null}
      </form>
    </article>
  );
}

// Step G8 (docs/api/08-jobs.md): staff jobs, per-card status update, and preview uploads. Never calls /api/bookings or /api/bookings/:id.
export default function CongViec() {
  const jobsQuery = useApi('/jobs');
  const [statusFilter, setStatusFilter] = useState('all');

  function handleJobUpdated(updated) {
    if (!updated) return;
    jobsQuery.setData((prev) => (prev ? prev.map((j) => (j.id === updated.id ? updated : j)) : prev));
  }

  return (
    <AdminLayout title="Việc của tôi: GradStudio" fixedShell>
      <h1 className="page-title">Việc của tôi</h1>

      <DataState query={jobsQuery} emptyText="Bạn chưa được giao công việc nào." loadingLabel="Đang tải công việc…">
        {(jobs) => {
          const filteredJobs = statusFilter === 'all' ? jobs : jobs.filter((j) => j.status === statusFilter);
          const bookingGroups = [];
          const groupByBooking = new Map();
          for (const j of filteredJobs) {
            let group = groupByBooking.get(j.bookingId);
            if (!group) {
              group = {
                bookingId: j.bookingId,
                bookingStatus: j.bookingStatus,
                customerName: j.customerName,
                packageName: j.packageName,
                jobs: [],
              };
              groupByBooking.set(j.bookingId, group);
              bookingGroups.push(group);
            }
            group.jobs.push(j);
          }

          return (
            <section className="staff-section" aria-labelledby="jobs-list-heading">
              <div className="section-bar">
                <h2 id="jobs-list-heading" className="heading">
                  Công việc được giao
                </h2>
                <div className="filter-group" role="group" aria-label="Lọc công việc theo trạng thái">
                  {STATUS_FILTERS.map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      className="filter-pill"
                      aria-pressed={statusFilter === opt.id}
                      onClick={() => setStatusFilter(opt.id)}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              {bookingGroups.length ? (
                <div className="staff-booking-pairs">
                  {bookingGroups.map((group) => (
                    <section
                      key={group.bookingId}
                      className="staff-booking-pair"
                      aria-label={`Booking ${group.bookingId} · ${group.customerName}`}
                    >
                      <div className="staff-pair-jobs">
                        {group.jobs.map((job) => (
                          <JobCard key={job.id} job={job} onJobUpdated={handleJobUpdated} />
                        ))}
                      </div>
                      <BookingPreviewsCard
                        bookingId={group.bookingId}
                        bookingStatus={group.bookingStatus}
                        customerName={group.customerName}
                        packageName={group.packageName}
                      />
                    </section>
                  ))}
                </div>
              ) : (
                <EmptyState>Không có công việc nào ở trạng thái "{statusFilter}".</EmptyState>
              )}
            </section>
          );
        }}
      </DataState>
    </AdminLayout>
  );
}
