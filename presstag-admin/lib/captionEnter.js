// TinyMCE: pressing Enter inside a picture caption used to split the picture
// box, so the next paragraph was typed inside a second <figure> with an empty
// caption. On the site that text sat in a shadowed box under a caption bar
// that hid its last line. Here Enter in a caption leaves the picture instead:
// the cursor moves to the paragraph after it (a new one if there is none).
// Shift+Enter still makes a line break inside the caption.
export default function setupCaptionEnter(editor) {
  editor.on('keydown', (e) => {
    if (e.key !== 'Enter' || e.shiftKey || e.isComposing) return;
    const caption = editor.dom.getParent(editor.selection.getNode(), 'figcaption');
    if (!caption) return;
    const figure = editor.dom.getParent(caption, 'figure');
    if (!figure) return;
    e.preventDefault();
    editor.undoManager.transact(() => {
      let next = figure.nextElementSibling;
      const isEmptyP = next && next.nodeName === 'P' && !next.textContent.replace(/ /g, '').trim() && !next.querySelector('img,iframe,video');
      if (!isEmptyP) {
        next = editor.dom.create('p', {}, '<br data-mce-bogus="1">');
        editor.dom.insertAfter(next, figure);
      }
      editor.selection.setCursorLocation(next, 0);
      editor.selection.scrollIntoView(next);
    });
  });
}
