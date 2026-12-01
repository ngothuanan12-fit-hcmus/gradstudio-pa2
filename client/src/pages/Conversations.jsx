import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router';
import { api } from '../api/client.js';
import Button from '../components/Button.jsx';
import CheckField from '../components/CheckField.jsx';
import DataState from '../components/DataState.jsx';
import EmptyState from '../components/EmptyState.jsx';
import ErrorState from '../components/ErrorState.jsx';
import Icon from '../components/Icon.jsx';
import StatusBadge from '../components/StatusBadge.jsx';
import TextField from '../components/TextField.jsx';
import useMediaQuery from '../components/useMediaQuery.js';
import useForm from '../forms/useForm.js';
import useApi from '../hooks/useApi.js';
import CustomerLayout from '../layouts/CustomerLayout.jsx';
import { formatMoment } from '../utils/moment.js';
import { CONVERSATION_TONE } from '../utils/status.js';
import '../styles/chat.css';

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;

// The checks of POST /api/conversations (docs/api/03-conversations.md), made before sending. Field names are the
// API's, so a 400 from the API lands on the same fields.
function validate(v) {
  const errors = {};
  if (!v.text.trim() && !v.withRequest) errors.text = 'Nhập tin nhắn hoặc gửi yêu cầu đặt lịch.';
  else if (v.text.length > 1000) errors.text = 'Tin nhắn tối đa 1000 ký tự.';
  if (v.withRequest) {
    if (!v['request.serviceId']) errors['request.serviceId'] = 'Chọn dịch vụ.';
    if (!DATE.test(v['request.date'])) errors['request.date'] = 'Chọn ngày muốn chụp.';
    if (!TIME.test(v['request.time'])) errors['request.time'] = 'Chọn giờ muốn chụp.';
    const people = Number(v['request.people']);
    if (!Number.isInteger(people) || people < 1 || people > 200) errors['request.people'] = 'Số người từ 1 đến 200.';
    if (v.costumeId && v.picked[v.costumeId] && (!v['request.extras'] || !v.costumeSize)) {
      errors['request.extras'] = 'Chọn mẫu và size trang phục.';
    }
  }
  return errors;
}

// The extras picked, from the list the API gave: a costume also sends its model and size.
function bodyOf(v) {
  const body = {};
  if (v.text.trim()) body.text = v.text.trim();
  if (v.withRequest) {
    const extras = Object.keys(v.picked)
      .filter((id) => v.picked[id])
      .map((id) =>
        id === v.costumeId ? { extraId: id, modelId: v['request.extras'], size: v.costumeSize } : { extraId: id },
      );
    body.request = {
      serviceId: v['request.serviceId'],
      ...(v['request.packageId'] ? { packageId: v['request.packageId'] } : {}),
      date: v['request.date'],
      time: v['request.time'],
      people: Number(v['request.people']),
      extras,
    };
  }
  return body;
}

// Where POST /api/conversations puts a message sent from here (03-conversations.md, product owners part II answer 6):
// the conversation without a booking that is not Hoàn thành; if none, a request opens a new one and plain text joins
// the newest conversation that is not Hoàn thành. Newest by `updatedAt`; a tie keeps the one listed first.
function newestConversation(items) {
  if (!items.length) return null;
  return items.reduce((best, cur) => (Date.parse(cur.updatedAt) > Date.parse(best.updatedAt) ? cur : best));
}

function destinationOf(items, withRequest) {
  const open = (items || []).filter((c) => c.status !== 'Hoàn thành');
  const unbooked = newestConversation(open.filter((c) => c.bookingId === null));
  if (unbooked) return unbooked;
  return withRequest ? null : newestConversation(open);
}

function destinationNote(target, withRequest) {
  if (!target) {
    return withRequest
      ? 'Yêu cầu đặt lịch sẽ mở một hội thoại mới với studio.'
      : 'Tin gửi đi sẽ mở một hội thoại mới với studio.';
  }
  if (target.bookingId === null) {
    return `Tin nhắn và yêu cầu đặt lịch sẽ được thêm vào hội thoại chưa có booking của bạn (${target.status}, cập nhật ${formatMoment(target.updatedAt)}).`;
  }
  return `Tin nhắn sẽ được thêm vào hội thoại về booking ${target.bookingId}. Muốn đặt lịch mới, chọn "Gửi kèm yêu cầu đặt lịch": yêu cầu sẽ mở hội thoại mới.`;
}

// The list's filter, as the design's segmented control: the four statuses of the contract in three groups the
// customer reads at a glance. "Đang mở" is every conversation that is not Hoàn thành, the same "open" as
// destinationOf above. Filtered on screen from GET /api/conversations, with no request of its own.
const FILTERS = [
  { id: 'all', label: 'Tất cả', test: () => true },
  { id: 'open', label: 'Đang mở', test: (c) => c.status !== 'Hoàn thành' },
  { id: 'done', label: 'Hoàn thành', test: (c) => c.status === 'Hoàn thành' },
];

// The customer's conversations, newest first, as cards that open each one; shared by /tu-van, /tu-van/moi and
// /tu-van/:id. On /tu-van/:id `currentId` marks the open card (aria-current). Its head, as the design's list header:
// the segmented filter, and beside it the round "new conversation" link (compose icon, neutral), named for screen
// readers and, from 1280 px, by a tooltip; on /tu-van/moi (`isNew`) it is the current page.
export function ConversationList({ query, currentId = null, isNew = false }) {
  const [filter, setFilter] = useState('all');
  const active = FILTERS.find((f) => f.id === filter);
  return (
    <section className="chat-block conv-master" aria-labelledby="my-conversations">
      {/* Read by screen readers only: the page's h1 already says what the list is. */}
      <h2 className="sr-only" id="my-conversations">
        Danh sách hội thoại
      </h2>
      <div className="conv-list-head">
        <div className="conv-filter" role="group" aria-label="Lọc hội thoại theo trạng thái">
          {FILTERS.map((f) => (
            <button key={f.id} type="button" aria-pressed={f.id === filter} onClick={() => setFilter(f.id)}>
              {f.label}
            </button>
          ))}
        </div>
        <Link
          className="conv-new-btn"
          to="/tu-van/moi"
          aria-label="Bắt đầu hội thoại mới"
          aria-current={isNew ? 'page' : undefined}
        >
          <Icon name="compose" />
          <span className="send-tip" aria-hidden="true">
            Hội thoại mới
          </span>
        </Link>
      </div>
      <DataState
        query={query}
        emptyText={
          <>
            Bạn chưa có hội thoại nào.{' '}
            <Link className="conv-empty-link" to="/tu-van/moi">
              Bắt đầu hội thoại mới
            </Link>
          </>
        }
        loadingLabel="Đang tải hội thoại…"
      >
        {(items) => {
          const shown = items.filter(active.test);
          if (!shown.length) return <EmptyState>Không có hội thoại nào ở mục “{active.label}”.</EmptyState>;
          return (
            <ul className="conv-links">
              {shown.map((c) => (
                <li key={c.id}>
                  <Link to={`/tu-van/${c.id}`} aria-current={c.id === currentId ? 'page' : undefined}>
                    <span className="conv-link-text">{c.lastMessage.text}</span>
                    <span className="conv-link-meta">
                      <StatusBadge tone={CONVERSATION_TONE[c.status]}>{c.status}</StatusBadge>
                      <time dateTime={c.updatedAt}>{formatMoment(c.updatedAt)}</time>
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          );
        }}
      </DataState>
    </section>
  );
}

// Step G3, the customer's side: their conversations with the studio, and sending a message, a booking request (service,
// package, preferred date and time, how many people, make-up, a costume by model and size), or both; the note above the
// form says which conversation will receive it (destinationOf above).
// A package chosen on the home page arrives in the router's state, never in the URL.
// Two views, as the design's list and chat screens: /tu-van (`view` "list") and /tu-van/moi (`view` "new"). From
// 1280 px both show the list on the left and the panel for a new message on the right. Below 1280 px /tu-van shows
// only the list (the new message is one tap away, on the round button by the title), and /tu-van/moi only the panel,
// with the link back to the list. A package chosen on the home page opens the panel even on /tu-van.
export default function Conversations({ view = 'list' }) {
  const location = useLocation();
  const navigate = useNavigate();
  const chosen = location.state || {};
  const isNew = view === 'new' || Boolean(chosen.serviceId);
  // Below 1280 px the list screen has no panel at all (not a hidden one), so its fields are not in the page.
  const wide = useMediaQuery('(min-width: 1280px)');
  const list = useApi('/conversations');
  const services = useApi('/services');
  const extras = useApi('/extras');

  const form = useForm({
    initial: {
      text: '',
      withRequest: Boolean(chosen.serviceId),
      'request.serviceId': chosen.serviceId || '',
      'request.packageId': '',
      'request.date': '',
      'request.time': '',
      'request.people': '1',
      picked: {},
      costumeId: '',
      'request.extras': '',
      costumeSize: '',
    },
    validate,
    onSubmit: async (values) => {
      const conversation = await api('/conversations', { method: 'POST', body: bodyOf(values) });
      navigate(`/tu-van/${conversation.id}`);
    },
  });

  const v = form.values;
  const service = services.data?.find((s) => s.id === v['request.serviceId']);
  const target = list.status === 'ready' ? destinationOf(list.data, v.withRequest) : null;
  // Something to send: a message, or a booking request (which may go without one). Until then the button is the soft
  // amber one, still pressable, so an empty send shows the form's message.
  const ready = Boolean(v.text.trim()) || v.withRequest;

  return (
    <CustomerLayout title="Hội thoại với studio: GradStudio" variant="workspace">
      {isNew ? (
        <p className="back-link conv-back">
          <Link to="/tu-van">‹ Tất cả hội thoại</Link>
        </p>
      ) : null}
      <h1 className="page-title">Hội thoại với studio</h1>

      {/* From 1280 px: the conversations on the left, a chat panel on the right. With no conversation open, the panel
          greets the customer, and its foot holds the booking request (when ticked) above the message row. */}
      <div className={isNew ? 'conv-workspace is-detail' : 'conv-workspace is-list'}>
        <ConversationList query={list} isNew={isNew} />

        {isNew || wide ? (
          <section className="conv-thread conv-new" aria-labelledby="new-conversation">
            <div className="conv-thread-head">
              <h2 className="conv-thread-title" id="new-conversation">
                Hội thoại với GradStudio
              </h2>
              {list.status === 'ready' && Array.isArray(list.data) ? (
                <p className="conv-destination" id="conv-destination">
                  {destinationNote(target, v.withRequest)}
                </p>
              ) : null}
            </div>
            <div className="conv-thread-messages conv-greeting">
              <p>
                Chào bạn! Nhắn cho studio điều bạn muốn hỏi về buổi chụp, hoặc chọn “Gửi kèm yêu cầu đặt lịch” để gửi
                dịch vụ, ngày và giờ bạn muốn chụp.
              </p>
            </div>
            <form className="chat-form conv-compose" noValidate onSubmit={form.handleSubmit}>
              {form.formError ? (
                <p className="form-error" role="alert">
                  {form.formError}
                </p>
              ) : null}
              {/* The booking request, above the message row; from 1280 px it scrolls on its own, so the row stays at the
                panel's foot. */}
              <div className="conv-request">
                <CheckField
                  id="new-with-request"
                  label="Gửi kèm yêu cầu đặt lịch"
                  name="withRequest"
                  checked={v.withRequest}
                  onChange={(e) => form.setValue('withRequest', e.target.checked)}
                />
                {v.withRequest ? (
                  <fieldset className="request-fields">
                    <legend>Yêu cầu đặt lịch</legend>
                    {services.status === 'error' ? (
                      <ErrorState error={services.error} onRetry={services.retry} />
                    ) : (
                      <>
                        <TextField
                          id="new-service"
                          as="select"
                          label="Dịch vụ"
                          {...form.field('request.serviceId')}
                          onChange={(e) => {
                            form.setValue('request.serviceId', e.target.value);
                            form.setValue('request.packageId', '');
                          }}
                        >
                          <option value="">Chọn dịch vụ</option>
                          {(services.data || []).map((s) => (
                            <option key={s.id} value={s.id}>
                              {s.name}
                            </option>
                          ))}
                        </TextField>
                        <TextField
                          id="new-package"
                          as="select"
                          label="Gói (không bắt buộc)"
                          {...form.field('request.packageId')}
                        >
                          <option value="">Chưa chọn gói</option>
                          {(service?.packages || []).map((p) => (
                            <option key={p.id} value={p.id}>
                              {p.name}
                            </option>
                          ))}
                        </TextField>
                      </>
                    )}
                    <div className="field-row">
                      <TextField id="new-date" type="date" label="Ngày muốn chụp" {...form.field('request.date')} />
                      <TextField id="new-time" type="time" label="Giờ muốn chụp" {...form.field('request.time')} />
                    </div>
                    <TextField
                      id="new-people"
                      type="number"
                      inputMode="numeric"
                      min="1"
                      max="200"
                      label="Số người"
                      hint={
                        service?.priceUnit
                          ? `Giá tính theo ${service.priceUnit}: nhập số ước lượng, studio xác nhận lại.`
                          : undefined
                      }
                      {...form.field('request.people')}
                    />
                    <fieldset className="request-extras">
                      <legend>Dịch vụ thêm</legend>
                      {extras.status === 'error' ? <ErrorState error={extras.error} onRetry={extras.retry} /> : null}
                      {(extras.data || []).map((extra) => (
                        <div key={extra.id} className="extra-option">
                          <CheckField
                            id={`new-extra-${extra.id}`}
                            label={extra.name}
                            name={`extra-${extra.id}`}
                            checked={Boolean(v.picked[extra.id])}
                            onChange={(e) => {
                              form.setValue('picked', { ...v.picked, [extra.id]: e.target.checked });
                              if (extra.kind === 'costume') form.setValue('costumeId', extra.id);
                            }}
                          />
                          {extra.kind === 'costume' && v.picked[extra.id] ? (
                            <div className="field-row">
                              <TextField
                                id="new-model"
                                as="select"
                                label="Mẫu trang phục"
                                {...form.field('request.extras')}
                              >
                                <option value="">Chọn mẫu</option>
                                {extra.models.map((m) => (
                                  <option key={m.id} value={m.id}>
                                    {m.name}
                                  </option>
                                ))}
                              </TextField>
                              <TextField id="new-size" as="select" label="Size" {...form.field('costumeSize')}>
                                <option value="">Chọn size</option>
                                {(extra.models.find((m) => m.id === v['request.extras'])?.sizes || []).map((size) => (
                                  <option key={size} value={size}>
                                    {size}
                                  </option>
                                ))}
                              </TextField>
                            </div>
                          ) : null}
                        </div>
                      ))}
                    </fieldset>
                  </fieldset>
                ) : null}
              </div>
              {/* The label above, then the box and the send button on one row. */}
              <div className="chat-composer-row">
                <TextField
                  id="new-text"
                  as="textarea"
                  rows={1}
                  label="Tin nhắn cho studio"
                  hint="Kể buổi chụp bạn muốn, ngày nào, đi mấy người."
                  {...form.field('text')}
                />
                <Button
                  className={ready ? 'send-btn send-icon-btn' : 'send-btn send-icon-btn is-idle'}
                  aria-label={form.busy ? 'Đang gửi tin nhắn' : 'Gửi cho studio'}
                  {...form.submitProps}
                >
                  <Icon name="send" />
                  <span className="send-tip" aria-hidden="true">
                    {form.busy ? 'Đang gửi…' : 'Gửi cho studio'}
                  </span>
                </Button>
              </div>
            </form>
          </section>
        ) : null}
      </div>
    </CustomerLayout>
  );
}
