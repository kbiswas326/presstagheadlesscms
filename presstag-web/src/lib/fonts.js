// One Inter font for the whole site. Pages used to create their own copy,
// which added an extra render-blocking stylesheet to article pages.
import { Inter } from 'next/font/google';

export const inter = Inter({
  subsets: ['latin'],
  display: 'swap',
  variable: '--font-inter',
});
