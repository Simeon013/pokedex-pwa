import { LazyMotion, MotionConfig } from 'framer-motion';
import { RouterProvider } from 'react-router';
import { useSettings } from '@/store/settings';
import { router } from './router';

const loadMotionFeatures = () => import('./motionFeatures').then((mod) => mod.default);

export default function App() {
  const motion = useSettings((s) => s.motion);
  return (
    // LazyMotion + `m` : domMax (animations de layout, layoutId partagé entre pages), chargé en différé.
    <LazyMotion features={loadMotionFeatures} strict>
      <MotionConfig reducedMotion={motion === 'system' ? 'user' : motion === 'reduced' ? 'always' : 'never'}>
        <RouterProvider router={router} />
      </MotionConfig>
    </LazyMotion>
  );
}
