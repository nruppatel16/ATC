import dynamic from 'next/dynamic';

// Dynamically import the map component to avoid SSR issues
const GroundMapYYZ = dynamic(() => import('@/components/GroundMapYYZ'), {
  ssr: false,
  loading: () => <div className="page-loading"><div className="spinner" /></div>
});

export const metadata = { title: 'Ground Ops — YYZ' };

export default function GroundPage() {
  return <GroundMapYYZ airport="CYYZ" />;
}
