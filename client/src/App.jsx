import { Navigate, Route, Routes } from 'react-router';
import RequireRole from './auth/RequireRole.jsx';
import AuthLayout from './layouts/AuthLayout.jsx';
import ChatPages from './layouts/ChatPages.jsx';
import CongViec from './pages/CongViec.jsx';
import Conversation from './pages/Conversation.jsx';
import Conversations from './pages/Conversations.jsx';
import Gallery from './pages/Gallery.jsx';
import Home from './pages/Home.jsx';
import LichChup from './pages/LichChup.jsx';
import NotFound from './pages/NotFound.jsx';
import PaymentGateway from './pages/PaymentGateway.jsx';
import PaymentResult from './pages/PaymentResult.jsx';
import PaymentReturn from './pages/PaymentReturn.jsx';
import QuanLy from './pages/QuanLy.jsx';
import QuanLyBookingDetail from './pages/QuanLyBookingDetail.jsx';
import QuanLyBookings from './pages/QuanLyBookings.jsx';
import QuanTri from './pages/QuanTri.jsx';
import QuanTriAdmin from './pages/QuanTriAdmin.jsx';
import QuanTriGio from './pages/QuanTriGio.jsx';
import SignIn from './pages/SignIn.jsx';
import SignUp from './pages/SignUp.jsx';

// Every screen has its own path, opened directly or after a reload. The paths are listed in FRONTEND.md, section 4.
// A protected screen sits inside RequireRole with the roles that may open it.
export default function App() {
  return (
    <Routes>
      <Route path="/" element={<Home />} />
      {/* One frame around both forms, so it stays put when the user goes from one to the other. */}
      <Route element={<AuthLayout />}>
        <Route path="/dang-nhap" element={<SignIn />} />
        <Route path="/dang-ky" element={<SignUp />} />
      </Route>
      {/* One frame around the customer's chat pages, so an unfinished booking request stays from one to the next. */}
      <Route element={<ChatPages />}>
        <Route
          path="/tu-van"
          element={
            <RequireRole roles={['customer']}>
              <Conversations />
            </RequireRole>
          }
        />
        <Route
          path="/tu-van/moi"
          element={
            <RequireRole roles={['customer']}>
              <Conversations view="new" />
            </RequireRole>
          }
        />
        <Route
          path="/tu-van/:id"
          element={
            <RequireRole roles={['customer']}>
              <Conversation />
            </RequireRole>
          }
        />
      </Route>
      <Route
        path="/lich-chup"
        element={
          <RequireRole roles={['customer']}>
            <LichChup />
          </RequireRole>
        }
      />
      <Route
        path="/lich-chup/:id/anh"
        element={
          <RequireRole roles={['customer']}>
            <Gallery />
          </RequireRole>
        }
      />
      <Route
        path="/thanh-toan/ket-qua"
        element={
          <RequireRole roles={['customer']}>
            <PaymentReturn />
          </RequireRole>
        }
      />
      <Route
        path="/thanh-toan/:paymentId"
        element={
          <RequireRole roles={['customer']}>
            <PaymentGateway />
          </RequireRole>
        }
      />
      <Route
        path="/thanh-toan/:paymentId/ket-qua"
        element={
          <RequireRole roles={['customer']}>
            <PaymentResult />
          </RequireRole>
        }
      />
      <Route
        path="/quan-ly"
        element={
          <RequireRole roles={['admin']}>
            <QuanLy />
          </RequireRole>
        }
      />
      <Route
        path="/quan-ly/hoi-thoai/:id"
        element={
          <RequireRole roles={['admin']}>
            <QuanLy />
          </RequireRole>
        }
      />
      <Route
        path="/quan-ly/booking"
        element={
          <RequireRole roles={['admin']}>
            <QuanLyBookings />
          </RequireRole>
        }
      />
      <Route
        path="/quan-ly/booking/:id"
        element={
          <RequireRole roles={['admin']}>
            <QuanLyBookingDetail />
          </RequireRole>
        }
      />
      <Route
        path="/cong-viec"
        element={
          <RequireRole roles={['staff']}>
            <CongViec />
          </RequireRole>
        }
      />
      <Route
        path="/quan-tri"
        element={
          <RequireRole roles={['superadmin']}>
            <QuanTri />
          </RequireRole>
        }
      >
        <Route index element={<Navigate to="admin" replace />} />
        <Route path="admin" element={<QuanTriAdmin />} />
        <Route path="gio-nhac-lich" element={<QuanTriGio />} />
      </Route>
      <Route path="*" element={<NotFound />} />
    </Routes>
  );
}
