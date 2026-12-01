import { vnDate } from '../../utils/moment.js';
import { CONVERSATION_TONE } from '../../utils/status.js';
import StatusBadge from '../StatusBadge.jsx';

// A booking request inside a message (docs/api/03-conversations.md): what the customer asked for, as a short list.
// With `status` (the customer's screen), a head names the card and shows the conversation's status from the API: a
// request has no status of its own in the contract, so the card shows the one it has. Without it (the Admin's chat),
// just the list.
export default function RequestCard({ request, status }) {
  const extras = request.extras.map((x) => (x.modelName ? `${x.name}: ${x.modelName}, size ${x.size}` : x.name));
  const list = (
    <dl className={status ? null : 'msg-card'}>
      <div>
        <dt>Dịch vụ</dt>
        <dd>
          {request.serviceName}
          {request.packageName ? ` · ${request.packageName}` : ''}
        </dd>
      </div>
      <div>
        <dt>Ngày giờ mong muốn</dt>
        <dd>
          {vnDate(request.date)} lúc {request.time}
        </dd>
      </div>
      <div>
        <dt>Số người</dt>
        <dd>{request.people}</dd>
      </div>
      <div>
        <dt>Dịch vụ thêm</dt>
        <dd>{extras.length ? extras.join(', ') : 'Không'}</dd>
      </div>
    </dl>
  );
  if (!status) return list;
  return (
    <div className="msg-card request-card">
      <p className="request-card-head">
        <span className="request-card-title">Yêu cầu đặt lịch</span>
        <span className="sr-only">, trạng thái hội thoại:</span>
        <StatusBadge tone={CONVERSATION_TONE[status]}>{status}</StatusBadge>
      </p>
      {list}
    </div>
  );
}
