// 02-catalogue.md on the server: the services, extras, sample photos, reviews and opening hours a visitor reads before
// signing in. Each test starts from a fresh seed; the values expected are those of the contract's examples.
import assert from 'node:assert/strict';
import { after, beforeEach, test } from 'node:test';
import { seed } from '../src/db/seed.js';
import { api, DEMO, login, startServer } from './helpers.js';

const server = await startServer();

beforeEach(async () => {
  await seed(server.pool);
});
after(async () => {
  await server.close();
});

const SERVICES = [
  {
    id: 'ky-yeu',
    name: 'Kỷ yếu lớp',
    summary: 'Đặt lịch cho cả lớp ngay để lưu lại những khoảnh khắc đáng nhớ cùng nhau.',
    priceFrom: 350000,
    priceUnit: 'người',
    packages: [
      {
        id: 'ky-yeu-lop',
        name: 'Gói Kỷ yếu lớp',
        price: 350000,
        priceUnit: 'người',
        durationMinutes: 240,
        editedPhotos: 60,
        includes: [],
      },
    ],
  },
  {
    id: 'tot-nghiep',
    name: 'Tốt nghiệp',
    summary: 'Chụp ảnh tốt nghiệp cho riêng bạn hoặc nhóm bạn thân, để nhớ mãi ngày ra trường.',
    priceFrom: 1800000,
    priceUnit: null,
    packages: [
      {
        id: 'tot-nghiep-premium',
        name: 'Gói Tốt nghiệp Premium',
        price: 1800000,
        priceUnit: null,
        durationMinutes: 120,
        editedPhotos: 30,
        includes: ['makeup'],
      },
    ],
  },
  {
    id: 'chan-dung',
    name: 'Chân dung/CV',
    summary: 'Đặt lịch chụp chân dung chỉn chu cho CV và hồ sơ xin việc của bạn.',
    priceFrom: 690000,
    priceUnit: null,
    packages: [
      {
        id: 'chan-dung-cv',
        name: 'Gói Chân dung/CV',
        price: 690000,
        priceUnit: null,
        durationMinutes: 60,
        editedPhotos: 10,
        includes: [],
      },
    ],
  },
];

const EXTRAS = [
  {
    id: 'makeup',
    name: 'Makeup',
    kind: 'makeup',
    note: 'Ghi vào yêu cầu để studio xếp thợ makeup. Không tính thêm tiền: giá booking là giá gói.',
    models: [],
  },
  {
    id: 'trang-phuc',
    name: 'Thuê trang phục',
    kind: 'costume',
    note: 'Chọn mẫu và size để studio chuẩn bị trang phục. Không tính thêm tiền: giá booking là giá gói.',
    models: [
      {
        id: 'ao-cu-nhan',
        name: 'Áo cử nhân',
        sizes: ['S', 'M', 'L', 'XL'],
      },
      {
        id: 'ao-dai-trang',
        name: 'Áo dài trắng',
        sizes: ['S', 'M', 'L'],
      },
    ],
  },
];

const PHOTOS = [
  {
    id: 'p-ky-yeu',
    serviceId: 'ky-yeu',
    src: '/photos/ky-yeu-1350.webp',
    srcSmall: '/photos/ky-yeu-640.webp',
    smallWidth: 640,
    width: 1350,
    height: 900,
    alt: 'Cả lớp áo trắng giơ máy bay giấy trước bàn trong phòng học treo bóng bay',
    credit: {
      author: 'Nguyễn Tiến Thịnh',
      source: 'Pexels',
      url: 'https://www.pexels.com/photo/36985960/',
      licence: 'Pexels License',
    },
  },
  {
    id: 'p-tot-nghiep',
    serviceId: 'tot-nghiep',
    src: '/photos/tot-nghiep-900.webp',
    srcSmall: '/photos/tot-nghiep-480.webp',
    smallWidth: 480,
    width: 900,
    height: 1350,
    alt: 'Nữ sinh mặc áo cử nhân ôm bó hoa trước bậc thềm sân trường',
    credit: {
      author: 'Hưng Nguyễn',
      source: 'Unsplash',
      url: 'https://unsplash.com/photos/ILJfgW9YbcI',
      licence: 'Unsplash License',
    },
  },
  {
    id: 'p-chan-dung',
    serviceId: 'chan-dung',
    src: '/photos/chan-dung-900.webp',
    srcSmall: '/photos/chan-dung-480.webp',
    smallWidth: 480,
    width: 900,
    height: 1125,
    alt: 'Chân dung nam thanh niên tóc xoăn, áo sơ mi xám, trên nền xanh lá',
    credit: {
      author: 'Darion Dewhirst',
      source: 'Unsplash',
      url: 'https://unsplash.com/photos/KDF7-23mAU8',
      licence: 'Unsplash License',
    },
  },
];

const REVIEWS = [
  {
    id: 'rv-1',
    customerName: 'Lê Gia Bảo',
    serviceId: 'tot-nghiep',
    rating: 5,
    text: 'Ảnh chỉnh kỹ, nhận file đúng hẹn. Studio báo lịch rõ ràng từ đầu.',
    date: '2026-10-16',
  },
  {
    id: 'rv-2',
    customerName: 'Phạm Quỳnh Như',
    serviceId: 'ky-yeu',
    rating: 5,
    text: 'Lớp đông mà studio sắp xếp trang phục và lịch makeup gọn gàng, cả lớp ai cũng có ảnh đẹp.',
    date: '2026-09-28',
  },
  {
    id: 'rv-3',
    customerName: 'Đỗ Minh Khôi',
    serviceId: 'chan-dung',
    rating: 4,
    text: 'Buổi chụp nhanh, được hướng dẫn tạo dáng. Ảnh CV dùng được ngay.',
    date: '2026-09-10',
  },
];

const DAY = { open: '08:00', close: '18:00' };
const WEEK = { mon: DAY, tue: DAY, wed: DAY, thu: DAY, fri: DAY, sat: DAY, sun: DAY };
const ROUTES = ['/api/services', '/api/extras', '/api/photos', '/api/reviews', '/api/opening-hours'];

const sql = (text, values) => server.pool.query(text, values);
// A GET that must succeed, answering its body.
const get = async (path, options) => {
  const res = await api(server, 'GET', path, options);
  assert.equal(res.status, 200, `GET ${path}: ${res.status} ${res.text}`);
  return res.body;
};
const ids = (list) => list.map((item) => item.id);
const addReview = (id, date, position) =>
  sql(
    `INSERT INTO reviews (id, customer_name, service_id, rating, text, date, position)
     VALUES ($1, 'Khách mới', 'ky-yeu', 4, 'Ổn.', $2, $3)`,
    [id, date, position],
  );

test('Catalogue the services with their packages are the contract’s, field for field', async () => {
  assert.deepEqual(await get('/api/services'), SERVICES);
});

test('Catalogue the extras carry their costume models and sizes', async () => {
  assert.deepEqual(await get('/api/extras'), EXTRAS);
});

test('Catalogue photos: all of them, and those of each service', async () => {
  assert.deepEqual(await get('/api/photos'), PHOTOS);
  for (const { id } of SERVICES) {
    assert.deepEqual(
      await get(`/api/photos?serviceId=${id}`),
      PHOTOS.filter((photo) => photo.serviceId === id),
    );
  }
});

test('Catalogue reviews come newest first, with their date as written', async () => {
  assert.deepEqual(await get('/api/reviews'), REVIEWS);
  // Newer than every other, but last in the data.
  await addReview('rv-new', '2026-10-20', 10);
  const reviews = await get('/api/reviews');
  assert.deepEqual(ids(reviews), ['rv-new', 'rv-1', 'rv-2', 'rv-3']);
  assert.equal(reviews[0].date, '2026-10-20');
});

test('Catalogue services and packages keep the home page’s order after rows change', async () => {
  // Two more packages: ordering by id, name or price, either way round, gives another list.
  await sql(
    `INSERT INTO packages (id, service_id, name, price, price_unit, duration_minutes, edited_photos, includes, position)
     VALUES ('a-goi-hai', 'tot-nghiep', 'Gói Bổ sung', 2500000, NULL, 60, 10, '{}', 1),
            ('z-goi-ba', 'tot-nghiep', 'Gói Cuối', 2000000, NULL, 60, 10, '{}', 2)`,
  );
  // An updated row moves to the end of the table.
  await sql("UPDATE services SET name = name WHERE id = 'ky-yeu'");
  await sql("UPDATE packages SET name = name WHERE id = 'tot-nghiep-premium'");
  const services = await get('/api/services');
  assert.deepEqual(ids(services), ['ky-yeu', 'tot-nghiep', 'chan-dung']);
  assert.deepEqual(ids(services[1].packages), ['tot-nghiep-premium', 'a-goi-hai', 'z-goi-ba']);
});

test('Catalogue extras and photos keep the order of the data after rows change', async () => {
  await sql("UPDATE photos SET alt = alt WHERE id = 'p-ky-yeu'");
  assert.deepEqual(ids(await get('/api/photos')), ids(PHOTOS));
  // The costume first, though its id sorts after the make-up's.
  await sql("UPDATE extras SET position = 5 WHERE id = 'makeup'");
  assert.deepEqual(ids(await get('/api/extras')), ['trang-phuc', 'makeup']);
});

test('Catalogue opening hours are those kept in the settings, and only those', async () => {
  assert.deepEqual(await get('/api/opening-hours'), { days: WEEK, exceptions: [] });
  const days = { ...WEEK, sat: { open: '09:00', close: '12:00' }, sun: null };
  const exceptions = [{ date: '2026-12-25', name: 'Nghỉ', closed: true }];
  await sql('UPDATE settings SET opening_hours = $1, exceptions = $2 WHERE id = 1', [
    JSON.stringify(days),
    JSON.stringify(exceptions),
  ]);
  assert.deepEqual(await get('/api/opening-hours'), { days, exceptions });
});

test('Catalogue every route answers a visitor, any role and a token the API does not accept alike', async () => {
  const headers = [{}, { authorization: 'Bearer khong-phai-token' }, { authorization: 'Basic abc' }];
  for (const name of DEMO) headers.push({ authorization: `Bearer ${await login(server, name)}` });
  for (const path of ROUTES) {
    const visitor = await get(path);
    for (const sent of headers) assert.deepEqual(await get(path, { headers: sent }), visitor);
  }
});

test('Catalogue a list with nothing in it is an empty list', async () => {
  await sql('DELETE FROM reviews');
  await sql("DELETE FROM photos WHERE service_id = 'chan-dung'");
  assert.deepEqual(await get('/api/reviews'), []);
  assert.deepEqual(await get('/api/photos?serviceId=chan-dung'), []);
  assert.deepEqual(ids(await get('/api/photos?serviceId=ky-yeu')), ['p-ky-yeu']);
});

test('Catalogue reviews of the same date keep the order of the data', async () => {
  // Ordering by id, either way round, gives another list; the first one is then moved to the end of the table.
  await addReview('rv-8', '2026-10-20', 10);
  await addReview('rv-9', '2026-10-20', 11);
  await addReview('rv-7', '2026-10-20', 12);
  await sql("UPDATE reviews SET text = text WHERE id = 'rv-8'");
  for (let turn = 0; turn < 3; turn += 1) {
    assert.deepEqual(ids(await get('/api/reviews')), ['rv-8', 'rv-9', 'rv-7', 'rv-1', 'rv-2', 'rv-3']);
  }
});

test('Catalogue many requests leave no database connection behind', { timeout: 20000 }, async () => {
  const paths = [...ROUTES, '/api/photos?serviceId=dam-cuoi'];
  const answers = await Promise.all(Array.from({ length: 30 }, (_, i) => api(server, 'GET', paths[i % paths.length])));
  assert.deepEqual(
    answers.map((res) => res.status),
    Array.from({ length: 30 }, (_, i) => (paths[i % paths.length].includes('dam-cuoi') ? 400 : 200)),
  );
  assert.equal(server.pool.waitingCount, 0);
  assert.equal(server.pool.idleCount, server.pool.totalCount);
});
