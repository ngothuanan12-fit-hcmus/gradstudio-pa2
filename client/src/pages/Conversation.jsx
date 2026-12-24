import { useEffect, useRef, useState } from 'react';
import { Link, useOutletContext, useParams } from 'react-router';
import { api } from '../api/client.js';
import Button from '../components/Button.jsx';
import { hasRequest } from '../components/chat/bookingRequest.js';
import DraftCard from '../components/chat/DraftCard.jsx';
import MessageList from '../components/chat/MessageList.jsx';
import ThreadHead from '../components/chat/ThreadHead.jsx';
import useChatBox from '../components/chat/useChatBox.js';
import DataState from '../components/DataState.jsx';
import EmptyState from '../components/EmptyState.jsx';
import Icon from '../components/Icon.jsx';
import StatusBadge from '../components/StatusBadge.jsx';
import TextField from '../components/TextField.jsx';
import useAction from '../forms/useAction.js';
import useForm from '../forms/useForm.js';
import useApi from '../hooks/useApi.js';
import useAtFoot from '../hooks/useAtFoot.js';
import CustomerLayout from '../layouts/CustomerLayout.jsx';
import { CONVERSATION_TONE } from '../utils/status.js';
import { ConversationList, destinationNote, destinationOf } from './Conversations.jsx';
import '../styles/chat.css';

function validate({ text }) {
  if (!text.trim()) return { text: 'Nhập tin nhắn.' };
  if (text.length > 1000) return { text: 'Tin nhắn tối đa 1000 ký tự.' };
  return {};
}

// Steps G3 and G6 (the customer's side): one conversation with the studio, and the answer to a proposed time.
// What was sent shows here, from the API's answer, with no page reload; the message box sits under the messages, in
// the page's own flow. The status, the messages and the message box form one panel, split by rules. From 1280 px the
// list of conversations sits on the left (the open one marked); below, only this panel and the link back to the list.
export default function Conversation() {
  const { id } = useParams();
  const conversation = useApi(`/conversations/${id}`);
  const list = useApi('/conversations');
  const answer = useAction();
  const statusLine = useRef(null);
  const scrollRef = useRef(null);
  const messageCount = conversation.data?.messages.length ?? 0;
  // The note button: inside an open conversation the API takes text only (POST /api/conversations/:id/messages), so a
  // booking request goes from "Hội thoại mới" (POST /api/conversations). The button opens a notice that says so and
  // which conversation will receive the request, with the link that opens the form there.
  const [bookInfo, setBookInfo] = useState(false);
  const target = list.status === 'ready' ? destinationOf(list.data, true) : null;
  const destination =
    list.status !== 'ready'
      ? null
      : target && target.id === id
        ? 'Yêu cầu sẽ được thêm vào chính hội thoại này.'
        : destinationNote(target, true);

  // A booking request filled in on "Hội thoại mới" and not sent yet (ChatPages.jsx): its card shows here too, and its
  // button opens the form there, where a request can be sent from.
  const [kept] = useOutletContext();
  const unfinished = hasRequest(kept);
  const services = useApi(unfinished ? '/services' : null);
  const keptService = services.data?.find((s) => s.id === kept['request.serviceId']);

  // While the messages are scrolled up from their foot, as the design's LongChat, the "Về tin mới nhất" button shows.
  const scrolledUp = useAtFoot(scrollRef, conversation.status);

  // Back to the newest message: smooth, or at once when the person asked for reduced motion.
  function toLatest() {
    const el = scrollRef.current;
    if (!el) return;
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    el.scrollTo({ top: el.scrollHeight, behavior: reduce ? 'auto' : 'smooth' });
  }

  // From 1280 px only the messages scroll, inside the panel: open it at the newest one, and again after each send.
  // Below 1280 px the area does not scroll, so this changes nothing there.
  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return undefined;
    const frame = requestAnimationFrame(() => {
      el.scrollTop = el.scrollHeight;
    });
    return () => cancelAnimationFrame(frame);
  }, [id, messageCount]);

  // The API's answer after a send or a reply: the panel shows it, and the open card in the list takes its new last
  // message, status and time (the list stays newest first), with no second request.
  function show(updated) {
    conversation.setData(updated);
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
        const updated = await api(`/conversations/${id}/proposals/${proposal.id}/answer`, {
          method: 'POST',
          body: { answer: choice },
        });
        show(updated);
        statusLine.current?.focus();
      } catch (err) {
        if (err.status === 409) {
          try {
            show(await api(`/conversations/${id}`));
            statusLine.current?.focus();
          } catch {
            // The message of the 409 is still shown; the page can be reloaded by hand.
          }
        }
        throw err;
      }
    });
  }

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

  const form = useForm({
    initial: { text: '' },
    validate,
    onSubmit: async ({ text }) => {
      const updated = await api(`/conversations/${id}/messages`, { method: 'POST', body: { text: text.trim() } });
      show(updated);
      form.reset();
    },
  });
  const box = useChatBox(form.values.text, conversation.status);

  return (
    <CustomerLayout title="Hội thoại với studio: GradStudio" variant="workspace">
      <p className="back-link conv-back">
        <Link to="/tu-van">‹ Tất cả hội thoại</Link>
      </p>
      <h1 className="page-title">Hội thoại với studio</h1>
      <div className="conv-workspace is-detail">
        <ConversationList query={list} currentId={id} />
        <DataState query={conversation} isEmpty={() => false} loadingLabel="Đang tải hội thoại…">
          {(c) => (
            <div className="conv-thread">
              <ThreadHead>
                <p className="conv-status-line" ref={statusLine} tabIndex={-1}>
                  Trạng thái: <StatusBadge tone={CONVERSATION_TONE[c.status]}>{c.status}</StatusBadge>
                </p>
              </ThreadHead>
              {/* A scrolling area from 1280 px, so it takes the keyboard focus to scroll with the arrow keys. */}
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
              <form className="chat-form conv-compose" noValidate onSubmit={form.handleSubmit}>
                {form.formError ? (
                  <p className="form-error" role="alert">
                    {form.formError}
                  </p>
                ) : null}
                {bookInfo ? (
                  <section className="book-info" id="book-info" aria-labelledby="book-info-title">
                    <h3 className="book-info-title" id="book-info-title">
                      Gửi yêu cầu đặt lịch
                    </h3>
                    <p>
                      Trong hội thoại đang mở chỉ gửi được tin nhắn chữ. Yêu cầu đặt lịch (dịch vụ, ngày giờ, số người)
                      được gửi từ màn “Hội thoại mới”.
                    </p>
                    {destination ? <p>{destination}</p> : null}
                    <Button to="/tu-van/moi" state={{ openBooking: true }}>
                      Mở form đặt lịch
                    </Button>
                  </section>
                ) : null}
                {unfinished ? (
                  <DraftCard request={kept} serviceName={keptService?.name}>
                    <Button
                      variant="secondary"
                      className="book-draft-btn"
                      to="/tu-van/moi"
                      state={{ openBooking: true }}
                    >
                      Tiếp tục
                    </Button>
                  </DraftCard>
                ) : null}
                {/* The label above, then the box, the note button and the send button on one row. */}
                <div className="chat-composer-row">
                  <TextField
                    id="reply-text"
                    as="textarea"
                    rows={1}
                    label="Tin nhắn cho studio"
                    {...form.field('text')}
                    ref={box.ref}
                    onKeyDown={box.onKeyDown}
                  />
                  <button
                    type="button"
                    className="book-btn"
                    aria-label="Gửi yêu cầu đặt lịch"
                    aria-expanded={bookInfo}
                    aria-controls={bookInfo ? 'book-info' : undefined}
                    onClick={() => setBookInfo((open) => !open)}
                  >
                    <Icon name="note" />
                    <span className="send-tip" aria-hidden="true">
                      Yêu cầu đặt lịch
                    </span>
                  </button>
                  <Button
                    className={form.values.text.trim() ? 'send-btn send-icon-btn' : 'send-btn send-icon-btn is-idle'}
                    aria-label={form.busy ? 'Đang gửi tin nhắn' : 'Gửi'}
                    {...form.submitProps}
                  >
                    <Icon name="send" />
                    <span className="send-tip" aria-hidden="true">
                      {form.busy ? 'Đang gửi…' : 'Gửi'}
                    </span>
                  </Button>
                </div>
              </form>
            </div>
          )}
        </DataState>
      </div>
    </CustomerLayout>
  );
}
