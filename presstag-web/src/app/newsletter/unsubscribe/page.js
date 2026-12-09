import UnsubscribeClient from './UnsubscribeClient';

export const metadata = {
  title: 'Unsubscribe',
  robots: { index: false, follow: false },
};

export default async function UnsubscribePage({ searchParams }) {
  const params = (await searchParams) || {};
  const token = String(params.token || '').trim();
  return (
    <div className="container mx-auto px-4 py-16 min-h-[50vh] max-w-xl">
      <h1 className="text-3xl font-bold text-gray-900 mb-4">Newsletter</h1>
      <UnsubscribeClient token={token} />
    </div>
  );
}
