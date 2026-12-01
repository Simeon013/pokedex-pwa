import { domMax, LazyMotion, MotionConfig } from 'framer-motion';
import { RouterProvider } from 'react-router';
import { useSettings } from '@/store/settings';
import { router } from './router';

export default function App() {
  const motion = useSettings((s) => s.motion);
  return (
    // LazyMotion + `m` : domMax inclut les animations de layout (layoutId partagé entre pages).
    <LazyMotion features={domMax} strict>
      <MotionConfig reducedMotion={motion === 'system' ? 'user' : motion === 'reduced' ? 'always' : 'never'}>
        <RouterProvider router={router} />
      </MotionConfig>
    </LazyMotion>
  );
}
