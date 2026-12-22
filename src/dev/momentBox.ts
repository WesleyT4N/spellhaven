// The text box a moment's or a recording's code is copied from and pasted into (moments.ts, recording.ts). It is a plain page element over the
// game, not a drawn menu: a phone's own copy and paste work in it wherever the page is shown, which the
// clipboard does not always do for a page inside another app. The game hears no key or tap while it is open.
// Dev build only, and only in a browser.

const css = (el: HTMLElement, style: Partial<CSSStyleDeclaration>): void => { Object.assign(el.style, style); };

/**
 * Show the box. With `code`, it holds that text ready to copy; without, it is empty and `onLoad` is handed what
 * was typed or pasted when Load is pressed, and answers whether it could be read (if not, the box stays and says so).
 */
export function momentBox(o: { title: string; code?: string; onLoad?: (text: string) => Promise<boolean>; onClose?: () => void }): void {
  if (typeof document === 'undefined') return;
  const wash = document.createElement('div');
  css(wash, { position: 'fixed', inset: '0', zIndex: '50', display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'rgba(20, 14, 10, 0.7)' });
  const box = document.createElement('div');
  css(box, { width: 'min(92vw, 520px)', padding: '14px', borderRadius: '8px', background: '#f3e3bf', color: '#3a2a1c', font: '16px sans-serif', display: 'flex', flexDirection: 'column', gap: '10px' });
  const head = document.createElement('div');
  head.textContent = o.title;
  css(head, { fontWeight: 'bold' });
  const area = document.createElement('textarea');
  area.value = o.code ?? '';
  area.readOnly = o.code !== undefined;
  area.spellcheck = false;
  // the game's page turns text selection and touch gestures off everywhere: this box turns them back on
  css(wash, { touchAction: 'auto' });
  css(area, { height: '30vh', font: '12px monospace', wordBreak: 'break-all', resize: 'none', userSelect: 'text', webkitUserSelect: 'text', touchAction: 'auto' });
  const row = document.createElement('div');
  css(row, { display: 'flex', gap: '10px', justifyContent: 'flex-end' });
  const button = (text: string, press: () => void): HTMLButtonElement => {
    const b = document.createElement('button');
    b.textContent = text;
    css(b, { font: '16px sans-serif', padding: '8px 16px' });
    b.addEventListener('click', press);
    row.append(b);
    return b;
  };
  const close = (): void => { wash.remove(); o.onClose?.(); };
  if (o.code !== undefined) {
    const copy = button('Copy', () => {
      area.select();
      // the clipboard where the page may use it; otherwise the text stays selected for the phone's own Copy
      void navigator.clipboard.writeText(area.value).then(() => { copy.textContent = 'Copied'; }, () => { copy.textContent = 'Selected: copy it'; });
    });
  }
  const onLoad = o.onLoad;
  if (onLoad) {
    button('Load', () => { void onLoad(area.value).then(ok => { if (ok) close(); else head.textContent = 'That is not a code this build can read'; }); });
  }
  button('Close', close);
  // the game listens for keys on the window: none of this box's reach it
  for (const type of ['keydown', 'keyup'] as const) wash.addEventListener(type, e => { e.stopPropagation(); });
  box.append(head, area, row);
  wash.append(box);
  document.body.append(wash);
  area.focus();
  if (o.code !== undefined) area.select();
}
