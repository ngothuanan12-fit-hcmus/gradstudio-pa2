import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router';
import { api } from '../../api/client.js';
import useApi from '../../hooks/useApi.js';
import { isValidIsoDate } from '../../utils/date.js';
import {
  addMinutesToTime,
  buildEndTimeOptions,
  buildStartTimeOptions,
  clampEndTime,
  includeTimeOption,
  parseOpeningHours,
} from '../../utils/schedule.js';
import { fmtTime, toMinutes } from '../../utils/time.js';
import Button from '../Button.jsx';
import EmptyState from '../EmptyState.jsx';
import ErrorState from '../ErrorState.jsx';
import Icon from '../Icon.jsx';
import LoadingState from '../LoadingState.jsx';
import StatusBadge from '../StatusBadge.jsx';
import DatePicker from '../ui/DatePicker.jsx';
import Select from '../ui/Select.jsx';

const FIELD_ID = {
  date: 'prop-date',
  'shoot.from': 'prop-shoot-from',
  'shoot.to': 'prop-shoot-to',
  'makeup.staffId': 'prop-makeup-staff',
  'makeup.from': 'prop-makeup-from',
  'makeup.to': 'prop-makeup-to',
  'shoot.staffId': 'prop-photographer',
  'shoot.roomId': 'prop-room',
};

// Màn 2 of "Đang tư vấn" (G5/G6): clash check (staff, room, opening hours), slot selection, and sending proposal.
export default function ProposalForm({
  conv,
  staffQuery,
  roomsQuery,
  selectedService,
  selectedPkg,
  latestRequest,
  onBack,
  onConversationUpdated,
  onOpenSchedule,
  schedulePick,
  initialDraft,
  onDraftChange,
}) {
  const staff = useMemo(() => staffQuery.data || [], [staffQuery.data]);
  const rooms = useMemo(() => roomsQuery.data || [], [roomsQuery.data]);
  const makeupArtists = useMemo(() => staff.filter((s) => s.specialty === 'makeup'), [staff]);
  const photographers = useMemo(() => staff.filter((s) => s.specialty === 'photographer'), [staff]);

  const latestProposal = [...(conv.messages || [])].reverse().find((m) => m.proposal)?.proposal || null;
  const openProposal = latestProposal?.status === 'open' ? latestProposal : null;
  // The customer's booking request voided the latest proposal (03-conversations.md): Tạo booking says so, and the
  // form starts from the new request, not from the time that no longer counts.
  const voided = latestProposal?.status === 'voided';
  const basis = voided ? null : latestProposal;

  const defaultHours = parseOpeningHours(null);
  const defaultDuration = selectedPkg?.durationMinutes || (selectedService?.id === 'ky-yeu' ? 120 : 60);
  const initialShootFrom = basis?.shoot?.from || latestRequest?.time || '09:00';
  const initialShootTo =
    basis?.shoot?.to || clampEndTime(toMinutes(initialShootFrom), defaultDuration, defaultHours.closeMin);
  const wantsMakeup = Boolean(
    basis?.makeup ||
    latestRequest?.extras?.some((x) => x.extraId === 'makeup') ||
    selectedPkg?.includes?.includes('makeup'),
  );
  const initialMakeupFrom =
    basis?.makeup?.from ||
    (toMinutes(initialShootFrom) - 60 >= defaultHours.openMin
      ? addMinutesToTime(initialShootFrom, -60)
      : fmtTime(defaultHours.openMin));
  const initialMakeupTo =
    basis?.makeup?.to ||
    (initialMakeupFrom < initialShootFrom
      ? initialShootFrom
      : clampEndTime(toMinutes(initialMakeupFrom), 60, defaultHours.closeMin));

  const [draft, setDraft] = useState(() => ({
    date: initialDraft?.date ?? (latestRequest?.date || latestProposal?.date || '2026-10-24'),
    makeupStaffId: initialDraft?.makeupStaffId ?? (basis?.makeup?.staffId || (wantsMakeup ? 'AUTO' : '')),
    makeupFrom: initialDraft?.makeupFrom ?? initialMakeupFrom,
    makeupTo: initialDraft?.makeupTo ?? initialMakeupTo,
    shootFrom: initialDraft?.shootFrom ?? initialShootFrom,
    shootTo: initialDraft?.shootTo ?? initialShootTo,
    shootStaffId: initialDraft?.shootStaffId ?? (latestProposal?.shoot?.staffId || 'AUTO'),
    roomId: initialDraft?.roomId ?? (latestProposal?.shoot?.roomId || 'AUTO'),
    hoursAdjustedNote: initialDraft?.hoursAdjustedNote ?? '',
    intendedDuration:
      initialDraft?.intendedDuration ??
      (toMinutes(initialShootTo) > toMinutes(initialShootFrom)
        ? toMinutes(initialShootTo) - toMinutes(initialShootFrom)
        : defaultDuration),
    submitSuccess: initialDraft?.submitSuccess ?? '',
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
    date,
    makeupStaffId,
    makeupFrom,
    makeupTo,
    shootFrom,
    shootTo,
    shootStaffId,
    roomId,
    hoursAdjustedNote,
    intendedDuration,
    submitSuccess,
  } = draft;

  const [fieldErrors, setFieldErrors] = useState({});
  const [submitError, setSubmitError] = useState(null);
  const [submitFreeTime, setSubmitFreeTime] = useState(null);
  const [submitBookingId, setSubmitBookingId] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const sendingRef = useRef(false);
  const schedLinkRef = useRef(null);

  const [checkState, setCheckState] = useState({ status: 'idle', data: null, error: null });
  const [checkAttempt, setCheckAttempt] = useState(0);

  const scheduleQuery = useApi(isValidIsoDate(date) ? `/schedule?date=${date}` : null);
  const scheduleReadyForDate = scheduleQuery.status === 'ready' && scheduleQuery.data?.date === date;
  const hoursKnown = !isValidIsoDate(date) || scheduleReadyForDate || scheduleQuery.status === 'error';
  const openingHours = scheduleReadyForDate ? scheduleQuery.data.openingHours : null;
  const { openMin, closeMin } = useMemo(() => parseOpeningHours(openingHours), [openingHours]);
  const startTimeOptions = useMemo(() => buildStartTimeOptions(openingHours, 60, 30), [openingHours]);
  const shootStartOptions = useMemo(
    () => includeTimeOption(startTimeOptions, shootFrom),
    [startTimeOptions, shootFrom],
  );
  const makeupStartOptions = useMemo(
    () => includeTimeOption(startTimeOptions, makeupFrom),
    [startTimeOptions, makeupFrom],
  );
  const shootEndOptions = useMemo(() => buildEndTimeOptions(shootFrom, openingHours, 30), [shootFrom, openingHours]);
  const makeupEndOptions = useMemo(() => buildEndTimeOptions(makeupFrom, openingHours, 30), [makeupFrom, openingHours]);

  useEffect(() => {
    if (!hoursKnown) return undefined;
    const lastStartMin = startTimeOptions.length
      ? toMinutes(startTimeOptions[startTimeOptions.length - 1].value)
      : closeMin - 30;
    const desiredShootDuration = Math.max(30, intendedDuration || defaultDuration);
    const curShootFromMin = toMinutes(shootFrom);
    const curShootToMin = toMinutes(shootTo);

    const patch = {};
    let nextShootFrom = shootFrom;
    if (curShootFromMin < openMin || curShootFromMin > lastStartMin) {
      const targetFromMin = curShootFromMin < openMin ? openMin : lastStartMin;
      nextShootFrom = fmtTime(targetFromMin);
      const nextShootTo = clampEndTime(targetFromMin, desiredShootDuration, closeMin);
      if (latestRequest?.time && shootFrom === latestRequest.time && curShootFromMin < openMin) {
        patch.hoursAdjustedNote = `Khách mong muốn ${latestRequest.time}, nhưng giờ mở cửa là ${fmtTime(openMin)}–${fmtTime(closeMin)} nên đã chuyển sang ${nextShootFrom}.`;
      }
      patch.shootFrom = nextShootFrom;
      patch.shootTo = nextShootTo;
    } else if (curShootToMin <= curShootFromMin || curShootToMin > closeMin) {
      patch.shootTo = clampEndTime(
        curShootFromMin,
        curShootToMin > curShootFromMin ? curShootToMin - curShootFromMin : desiredShootDuration,
        closeMin,
      );
    }

    const nextShootFromMin = toMinutes(nextShootFrom);
    const curMakeupFromMin = toMinutes(makeupFrom);
    const curMakeupToMin = toMinutes(makeupTo);
    const mDuration = curMakeupToMin > curMakeupFromMin ? curMakeupToMin - curMakeupFromMin : 60;
    if (curMakeupFromMin < openMin || curMakeupFromMin > lastStartMin) {
      const targetMakeupFromMin =
        nextShootFromMin - mDuration >= openMin
          ? nextShootFromMin - mDuration
          : curMakeupFromMin < openMin
            ? openMin
            : lastStartMin;
      const nextMakeupFrom = fmtTime(targetMakeupFromMin);
      const nextMakeupTo =
        targetMakeupFromMin < nextShootFromMin && targetMakeupFromMin + mDuration === nextShootFromMin
          ? nextShootFrom
          : clampEndTime(targetMakeupFromMin, mDuration, closeMin);
      patch.makeupFrom = nextMakeupFrom;
      patch.makeupTo = nextMakeupTo;
    } else if (curMakeupToMin <= curMakeupFromMin || curMakeupToMin > closeMin) {
      patch.makeupTo = clampEndTime(curMakeupFromMin, mDuration, closeMin);
    }

    if (Object.keys(patch).length > 0) patchDraft(patch);
    return undefined;
  }, [
    hoursKnown,
    openMin,
    closeMin,
    startTimeOptions,
    shootFrom,
    shootTo,
    makeupFrom,
    makeupTo,
    intendedDuration,
    defaultDuration,
    latestRequest?.time,
    patchDraft,
  ]);

  const resolvedMakeupId = makeupStaffId === 'AUTO' ? makeupArtists[0]?.id || '' : makeupStaffId;
  const resolvedShootStaffId = shootStaffId === 'AUTO' ? photographers[0]?.id || '' : shootStaffId;
  const resolvedRoomId = roomId === 'AUTO' ? rooms[rooms.length - 1]?.id || rooms[0]?.id || '' : roomId;

  const lastTokenRef = useRef(initialDraft?.appliedScheduleToken ?? 0);
  useEffect(() => {
    if (!schedulePick || schedulePick.token === lastTokenRef.current) return undefined;
    lastTokenRef.current = schedulePick.token;
    const patch = { appliedScheduleToken: schedulePick.token };
    if (schedulePick.date) patch.date = schedulePick.date;
    if (schedulePick.shootFrom) {
      const nextTo = schedulePick.shootTo || addMinutesToTime(schedulePick.shootFrom, defaultDuration);
      patch.shootFrom = schedulePick.shootFrom;
      patch.shootTo = nextTo;
      patch.intendedDuration = toMinutes(nextTo) - toMinutes(schedulePick.shootFrom);
      patch.hoursAdjustedNote = '';
    }
    if (schedulePick.makeupFrom && schedulePick.makeupTo) {
      patch.makeupFrom = schedulePick.makeupFrom;
      patch.makeupTo = schedulePick.makeupTo;
      if (schedulePick.makeupStaffId) patch.makeupStaffId = schedulePick.makeupStaffId;
      else if (!resolvedMakeupId && makeupArtists[0]) patch.makeupStaffId = makeupArtists[0].id;
    }
    if (schedulePick.shootStaffId) patch.shootStaffId = schedulePick.shootStaffId;
    if (schedulePick.roomId) patch.roomId = schedulePick.roomId;
    patchDraft(patch);
    return undefined;
  }, [schedulePick, defaultDuration, resolvedMakeupId, makeupArtists, patchDraft]);

  const checkBody = useMemo(() => {
    if (!hoursKnown) return null;
    if (!isValidIsoDate(date) || !resolvedShootStaffId || !resolvedRoomId) return null;
    if (!shootFrom || !shootTo || shootTo <= shootFrom) return null;
    if (resolvedMakeupId && (!makeupFrom || !makeupTo || makeupTo <= makeupFrom)) return null;
    return {
      date,
      makeup: resolvedMakeupId ? { from: makeupFrom, to: makeupTo, staffId: resolvedMakeupId } : null,
      shoot: { from: shootFrom, to: shootTo, staffId: resolvedShootStaffId, roomId: resolvedRoomId },
    };
  }, [
    hoursKnown,
    date,
    resolvedMakeupId,
    makeupFrom,
    makeupTo,
    shootFrom,
    shootTo,
    resolvedShootStaffId,
    resolvedRoomId,
  ]);

  // Live clash check via POST /api/schedule/check whenever parameters change.
  useEffect(() => {
    if (!checkBody) return undefined;

    const controller = new AbortController();
    const timer = setTimeout(() => {
      setCheckState((prev) => ({ ...prev, status: 'loading', error: null }));
      api('/schedule/check', { method: 'POST', body: checkBody, signal: controller.signal }).then(
        (res) => setCheckState({ status: 'ready', data: res, error: null }),
        (err) => {
          if (controller.signal.aborted) return;
          setCheckState({ status: 'error', data: null, error: err.message });
        },
      );
    }, 120);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [checkBody, checkAttempt]);

  function handleShootFromChange(nextFrom) {
    const desiredDuration = Math.max(30, intendedDuration || defaultDuration);
    const nextTo = clampEndTime(toMinutes(nextFrom), desiredDuration, closeMin);
    const patch = { shootFrom: nextFrom, shootTo: nextTo, hoursAdjustedNote: '' };
    if (resolvedMakeupId && makeupTo === shootFrom) {
      const mDuration = Math.max(60, toMinutes(makeupTo) - toMinutes(makeupFrom));
      if (toMinutes(nextFrom) - mDuration >= openMin) {
        patch.makeupFrom = addMinutesToTime(nextFrom, -mDuration);
        patch.makeupTo = nextFrom;
      }
    }
    patchDraft(patch);
    setFieldErrors((prev) => ({ ...prev, 'shoot.from': undefined, 'shoot.to': undefined }));
  }

  function applyFreeTime(freeTime) {
    if (!freeTime) return;
    const patch = {};
    if (freeTime.makeup) {
      patch.makeupFrom = freeTime.makeup.from;
      patch.makeupTo = freeTime.makeup.to;
      if (!resolvedMakeupId && makeupArtists[0]) patch.makeupStaffId = makeupArtists[0].id;
    }
    if (freeTime.shoot) {
      patch.shootFrom = freeTime.shoot.from;
      patch.shootTo = freeTime.shoot.to;
      patch.intendedDuration = toMinutes(freeTime.shoot.to) - toMinutes(freeTime.shoot.from);
      patch.hoursAdjustedNote = '';
    }
    patchDraft(patch);
    setSubmitError(null);
    setSubmitFreeTime(null);
  }

  function validateLocal() {
    const errs = {};
    if (!isValidIsoDate(date)) errs.date = 'Ngày theo dạng YYYY-MM-DD.';
    if (resolvedMakeupId) {
      if (!makeupFrom) errs['makeup.from'] = 'Chọn giờ bắt đầu makeup.';
      if (!makeupTo || makeupTo <= makeupFrom) errs['makeup.to'] = 'Giờ kết thúc phải sau giờ bắt đầu.';
    }
    if (!shootFrom) errs['shoot.from'] = 'Chọn giờ bắt đầu chụp.';
    if (!shootTo || shootTo <= shootFrom) errs['shoot.to'] = 'Giờ kết thúc phải sau giờ bắt đầu.';
    if (!resolvedShootStaffId) errs['shoot.staffId'] = 'Chọn thợ chụp.';
    if (!resolvedRoomId) errs['shoot.roomId'] = 'Chọn phòng chụp.';
    return errs;
  }

  async function handleSubmit(event) {
    event.preventDefault();
    if (sendingRef.current) return;
    const formEl = event.currentTarget;
    setSubmitError(null);
    setSubmitFreeTime(null);
    setSubmitBookingId(null);
    patchDraft({ submitSuccess: '' });

    const errs = validateLocal();
    const firstLocal = Object.keys(errs)[0];
    if (firstLocal) {
      setFieldErrors(errs);
      if (FIELD_ID[firstLocal]) formEl.querySelector(`#${FIELD_ID[firstLocal]}`)?.focus();
      return;
    }

    sendingRef.current = true;
    setSubmitting(true);
    try {
      const body = {
        date,
        makeup: resolvedMakeupId ? { from: makeupFrom, to: makeupTo, staffId: resolvedMakeupId } : null,
        shoot: { from: shootFrom, to: shootTo, staffId: resolvedShootStaffId, roomId: resolvedRoomId },
      };
      const updated = await api(`/conversations/${conv.id}/proposals`, { method: 'POST', body });
      onConversationUpdated(updated);
      patchDraft({ submitSuccess: 'Đã gửi đề xuất giờ vào hội thoại cho khách.' });
    } catch (err) {
      const firstApi = Object.keys(err.fields || {})[0];
      if (firstApi) {
        setFieldErrors(err.fields);
        if (FIELD_ID[firstApi]) formEl.querySelector(`#${FIELD_ID[firstApi]}`)?.focus();
      } else {
        setSubmitError(err.message);
        if (err.details?.freeTime) setSubmitFreeTime(err.details.freeTime);
        if (err.details?.bookingId) setSubmitBookingId(err.details.bookingId);
      }
    } finally {
      sendingRef.current = false;
      setSubmitting(false);
    }
  }

  function retryResources() {
    if (staffQuery.status === 'error') staffQuery.retry();
    if (roomsQuery.status === 'error') roomsQuery.retry();
  }

  if (staffQuery.status === 'error' || roomsQuery.status === 'error') {
    const firstError = staffQuery.status === 'error' ? staffQuery.error : roomsQuery.error;
    return (
      <div className="inspector-body">
        <div className="inspector-head-with-back">
          <button type="button" className="panel-back-btn" aria-label="Quay lại Tư vấn & Báo giá" onClick={onBack}>
            <Icon name="arrow-left" />
          </button>
          <div className="inspector-head-text">
            <h2>Đề xuất lịch / Chốt lịch</h2>
            <p className="inspector-sub">{conv.customer.name}</p>
          </div>
        </div>
        <ErrorState error={firstError} onRetry={retryResources} />
      </div>
    );
  }
  if (!staffQuery.data || !roomsQuery.data) {
    return <LoadingState label="Đang tải danh sách nhân sự và phòng…" />;
  }
  if (!photographers.length || !rooms.length) {
    return (
      <div className="inspector-body">
        <div className="inspector-head-with-back">
          <button type="button" className="panel-back-btn" aria-label="Quay lại Tư vấn & Báo giá" onClick={onBack}>
            <Icon name="arrow-left" />
          </button>
          <div className="inspector-head-text">
            <h2>Đề xuất lịch / Chốt lịch</h2>
            <p className="inspector-sub">{conv.customer.name}</p>
          </div>
        </div>
        <EmptyState>Chưa có dữ liệu nhân sự hoặc phòng chụp để đề xuất lịch.</EmptyState>
      </div>
    );
  }

  const makeupOptions = [
    { value: '', label: 'Không makeup' },
    ...makeupArtists.map((s) => ({ value: s.id, label: s.name })),
  ];
  const photographerOptions = photographers.map((s) => ({ value: s.id, label: s.name }));
  const roomOptions = rooms.map((r) => ({ value: r.id, label: r.name }));

  const draftSlotForModal = {
    date,
    makeup: resolvedMakeupId
      ? {
          from: makeupFrom,
          to: makeupTo,
          staffId: resolvedMakeupId,
          staffName: makeupArtists.find((s) => s.id === resolvedMakeupId)?.name || '',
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

  const existingBookingId = conv.bookingId || submitBookingId;
  if (existingBookingId) {
    return (
      <div className="inspector-body">
        <div className="inspector-head-with-back">
          <button type="button" className="panel-back-btn" aria-label="Quay lại Tư vấn & Báo giá" onClick={onBack}>
            <Icon name="arrow-left" />
          </button>
          <div className="inspector-head-text">
            <h2>Đã có booking {existingBookingId}</h2>
            <p className="inspector-sub">{conv.customer.name}</p>
          </div>
          <StatusBadge tone="confirmed">Đã chốt lịch</StatusBadge>
        </div>
        <div className="avail-banner is-free" role="status">
          <p>
            <Icon name="check" />{' '}
            {submitError || `Hội thoại này đã có booking ${existingBookingId}, không thể gửi đề xuất mới.`}
          </p>
        </div>
        <Link className="btn btn-primary" to={`/quan-ly/booking/${existingBookingId}`}>
          Mở booking {existingBookingId}
        </Link>
      </div>
    );
  }

  const intendedShootDuration = Math.max(30, intendedDuration || defaultDuration);
  const shootDurationMin = shootFrom && shootTo ? toMinutes(shootTo) - toMinutes(shootFrom) : 0;
  const shootClampedToClose =
    Boolean(shootFrom && shootTo) &&
    shootTo === fmtTime(closeMin) &&
    toMinutes(shootFrom) + intendedShootDuration > closeMin &&
    shootDurationMin > 0 &&
    shootDurationMin < intendedShootDuration;

  return (
    <div className="inspector-body">
      <div className="inspector-head-with-back">
        <button type="button" className="panel-back-btn" aria-label="Quay lại Tư vấn & Báo giá" onClick={onBack}>
          <Icon name="arrow-left" />
        </button>
        <div className="inspector-head-text">
          <h2>Đề xuất lịch / Chốt lịch</h2>
          <p className="inspector-sub">{conv.customer.name}</p>
        </div>
        <StatusBadge tone="pending">Đang tư vấn</StatusBadge>
      </div>

      {openProposal ? (
        <p className="inspector-info-note" role="status">
          Đề xuất đang chờ khách xác nhận: ngày {openProposal.date.split('-').reverse().join('/')}, chụp{' '}
          {openProposal.shoot.from}–{openProposal.shoot.to}. Gửi đề xuất mới sẽ thay thế đề xuất này.
        </p>
      ) : null}

      <form className="inspector-form" noValidate onSubmit={handleSubmit}>
        <DatePicker
          id="prop-date"
          label="Ngày chụp"
          value={date}
          suggestedDate={latestRequest?.date || '2026-10-24'}
          error={fieldErrors.date}
          onChange={(next) => {
            patchDraft({ date: next, hoursAdjustedNote: '' });
            setFieldErrors((p) => ({ ...p, date: undefined }));
          }}
        />

        <div className="inspector-grid-2">
          <Select
            id="prop-shoot-from"
            label="Giờ chụp từ"
            value={shootFrom}
            options={shootStartOptions}
            error={fieldErrors['shoot.from']}
            onChange={handleShootFromChange}
          />
          <Select
            id="prop-shoot-to"
            label="Đến giờ"
            value={shootTo}
            options={shootEndOptions}
            error={fieldErrors['shoot.to']}
            onChange={(val) => {
              patchDraft({
                shootTo: val,
                intendedDuration: toMinutes(val) - toMinutes(shootFrom),
                hoursAdjustedNote: '',
              });
              setFieldErrors((p) => ({ ...p, 'shoot.to': undefined }));
            }}
          />
        </div>

        {hoursAdjustedNote ? (
          <p className="field-hint" role="status">
            {hoursAdjustedNote}
          </p>
        ) : null}

        {shootClampedToClose ? (
          <p className="field-hint" role="status">
            Giờ kết thúc đã giới hạn ở {fmtTime(closeMin)} theo giờ đóng cửa (còn {shootDurationMin} phút, gói mặc định{' '}
            {defaultDuration} phút).
          </p>
        ) : null}

        <Select
          id="prop-makeup-staff"
          label="Thợ makeup"
          value={resolvedMakeupId}
          options={makeupOptions}
          error={fieldErrors['makeup.staffId']}
          onChange={(val) => {
            const patch = { makeupStaffId: val };
            if (val && (!makeupFrom || !makeupTo || makeupTo <= makeupFrom)) {
              const mFrom = toMinutes(shootFrom) - 60 >= openMin ? addMinutesToTime(shootFrom, -60) : fmtTime(openMin);
              const mTo = mFrom < shootFrom ? shootFrom : clampEndTime(toMinutes(mFrom), 60, closeMin);
              patch.makeupFrom = mFrom;
              patch.makeupTo = mTo;
            }
            patchDraft(patch);
            setFieldErrors((p) => ({
              ...p,
              'makeup.staffId': undefined,
              'makeup.from': undefined,
              'makeup.to': undefined,
            }));
          }}
        />

        {resolvedMakeupId ? (
          <div className="inspector-grid-2">
            <Select
              id="prop-makeup-from"
              label="Makeup từ"
              value={makeupFrom}
              options={makeupStartOptions}
              error={fieldErrors['makeup.from']}
              onChange={(val) => {
                const patch = { makeupFrom: val };
                if (makeupTo <= val) {
                  patch.makeupTo = clampEndTime(toMinutes(val), 60, closeMin);
                }
                patchDraft(patch);
                setFieldErrors((p) => ({ ...p, 'makeup.from': undefined, 'makeup.to': undefined }));
              }}
            />
            <Select
              id="prop-makeup-to"
              label="Makeup đến"
              value={makeupTo}
              options={makeupEndOptions}
              error={fieldErrors['makeup.to']}
              onChange={(val) => {
                patchDraft({ makeupTo: val });
                setFieldErrors((p) => ({ ...p, 'makeup.to': undefined }));
              }}
            />
          </div>
        ) : null}

        <div className="inspector-grid-2">
          <Select
            id="prop-photographer"
            label="Thợ chụp"
            value={resolvedShootStaffId}
            options={photographerOptions}
            error={fieldErrors['shoot.staffId']}
            onChange={(val) => {
              patchDraft({ shootStaffId: val });
              setFieldErrors((p) => ({ ...p, 'shoot.staffId': undefined }));
            }}
          />
          <Select
            id="prop-room"
            label="Phòng chụp"
            value={resolvedRoomId}
            options={roomOptions}
            error={fieldErrors['shoot.roomId']}
            onChange={(val) => {
              patchDraft({ roomId: val });
              setFieldErrors((p) => ({ ...p, 'shoot.roomId': undefined }));
            }}
          />
        </div>

        {/* Live schedule check result */}
        <div className="schedule-check-box" aria-live="polite">
          {checkState.status === 'loading' ? (
            <p className="avail-banner is-checking">Đang kiểm tra lịch trống…</p>
          ) : checkState.status === 'error' ? (
            <div className="avail-banner is-conflict" role="alert">
              <p>
                <Icon name="alert" /> {checkState.error}
              </p>
              <div className="avail-actions">
                <Button variant="secondary" className="btn-compact" onClick={() => setCheckAttempt((n) => n + 1)}>
                  Thử lại
                </Button>
              </div>
            </div>
          ) : checkState.data ? (
            <div className={`avail-banner ${checkState.data.available ? 'is-free' : 'is-conflict'}`}>
              <p>
                <Icon name={checkState.data.available ? 'check' : 'alert'} /> {checkState.data.message}
              </p>
              {!checkState.data.available && checkState.data.freeTime ? (
                <>
                  <Button
                    variant="secondary"
                    className="btn-compact"
                    onClick={() => applyFreeTime(checkState.data.freeTime)}
                  >
                    Chọn giờ trống ({checkState.data.freeTime.shoot.from}–{checkState.data.freeTime.shoot.to})
                  </Button>
                  <p className="field-hint">Có thể bấm giờ gợi ý hoặc tự chọn ngày, giờ, thợ và phòng bất kỳ ở trên.</p>
                </>
              ) : !checkState.data.available ? (
                <p className="field-hint">Hãy đổi ngày, khung giờ, thợ hoặc phòng khác ở trên.</p>
              ) : null}
            </div>
          ) : null}
        </div>

        <button
          ref={schedLinkRef}
          type="button"
          className="link-btn"
          onClick={() => onOpenSchedule(date, draftSlotForModal, schedLinkRef)}
        >
          <Icon name="calendar" /> Mở lịch thợ và phòng
        </button>

        {submitError ? (
          <div className="form-error" role="alert">
            <p>{submitError}</p>
            {submitFreeTime ? (
              <Button variant="secondary" className="btn-compact" onClick={() => applyFreeTime(submitFreeTime)}>
                Áp dụng giờ trống ({submitFreeTime.shoot.from}–{submitFreeTime.shoot.to})
              </Button>
            ) : null}
            {submitBookingId ? <p className="field-hint">Booking hiện có: {submitBookingId}</p> : null}
          </div>
        ) : null}

        {submitSuccess ? (
          <p className="form-done" role="status">
            {submitSuccess}
          </p>
        ) : null}

        <div className="inspector-actions">
          <Button variant="primary" type="submit" aria-disabled={submitting ? 'true' : undefined}>
            {submitting ? 'Đang gửi đề xuất…' : 'Gửi đề xuất giờ cho khách'}
          </Button>
          <Button variant="secondary" aria-disabled="true" aria-describedby="proposal-disabled-why">
            Tạo booking
          </Button>
          <p id="proposal-disabled-why" className="field-hint">
            {voided
              ? 'Khách đã gửi yêu cầu đổi giờ — hãy xem yêu cầu mới trong chat và gửi đề xuất giờ khác.'
              : 'Khách chưa đồng ý lịch đề xuất — hãy gửi đề xuất giờ và chờ khách xác nhận trong chat trước.'}
          </p>
        </div>
      </form>
    </div>
  );
}
