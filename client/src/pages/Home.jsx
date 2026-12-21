import { useEffect, useState } from 'react';
import { useLocation } from 'react-router';
import useAuth from '../auth/useAuth.js';
import { showcase } from '../catalogue/showcase.js';
import Button from '../components/Button.jsx';
import DataState from '../components/DataState.jsx';
import ErrorState from '../components/ErrorState.jsx';
import PackageCarousel from '../components/PackageCarousel.jsx';
import PackageList from '../components/PackageList.jsx';
import ProcessSteps from '../components/ProcessSteps.jsx';
import ReviewSlider from '../components/ReviewSlider.jsx';
import Story from '../components/Story.jsx';
import useApi from '../hooks/useApi.js';
import CustomerLayout from '../layouts/CustomerLayout.jsx';
import '../styles/home.css';

// How a booking goes, in the brief's order (section 3). Page copy, not data: the slot is held only after the deposit.
const PROCESS = [
  { id: 'chat', title: 'Chat tư vấn', text: 'Nhắn studio ngay trên web để hỏi gói, concept và giá.' },
  {
    id: 'lich',
    title: 'Thống nhất giờ',
    text: 'Studio kiểm tra thợ chụp, makeup, phòng và đề xuất giờ trống. Bạn đồng ý ngay trong chat.',
  },
  {
    id: 'coc',
    title: 'Cọc để giữ lịch',
    text: 'Lịch chỉ được giữ khi bạn cọc 30% thành công và studio kiểm tra lại lịch.',
  },
  { id: 'chup', title: 'Buổi chụp', text: 'Ekip chuẩn bị theo checklist của từng loại buổi chụp.' },
  {
    id: 'anh',
    title: 'Chọn ảnh và nhận file',
    text: 'Chọn ảnh cần chỉnh, thanh toán 70% còn lại, nhận file khi hoàn tất.',
  },
];

// Names joined as Vietnamese lists them: "a", "a và b", "a, b và c".
function joinNames(names) {
  return names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')} và ${names.at(-1)}`;
}

// The services and their photos come from two requests; the packages section needs both.
function both(a, b) {
  if (a.status === 'error' || b.status === 'error') {
    return {
      status: 'error',
      data: null,
      error: a.error || b.error,
      retry: () => {
        if (a.status === 'error') a.retry();
        if (b.status === 'error') b.retry();
      },
    };
  }
  return { status: 'ready', data: a.data && b.data ? [a.data, b.data] : null };
}

// An extra's note from the API, split at its first sentence for the card: what it is for above, the rest (the price
// line) below, so the two cards line up. The words are the API's, unchanged.
function splitNote(note) {
  const end = note.indexOf('. ');
  return end < 0 ? [note, ''] : [note.slice(0, end + 1), note.slice(end + 2)];
}

// Step G1: the studio's home and catalogue, for visitors. Every package, price, extra, photo and review comes from
// the API (docs/api/02-catalogue.md): one request each, each part with its loading, error and empty states.
export default function Home() {
  const auth = useAuth();
  const services = useApi('/services');
  const extras = useApi('/extras');
  const photos = useApi('/photos');
  const reviews = useApi('/reviews');
  const catalogue = both(services, photos);
  const cards = catalogue.data ? showcase(...catalogue.data) : null;

  // One error and one Thử lại for the whole page (the PA#3 marking took points for a Retry in every part). The parts
  // that failed say one line each; the button retries every request that failed, without a page reload. While the
  // retry is out the block stays, so the focus stays on its button; it goes once every part has loaded.
  const parts = [
    { name: 'gói chụp', queries: [services, photos] },
    { name: 'dịch vụ thêm', queries: [extras] },
    { name: 'đánh giá', queries: [reviews] },
  ];
  const failed = parts.filter((p) => p.queries.some((q) => q.status === 'error'));
  const loading = parts.some((p) => p.queries.some((q) => q.status === 'loading'));
  const [retrying, setRetrying] = useState(null);
  const shownError = failed.length
    ? { error: failed[0].queries.find((q) => q.status === 'error').error, names: failed.map((p) => p.name) }
    : retrying && loading
      ? retrying
      : null;
  function retryAll() {
    setRetrying(shownError);
    for (const part of failed) for (const q of part.queries) if (q.status === 'error') q.retry();
  }
  const { hash } = useLocation();
  const ready = Boolean(cards);

  // A link such as /#goi-chup from another page (the footer's) opens this page before the packages and the story
  // above them have loaded, so the browser's own jump lands too high. Once they are in, go to the section again.
  useEffect(() => {
    if (!hash || !ready) return undefined;
    const frame = requestAnimationFrame(() => document.getElementById(hash.slice(1))?.scrollIntoView());
    return () => cancelAnimationFrame(frame);
  }, [hash, ready]);

  return (
    <CustomerLayout wide>
      <Story packages={cards} failed={catalogue.status === 'error'} />

      {shownError ? (
        <div className="home-section home-load-error">
          <ErrorState error={shownError.error} onRetry={retryAll} busy={!failed.length}>
            <p>Chưa tải được {joinNames(shownError.names)}.</p>
          </ErrorState>
        </div>
      ) : null}

      <section className="home-section" id="goi-chup" aria-labelledby="goi-chup-title">
        <h2 className="section-heading" id="goi-chup-title">
          Chọn buổi chụp của bạn
        </h2>
        <p>Cần makeup, thuê áo, hay muốn chụp kiểu không có trong các gói này, bạn hỏi studio trong chat.</p>
        <DataState
          query={catalogue}
          isEmpty={([list]) => list.length === 0}
          emptyText="Studio chưa có gói chụp nào để hiển thị."
          loadingLabel="Đang tải các gói chụp…"
          errorNote="Chưa tải được gói chụp. Bấm Thử lại ở thông báo phía trên."
        >
          {() => (
            <>
              {/* Each package's details sit beside its photo on the turntable. Without a photo for every service,
                  a plain list shows the same details. The photos' sources are named in PROTOTYPE.md. */}
              {cards.every((c) => c.photo) ? (
                <PackageCarousel items={cards} extras={extras.data} />
              ) : (
                <ul className="price-list">
                  {cards.map((card) => (
                    <li key={card.id}>
                      <h3 className="price-service">{card.name}</h3>
                      <PackageList packages={card.packages} extras={extras.data} />
                    </li>
                  ))}
                </ul>
              )}
            </>
          )}
        </DataState>
        <p className="home-note">
          Giá booking là giá gói, kỷ yếu lớp tính theo số người. Dịch vụ thêm không tính tiền.
        </p>
      </section>

      <section className="home-section" id="dich-vu-them" aria-labelledby="dich-vu-them-title">
        <h2 className="section-heading" id="dich-vu-them-title">
          Dịch vụ thêm
        </h2>
        <p>Chọn khi gửi yêu cầu đặt lịch để studio chuẩn bị. Dịch vụ thêm không tính tiền: giá booking là giá gói.</p>
        <DataState
          query={extras}
          emptyText="Hiện chưa có dịch vụ thêm."
          loadingLabel="Đang tải dịch vụ thêm…"
          errorNote="Chưa tải được dịch vụ thêm. Bấm Thử lại ở thông báo phía trên."
        >
          {(list) => (
            <ul className="extra-list">
              {/* Each card: a backdrop drawn in CSS (no photo: none is licensed for these), the words on frosted
                  glass over its lower part. */}
              {list.map((extra) => (
                <li key={extra.id} className="extra-card" data-kind={extra.kind}>
                  <span className="extra-art" aria-hidden="true" />
                  <div className="extra-glass">
                    <div className="extra-main">
                      <span className="extra-dot" aria-hidden="true" />
                      <h3 className="extra-name">{extra.name}</h3>
                      <p>{splitNote(extra.note)[0]}</p>
                    </div>
                    <div className="extra-more">
                      {extra.models.length ? (
                        <ul className="model-list">
                          {extra.models.map((model) => (
                            <li key={model.id}>
                              {model.name}: size {model.sizes.join(', ')}
                            </li>
                          ))}
                        </ul>
                      ) : null}
                      {splitNote(extra.note)[1] ? <p className="extra-aside">{splitNote(extra.note)[1]}</p> : null}
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </DataState>
      </section>

      <section className="home-section" aria-labelledby="quy-trinh-title">
        <h2 className="section-heading" id="quy-trinh-title">
          Từ một tin nhắn đến bộ ảnh hoàn chỉnh
        </h2>
        <ProcessSteps steps={PROCESS} />
      </section>

      <section className="home-section review-section" id="danh-gia" aria-labelledby="danh-gia-title">
        {/* Decoration only: students in a classroom (Pexels, named in PROTOTYPE.md), blurred in the file itself so
            no one can be recognised or taken for a reviewer, then dimmed. */}
        <img
          className="review-bg"
          src="/photos/hoc-sinh-mo-800.webp"
          srcSet="/photos/hoc-sinh-mo-800.webp 800w, /photos/hoc-sinh-mo-1600.webp 1600w"
          sizes="100vw"
          alt=""
          aria-hidden="true"
          loading="lazy"
        />
        <h2 className="section-heading" id="danh-gia-title">
          Khách đã chụp nói gì
        </h2>
        <DataState
          query={reviews}
          emptyText="Chưa có đánh giá nào."
          loadingLabel="Đang tải đánh giá…"
          errorNote="Chưa tải được đánh giá. Bấm Thử lại ở thông báo phía trên."
        >
          {(list) => (
            <ReviewSlider reviews={list} serviceName={(id) => services.data?.find((s) => s.id === id)?.name || ''} />
          )}
        </DataState>
      </section>

      <section className="home-section chat-section" id="chat" aria-labelledby="hoi-studio-title">
        <h2 className="section-heading" id="hoi-studio-title">
          Nhắn cho studio
        </h2>
        <p>
          Kể studio bạn muốn chụp gì, ngày nào, đi mấy người. Studio xem lịch thợ chụp, makeup và phòng rồi trả lời
          trong chat.
        </p>
        <ul className="tell-list">
          <li>Buổi chụp gì: kỷ yếu lớp, tốt nghiệp hay chân dung CV</li>
          <li>Ngày bạn muốn chụp</li>
          <li>Đi mấy người</li>
          <li>Có cần makeup hay thuê áo không</li>
        </ul>
        {auth.status === 'signed-in' && auth.user.role === 'customer' ? (
          <p>
            <Button to="/tu-van">Mở hội thoại với studio</Button>
          </p>
        ) : auth.status === 'signed-in' ? null : (
          <p>
            <Button to="/dang-nhap" state={{ from: '/tu-van' }}>
              Đăng nhập để chat với studio
            </Button>
          </p>
        )}
      </section>
    </CustomerLayout>
  );
}
