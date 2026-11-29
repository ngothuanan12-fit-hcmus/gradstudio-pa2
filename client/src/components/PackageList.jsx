import { includedNames } from '../catalogue/showcase.js';
import { formatVND } from '../utils/money.js';

// One service's packages from the API (docs/api/02-catalogue.md): name, price, duration, edited photos and what is
// included. Shown beside the turntable's front photo, and in the plain list when a photo is missing.
export default function PackageList({ packages, extras }) {
  return (
    <ul className="price-packages">
      {packages.map((pack) => (
        <li key={pack.id}>
          <p className="price-name">
            {pack.name}: {formatVND(pack.price)}
            {pack.priceUnit ? `/${pack.priceUnit}` : ''}
          </p>
          <p className="price-detail">
            {[
              pack.durationMinutes ? `${pack.durationMinutes} phút` : null,
              pack.editedPhotos ? `${pack.editedPhotos} ảnh chỉnh` : null,
              pack.includes.length ? `Đã gồm: ${includedNames(pack, extras).join(', ')}` : null,
            ]
              .filter(Boolean)
              .join(' · ') || 'Chi tiết gói báo khi tư vấn.'}
          </p>
        </li>
      ))}
    </ul>
  );
}
