import { Link } from 'react-router';

// The way back to the list and the page's title, above the chat when it has the screen to itself. Beside the list the
// title is the list's (CustomerConversations.jsx).
export default function ChatTitle() {
  return (
    <>
      <p className="back-link conv-back">
        <Link to="/tu-van">‹ Tất cả hội thoại</Link>
      </p>
      <h1 className="page-title">Hội thoại với studio</h1>
    </>
  );
}
