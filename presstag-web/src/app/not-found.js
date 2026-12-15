// Shown for every address that has no page. Gives readers a way back in
// instead of a bare "This page could not be found".
import Link from 'next/link';

export const metadata = {
  title: 'Page not found',
  robots: { index: false, follow: true },
};

export default function NotFound() {
  return (
    <div className="min-h-[60vh] flex items-center justify-center px-4 py-16">
      <div className="max-w-xl text-center">
        <p className="text-sm font-semibold uppercase tracking-wider text-gray-500">404</p>
        <h1 className="mt-2 text-3xl md:text-4xl font-extrabold text-gray-900">We couldn&rsquo;t find that page</h1>
        <p className="mt-4 text-gray-600">
          The link may be old, or the story may have moved. Use the search in the menu, or start from the latest news.
        </p>
        <Link href="/" className="mt-6 inline-block font-semibold text-gray-900 underline underline-offset-4">
          Go to the home page
        </Link>
      </div>
    </div>
  );
}
