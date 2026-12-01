import { formatVND } from './money.js';
import { vnDate } from './moment.js';

// Mirrors docs/api/05-bookings.md pricing rules: package price only (per person for class yearbook); extras cost 0đ.
export function computeDraftPricing(pkg, people) {
  if (!pkg) return null;
  const count = Math.max(1, Number.parseInt(people, 10) || 1);
  const baseLabel = pkg.priceUnit === 'người' ? `${pkg.name} (${count} người)` : pkg.name;
  const total = pkg.priceUnit === 'người' ? pkg.price * count : pkg.price;
  const items = [{ label: baseLabel, amount: total }];
  const deposit = Math.round(total * 0.3);
  const remainder = total - deposit;
  return { items, total, deposit, remainder };
}

export function formatPackageInfoMessage(service, pkg, allExtras = []) {
  const unit = pkg.priceUnit ? `/${pkg.priceUnit}` : '';
  const parts = [`Thông tin ${pkg.name}: ${formatVND(pkg.price)}${unit}`];
  if (pkg.durationMinutes) parts.push(`thời lượng ${pkg.durationMinutes} phút`);
  if (pkg.editedPhotos) parts.push(`${pkg.editedPhotos} ảnh chỉnh`);
  const included = (pkg.includes || []).map((id) => allExtras.find((e) => e.id === id)?.name).filter(Boolean);
  if (included.length) parts.push(`đã gồm ${included.join(', ')}`);
  const summary = service?.summary ? ` ${service.summary}` : '';
  return `${parts.join(', ')}.${summary}`;
}

export function formatQuoteMessage(pkg, people = 1) {
  if (pkg.priceUnit === 'người') {
    const count = Math.max(1, Number.parseInt(people, 10) || 1);
    if (count > 1) {
      const total = pkg.price * count;
      const deposit = Math.round(total * 0.3);
      const remainder = total - deposit;
      return `Báo giá ${pkg.name}: ${formatVND(pkg.price)}/${pkg.priceUnit} (ước tính ${count} người: ${formatVND(total)}). Cọc 30%: ${formatVND(deposit)}, còn lại: ${formatVND(remainder)} (tính theo số người chốt).`;
    }
    const unitDeposit = Math.round(pkg.price * 0.3);
    const unitRemainder = pkg.price - unitDeposit;
    return `Báo giá ${pkg.name}: ${formatVND(pkg.price)}/${pkg.priceUnit}. Cọc 30%: ${formatVND(unitDeposit)}/${pkg.priceUnit}, còn lại: ${formatVND(unitRemainder)}/${pkg.priceUnit} (nhân theo số người chốt).`;
  }
  const deposit = Math.round(pkg.price * 0.3);
  const remainder = pkg.price - deposit;
  return `Báo giá ${pkg.name}: ${formatVND(pkg.price)}. Cọc 30%: ${formatVND(deposit)}, còn lại: ${formatVND(remainder)}.`;
}

// Parses structured studio quote messages into card rows when present.
const QUOTE_RE = /^Báo giá ([^:]+): ([\d.]+đ)\. Cọc(?: 30%)?: ([\d.]+đ), còn lại:? ([\d.]+đ)\.?$/;
const QUOTE_PER_PERSON_EST_RE =
  /^Báo giá ([^:]+): ([\d.]+đ\/[^\s(]+) \(ước tính (\d+) người: ([\d.]+đ)\)\. Cọc(?: 30%)?: ([\d.]+đ), còn lại:? ([\d.]+đ) \(([^)]+)\)\.?$/;
const QUOTE_PER_PERSON_UNIT_RE =
  /^Báo giá ([^:]+): ([\d.]+đ\/[^\s.]+)\. Cọc(?: 30%)?: ([\d.]+đ\/[^\s,]+), còn lại:? ([\d.]+đ\/[^\s(]+) \(([^)]+)\)\.?$/;

export function parseQuoteMessage(text) {
  if (typeof text !== 'string') return null;
  const trimmed = text.trim();
  const estMatch = trimmed.match(QUOTE_PER_PERSON_EST_RE);
  if (estMatch) {
    return [
      ['Gói', estMatch[1].replace(/^Gói\s+/i, '').trim()],
      ['Đơn giá', estMatch[2]],
      [`Tạm tính (${estMatch[3]} người)`, estMatch[4]],
      ['Cọc 30%', estMatch[5]],
      ['Còn lại', estMatch[6]],
      ['Lưu ý', estMatch[7]],
    ];
  }
  const unitMatch = trimmed.match(QUOTE_PER_PERSON_UNIT_RE);
  if (unitMatch) {
    return [
      ['Gói', unitMatch[1].replace(/^Gói\s+/i, '').trim()],
      ['Đơn giá', unitMatch[2]],
      ['Cọc 30%', unitMatch[3]],
      ['Còn lại', unitMatch[4]],
      ['Lưu ý', unitMatch[5]],
    ];
  }
  const match = trimmed.match(QUOTE_RE);
  if (!match) return null;
  return [
    ['Gói', match[1].replace(/^Gói\s+/i, '').trim()],
    ['Giá', match[2]],
    ['Cọc 30%', match[3]],
    ['Còn lại', match[4]],
  ];
}

export function formatPriceListMessage(services = []) {
  const list = services
    .map((s) => `${s.name} từ ${formatVND(s.priceFrom)}${s.priceUnit ? `/${s.priceUnit}` : ''}`)
    .join('; ');
  return `Bảng giá tại GradStudio: ${list}. Giá booking là giá gói, kỷ yếu lớp tính theo số người. Dịch vụ thêm không tính tiền.`;
}

export function formatDepositPolicyMessage() {
  return 'Chính sách đặt cọc: Lịch chụp chỉ được giữ sau khi bạn cọc 30% thành công và studio kiểm tra lại lịch. 70% còn lại thanh toán sau khi chọn ảnh để nhận file hoàn chỉnh.';
}

export function formatInvoiceMessage(booking, paidTotal) {
  const totalText = formatVND(booking.pricing.total);
  const depositText = formatVND(booking.pricing.deposit);
  const paidText = formatVND(paidTotal);
  const remaining = Math.max(0, booking.pricing.total - paidTotal);
  const remainText = formatVND(remaining);
  const linkText = booking.fileLink ? ` Link ảnh: ${booking.fileLink}` : '';
  return `Hóa đơn booking ${booking.id} (${booking.packageName}, ngày ${vnDate(booking.date)}): Tổng ${totalText}, đã cọc ${depositText}, tổng đã thanh toán ${paidText}, còn lại ${remainText}.${linkText}`;
}

// Auto-detects matching service/package from request or customer messages.
export function detectIntentFromConversation(conv, services = []) {
  if (!conv || !services.length)
    return { service: services[0] || null, pkg: services[0]?.packages[0] || null, request: null };
  const msgs = conv.messages || [];
  const reqMsg = [...msgs].reverse().find((m) => m.kind === 'request' && m.request);
  if (reqMsg?.request) {
    const service = services.find((s) => s.id === reqMsg.request.serviceId) || services[0];
    const pkg =
      (reqMsg.request.packageId && service.packages.find((p) => p.id === reqMsg.request.packageId)) ||
      service.packages[0];
    return { service, pkg, request: reqMsg.request };
  }
  const combined = msgs
    .filter((m) => m.from === 'customer')
    .map((m) => m.text.toLowerCase())
    .join(' ');
  const keywords = [
    { id: 'ky-yeu', keys: ['kỷ yếu', 'cả lớp', 'lớp'] },
    { id: 'chan-dung', keys: ['chân dung', 'cv', 'hồ sơ'] },
    { id: 'tot-nghiep', keys: ['tốt nghiệp', 'premium', 'cử nhân'] },
  ];
  for (const item of keywords) {
    if (item.keys.some((kw) => combined.includes(kw))) {
      const service = services.find((s) => s.id === item.id);
      if (service) return { service, pkg: service.packages[0] || null, request: null };
    }
  }
  const fallback = services.find((s) => s.id === 'tot-nghiep') || services[0];
  return { service: fallback, pkg: fallback?.packages[0] || null, request: null };
}
