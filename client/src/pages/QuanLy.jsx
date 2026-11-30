import { useRef, useState } from 'react';
import { useParams } from 'react-router';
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

  const conversationsQuery = useApi('/conversations');
  const servicesQuery = useApi('/services');
  const extrasQuery = useApi('/extras');
  const staffQuery = useApi('/staff');
  const roomsQuery = useApi('/rooms');

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [panelOpen, setPanelOpen] = useState(true);
  const [tabletBookingConvId, setTabletBookingConvId] = useState(null);
  const [prevRouteConvId, setPrevRouteConvId] = useState(routeConvId);
  const [workspaceDrafts, setWorkspaceDrafts] = useState({});
  const [createdBookings, setCreatedBookings] = useState({});

  if (prevRouteConvId !== routeConvId) {
    setPrevRouteConvId(routeConvId);
    setTabletBookingConvId(null);
  }

  const [scheduleOpen, setScheduleOpen] = useState(false);
  const [scheduleContext, setScheduleContext] = useState({ date: null, draftSlot: null });
  const [schedulePick, setSchedulePick] = useState(null);

  const headerSchedTriggerRef = useRef(null);
  const activeModalTriggerRef = useRef(null);

  const isMobile = useMediaQuery('(max-width: 767px)');
  const isTablet = useMediaQuery('(min-width: 768px) and (max-width: 1279px)');

  const activeId = routeConvId || (isTablet ? null : conversationsQuery.data?.[0]?.id) || null;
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
    [conversationsQuery, servicesQuery, extrasQuery, staffQuery, roomsQuery].forEach((q) => {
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

  const chatFirst = Boolean(isMobile && routeConvId);
  const tabletView = !isTablet
    ? null
    : !routeConvId
      ? 'list'
      : tabletBookingConvId === routeConvId
        ? 'booking'
        : 'chat';
  const activeDraft = activeId ? workspaceDrafts[activeId] || {} : {};

  const convList = (
    <AdminConversationList
      key="convs"
      conversationsQuery={{ ...conversationsQuery, retry: retryWorkspace }}
      activeId={activeId}
      search={search}
      onSearchChange={setSearch}
      statusFilter={statusFilter}
      onFilterChange={setStatusFilter}
      isPrimaryHeading={tabletView ? tabletView === 'list' : !chatFirst}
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
      panelOpen={isTablet ? tabletView === 'booking' : panelOpen}
      singleViewMode={isTablet}
      onTogglePanel={isTablet ? () => setTabletBookingConvId(activeId) : () => setPanelOpen((v) => !v)}
      services={servicesQuery.data || []}
      onConversationUpdated={handleConversationUpdated}
      onOpenSchedule={openSchedule}
      isPrimaryHeading={tabletView ? tabletView === 'chat' : chatFirst}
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
      panelOpen={isTablet ? tabletView === 'booking' : panelOpen}
      onBackToChat={isTablet ? () => setTabletBookingConvId(null) : undefined}
      onConversationUpdated={handleConversationUpdated}
      onBookingCreated={handleBookingCreated}
      onOpenSchedule={openSchedule}
      schedulePick={schedulePick}
      convDraft={activeDraft}
      onDraftSectionChange={setConvDraftSection}
    />
  );

  const workspaceContent = isTablet
    ? tabletView === 'list'
      ? convList
      : tabletView === 'booking'
        ? inspector
        : chatWindow
    : chatFirst
      ? [chatWindow, inspector, convList]
      : [convList, chatWindow, inspector];

  return (
    <AdminLayout
      title="Quản lý hội thoại: GradStudio"
      variant="workspace"
      scheduleOpen={scheduleOpen}
      scheduleTriggerRef={headerSchedTriggerRef}
      onOpenSchedule={() => openSchedule(null, null, headerSchedTriggerRef)}
    >
      <div
        className="admin-workspace"
        data-panel-open={panelOpen ? 'true' : 'false'}
        data-route-conv={routeConvId ? 'true' : 'false'}
        data-tablet-view={tabletView || undefined}
      >
        {workspaceContent}
      </div>

      <ScheduleSheet
        open={scheduleOpen}
        onClose={() => setScheduleOpen(false)}
        triggerRef={activeModalTriggerRef}
        initialDate={scheduleContext.date}
        draftSlot={scheduleContext.draftSlot}
        staffQuery={staffQuery}
        roomsQuery={roomsQuery}
        onSelectSlot={handleScheduleSlotPick}
      />
    </AdminLayout>
  );
}
