import { useEffect, useRef, useState } from 'react';
import { useLocation, useParams } from 'react-router';
import { COLUMNS, PANELS } from '../components/chat/screens.js';
import useMediaQuery from '../components/useMediaQuery.js';
import AdminChatWindow from '../components/admin/AdminChatWindow.jsx';
import AdminConversationList from '../components/admin/AdminConversationList.jsx';
import AdminInspector from '../components/admin/AdminInspector.jsx';
import ScheduleSheet from '../components/admin/ScheduleSheet.jsx';
import useApi from '../hooks/useApi.js';
import AdminLayout from '../layouts/AdminLayout.jsx';
import '../styles/admin.css';

// Steps G4–G6 (Admin side): 3-column studio workspace on /quan-ly and /quan-ly/hoi-thoai/:id.
export default function QuanLy() {
  const { id: routeConvId } = useParams();
  const location = useLocation();

  const conversationsQuery = useApi('/conversations');
  const servicesQuery = useApi('/services');
  const extrasQuery = useApi('/extras');
  const staffQuery = useApi('/staff');
  const roomsQuery = useApi('/rooms');
  // A row's session and what the studio has to do next come from the booking.
  const bookingsQuery = useApi('/bookings');

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [panelOpen, setPanelOpen] = useState(true);
  const [workspaceDrafts, setWorkspaceDrafts] = useState({});
  const [createdBookings, setCreatedBookings] = useState({});

  const [scheduleOpen, setScheduleOpen] = useState(false);
  const [scheduleContext, setScheduleContext] = useState({ date: null, draftSlot: null });
  const [schedulePick, setSchedulePick] = useState(null);

  const headerSchedTriggerRef = useRef(null);
  // The header's Menu button, below 1280 px.
  const menuButtonRef = useRef(null);
  const activeModalTriggerRef = useRef(null);
  const listHeadingRef = useRef(null);
  const chatHeadingRef = useRef(null);
  const chatBookingLinkRef = useRef(null);
  const inspectorBackRef = useRef(null);

  // Three columns from 1280 px. Below, the chat and the booking take turns: beside the list above 768 px, and with the
  // list too, one view at a time, up to there and on a phone on its side.
  const hasPanels = useMediaQuery(PANELS);
  const besideList = useMediaQuery(COLUMNS);
  // The place in the list, kept while the chat has the screen to itself.
  const listScroll = useRef(0);

  const activeId = routeConvId || (besideList ? conversationsQuery.data?.[0]?.id : null) || null;
  const chatPath = activeId ? `/quan-ly/hoi-thoai/${activeId}` : '/quan-ly';
  const convQuery = useApi(activeId ? `/conversations/${activeId}` : null);
  const activeConv = activeId && convQuery.data?.id === activeId ? convQuery.data : null;

  const bookingId = activeConv?.bookingId || null;
  const cachedBooking = bookingId ? createdBookings[bookingId] : null;
  const fetchedBookingQuery = useApi(bookingId && !cachedBooking ? `/bookings/${bookingId}` : null);
  const matchedFetchedBooking =
    bookingId && fetchedBookingQuery.data && fetchedBookingQuery.data.id !== bookingId
      ? { ...fetchedBookingQuery, data: null }
      : fetchedBookingQuery;
  const bookingQuery = cachedBooking
    ? { status: 'ready', data: cachedBooking, error: null, retry: () => {} }
    : matchedFetchedBooking;
  const activeBooking = bookingId && bookingQuery.data?.id === bookingId ? bookingQuery.data : null;

  function retryWorkspace() {
    [conversationsQuery, servicesQuery, extrasQuery, staffQuery, roomsQuery, bookingsQuery].forEach((q) => {
      if (q.status === 'error') q.retry();
    });
    if (convQuery.status === 'error') convQuery.retry();
    if (bookingQuery.status === 'error') bookingQuery.retry();
  }

  const hasConversations = Boolean(conversationsQuery.data && conversationsQuery.data.length > 0);

  function handleConversationUpdated(updatedConv) {
    if (!updatedConv) return;
    convQuery.setData(updatedConv);
    conversationsQuery.setData((prev) => {
      if (!prev) return prev;
      const summary = {
        id: updatedConv.id,
        customer: updatedConv.customer,
        status: updatedConv.status,
        lastMessage: updatedConv.lastMessage,
        updatedAt: updatedConv.updatedAt,
        bookingId: updatedConv.bookingId,
      };
      const exists = prev.some((c) => c.id === updatedConv.id);
      const next = exists ? prev.map((c) => (c.id === updatedConv.id ? summary : c)) : [summary, ...prev];
      return [...next].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
    });
  }

  function handleBookingCreated(booking) {
    if (!booking) return;
    setCreatedBookings((prev) => ({ ...prev, [booking.id]: booking }));
    bookingsQuery.setData((prev) => (prev ? [booking, ...prev.filter((b) => b.id !== booking.id)] : prev));
    convQuery.setData((prev) => (prev ? { ...prev, bookingId: booking.id } : prev));
    conversationsQuery.setData((prev) =>
      prev ? prev.map((c) => (c.id === booking.conversationId ? { ...c, bookingId: booking.id } : c)) : prev,
    );
  }

  function resolveActiveConvDate() {
    if (activeBooking?.date) return activeBooking.date;
    const msgs = activeConv?.messages || [];
    const prop = [...msgs].reverse().find((m) => m.proposal)?.proposal;
    if (prop?.date) return prop.date;
    const req = [...msgs].reverse().find((m) => m.kind === 'request' && m.request)?.request;
    if (req?.date) return req.date;
    return '2026-10-24';
  }

  function resolveActiveDraftSlot() {
    if (!activeConv || activeConv.bookingId) return null;
    const msgs = activeConv.messages || [];
    const prop = [...msgs].reverse().find((m) => m.proposal)?.proposal;
    if (!prop) return null;
    return {
      date: prop.date,
      makeup: prop.makeup,
      shoot: prop.shoot,
    };
  }

  function openSchedule(date = null, draftSlot = null, triggerRef = null) {
    activeModalTriggerRef.current = triggerRef?.current || headerSchedTriggerRef.current;
    setScheduleContext({
      date: date || resolveActiveConvDate(),
      draftSlot: draftSlot || resolveActiveDraftSlot(),
    });
    setScheduleOpen(true);
  }

  function handleScheduleSlotPick(slot) {
    setSchedulePick({ ...slot, token: Date.now() });
  }

  function setConvDraftSection(convId, section, nextSectionValue) {
    if (!convId) return;
    setWorkspaceDrafts((prev) => ({
      ...prev,
      [convId]: {
        ...(prev[convId] || {}),
        [section]: nextSectionValue,
      },
    }));
  }

  // What the one changing column shows, or null when there is a column for each.
  let singleView = null;
  if (!hasPanels) {
    if (!routeConvId && !besideList) singleView = 'list';
    else singleView = location.state?.view === 'booking' ? 'booking' : 'chat';
  }
  const activeDraft = activeId ? workspaceDrafts[activeId] || {} : {};

  const prevSingleViewRef = useRef(singleView);
  const pendingFocusRef = useRef(null);

  useEffect(() => {
    const prev = prevSingleViewRef.current;
    prevSingleViewRef.current = singleView;
    if (!singleView || prev === singleView) return undefined;

    if (singleView === 'booking') {
      pendingFocusRef.current = 'booking-back';
    } else if (singleView === 'chat' && prev === 'booking') {
      pendingFocusRef.current = 'chat-booking';
    } else if (singleView === 'chat' && !besideList) {
      pendingFocusRef.current = 'chat-heading';
    } else if (singleView === 'list') {
      pendingFocusRef.current = 'list-heading';
    }
    return undefined;
  }, [singleView, besideList]);

  useEffect(() => {
    const target = pendingFocusRef.current;
    if (!target || !singleView) return undefined;

    if (target === 'chat-heading' && !activeConv && convQuery.status !== 'error') {
      return undefined;
    }

    const frameId = requestAnimationFrame(() => {
      if (target === 'booking-back' && inspectorBackRef.current) {
        inspectorBackRef.current.focus();
        pendingFocusRef.current = null;
      } else if (target === 'chat-booking' && chatBookingLinkRef.current) {
        chatBookingLinkRef.current.focus();
        pendingFocusRef.current = null;
      } else if (target === 'chat-heading' && chatHeadingRef.current) {
        chatHeadingRef.current.focus();
        pendingFocusRef.current = null;
      } else if (target === 'list-heading' && listHeadingRef.current) {
        listHeadingRef.current.focus();
        pendingFocusRef.current = null;
      }
    });
    return () => cancelAnimationFrame(frameId);
  }, [singleView, activeConv, convQuery.status]);

  const convList = (
    <AdminConversationList
      key="convs"
      conversationsQuery={{ ...conversationsQuery, retry: retryWorkspace }}
      bookingsQuery={bookingsQuery}
      activeId={activeId}
      drafts={workspaceDrafts}
      keptScroll={listScroll}
      search={search}
      onSearchChange={setSearch}
      statusFilter={statusFilter}
      onFilterChange={setStatusFilter}
      isPrimaryHeading={besideList || singleView === 'list'}
      headingRef={listHeadingRef}
    />
  );

  const chatWindow = (
    <AdminChatWindow
      key="chat"
      activeId={activeId}
      convQuery={{ ...convQuery, retry: retryWorkspace }}
      conversationsStatus={conversationsQuery.status}
      hasConversations={hasConversations}
      bookingDate={activeBooking?.date || null}
      panelOpen={hasPanels ? panelOpen : singleView === 'booking'}
      singleViewMode={!hasPanels}
      bookingTo={hasPanels ? undefined : chatPath}
      bookingLinkRef={chatBookingLinkRef}
      headingRef={chatHeadingRef}
      onTogglePanel={hasPanels ? () => setPanelOpen((v) => !v) : undefined}
      services={servicesQuery.data || []}
      onConversationUpdated={handleConversationUpdated}
      onOpenSchedule={openSchedule}
      isPrimaryHeading={singleView === 'chat' && !besideList}
      convDraft={activeDraft}
      onDraftSectionChange={setConvDraftSection}
    />
  );

  const inspector = (
    <AdminInspector
      key="inspector"
      activeId={activeId}
      convQuery={convQuery}
      conversationsStatus={conversationsQuery.status}
      hasConversations={hasConversations}
      bookingQuery={bookingQuery}
      servicesQuery={servicesQuery}
      extrasQuery={extrasQuery}
      staffQuery={staffQuery}
      roomsQuery={roomsQuery}
      panelOpen={hasPanels ? panelOpen : singleView === 'booking'}
      backToChatTo={hasPanels ? undefined : chatPath}
      backToChatRef={inspectorBackRef}
      isPrimaryHeading={!besideList}
      onConversationUpdated={handleConversationUpdated}
      onBookingCreated={handleBookingCreated}
      onOpenSchedule={openSchedule}
      schedulePick={schedulePick}
      convDraft={activeDraft}
      onDraftSectionChange={setConvDraftSection}
    />
  );

  // Always a list, so a column keeps its state when the width adds or takes one.
  const workspaceContent = [
    besideList || singleView === 'list' ? convList : null,
    hasPanels || singleView === 'chat' ? chatWindow : null,
    hasPanels || singleView === 'booking' ? inspector : null,
  ];

  return (
    <AdminLayout
      title="Quản lý hội thoại: GradStudio"
      variant="workspace"
      scheduleOpen={scheduleOpen}
      scheduleTriggerRef={headerSchedTriggerRef}
      menuButtonRef={menuButtonRef}
      onOpenSchedule={() => openSchedule(null, null, headerSchedTriggerRef)}
    >
      <div
        className="admin-workspace"
        data-panel-open={panelOpen ? 'true' : 'false'}
        data-route-conv={routeConvId ? 'true' : 'false'}
        data-single-view={besideList ? undefined : singleView}
      >
        {workspaceContent}
      </div>

      <ScheduleSheet
        open={scheduleOpen}
        onClose={() => setScheduleOpen(false)}
        triggerRef={activeModalTriggerRef}
        menuButtonRef={menuButtonRef}
        initialDate={scheduleContext.date}
        draftSlot={scheduleContext.draftSlot}
        staffQuery={staffQuery}
        roomsQuery={roomsQuery}
        onSelectSlot={handleScheduleSlotPick}
      />
    </AdminLayout>
  );
}
