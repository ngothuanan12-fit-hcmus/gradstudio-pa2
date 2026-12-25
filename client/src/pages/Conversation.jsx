import { useEffect, useRef, useState } from 'react';
import { useOutletContext, useParams } from 'react-router';
import { api } from '../api/client.js';
import Button from '../components/Button.jsx';
import { hasRequest } from '../components/chat/bookingRequest.js';
import ChatComposer from '../components/chat/ChatComposer.jsx';
import { bookingOf, nameOf } from '../components/chat/conversationRow.js';
import CustomerConversations from '../components/chat/CustomerConversations.jsx';
import DraftCard from '../components/chat/DraftCard.jsx';
import MessageList from '../components/chat/MessageList.jsx';
import { COLUMNS } from '../components/chat/screens.js';
import ThreadHead, { ThreadBar } from '../components/chat/ThreadHead.jsx';
import DataState from '../components/DataState.jsx';
import EmptyState from '../components/EmptyState.jsx';
import Icon from '../components/Icon.jsx';
import StatusBadge from '../components/StatusBadge.jsx';
import useMediaQuery from '../components/useMediaQuery.js';
import useAction from '../forms/useAction.js';
import useForm from '../forms/useForm.js';
import useApi from '../hooks/useApi.js';
import useAtFoot from '../hooks/useAtFoot.js';
import CustomerLayout from '../layouts/CustomerLayout.jsx';
import { CONVERSATION_TONE } from '../utils/status.js';
import { destinationNote, destinationOf } from './Conversations.jsx';
import '../styles/chat.css';

const NO_REPLY = { text: '', failed: false };

function validate({ text }) {
  if (!text.trim()) return { text: 'Nhập tin nhắn.' };
  if (text.length > 1000) return { text: 'Tin nhắn tối đa 1000 ký tự.' };
  return {};
}

// The message box of one conversation. What is typed is kept per conversation above the chat pages (ChatPages.jsx), so it
// is still there after reading another one, and a message that could not be sent shows in the list until it is.
function ReplyForm({ conversationId, onSent }) {
  const { draft, replies, conversations } = useOutletContext();
  const [all, setAll] = replies;
  const setReply = (next) =>
    setAll((now) => ({
      ...now,
      [conversationId]: typeof next === 'function' ? next(now[conversationId] ?? NO_REPLY) : next,
    }));
  const form = useForm({
    initial: NO_REPLY,
    store: [all[conversationId] ?? NO_REPLY, setReply],
    validate,
    onSubmit: async ({ text }) => {
      try {
        const updated = await api(`/conversations/${conversationId}/messages`, {
          method: 'POST',
          body: { text: text.trim() },
        });
        onSent(updated);
        form.reset();
      } catch (error) {
        setReply((now) => ({ ...now, failed: true }));
        throw error;
      }
    },
  });

  // The + button: inside an open conversation the API takes text only (POST /api/conversations/:id/messages), so a
  // booking request goes from "Hội thoại mới" (POST /api/conversations). The button opens a notice that says so and
  // which conversation will receive the request, with the link that opens the form there.
  const [bookInfo, setBookInfo] = useState(false);
  const known = conversations.status !== 'error' && conversations.data;
  const target = known ? destinationOf(conversations.data, true) : null;
  let destination = null;
  if (known) {
    destination =
      target?.id === conversationId ? 'Yêu cầu sẽ được thêm vào chính hội thoại này.' : destinationNote(target, true);
  }

  // A booking request filled in on "Hội thoại mới" and not sent yet: its card shows here too, and its button opens the
  // form there, where a request can be sent from.
  const [kept] = draft;
  const unfinished = hasRequest(kept);
  const services = useApi(unfinished ? '/services' : null);
  const keptService = services.data?.find((s) => s.id === kept['request.serviceId']);

  return (
    <form className="chat-form conv-compose" noValidate onSubmit={form.handleSubmit}>
      {bookInfo ? (
        <section className="book-info" id="book-info" aria-labelledby="book-info-title">
          <h3 className="book-info-title" id="book-info-title">
            Gửi yêu cầu đặt lịch
          </h3>
          <p>
            Trong hội thoại đang mở chỉ gửi được tin nhắn chữ. Yêu cầu đặt lịch (dịch vụ, ngày giờ, số người) được gửi
            từ màn “Hội thoại mới”.
          </p>
          {destination ? <p>{destination}</p> : null}
          <Button to="/tu-van/moi" state={{ openBooking: true }}>
            {unfinished ? 'Soạn tiếp yêu cầu đặt lịch' : 'Mở form đặt lịch'}
          </Button>
        </section>
      ) : null}
      {unfinished ? (
        <DraftCard request={kept} serviceName={keptService?.name}>
          <Button variant="secondary" className="book-draft-btn" to="/tu-van/moi" state={{ openBooking: true }}>
            Tiếp tục
          </Button>
        </DraftCard>
      ) : null}
      <ChatComposer
        id="reply-text"
        field={form.field('text')}
        formError={form.formError}
        ready={Boolean(form.values.text.trim())}
        busy={form.busy}
        sendLabel="Gửi"
        submitProps={form.submitProps}
      >
        <button
          type="button"
          className={unfinished ? 'book-btn has-draft' : 'book-btn'}
          aria-label={unfinished ? 'Soạn tiếp yêu cầu đặt lịch' : 'Gửi yêu cầu đặt lịch'}
          aria-expanded={bookInfo}
          aria-controls={bookInfo ? 'book-info' : undefined}
          onClick={() => setBookInfo((open) => !open)}
        >
          <Icon name="plus" />
          <span className="send-tip" aria-hidden="true">
            Yêu cầu đặt lịch
          </span>
        </button>
      </ChatComposer>
    </form>
  );
}

// Steps G3 and G6 (the customer's side): one conversation with the studio, and the answer to a proposed time.
// What was sent shows here, from the API's answer, with no page reload; the message box sits under the messages, in
// the page's own flow. The status, the messages and the message box form one panel, split by rules. Above 768 px
// the list of conversations sits on the left (the open one marked); up to there, and on a phone on its side, this panel
// is the screen: one row with the conversation's name, the messages, which alone scroll, and the message box.
export default function Conversation() {
  const { id } = useParams();
  const columns = useMediaQuery(COLUMNS);
  const { conversations: list, bookings } = useOutletContext();
  const conversation = useApi(`/conversations/${id}`);
  const answer = useAction();
  const statusLine = useRef(null);
  const scrollRef = useRef(null);
  // The one on screen: the last one opened, until the next has loaded.
  const shownId = conversation.data?.id;
  const messageCount = conversation.data?.messages.length ?? 0;

  // While the messages are scrolled up from their foot, as the design's LongChat, the "Về tin mới nhất" button shows.
  const scrolledUp = useAtFoot(scrollRef, conversation.status);

  // Back to the newest message: smooth, or at once when the person asked for reduced motion.
  function toLatest() {
    const el = scrollRef.current;
    if (!el) return;
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    el.scrollTo({ top: el.scrollHeight, behavior: reduce ? 'auto' : 'smooth' });
  }

  // Only the messages scroll, inside the panel: open it at the newest one, and again after each send.
  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return undefined;
    const frame = requestAnimationFrame(() => {
      el.scrollTop = el.scrollHeight;
    });
    return () => cancelAnimationFrame(frame);
  }, [shownId, messageCount]);

  // The API's answer after a send or a reply: the panel shows it, and the open card in the list takes its new last
  // message, status and time (the list stays newest first), with no second request.
  function show(updated) {
    conversation.setData((open) => (open?.id === updated.id ? updated : open));
    list.setData((items) =>
      items
        ?.map((c) =>
          c.id === updated.id
            ? { ...c, status: updated.status, lastMessage: updated.lastMessage, updatedAt: updated.updatedAt }
            : c,
        )
        .sort((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt)),
    );
  }

  // Agree or decline the open proposal; the screen shows the API's answer. The two buttons go away with the open
  // proposal, so the focus moves to the conversation's status line, which now reads the new status.
  // A 409 means the page was out of date (the studio replaced the proposal, or another tab answered it): the
  // conversation is loaded again, so the cards, the buttons and the status line say what is true now, and the API's
  // message stays shown (docs/api/03-conversations.md; product owners, follow-up answer 3).
  function reply(proposal, choice) {
    answer.run(async () => {
      try {
        const updated = await api(`/conversations/${shownId}/proposals/${proposal.id}/answer`, {
          method: 'POST',
          body: { answer: choice },
        });
        show(updated);
        statusLine.current?.focus();
      } catch (err) {
        if (err.status === 409) {
          try {
            show(await api(`/conversations/${shownId}`));
            statusLine.current?.focus();
          } catch {
            // The message of the 409 is still shown; the page can be reloaded by hand.
          }
        }
        throw err;
      }
    });
  }

  // Its name and tile, as in the list. From the list's copy while the conversation loads, and once its booking is known.
  const opened = conversation.status === 'error' ? null : conversation.data;
  const named = opened ?? list.data?.find((c) => c.id === id);
  const booking = named ? bookingOf(named, bookings.data) : null;
  const nameKnown = named && (!named.bookingId || bookings.data || bookings.status === 'error');
  const name = nameKnown ? nameOf(named, booking, 'customer') : 'Hội thoại';

  const statusBadge = (c) => <StatusBadge tone={CONVERSATION_TONE[c.status]}>{c.status}</StatusBadge>;

  const proposalActions = (proposal) => (
    <div className="proposal-actions">
      {answer.error ? (
        <p className="form-error" role="alert">
          {answer.error}
        </p>
      ) : null}
      <Button aria-disabled={answer.busy ? 'true' : undefined} onClick={() => reply(proposal, 'agree')}>
        Đồng ý giờ này
      </Button>
      <Button
        variant="secondary"
        aria-disabled={answer.busy ? 'true' : undefined}
        onClick={() => reply(proposal, 'decline')}
      >
        Chưa đồng ý
      </Button>
    </div>
  );

  return (
    <CustomerLayout title="Hội thoại với studio: GradStudio" variant="workspace">
      {columns || opened ? null : <ThreadBar name={name} booking={booking} />}
      <div className="conv-workspace is-detail">
        {columns ? <CustomerConversations currentId={id} /> : null}
        <DataState query={conversation} isEmpty={() => false} loadingLabel="Đang tải hội thoại…">
          {(c) => (
            <div className="conv-thread">
              {columns ? (
                <ThreadHead>
                  <p className="conv-status-line" ref={statusLine} tabIndex={-1}>
                    Trạng thái: {statusBadge(c)}
                  </p>
                </ThreadHead>
              ) : (
                <ThreadBar name={name} booking={booking}>
                  <p className="conv-status-line" ref={statusLine} tabIndex={-1}>
                    <span className="sr-only">Trạng thái: </span>
                    {statusBadge(c)}
                  </p>
                </ThreadBar>
              )}
              {/* A scrolling area, so it takes the keyboard focus to scroll with the arrow keys. */}
              <section className="chat-block conv-thread-messages" aria-label="Tin nhắn" ref={scrollRef} tabIndex={0}>
                {c.messages.length ? (
                  <MessageList
                    messages={c.messages}
                    viewer="customer"
                    proposalActions={proposalActions}
                    status={c.status}
                  />
                ) : (
                  <EmptyState>Chưa có tin nhắn nào.</EmptyState>
                )}
                {scrolledUp ? (
                  <button type="button" className="conv-jump" onClick={toLatest}>
                    <Icon name="chevron-down" />
                    Về tin mới nhất
                  </button>
                ) : null}
              </section>
              <ReplyForm key={c.id} conversationId={c.id} onSent={show} />
            </div>
          )}
        </DataState>
      </div>
    </CustomerLayout>
  );
}
