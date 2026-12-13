import { useEffect, useState } from 'react';
import { Link, Navigate, useSearchParams } from 'react-router';
import { api } from '../api/client.js';
import ErrorState from '../components/ErrorState.jsx';
import LoadingState from '../components/LoadingState.jsx';
import CustomerLayout from '../layouts/CustomerLayout.jsx';
import '../styles/schedule.css';

// Where VNPay sends the browser back (VNP_RETURN_URL, /thanh-toan/ket-qua, 06-payments.md). Its vnp_ parameters go to
// the server, which checks VNPay's signature and applies the result; nothing in the URL is believed here. Sending the
// same result again (a reload, the Back button, a second effect run) gets the same answer. Then the result page of that
// payment replaces this one, so the parameters leave the address bar.
export default function PaymentReturn() {
  const [params] = useSearchParams();
  const query = params.toString();
  const [attempt, setAttempt] = useState(0);
  const [state, setState] = useState({ status: 'loading', paymentId: null, error: null });

  useEffect(() => {
    const controller = new AbortController();
    const body = Object.fromEntries([...new URLSearchParams(query)].filter(([name]) => name.startsWith('vnp_')));
    setState({ status: 'loading', paymentId: null, error: null });
    api('/payments/vnpay/return', { method: 'POST', body, signal: controller.signal }).then(
      (answer) => setState({ status: 'ready', paymentId: answer.payment.id, error: null }),
      (error) => {
        if (!controller.signal.aborted) setState({ status: 'error', paymentId: null, error });
      },
    );
    return () => controller.abort();
  }, [query, attempt]);

  if (state.status === 'ready') return <Navigate to={`/thanh-toan/${state.paymentId}/ket-qua`} replace />;

  return (
    <CustomerLayout title="Kết quả thanh toán: GradStudio">
      <p className="back-link">
        <Link to="/lich-chup">‹ Lịch chụp của tôi</Link>
      </p>
      <h1 className="page-title">Kết quả thanh toán</h1>
      {state.status === 'loading' ? (
        <LoadingState label="Đang xác nhận kết quả với studio…" />
      ) : (
        <>
          <ErrorState error={state.error} onRetry={() => setAttempt((n) => n + 1)} />
          <p>
            Nếu tiền đã bị trừ mà chưa thấy ở <Link to="/lich-chup">Lịch chụp của tôi</Link>, hãy{' '}
            <Link to="/tu-van">nhắn cho studio</Link> để được đối soát.
          </p>
        </>
      )}
    </CustomerLayout>
  );
}
