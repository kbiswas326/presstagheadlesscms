// Fonts for the site templates. Every template uses Classic's Inter; only
// Magazine adds Newsreader for its headlines and reading text. Next hosts it
// itself and does not preload it, so only Magazine sites ever download it.
import { Newsreader } from 'next/font/google';

export const newsreader = Newsreader({
  subsets: ['latin'],
  style: ['normal', 'italic'],
  display: 'swap',
  preload: false,
  variable: '--font-newsreader',
});

export const THEME_FONT_VARIABLES = {
  magazine: newsreader.variable,
};
