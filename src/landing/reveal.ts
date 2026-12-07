/**
 * The home page's blocks fade in as a visitor reaches them
 * (seen-landing-restore-design-task.md, phase 3). The page's text is in
 * index.html and is visible without this: a block marked `.reveal` is hidden
 * only under the class this puts on the container, and only after every
 * block already on screen has been marked as shown. Someone who asked for
 * less motion, or a browser without IntersectionObserver, gets the page as
 * it is.
 */
const ON = 'reveal-on';
const SHOWN = 'in';

/** Starts it on the page; returns what undoes it (every block visible again). */
export function startReveal(root: HTMLElement): () => void {
  const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  if (reduced || typeof IntersectionObserver === 'undefined') return () => {};
  const blocks = [...root.querySelectorAll<HTMLElement>('.reveal')];
  const observer = new IntersectionObserver((entries) => {
    for (const entry of entries) {
      if (!entry.isIntersecting) continue;
      entry.target.classList.add(SHOWN);
      observer.unobserve(entry.target);
    }
  }, { rootMargin: '0px 0px -8% 0px', threshold: 0.05 });
  // What is on screen now never hides: it is marked before the class that hides the rest goes on.
  const height = window.innerHeight || document.documentElement.clientHeight;
  for (const block of blocks) {
    if (block.getBoundingClientRect().top < height) block.classList.add(SHOWN);
    else observer.observe(block);
  }
  root.classList.add(ON);
  return () => {
    observer.disconnect();
    root.classList.remove(ON);
    for (const block of blocks) block.classList.remove(SHOWN);
  };
}

/**
 * The video's button: shown once the video plays (it does not for someone who
 * asked for less motion), it pauses and plays it, and its name says which.
 * Returns what takes the listener off.
 */
export function startVideoButton(root: HTMLElement, video: HTMLVideoElement | null): () => void {
  const button = root.querySelector<HTMLButtonElement>('[data-hero-video-toggle]');
  if (!button || !video) return () => {};
  const show = (paused: boolean) => {
    button.classList.toggle('paused', paused);
    button.setAttribute('aria-label', (paused ? button.dataset.playLabel : button.dataset.pauseLabel) ?? '');
  };
  const onClick = () => {
    if (button.classList.contains('paused')) { void video.play?.()?.catch(() => {}); show(false); } else { video.pause?.(); show(true); }
  };
  button.hidden = false;
  show(false);
  button.addEventListener('click', onClick);
  return () => {
    button.removeEventListener('click', onClick);
    button.hidden = true;
  };
}
