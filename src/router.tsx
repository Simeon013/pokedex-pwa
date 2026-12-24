import { createBrowserRouter } from 'react-router';
import Layout from './pages/Layout';
import NotFoundPage from './pages/NotFoundPage';

/**
 * Chaque page est un chunk séparé, chargé avant la navigation (`lazy` du routeur de données) :
 * pas d'écran de chargement intermédiaire, et la transition de page reste fluide.
 */
const page = (load: () => Promise<{ default: React.ComponentType }>) => async () => ({ Component: (await load()).default });

export const router = createBrowserRouter(
  [
    {
      element: <Layout />,
      children: [
        { index: true, lazy: page(() => import('./pages/HomePage')) },
        { path: 'pokedex', lazy: page(() => import('./pages/ListPage')) },
        { path: 'pokemon/:id', lazy: page(() => import('./pages/DetailPage')) },
        { path: 'collection', lazy: page(() => import('./pages/CollectionPage')) },
        { path: 'team', lazy: page(() => import('./pages/TeamPage')) },
        { path: 'quiz', lazy: page(() => import('./pages/QuizPage')) },
        { path: 'damage', lazy: page(() => import('./pages/DamagePage')) },
        { path: 'compare', lazy: page(() => import('./pages/ComparePage')) },
        { path: 'settings', lazy: page(() => import('./pages/SettingsPage')) },
        { path: 'present/:id', lazy: page(() => import('./pages/PresentPage')) },
        { path: '*', element: <NotFoundPage /> },
      ],
    },
  ],
  { basename: import.meta.env.BASE_URL.replace(/\/$/, '') || '/' },
);
