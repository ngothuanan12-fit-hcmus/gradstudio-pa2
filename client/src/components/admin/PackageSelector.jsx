import { useRef } from 'react';
import { formatVND } from '../../utils/money.js';
import DataState from '../DataState.jsx';

// Vertical single-select radio cards for real packages loaded from GET /api/services.
export default function PackageSelector({ servicesQuery, selectedPackageId, onSelect }) {
  const optionRefs = useRef([]);

  return (
    <DataState
      query={servicesQuery}
      isEmpty={(list) => !list || list.length === 0}
      emptyText="Studio chưa có gói chụp nào."
      loadingLabel="Đang tải các gói chụp…"
    >
      {(services) => {
        const items = services.flatMap((service) => (service.packages || []).map((pkg) => ({ service, pkg })));
        if (!items.length) {
          return <p className="empty">Studio chưa có gói chụp nào.</p>;
        }

        function handleKeyDown(event, idx) {
          let nextIdx = -1;
          if (event.key === 'ArrowDown' || event.key === 'ArrowRight') {
            nextIdx = (idx + 1) % items.length;
          } else if (event.key === 'ArrowUp' || event.key === 'ArrowLeft') {
            nextIdx = (idx - 1 + items.length) % items.length;
          }
          if (nextIdx < 0) return;
          event.preventDefault();
          const target = items[nextIdx];
          onSelect(target.service, target.pkg);
          optionRefs.current[nextIdx]?.focus();
        }

        const hasChecked = items.some(({ pkg }) => pkg.id === selectedPackageId);

        return (
          <div className="admin-pkg-list" role="radiogroup" aria-label="Chọn gói chụp">
            {items.map(({ service, pkg }, idx) => {
              const isSelected = pkg.id === selectedPackageId;
              const priceLabel = pkg.priceUnit ? `Từ ${formatVND(pkg.price)}/${pkg.priceUnit}` : formatVND(pkg.price);
              return (
                <button
                  key={pkg.id}
                  ref={(el) => {
                    optionRefs.current[idx] = el;
                  }}
                  type="button"
                  role="radio"
                  className={`admin-pkg-option${isSelected ? ' is-selected' : ''}`}
                  aria-checked={isSelected}
                  tabIndex={isSelected || (!hasChecked && idx === 0) ? 0 : -1}
                  onClick={() => onSelect(service, pkg)}
                  onKeyDown={(event) => handleKeyDown(event, idx)}
                >
                  <span className="admin-pkg-radio" aria-hidden="true" />
                  <span className="admin-pkg-info">
                    <span className="admin-pkg-name">{pkg.name}</span>
                    <span className="admin-pkg-price">{priceLabel}</span>
                  </span>
                </button>
              );
            })}
          </div>
        );
      }}
    </DataState>
  );
}
