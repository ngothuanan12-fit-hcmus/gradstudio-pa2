import { useEffect, useRef, useState } from 'react';
import useMediaQuery from './useMediaQuery.js';

const vnDate = (iso) => iso.split('-').reverse().join('/');

// "Khách đã chụp nói gì": the reviews from the API as a row of cards, three in view from 1024 px, two from 768 px,
// one below. "Đánh giá trước" / "Đánh giá tiếp theo" move one card; the first card in view is the active one.
// Every card stays in the page; the row only slides.
export default function ReviewSlider({ reviews, serviceName }) {
  const wide = useMediaQuery('(min-width: 1024px)');
  const medium = useMediaQuery('(min-width: 768px)');
  const perView = wide ? 3 : medium ? 2 : 1;
  const last = Math.max(0, reviews.length - perView);
  const [start, setStart] = useState(0);
  const index = Math.min(start, last);
  const trackRef = useRef(null);
  const fillRef = useRef(null);

  // The slide and the progress are positions, set as two custom properties the stylesheet reads (as the package
  // turntable sets its transforms), not as a style attribute in the markup.
  useEffect(() => {
    trackRef.current?.style.setProperty('--slide', String(index));
    trackRef.current?.style.setProperty('--per-view', String(perView));
    const shown = Math.min(reviews.length, index + perView);
    fillRef.current?.style.setProperty('--progress', String(reviews.length ? shown / reviews.length : 0));
  }, [index, perView, reviews.length]);

  const atStart = index === 0;
  const atEnd = index >= last;
  const go = (to) => setStart(Math.max(0, Math.min(last, to)));

  // A sideways swipe or drag of 40 px or more moves one card; a shorter or mostly vertical one does nothing.
  const swipe = useRef(null);
  function onPointerDown(event) {
    // With a mouse, a drag would otherwise select the words, and the next drag would start the browser's own
    // drag-and-drop of that selection (a pointercancel, no pointerup), so the swipe would be lost.
    if (event.pointerType === 'mouse') event.preventDefault();
    swipe.current = { x: event.clientX, y: event.clientY };
  }
  function onPointerUp(event) {
    const from = swipe.current;
    swipe.current = null;
    if (!from) return;
    const dx = event.clientX - from.x;
    const dy = event.clientY - from.y;
    if (Math.abs(dx) < 40 || Math.abs(dx) < Math.abs(dy)) return;
    go(dx < 0 ? index + 1 : index - 1);
  }

  return (
    <div className="review-slider" role="region" aria-roledescription="carousel" aria-label="Đánh giá của khách hàng">
      <div
        className="review-viewport"
        onPointerDown={onPointerDown}
        onPointerUp={onPointerUp}
        onPointerCancel={() => {
          swipe.current = null;
        }}
      >
        <ul className="review-track" ref={trackRef}>
          {reviews.map((review, i) => {
            // With every card in view there is nothing to slide, so no card is "current".
            const active = last > 0 && i === index;
            return (
              <li key={review.id} className="review-slide">
                <figure
                  className={`review-card${active ? ' is-active' : ''}`}
                  aria-current={active ? 'true' : undefined}
                >
                  <div className="review-top">
                    <div className="review-head">
                      <span className="review-mark" aria-hidden="true">
                        “
                      </span>
                      <p className="review-rating" role="img" aria-label={`${review.rating} trên 5 sao`}>
                        {Array.from({ length: 5 }, (_, s) => (
                          <span key={`star-${s + 1}`} aria-hidden="true" className={s < review.rating ? 'is-on' : ''}>
                            ★
                          </span>
                        ))}
                      </p>
                    </div>
                    <blockquote className="review-quote">
                      <p>{review.text}</p>
                    </blockquote>
                  </div>
                  <figcaption className="review-who">
                    {review.customerName} · {serviceName(review.serviceId)} · {vnDate(review.date)}
                  </figcaption>
                </figure>
              </li>
            );
          })}
        </ul>
      </div>
      {/* Shown only when some cards are out of view; with all of them in view the bar would be two dead buttons. */}
      {last > 0 ? (
        <div className="review-controls">
          <div className="review-progress" aria-hidden="true">
            <span ref={fillRef} />
          </div>
          <div className="review-buttons">
            <button
              type="button"
              className="review-btn"
              aria-label="Đánh giá trước"
              aria-disabled={atStart ? 'true' : undefined}
              onClick={() => !atStart && go(index - 1)}
            >
              <span aria-hidden="true">←</span>
            </button>
            <button
              type="button"
              className="review-btn"
              aria-label="Đánh giá tiếp theo"
              aria-disabled={atEnd ? 'true' : undefined}
              onClick={() => !atEnd && go(index + 1)}
            >
              <span aria-hidden="true">→</span>
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
