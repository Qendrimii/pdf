import { createBrowserRouter, Outlet, RouterProvider } from 'react-router-dom';
import { MainLayout } from './components/layout/MainLayout';
import { EditorPage } from './editor/EditorPage';
import { LibraryPage } from './library/LibraryPage';
import { MergePage } from './pages/MergePage';
import { SplitPage } from './pages/SplitPage';

const router = createBrowserRouter([
  {
    element: (
      <MainLayout>
        <Outlet />
      </MainLayout>
    ),
    children: [
      { path: '/', element: <LibraryPage /> },
      { path: '/documents/:id', element: <EditorPage /> },
      { path: '/merge', element: <MergePage /> },
      { path: '/split', element: <SplitPage /> },
    ],
  },
]);

export default function App() {
  return <RouterProvider router={router} />;
}
