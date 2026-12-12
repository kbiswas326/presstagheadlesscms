// Picture rules for the text inside every TinyMCE editor. Without them a large
// picture kept its full saved width (often 1200px) and ran past the editor's
// right edge, so only part of it showed in the normal editor. Writing View
// already had these rules; now every editor uses them.
export const EDITOR_MEDIA_STYLE =
  ' img { max-width: 100%; height: auto; }' +
  ' figure, figure.image { display: block; max-width: 100%; margin: 1em 0; text-align: center; }' +
  ' figure figcaption { font-size: 0.9em; font-style: italic; color: #6b7280; margin-top: 0.5em; }' +
  ' video { max-width: 100%; height: auto; }';
