import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import './index.css';

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);

// Đăng ký Service Worker PWA (hỗ trợ cài đặt ứng dụng lên màn hình chính điện thoại & mở lại nhanh)
if (typeof window !== 'undefined' && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch(() => {
      // Bỏ qua an toàn trên môi trường không hỗ trợ Service Worker
    });
  });
}
