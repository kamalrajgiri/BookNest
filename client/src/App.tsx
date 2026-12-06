import { useEffect } from 'react';
import {
  BrowserRouter,
  Routes,
  Route,
} from 'react-router-dom';
import './App.css'
import Home from './pages/Home';
import AppLoadingScreen from './components/common/AppLoadingScreen';

import { useAppDispatch, useAppSelector } from './store/hooks';
import { initializeAuth } from './features/auth/authSlice';

import Login from './pages/Login';
import Register from './pages/Register';
import Unauthorized from './pages/Unauthorized';
import ProtectedRoute from './components/common/ProtectedRoute';
import AppLayout from './components/layout/AppLayout';
import { UIProvider } from './context/UIContext';

import Books from './pages/Books';
import BookDetails from './pages/BookDetails';
import Cart from './pages/Cart';
import Wishlist from './pages/Wishlist';
import OrderConfirmation from './pages/OrderConfirmation';
import Orders from './pages/Orders';
import PaymentReturn from './pages/PaymentReturn';
import AdminDashboard from './pages/AdminDashboard';
import { GoogleOAuthProvider } from '@react-oauth/google';
import { fetchWishlist } from './features/wishlist/wishlistSlice';
import VerifyEmail from './pages/VerifyEmail';

function NotificationsPage() {
  return <>
    <h1>My Notifications</h1>
    <p>No notifications currently. </p>
  </>;
}



function AppContent() {
  const dispatch = useAppDispatch();
  const { user, status } = useAppSelector((state) => state.auth);

  useEffect(() => {
    dispatch(initializeAuth());
  }, [dispatch]);


  useEffect(() => {
    if (status === 'authenticated' && user?.role === 'customer') {
      dispatch(fetchWishlist());
    }

  }, [status, user?.role, dispatch]);
  if (status === 'idle' || status === 'loading') {
    return <AppLoadingScreen />;
  }

  return (
    <Routes>
      <Route element={<AppLayout />}>
        <Route path="/" element={<Home />} />
        <Route path="/books" element={<Books />} />
        <Route path="/books/:id" element={<BookDetails />} />
        <Route path="/login" element={<Login />} />
        <Route path="/verify-email" element={<VerifyEmail />} />
        <Route path="/register" element={<Register />} />
        <Route path="/unauthorized" element={<Unauthorized />} />

        <Route element={<ProtectedRoute allowedRoles={['customer']} />}>
          <Route path="/cart" element={<Cart />} />
          <Route path="/wishlist" element={<Wishlist />} />
          <Route path="/orders" element={<Orders />} />
          <Route path="/orders/:id" element={<OrderConfirmation />} />
          <Route path="/payment/return" element={<PaymentReturn />} />
          <Route path="/notifications" element={<NotificationsPage />} />
        </Route>

        <Route element={<ProtectedRoute allowedRoles={['admin']} />}>
          <Route path="/admin" element={<AdminDashboard />} />
        </Route>

        <Route path="*" element={<h1>404 - Page Not Found</h1>} />
      </Route>
    </Routes>
  );
}

function App() {
  const googleClientId = import.meta.env.VITE_GOOGLE_CLIENT_ID;

  return (
    <GoogleOAuthProvider clientId={googleClientId}>
      <BrowserRouter>
        <UIProvider>
          <AppContent />
        </UIProvider>
      </BrowserRouter>
    </GoogleOAuthProvider>
  );
}

export default App;
