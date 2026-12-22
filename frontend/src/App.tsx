import { createBrowserRouter, Navigate, Outlet, RouterProvider } from 'react-router-dom';
import { MainLayout } from './components/layout/MainLayout';
import { EditorPage } from './editor/EditorPage';
import { LibraryPage } from './library/LibraryPage';
import { IS_PUBLIC } from './mode';
import { HomePage } from './pages/HomePage';
import { ArrangePage } from './tools/ArrangePage';
import { CompressPage } from './tools/CompressPage';
import { TOOLS } from './tools/list';
import { MergePage, PicturesToPdfPage } from './tools/MergePage';
import { AddPasswordPage, RemovePasswordPage } from './tools/PasswordPages';
import { PdfToPicturesPage } from './tools/PdfToPicturesPage';
import { SplitPage } from './tools/SplitPage';

const router = createBrowserRouter([
  {
    element: (
      <MainLayout>
        <Outlet />
      </MainLayout>
    ),
    children: [
      { path: '/', element: IS_PUBLIC ? <HomePage /> : <LibraryPage /> },
      { path: '/documents/:id', element: <EditorPage /> },
      { path: TOOLS.merge.path, element: <MergePage /> },
      { path: TOOLS.split.path, element: <SplitPage /> },
      { path: TOOLS.arrange.path, element: <ArrangePage /> },
      { path: TOOLS.compress.path, element: <CompressPage /> },
      { path: TOOLS.picturesToPdf.path, element: <PicturesToPdfPage /> },
      { path: TOOLS.pdfToPictures.path, element: <PdfToPicturesPage /> },
      { path: TOOLS.addPassword.path, element: <AddPasswordPage /> },
      { path: TOOLS.removePassword.path, element: <RemovePasswordPage /> },
      { path: '*', element: <Navigate to="/" replace /> },
    ],
  },
]);

export default function App() {
  return <RouterProvider router={router} />;
}
