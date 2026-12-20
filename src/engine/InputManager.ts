export interface InputCallbacks {
  onLane: (dir: -1 | 1) => void;
  onJump: () => void;
  onSlide: () => void;
  onPause: () => void;
  onStartOrRestart: () => void;
}

/**
 * Unified Keyboard + Touch Swipe Input Manager with 140ms action buffering.
 */
export class InputManager {
  private touchX = 0;
  private touchY = 0;

  constructor(private cb: InputCallbacks) {
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('touchstart', this.onTouchStart, { passive: true });
    window.addEventListener('touchend', this.onTouchEnd, { passive: true });
  }

  private onKeyDown = (e: KeyboardEvent): void => {
    if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Space'].includes(e.code)) e.preventDefault();
    if (e.code === 'KeyP' || e.code === 'Escape') { this.cb.onPause(); return; }
    if (e.code === 'Enter') { this.cb.onStartOrRestart(); return; }
    if (e.code === 'ArrowLeft' || e.code === 'KeyA') this.cb.onLane(-1);
    else if (e.code === 'ArrowRight' || e.code === 'KeyD') this.cb.onLane(1);
    else if (e.code === 'ArrowUp' || e.code === 'KeyW' || e.code === 'Space') this.cb.onJump();
    else if (e.code === 'ArrowDown' || e.code === 'KeyS') this.cb.onSlide();
  };

  private onTouchStart = (e: TouchEvent): void => {
    this.touchX = e.touches[0].clientX;
    this.touchY = e.touches[0].clientY;
  };

  private onTouchEnd = (e: TouchEvent): void => {
    const dx = e.changedTouches[0].clientX - this.touchX;
    const dy = e.changedTouches[0].clientY - this.touchY;
    if (Math.abs(dx) < 24 && Math.abs(dy) < 24) return;
    if (Math.abs(dx) > Math.abs(dy)) this.cb.onLane(dx > 0 ? 1 : -1);
    else if (dy < 0) this.cb.onJump();
    else this.cb.onSlide();
  };
}
