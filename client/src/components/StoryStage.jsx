import { useEffect, useRef } from 'react';
import Button from './Button.jsx';
import { formatVND } from '../utils/money.js';

const PLACES = ['at-right', 'at-left', 'at-lefttop'];

// The 3D story: a tall section whose stage stays on screen while the scene follows the scroll.
// `start` comes from src/story/scene.js. It moves the words and the canvas, and returns a stop function.
// `packages` are the home page's catalogue cards from the API (three, each with its photo).
export default function StoryStage({ start, packages }) {
  const storyRef = useRef(null);
  const canvasRef = useRef(null);
  const barRef = useRef(null);
  const veilRef = useRef(null);

  useEffect(() => {
    const story = storyRef.current;
    return start({
      canvas: canvasRef.current,
      story,
      caps: [...story.querySelectorAll('.cap')],
      bar: barRef.current,
      veil: veilRef.current,
      packages,
    });
  }, [start, packages]);

  return (
    <section className="story" ref={storyRef} aria-label="Câu chuyện trong lớp học">
      <div className="stage">
        <canvas className="stage-view" ref={canvasRef} aria-hidden="true" />
        <div className="stage-sweep" aria-hidden="true" />
        <div className="stage-veil" ref={veilRef} />
        <div className="cap at-center cap-open">
          <h1 className="story-title">
            Lưu lại ngày <em>ra trường</em>
          </h1>
          <p>Cuộn xuống để bước vào lớp.</p>
          {/* Under the opening words, so they leave with them: the scene hides this caption (visibility) once the
              reader scrolls on, and the two links can then be neither seen, clicked nor reached by Tab. */}
          <div className="story-actions">
            <Button href="#goi-chup">Xem gói chụp</Button>
            <Button variant="secondary" href="#chat">
              Chat với studio
            </Button>
          </div>
        </div>
        <div className="cap at-top">
          <h2 className="story-title">
            Trở lại lớp học <em>nơi câu chuyện bắt đầu</em>
          </h2>
        </div>
        <div className="cap at-bottom">
          <h2 className="story-title">Chọn buổi chụp của bạn</h2>
          <p>Có nhiều lựa chọn cho bạn. Cuộn tiếp để xem từng gói và giá khởi điểm.</p>
        </div>
        {packages.map((item, i) => (
          <div className={`cap ${PLACES[i]}`} key={item.id}>
            <h2 className="story-title">{item.name}</h2>
            <p>{item.summary}</p>
            <p className="cap-price">
              Từ {formatVND(item.price)}
              {item.unit}
            </p>
          </div>
        ))}
        <div className="cap at-center">
          <h2 className="story-title">
            Chưa chọn được gói? <em>chat với studio nhé</em>
          </h2>
          <p>Giá từng gói và khung chat ở ngay bên dưới.</p>
          <p className="cap-note">
            Giá booking là giá gói, kỷ yếu lớp tính theo số người. Dịch vụ thêm không tính tiền.
          </p>
        </div>
        <div className="stage-bar">
          <i ref={barRef} />
        </div>
      </div>
    </section>
  );
}
