import Icon from '../Icon.jsx';
import '../../styles/conversations.css';

// The search box of the conversation list, the studio's and, once there are enough conversations, the customer's.
export default function ConversationSearch({ id, value, placeholder, onChange }) {
  return (
    <div className="conv-search-group">
      <label className="field-label" htmlFor={id}>
        Tìm hội thoại
      </label>
      <div className="conv-search-wrap">
        <span className="conv-search-icon" aria-hidden="true">
          <Icon name="search" />
        </span>
        <input
          id={id}
          className="conv-search-input"
          type="search"
          value={value}
          placeholder={placeholder}
          autoComplete="off"
          onChange={(event) => onChange(event.target.value)}
        />
      </div>
    </div>
  );
}
