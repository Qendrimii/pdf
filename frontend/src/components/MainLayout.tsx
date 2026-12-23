import { Toaster } from 'react-hot-toast';
import { Outlet } from 'react-router-dom';
import { Header } from './Header';

const isPhone = window.innerWidth < 640;

export function MainLayout() {
  return (
    <div className="flex min-h-screen flex-col">
      <Header />
      <main className="flex-1">
        <Outlet />
      </main>
      <Toaster
        position={isPhone ? 'top-center' : 'bottom-right'} // On a phone the buttons are at the bottom.
        toastOptions={{ duration: 4000, style: { background: 'var(--color-brand-900)', color: '#fff' } }}
      />
    </div>
  );
}
