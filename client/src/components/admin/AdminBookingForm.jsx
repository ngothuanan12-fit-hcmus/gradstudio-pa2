import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router';
import { api } from '../../api/client.js';
import useAction from '../../forms/useAction.js';
import useApi from '../../hooks/useApi.js';
import { isValidIsoDate, vnWeekdayAndDate } from '../../utils/date.js';
import { vnDate } from '../../utils/moment.js';
import { formatVND } from '../../utils/money.js';
import { computeDraftPricing, detectIntentFromConversation } from '../../utils/pricing.js';
import {
  addMinutesToTime,
  buildStartTimeOptions,
  clampEndTime,
  includeTimeOption,
  parseOpeningHours,
} from '../../utils/schedule.js';
import { slotNotices } from '../../utils/slotNotice.js';
import { BOOKING_TONE } from '../../utils/status.js';
import { fmtTime, toMinutes } from '../../utils/time.js';
import Button from '../Button.jsx';
import CheckField from '../CheckField.jsx';
import DataState from '../DataState.jsx';
import EmptyState from '../EmptyState.jsx';
import ErrorState from '../ErrorState.jsx';
import Icon from '../Icon.jsx';
import LoadingState from '../LoadingState.jsx';
import SlotNotice from '../SlotNotice.jsx';
import StatusBadge from '../StatusBadge.jsx';
import TextField from '../TextField.jsx';
import DatePicker from '../ui/DatePicker.jsx';
import PriceSummary from '../ui/PriceSummary.jsx';
import Select from '../ui/Select.jsx';

const FIELD_ORDER = [
  'packageId',
  'sessionType',
  'people',
  'makeupStaffId',
  'shootStaffId',
  'editStaffId',
  'extras',
  'costumeSizes',
];

const FIELD_ID = {
  packageId: 'bf-package',
  sessionType: 'bf-session-type',
  people: 'bf-people',
  makeupStaffId: 'bf-makeup',
  shootStaffId: 'bf-photographer',
  editStaffId: 'bf-editor',
};

function formatBookingExtra(extra) {
  const base = extra.modelName ? `${extra.name}: ${extra.modelName} (${extra.size})` : extra.name;
  return extra.quantity > 1 ? `${base} × ${extra.quantity}` : base;
}

function BookedSummaryView({ booking, onOpenSchedule }) {
  const schedBtnRef = useRef(null);
  return (
    <div className="inspector-body">
      <div className="inspector-head">
        <div>
          <h2>Booking {booking.id}</h2>
          <p className="inspector-sub">{booking.customer.name}</p>
        </div>
        <StatusBadge tone={BOOKING_TONE[booking.status] || 'pending'}>{booking.status}</StatusBadge>
      </div>

      <div className="inspector-section">
        <h3 className="inspector-label">Thông tin buổi chụp</h3>
        <dl className="detail-kv">
          <div>
            <dt>Dịch vụ</dt>
            <dd>
              {booking.serviceName} · {booking.packageName}
            </dd>
          </div>
          <div>
            <dt>Loại buổi chụp</dt>
            <dd>{booking.sessionType}</dd>
          </div>
          <div>
            <dt>Ngày chụp</dt>
            <dd>{vnWeekdayAndDate(booking.date)}</dd>
          </div>
          <div>
            <dt>Makeup</dt>
            <dd>
              {booking.makeup
                ? `${booking.makeup.from}–${booking.makeup.to} với ${booking.makeup.staffName}`
                : 'Không makeup'}
            </dd>
          </div>
          <div>
            <dt>Chụp</dt>
            <dd>
              {booking.shoot.from}–{booking.shoot.to} với {booking.shoot.staffName} tại {booking.shoot.roomName}
            </dd>
          </div>
          <div>
            <dt>Thợ chỉnh ảnh</dt>
            <dd>{booking.edit?.staffName || 'Chưa phân công'}</dd>
          </div>
          <div>
            <dt>Số người</dt>
            <dd>{booking.people}</dd>
          </div>
          <div>
            <dt>Dịch vụ thêm</dt>
            <dd>{booking.extras?.length ? booking.extras.map(formatBookingExtra).join(', ') : 'Không'}</dd>
          </div>
          <div>
            <dt>Thanh toán</dt>
            <dd>
              {booking.payment?.depositStatus === 'paid' ? 'Đã cọc 30%' : 'Chưa cọc 30%'}
              {booking.payment?.remainderStatus === 'paid' ? ' · Đã thanh toán 70%' : ''}
            </dd>
          </div>
          {booking.fileLink ? (
            <div>
              <dt>Link ảnh</dt>
              <dd>
                <a href={booking.fileLink} target="_blank" rel="noreferrer">
                  {booking.fileLink}
                </a>
              </dd>
            </div>
          ) : null}
        </dl>
      </div>

      <div className="inspector-section">
        <h3 className="inspector-label">Chi phí</h3>
        <PriceSummary pricing={booking.pricing} />
      </div>

      <div className="inspector-actions">
        <Link className="btn btn-secondary" to={`/quan-ly/booking/${booking.id}`}>
          Quản lý booking {booking.id}
        </Link>
        <Button ref={schedBtnRef} variant="secondary" onClick={() => onOpenSchedule(booking.date, null, schedBtnRef)}>
          <Icon name="calendar" /> Xem lịch thợ và phòng
        </Button>
      </div>
    </div>
  );
}

function DraftBookingForm({
  conv,
  servicesQuery,
  extrasQuery,
  staffQuery,
  roomsQuery,
  onBookingCreated,
  onConversationUpdated,
  onOpenSchedule,
  schedulePick,
  initialDraft,
  onDraftChange,
}) {
  const services = servicesQuery.data || [];
  const extras = extrasQuery.data || [];
  const staff = staffQuery.data || [];
  const rooms = roomsQuery.data || [];
  const makeupArtists = staff.filter((s) => s.specialty === 'makeup');
  const photographers = staff.filter((s) => s.specialty === 'photographer');

  const messages = conv.messages || [];
  const agreedProposal = [...messages].reverse().find((m) => m.proposal?.status === 'agreed')?.proposal || null;
  const detected = detectIntentFromConversation(conv, services);
  const latestRequest = detected.request;

  const allPairs = services.flatMap((s) => (s.packages || []).map((p) => ({ service: s, pkg: p })));
  const initialPkgId = detected.pkg?.id || allPairs[0]?.pkg?.id || '';
  const initialService = detected.service || allPairs[0]?.service || null;

  const initialPicked = {};
  for (const x of latestRequest?.extras || []) initialPicked[x.extraId] = true;
  if (agreedProposal?.makeup) initialPicked.makeup = true;
  // The customer's costume (docs/api/03-conversations.md): one model, a count per size; a request sent before counts
  // existed has none, so its size counts 1. The Admin may change both before booking.
  const requestCostumes = (latestRequest?.extras || []).filter((x) => x.modelId);
  const initialCostume = requestCostumes[0];
  const initialSizes = Object.fromEntries(requestCostumes.map((x) => [x.size, String(x.quantity ?? 1)]));

  const defaultSessionType =
    initialService?.id === 'tot-nghiep' && (latestRequest?.people || 1) === 1
      ? 'Tốt nghiệp cá nhân'
      : initialService?.name || 'Tốt nghiệp cá nhân';

  const [draft, setDraft] = useState(() => ({
    packageId: initialDraft?.packageId ?? initialPkgId,
    sessionType: initialDraft?.sessionType ?? defaultSessionType,
    people: initialDraft?.people ?? String(latestRequest?.people || 1),
    date: initialDraft?.date ?? (agreedProposal?.date || latestRequest?.date || '2026-10-24'),
    shootFrom: initialDraft?.shootFrom ?? (agreedProposal?.shoot?.from || '14:00'),
    shootTo: initialDraft?.shootTo ?? (agreedProposal?.shoot?.to || '16:00'),
    makeupStaffId: initialDraft?.makeupStaffId ?? (agreedProposal?.makeup?.staffId || ''),
    makeupFrom: initialDraft?.makeupFrom ?? (agreedProposal?.makeup?.from || '13:00'),
    makeupTo: initialDraft?.makeupTo ?? (agreedProposal?.makeup?.to || '14:00'),
    shootStaffId: initialDraft?.shootStaffId ?? (agreedProposal?.shoot?.staffId || ''),
    editStaffId: initialDraft?.editStaffId ?? '',
    roomId: initialDraft?.roomId ?? (agreedProposal?.shoot?.roomId || ''),
    pickedExtras: initialDraft?.pickedExtras ?? initialPicked,
    costumeModelId: initialDraft?.costumeModelId ?? (initialCostume?.modelId || ''),
    costumeSizes: initialDraft?.costumeSizes ?? initialSizes,
    proposeDone: initialDraft?.proposeDone ?? '',
    appliedScheduleToken: initialDraft?.appliedScheduleToken ?? 0,
  }));

  const draftRef = useRef(draft);
  const onDraftChangeRef = useRef(onDraftChange);

  useEffect(() => {
    draftRef.current = draft;
    return () => {
      draftRef.current = draft;
    };
  }, [draft]);

  useEffect(() => {
    onDraftChangeRef.current = onDraftChange;
    return () => {
      onDraftChangeRef.current = undefined;
    };
  }, [onDraftChange]);

  const patchDraft = useCallback((patch) => {
    const prev = draftRef.current;
    const next = typeof patch === 'function' ? { ...prev, ...patch(prev) } : { ...prev, ...patch };
    draftRef.current = next;
    setDraft(next);
    onDraftChangeRef.current?.(next);
  }, []);

  const {
    packageId,
    sessionType,
    people,
    date,
    shootFrom,
    shootTo,
    makeupStaffId,
    makeupFrom,
    makeupTo,
    shootStaffId,
    editStaffId,
    roomId,
    pickedExtras,
    costumeModelId,
    costumeSizes,
    proposeDone,
  } = draft;

  const [fieldErrors, setFieldErrors] = useState({});
  // The API's refusal of what was sent: { slot, notDone, message, details }.
  const [refusal, setRefusal] = useState(null);
  const [checkAttempt, setCheckAttempt] = useState(0);
  const createAction = useAction();
  const proposeAction = useAction();
  // The answer about the slot. A button in it goes away with the answer it is part of, so the focus stays here.
  const answerRef = useRef(null);
  const schedBtnRef = useRef(null);

  const [checkState, setCheckState] = useState({ status: 'idle', data: null, error: null });

  const scheduleQuery = useApi(isValidIsoDate(date) ? `/schedule?date=${date}` : null);
  const scheduleReadyForDate = scheduleQuery.status === 'ready' && scheduleQuery.data?.date === date;
  const openingHours = scheduleReadyForDate ? scheduleQuery.data.openingHours : null;
  const { openMin, closeMin } = useMemo(() => parseOpeningHours(openingHours), [openingHours]);
  const startTimeOptions = useMemo(() => buildStartTimeOptions(openingHours, 60, 30), [openingHours]);

  function clearFieldError(...keys) {
    setFieldErrors((prev) => {
      if (!keys.some((k) => prev[k])) return prev;
      const next = { ...prev };
      for (const k of keys) delete next[k];
      return next;
    });
  }

  function focusFirstError(errs, currentModelId) {
    const firstKey = FIELD_ORDER.find((k) => errs[k]) || Object.keys(errs)[0];
    if (!firstKey) return;
    let targetId = FIELD_ID[firstKey];
    if (firstKey === 'extras' || firstKey === 'costumeSizes') {
      const model = extras.find((e) => e.kind === 'costume')?.models?.find((m) => m.id === currentModelId);
      targetId = model ? `bf-costume-size-${model.sizes[0]}` : 'bf-costume-model';
    }
    const el = targetId ? document.getElementById(targetId) : null;
    el?.focus();
  }

  const resolvedPair = allPairs.find((x) => x.pkg.id === packageId) || allPairs[0] || null;
  const selectedService = resolvedPair?.service || null;
  const selectedPkg = resolvedPair?.pkg || null;

  const resolvedShootStaffId = shootStaffId || photographers[0]?.id || '';
  // The editor starts as the shoot's photographer (GS-1024's Tuấn in docs/api/05-bookings.md), never as an id written
  // here; the Admin can choose another.
  const resolvedEditStaffId = editStaffId || resolvedShootStaffId || staff[0]?.id || '';
  const resolvedRoomId = roomId || rooms[0]?.id || '';

  const lastTokenRef = useRef(initialDraft?.appliedScheduleToken ?? 0);
  useEffect(() => {
    if (!schedulePick || schedulePick.token === lastTokenRef.current) return undefined;
    lastTokenRef.current = schedulePick.token;
    patchDraft(() => {
      const next = { appliedScheduleToken: schedulePick.token };
      if (schedulePick.date) next.date = schedulePick.date;
      if (schedulePick.shootFrom) {
        next.shootFrom = schedulePick.shootFrom;
        next.shootTo = schedulePick.shootTo || addMinutesToTime(schedulePick.shootFrom, 120);
      }
      if (schedulePick.makeupFrom && schedulePick.makeupTo) {
        next.makeupFrom = schedulePick.makeupFrom;
        next.makeupTo = schedulePick.makeupTo;
        if (schedulePick.makeupStaffId) next.makeupStaffId = schedulePick.makeupStaffId;
      }
      if (schedulePick.shootStaffId) next.shootStaffId = schedulePick.shootStaffId;
      if (schedulePick.roomId) next.roomId = schedulePick.roomId;
      return next;
    });
    return undefined;
  }, [schedulePick, patchDraft]);

  const costumeExtra = extras.find((e) => e.kind === 'costume');
  const selectedCostumeModel = costumeExtra?.models?.find((m) => m.id === costumeModelId) || null;
  // The sizes with a count above 0, in the model's order: one booking extra each, with its quantity.
  const costumeCounts = (selectedCostumeModel?.sizes || []).map((size) => {
    const raw = String(costumeSizes[size] ?? '').trim();
    return { size, raw, quantity: raw === '' ? 0 : Number(raw) };
  });
  const costumeLines = costumeCounts.filter((x) => Number.isInteger(x.quantity) && x.quantity > 0);

  const extrasPayload = extras
    .filter((ex) => pickedExtras[ex.id])
    .flatMap((ex) => {
      if (ex.kind === 'costume') {
        return costumeLines.map(({ size, quantity }) => ({ extraId: ex.id, modelId: costumeModelId, size, quantity }));
      }
      return [{ extraId: ex.id, quantity: 1 }];
    });

  const checkBody = useMemo(() => {
    if (!isValidIsoDate(date) || !resolvedShootStaffId || !resolvedRoomId) return null;
    if (!shootFrom || !shootTo || shootTo <= shootFrom) return null;
    if (makeupStaffId && (!makeupFrom || !makeupTo || makeupTo <= makeupFrom)) return null;
    return {
      date,
      makeup: makeupStaffId ? { from: makeupFrom, to: makeupTo, staffId: makeupStaffId } : null,
      shoot: { from: shootFrom, to: shootTo, staffId: resolvedShootStaffId, roomId: resolvedRoomId },
    };
  }, [date, makeupStaffId, makeupFrom, makeupTo, shootFrom, shootTo, resolvedShootStaffId, resolvedRoomId]);

  useEffect(() => {
    if (!checkBody) return undefined;

    const controller = new AbortController();
    const timer = setTimeout(() => {
      setCheckState((p) => ({ ...p, status: 'loading', error: null }));
      api('/schedule/check', {
        method: 'POST',
        body: checkBody,
        signal: controller.signal,
      }).then(
        (res) => setCheckState({ status: 'ready', data: res, error: null }),
        (err) => {
          if (controller.signal.aborted) return;
          setCheckState({ status: 'error', data: null, error: err.message });
        },
      );
    }, 100);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [checkBody, checkAttempt]);

  function handleShootStartChange(nextFrom) {
    const duration =
      shootFrom && shootTo && toMinutes(shootTo) > toMinutes(shootFrom)
        ? toMinutes(shootTo) - toMinutes(shootFrom)
        : selectedPkg?.durationMinutes || 120;
    const patch = {
      shootFrom: nextFrom,
      shootTo: clampEndTime(toMinutes(nextFrom), duration, closeMin),
      proposeDone: '',
    };
    if (makeupStaffId) {
      const mDur = makeupFrom && makeupTo ? Math.max(60, toMinutes(makeupTo) - toMinutes(makeupFrom)) : 60;
      patch.makeupFrom = addMinutesToTime(nextFrom, -mDur);
      patch.makeupTo = nextFrom;
    }
    patchDraft(patch);
  }

  function restoreAgreedSlot() {
    if (!agreedProposal) return;
    const patch = {
      date: agreedProposal.date,
      shootFrom: agreedProposal.shoot.from,
      shootTo: agreedProposal.shoot.to,
      shootStaffId: agreedProposal.shoot.staffId,
      roomId: agreedProposal.shoot.roomId,
    };
    if (agreedProposal.makeup) {
      patch.makeupStaffId = agreedProposal.makeup.staffId;
      patch.makeupFrom = agreedProposal.makeup.from;
      patch.makeupTo = agreedProposal.makeup.to;
    } else {
      patch.makeupStaffId = '';
    }
    patchDraft(patch);
    setRefusal(null);
    answerRef.current?.focus();
  }

  function applyFreeTime(freeTime) {
    if (!freeTime) return;
    const patch = {};
    if (freeTime.makeup) {
      patch.makeupFrom = freeTime.makeup.from;
      patch.makeupTo = freeTime.makeup.to;
      if (!makeupStaffId && makeupArtists[0]) patch.makeupStaffId = makeupArtists[0].id;
    }
    if (freeTime.shoot) {
      patch.shootFrom = freeTime.shoot.from;
      patch.shootTo = freeTime.shoot.to;
    }
    patchDraft(patch);
    setRefusal(null);
    answerRef.current?.focus();
  }

  function retryCheck() {
    if (scheduleQuery.status === 'error') scheduleQuery.retry();
    setCheckAttempt((n) => n + 1);
    answerRef.current?.focus();
  }

  const slotMatchesAgreed = Boolean(
    agreedProposal &&
    date === agreedProposal.date &&
    shootFrom === agreedProposal.shoot.from &&
    shootTo === agreedProposal.shoot.to &&
    resolvedRoomId === agreedProposal.shoot.roomId &&
    Boolean(makeupStaffId) === Boolean(agreedProposal.makeup) &&
    (!makeupStaffId || (makeupFrom === agreedProposal.makeup.from && makeupTo === agreedProposal.makeup.to)),
  );

  // The agreed time with the agreed staff: when it is busy, going back to it is no way out.
  const isAgreedSlot =
    slotMatchesAgreed &&
    resolvedShootStaffId === agreedProposal.shoot.staffId &&
    (!makeupStaffId || makeupStaffId === agreedProposal.makeup.staffId);

  const { notice, error } = slotNotices({ slot: checkBody, check: checkState.data, refusal });
  const hasConflict = notice ? !notice.available : false;

  async function handleProposeNewSlot() {
    if (proposeAction.busy) return;
    patchDraft({ proposeDone: '' });
    setRefusal(null);
    await proposeAction.run(async () => {
      try {
        const updated = await api(`/conversations/${conv.id}/proposals`, {
          method: 'POST',
          body: {
            date,
            makeup: makeupStaffId ? { from: makeupFrom, to: makeupTo, staffId: makeupStaffId } : null,
            shoot: { from: shootFrom, to: shootTo, staffId: resolvedShootStaffId, roomId: resolvedRoomId },
          },
        });
        onConversationUpdated(updated);
        patchDraft({ proposeDone: 'Đã gửi đề xuất giờ mới vào hội thoại để khách xác nhận.' });
      } catch (err) {
        if (!err.details?.conflicts) throw err;
        setRefusal({ slot: checkBody, notDone: 'Chưa gửi đề xuất.', message: err.message, details: err.details });
      }
    });
  }

  async function handleCreateBooking(event) {
    event.preventDefault();
    if (!canCreate || createAction.busy) return;
    setRefusal(null);
    patchDraft({ proposeDone: '' });
    const errs = {};
    if (!selectedService || !selectedPkg) errs.packageId = 'Chọn gói chụp.';
    const rawPeople = String(people ?? '').trim();
    const numPeople = Number(rawPeople);
    if (!rawPeople || !Number.isInteger(numPeople) || numPeople < 1 || numPeople > 200) {
      errs.people = 'Số người từ 1 đến 200.';
    }
    if (!sessionType.trim() || sessionType.trim().length > 100) {
      errs.sessionType = 'Loại buổi chụp từ 1 đến 100 ký tự.';
    }
    if (costumeExtra && pickedExtras[costumeExtra.id]) {
      if (!costumeModelId) {
        errs.extras = 'Chọn mẫu trang phục.';
      } else if (costumeCounts.some((x) => !Number.isInteger(x.quantity) || x.quantity < 0 || x.quantity > 200)) {
        errs.costumeSizes = 'Số áo mỗi size từ 0 đến 200.';
      } else if (!costumeLines.length) {
        errs.costumeSizes = 'Chọn số áo cho ít nhất một size.';
      }
    }
    if (!resolvedShootStaffId) errs.shootStaffId = 'Chọn thợ chụp.';
    if (!resolvedEditStaffId) errs.editStaffId = 'Chọn thợ chỉnh ảnh.';
    if (Object.keys(errs).length) {
      setFieldErrors(errs);
      focusFirstError(errs, costumeModelId);
      return;
    }
    setFieldErrors({});

    await createAction.run(async () => {
      try {
        const body = {
          conversationId: conv.id,
          serviceId: selectedService.id,
          packageId: selectedPkg.id,
          sessionType: sessionType.trim(),
          people: numPeople,
          shootStaffId: resolvedShootStaffId,
          editStaffId: resolvedEditStaffId,
          extras: extrasPayload,
        };
        if (agreedProposal.makeup && makeupStaffId) {
          body.makeupStaffId = makeupStaffId;
        }
        const created = await api('/bookings', {
          method: 'POST',
          body,
        });
        onBookingCreated(created);
      } catch (err) {
        if (Object.keys(err.fields || {}).length) {
          setFieldErrors(err.fields);
          focusFirstError(err.fields, costumeModelId);
        } else {
          setRefusal({
            slot: checkBody,
            notDone: 'Chưa tạo booking.',
            message: err.message,
            details: err.details,
          });
        }
        throw err;
      }
    });
  }

  if (!agreedProposal) {
    return (
      <div className="inspector-body">
        <div className="inspector-head">
          <div>
            <h2>Booking mới</h2>
            <p className="inspector-sub">{conv.customer.name}</p>
          </div>
          <StatusBadge tone="confirmed">Đã chốt lịch</StatusBadge>
        </div>
        <EmptyState>Không tìm thấy đề xuất lịch đã đồng ý trong hội thoại này.</EmptyState>
      </div>
    );
  }

  const packageOptions = allPairs.map(({ pkg }) => ({
    value: pkg.id,
    label: pkg.name,
    sub: pkg.priceUnit ? `${formatVND(pkg.price)}/${pkg.priceUnit}` : formatVND(pkg.price),
  }));

  const shootTimeOptions = includeTimeOption(includeTimeOption(startTimeOptions, agreedProposal.shoot.from), shootFrom);

  const pricing = computeDraftPricing(selectedPkg, people);

  const draftForSchedule = {
    date,
    makeup: makeupStaffId
      ? {
          from: makeupFrom,
          to: makeupTo,
          staffId: makeupStaffId,
          staffName: makeupArtists.find((s) => s.id === makeupStaffId)?.name || '',
        }
      : null,
    shoot: {
      from: shootFrom,
      to: shootTo,
      staffId: resolvedShootStaffId,
      staffName: photographers.find((s) => s.id === resolvedShootStaffId)?.name || '',
      roomId: resolvedRoomId,
      roomName: rooms.find((r) => r.id === resolvedRoomId)?.name || '',
    },
  };

  const canCreate = Boolean(selectedPkg && checkState.status === 'ready' && !hasConflict && slotMatchesAgreed);
  const conflicts = notice?.conflicts || [];
  const hasHoursConflict = conflicts.some((c) => c.kind === 'hours');
  const hasOverlapConflict = conflicts.some((c) => c.kind === 'staff' || c.kind === 'room');

  return (
    <div className="inspector-body">
      <div className="inspector-head">
        <div>
          <h2>Booking mới</h2>
          <p className="inspector-sub">{conv.customer.name}</p>
        </div>
        <StatusBadge tone="pending">Chờ cọc 30%</StatusBadge>
      </div>

      {/* Live status & clash banner */}
      <div
        ref={answerRef}
        className="slot-answer"
        role="group"
        aria-label="Kết quả kiểm tra lịch"
        aria-live="polite"
        tabIndex={-1}
      >
        {checkState.status === 'loading' ? (
          <p className="avail-banner is-checking">Đang kiểm tra lịch trống…</p>
        ) : checkState.status === 'error' ? (
          <div className="avail-banner is-conflict" role="alert">
            <p>
              <Icon name="alert" /> {checkState.error}
            </p>
            <div className="avail-actions">
              <Button variant="secondary" className="btn-compact" onClick={retryCheck}>
                Thử lại
              </Button>
            </div>
          </div>
        ) : hasConflict ? (
          <SlotNotice notice={notice} notDone={refusal?.notDone} role="status">
            {!isAgreedSlot || notice.freeTime ? (
              <div className="avail-actions">
                {!isAgreedSlot ? (
                  <Button variant="secondary" className="btn-compact" onClick={restoreAgreedSlot}>
                    Quay lại giờ đã chốt ({agreedProposal.shoot.from})
                  </Button>
                ) : null}
                {notice.freeTime &&
                (isAgreedSlot || (!slotMatchesAgreed && notice.freeTime.shoot.from !== agreedProposal.shoot.from)) ? (
                  <Button variant="secondary" className="btn-compact" onClick={() => applyFreeTime(notice.freeTime)}>
                    Dùng giờ gợi ý ({notice.freeTime.shoot.from}–{notice.freeTime.shoot.to})
                  </Button>
                ) : null}
              </div>
            ) : (
              <p className="field-hint">Hãy đổi ngày, giờ, thợ hoặc phòng khác ở dưới.</p>
            )}
          </SlotNotice>
        ) : !slotMatchesAgreed ? (
          <div className="avail-banner is-notice" role="status">
            <p>
              <Icon name="clock" /> Giờ đang chọn khác với lịch khách đã chốt ({agreedProposal.shoot.from} ngày{' '}
              {vnDate(agreedProposal.date)}). Tạo booking trực tiếp dùng lịch đã chốt; muốn đổi giờ hãy gửi đề xuất mới.
            </p>
            <div className="avail-actions">
              <Button variant="secondary" className="btn-compact" onClick={restoreAgreedSlot}>
                Quay lại giờ đã chốt
              </Button>
              <Button
                variant="secondary"
                className="btn-compact"
                aria-disabled={proposeAction.busy ? 'true' : undefined}
                onClick={handleProposeNewSlot}
              >
                {proposeAction.busy ? 'Đang gửi…' : 'Gửi đề xuất giờ mới'}
              </Button>
            </div>
          </div>
        ) : checkState.data ? (
          <p className="avail-banner is-free" role="status">
            <Icon name="check" /> Đã chốt {agreedProposal.shoot.from} ngày {vnDate(agreedProposal.date)} ·{' '}
            {checkState.data.message} Giữ lịch sau khi cọc 30%.
          </p>
        ) : null}
      </div>

      {proposeAction.error ? (
        <p className="form-error" role="alert">
          {proposeAction.error}
        </p>
      ) : null}
      {proposeDone ? (
        <p className="form-done" role="status">
          {proposeDone}
        </p>
      ) : null}

      <form className="inspector-form" noValidate onSubmit={handleCreateBooking}>
        <fieldset className="inspector-fieldset">
          <legend>Khách và gói</legend>
          <div className="inspector-grid-2">
            <TextField id="bf-customer" name="customer" label="Khách hàng" value={conv.customer.name} readOnly />
            <DatePicker
              id="bf-date"
              label="Ngày chụp"
              value={date}
              suggestedDate={agreedProposal.date}
              onChange={(val) => patchDraft({ date: val })}
            />
          </div>

          <div className="inspector-grid-pkg">
            <Select
              id="bf-package"
              label="Gói chụp"
              value={selectedPkg?.id || ''}
              options={packageOptions}
              error={fieldErrors.packageId}
              onChange={(val) => {
                const patch = { packageId: val };
                const pair = allPairs.find((p) => p.pkg.id === val);
                if (pair) {
                  patch.sessionType =
                    pair.service.id === 'tot-nghiep' && Number(people) === 1 ? 'Tốt nghiệp cá nhân' : pair.service.name;
                }
                patchDraft(patch);
                clearFieldError('packageId', 'sessionType');
              }}
            />
            <Select
              id="bf-shoot-start"
              label="Giờ chụp"
              value={shootFrom}
              options={shootTimeOptions}
              onChange={handleShootStartChange}
            />
          </div>

          <div className="inspector-grid-2">
            <TextField
              id="bf-session-type"
              name="sessionType"
              label="Loại buổi chụp"
              value={sessionType}
              error={fieldErrors.sessionType}
              onChange={(e) => {
                patchDraft({ sessionType: e.target.value });
                clearFieldError('sessionType');
              }}
            />
            <TextField
              id="bf-people"
              name="people"
              type="number"
              inputMode="numeric"
              min="1"
              max="200"
              label="Số người"
              value={people}
              error={fieldErrors.people}
              onChange={(e) => {
                patchDraft({ people: e.target.value });
                clearFieldError('people');
              }}
            />
          </div>
        </fieldset>

        <fieldset className="inspector-fieldset">
          <legend>Nhân sự và phòng · Admin {conv.adminName || 'Thảo'}</legend>
          <div className="inspector-grid-2">
            <Select
              id="bf-makeup"
              label="Thợ makeup"
              value={makeupStaffId}
              options={[
                { value: '', label: 'Không makeup' },
                ...makeupArtists.map((s) => ({ value: s.id, label: s.name })),
              ]}
              error={fieldErrors.makeupStaffId}
              onChange={(val) => {
                patchDraft({ makeupStaffId: val });
                clearFieldError('makeupStaffId');
              }}
            />
            <Select
              id="bf-photographer"
              label="Thợ chụp"
              value={resolvedShootStaffId}
              options={staff.map((s) => ({
                value: s.id,
                label: s.name,
                sub: s.specialty === 'makeup' ? 'Thợ makeup' : 'Thợ chụp',
              }))}
              error={fieldErrors.shootStaffId}
              onChange={(val) => {
                patchDraft({ shootStaffId: val });
                clearFieldError('shootStaffId');
              }}
            />
          </div>
          <div className="inspector-grid-2">
            <Select
              id="bf-editor"
              label="Thợ chỉnh ảnh"
              value={resolvedEditStaffId}
              options={staff.map((s) => ({
                value: s.id,
                label: s.name,
                sub: s.specialty === 'makeup' ? 'Thợ makeup' : 'Thợ chụp',
              }))}
              error={fieldErrors.editStaffId}
              onChange={(val) => {
                patchDraft({ editStaffId: val });
                clearFieldError('editStaffId');
              }}
            />
            <Select
              id="bf-room"
              label="Phòng chụp"
              value={resolvedRoomId}
              options={rooms.map((r) => ({ value: r.id, label: r.name }))}
              onChange={(val) => patchDraft({ roomId: val })}
            />
          </div>
          <p className="field-hint">
            {makeupStaffId ? `Makeup ${makeupFrom}–${makeupTo} · ` : ''}Chụp {shootFrom}–{shootTo}
          </p>
          {makeupStaffId && makeupFrom && toMinutes(makeupFrom) < openMin ? (
            <p className="field-hint" role="status">
              Khung giờ makeup bắt đầu trước giờ mở cửa ({fmtTime(openMin)}); hãy chọn giờ chụp muộn hơn hoặc mở lịch
              thợ và phòng để đổi giờ.
            </p>
          ) : null}
        </fieldset>

        {extrasQuery.status === 'error' ? (
          <fieldset className="inspector-fieldset">
            <legend>Dịch vụ thêm (chuẩn bị, không tính tiền)</legend>
            <ErrorState error={extrasQuery.error} onRetry={extrasQuery.retry} />
          </fieldset>
        ) : !extrasQuery.data ? (
          <fieldset className="inspector-fieldset">
            <legend>Dịch vụ thêm (chuẩn bị, không tính tiền)</legend>
            <LoadingState label="Đang tải dịch vụ thêm…" />
          </fieldset>
        ) : extras.length ? (
          <fieldset className="inspector-fieldset">
            <legend>Dịch vụ thêm (chuẩn bị, không tính tiền)</legend>
            <div className="inspector-checks">
              {extras.map((ex) => (
                <div key={ex.id} className="inspector-extra-block">
                  <CheckField
                    id={`bf-extra-${ex.id}`}
                    label={ex.name}
                    checked={Boolean(pickedExtras[ex.id])}
                    onChange={(e) => {
                      const nextChecked = e.target.checked;
                      patchDraft((prev) => ({
                        pickedExtras: { ...prev.pickedExtras, [ex.id]: nextChecked },
                      }));
                      if (ex.kind === 'costume' || !nextChecked) {
                        clearFieldError('extras', 'costumeSizes');
                      }
                    }}
                  />
                  {ex.kind === 'costume' && pickedExtras[ex.id] ? (
                    <div className="inspector-costume-fields">
                      <Select
                        id="bf-costume-model"
                        label="Mẫu trang phục"
                        value={costumeModelId}
                        placeholder="Chọn mẫu"
                        options={(ex.models || []).map((m) => ({ value: m.id, label: m.name }))}
                        onChange={(val) => {
                          patchDraft({ costumeModelId: val, costumeSizes: {} });
                          clearFieldError('extras', 'costumeSizes');
                        }}
                      />
                      {selectedCostumeModel ? (
                        <fieldset className="inspector-fieldset">
                          <legend>Số áo theo size</legend>
                          <div className="inspector-grid-2">
                            {selectedCostumeModel.sizes.map((sz) => (
                              <TextField
                                key={sz}
                                id={`bf-costume-size-${sz}`}
                                name={sz === selectedCostumeModel.sizes[0] ? 'costumeSizes' : undefined}
                                type="text"
                                inputMode="numeric"
                                pattern="[0-9]*"
                                maxLength={3}
                                autoComplete="off"
                                placeholder="0"
                                label={`Size ${sz}`}
                                value={costumeSizes[sz] ?? ''}
                                error={sz === selectedCostumeModel.sizes[0] ? fieldErrors.costumeSizes : undefined}
                                onChange={(e) => {
                                  patchDraft((prev) => ({
                                    costumeSizes: { ...prev.costumeSizes, [sz]: e.target.value },
                                  }));
                                  clearFieldError('costumeSizes', 'extras');
                                }}
                              />
                            ))}
                          </div>
                        </fieldset>
                      ) : null}
                    </div>
                  ) : null}
                </div>
              ))}
            </div>
            {fieldErrors.extras ? <p className="field-error">{fieldErrors.extras}</p> : null}
          </fieldset>
        ) : null}

        <PriceSummary pricing={pricing} />

        <button
          ref={schedBtnRef}
          type="button"
          className="link-btn"
          onClick={() => onOpenSchedule(date, draftForSchedule, schedBtnRef)}
        >
          <Icon name="calendar" /> Mở lịch thợ và phòng
        </button>

        {error ? (
          <p className="form-error" role="alert">
            {error.message}
          </p>
        ) : null}

        <Button
          variant="primary"
          type="submit"
          className="btn-stacked"
          aria-disabled={!canCreate || createAction.busy ? 'true' : undefined}
          aria-describedby={!canCreate ? 'bf-create-why' : undefined}
        >
          <span>{createAction.busy ? 'Đang tạo booking…' : 'Tạo booking'}</span>
          <span className="btn-sub">Gửi vào trạng thái Chờ cọc 30%</span>
        </Button>
        {!canCreate ? (
          <p id="bf-create-why" className="field-hint">
            {checkState.status === 'error'
              ? 'Chưa kiểm tra được lịch trống. Hãy nhấn Thử lại ở trên.'
              : hasConflict
                ? hasHoursConflict && hasOverlapConflict
                  ? 'Khung giờ đang chọn ngoài giờ mở cửa của studio và bị trùng với lịch đã giữ.'
                  : hasHoursConflict
                    ? 'Khung giờ đang chọn nằm ngoài giờ mở cửa của studio.'
                    : 'Lịch đang chọn bị trùng với khung giờ đã giữ.'
                : !slotMatchesAgreed
                  ? 'Hãy quay lại giờ đã chốt hoặc gửi đề xuất giờ mới trước khi tạo booking.'
                  : 'Đang kiểm tra lịch trống trước khi tạo booking.'}
          </p>
        ) : null}
      </form>
    </div>
  );
}

// Handles "Đã chốt lịch": Case A (create booking from agreed proposal) & Case B (view existing booking).
export default function AdminBookingForm({
  conv,
  bookingQuery,
  servicesQuery,
  extrasQuery,
  staffQuery,
  roomsQuery,
  onBookingCreated,
  onConversationUpdated,
  onOpenSchedule,
  schedulePick,
  initialDraft,
  onDraftChange,
}) {
  if (conv.bookingId) {
    const matchedQuery =
      bookingQuery.data && bookingQuery.data.id !== conv.bookingId ? { ...bookingQuery, data: null } : bookingQuery;
    return (
      <DataState
        query={matchedQuery}
        isEmpty={(b) => !b}
        emptyText="Không tìm thấy thông tin booking."
        loadingLabel="Đang tải thông tin booking…"
      >
        {(booking) => <BookedSummaryView booking={booking} onOpenSchedule={onOpenSchedule} />}
      </DataState>
    );
  }

  function retryWorkspaceQueries() {
    for (const q of [servicesQuery, staffQuery, roomsQuery, extrasQuery]) {
      if (q.status === 'error') q.retry();
    }
  }

  const failedQuery = [servicesQuery, staffQuery, roomsQuery].find((q) => q.status === 'error');
  if (failedQuery) {
    return (
      <div className="inspector-body">
        <div className="inspector-head">
          <div>
            <h2>Booking mới</h2>
            <p className="inspector-sub">{conv.customer.name}</p>
          </div>
          <StatusBadge tone="confirmed">Đã chốt lịch</StatusBadge>
        </div>
        <ErrorState error={failedQuery.error} onRetry={retryWorkspaceQueries} />
      </div>
    );
  }

  if (!servicesQuery.data || !staffQuery.data || !roomsQuery.data) {
    return <LoadingState label="Đang tải gói chụp, nhân sự và phòng…" />;
  }

  const services = servicesQuery.data;
  const photographers = staffQuery.data.filter((s) => s.specialty === 'photographer');
  const rooms = roomsQuery.data;

  if (!services.length || !photographers.length || !rooms.length) {
    return (
      <div className="inspector-body">
        <div className="inspector-head">
          <div>
            <h2>Booking mới</h2>
            <p className="inspector-sub">{conv.customer.name}</p>
          </div>
          <StatusBadge tone="confirmed">Đã chốt lịch</StatusBadge>
        </div>
        <EmptyState>
          {!services.length
            ? 'Studio chưa có gói chụp nào để tạo booking.'
            : 'Chưa có dữ liệu nhân sự hoặc phòng chụp để tạo booking.'}
        </EmptyState>
      </div>
    );
  }

  return (
    <DraftBookingForm
      conv={conv}
      servicesQuery={servicesQuery}
      extrasQuery={extrasQuery}
      staffQuery={staffQuery}
      roomsQuery={roomsQuery}
      onBookingCreated={onBookingCreated}
      onConversationUpdated={onConversationUpdated}
      onOpenSchedule={onOpenSchedule}
      schedulePick={schedulePick}
      initialDraft={initialDraft}
      onDraftChange={onDraftChange}
    />
  );
}
