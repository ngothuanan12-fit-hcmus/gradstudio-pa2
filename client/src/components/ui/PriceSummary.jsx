import { formatVND } from '../../utils/money.js';

// Reusable breakdown of package price, deposit (30%), and remainder (70%). Extras add no fee per PO decision.
export default function PriceSummary({
  pricing,
  referenceOnly = false,
  priceUnit = null,
  unitPrice = null,
  people = 1,
}) {
  if (referenceOnly && typeof unitPrice === 'number') {
    const count = Math.max(1, Number.parseInt(people, 10) || 1);
    const unitSuffix = priceUnit ? `/${priceUnit}` : '';

    if (count > 1 && priceUnit === 'người') {
      const total = unitPrice * count;
      const deposit = Math.round(total * 0.3);
      const remainder = total - deposit;
      return (
        <div className="price-summary-box">
          <dl className="price-summary-list">
            <div className="price-summary-row">
              <dt>Đơn giá</dt>
              <dd>
                {formatVND(unitPrice)}
                {unitSuffix}
              </dd>
            </div>
            <div className="price-summary-row">
              <dt>Số người (tạm tính)</dt>
              <dd>{count} người</dd>
            </div>
            <div className="price-summary-row is-sep">
              <dt>Tổng ước tính</dt>
              <dd>{formatVND(total)}</dd>
            </div>
            <div className="price-summary-row">
              <dt>Cọc 30%</dt>
              <dd>{formatVND(deposit)}</dd>
            </div>
            <div className="price-summary-row is-remainder">
              <dt>Còn lại</dt>
              <dd className="price-accent">{formatVND(remainder)}</dd>
            </div>
          </dl>
          <p className="price-summary-note">Tính theo số người chốt khi tạo booking. Dịch vụ thêm không tính tiền.</p>
        </div>
      );
    }

    const unitDeposit = Math.round(unitPrice * 0.3);
    const unitRemainder = unitPrice - unitDeposit;
    return (
      <div className="price-summary-box">
        <dl className="price-summary-list">
          <div className="price-summary-row">
            <dt>Đơn giá</dt>
            <dd>
              {formatVND(unitPrice)}
              {unitSuffix}
            </dd>
          </div>
          <div className="price-summary-row">
            <dt>Cách tính</dt>
            <dd>{formatVND(unitPrice)} × số người</dd>
          </div>
          <div className="price-summary-row is-sep">
            <dt>Cọc 30%</dt>
            <dd>
              {formatVND(unitDeposit)}
              {unitSuffix}
            </dd>
          </div>
          <div className="price-summary-row is-remainder">
            <dt>Còn lại</dt>
            <dd className="price-accent">
              {formatVND(unitRemainder)}
              {unitSuffix}
            </dd>
          </div>
        </dl>
        <p className="price-summary-note">
          Tổng tiền nhân theo số người chốt khi tạo booking. Dịch vụ thêm không tính tiền.
        </p>
      </div>
    );
  }

  if (!pricing) return null;

  return (
    <div className="price-summary-box">
      <dl className="price-summary-list">
        {pricing.items?.map((item) => (
          <div className="price-summary-row" key={item.label}>
            <dt>{item.label}</dt>
            <dd>{typeof item.amount === 'number' ? formatVND(item.amount) : '—'}</dd>
          </div>
        ))}
        <div className="price-summary-row is-sep">
          <dt>Tổng cộng</dt>
          <dd>{formatVND(pricing.total)}</dd>
        </div>
        <div className="price-summary-row">
          <dt>Cọc 30%</dt>
          <dd>{formatVND(pricing.deposit)}</dd>
        </div>
        <div className="price-summary-row is-remainder">
          <dt>Còn lại</dt>
          <dd className="price-accent">{formatVND(pricing.remainder)}</dd>
        </div>
      </dl>
    </div>
  );
}
