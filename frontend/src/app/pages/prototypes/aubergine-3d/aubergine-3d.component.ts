import { DOCUMENT } from '@angular/common';
import { AfterViewInit, Component, ElementRef, NgZone, OnDestroy, ViewChild, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { AUBERGINE_SCENE_FACTORY, AubergineSceneHandle } from './aubergine-scene';

interface DragPoint {
  pointerId: number;
  x: number;
  y: number;
}

@Component({
  selector: 'app-aubergine-3d',
  standalone: true,
  imports: [RouterLink],
  templateUrl: './aubergine-3d.component.html',
  styleUrl: './aubergine-3d.component.scss',
})
export class Aubergine3dComponent implements AfterViewInit, OnDestroy {
  @ViewChild('sceneCanvas') private canvasRef?: ElementRef<HTMLCanvasElement>;

  private readonly document = inject(DOCUMENT);
  private readonly ngZone = inject(NgZone);
  private readonly sceneFactory = inject(AUBERGINE_SCENE_FACTORY);
  private canvas: HTMLCanvasElement | null = null;
  private scene: AubergineSceneHandle | null = null;
  private resizeObserver: ResizeObserver | null = null;
  private intersectionObserver: IntersectionObserver | null = null;
  private motionQuery: MediaQueryList | null = null;
  private animationFrame: number | null = null;
  private previousFrameTime: number | null = null;
  private drag: DragPoint | null = null;
  private isInViewport = true;
  private readonly currentRotation = { x: 0, y: 0 };
  private readonly targetRotation = { x: 0, y: 0 };

  readonly webglUnavailable = signal(false);
  readonly prefersReducedMotion = signal(false);

  private readonly onPointerDown = (event: PointerEvent): void => {
    if (event.button !== 0 || !this.canvas) return;
    this.drag = { pointerId: event.pointerId, x: event.clientX, y: event.clientY };
    this.canvas.classList.add('is-dragging');
    try {
      this.canvas.setPointerCapture(event.pointerId);
    } catch {
      /* Pointer capture is not available in every browser. */
    }
  };

  private readonly onPointerMove = (event: PointerEvent): void => {
    if (!this.drag || this.drag.pointerId !== event.pointerId) return;
    this.targetRotation.y = this.wrapAngle(this.targetRotation.y + (event.clientX - this.drag.x) * 0.008);
    this.targetRotation.x = Math.max(
      -1.05,
      Math.min(1.05, this.targetRotation.x + (event.clientY - this.drag.y) * 0.006),
    );
    this.drag.x = event.clientX;
    this.drag.y = event.clientY;
    this.queueFrame();
  };

  private readonly onPointerEnd = (event: PointerEvent): void => {
    if (this.drag?.pointerId !== event.pointerId) return;
    this.drag = null;
    this.canvas?.classList.remove('is-dragging');
    if (this.canvas?.hasPointerCapture?.(event.pointerId)) this.canvas.releasePointerCapture(event.pointerId);
    this.queueFrame();
  };

  private readonly onResize = (): void => this.resizeScene();
  private readonly onVisibilityChange = (): void => this.refreshAnimation();
  private readonly onMotionPreferenceChange = (event: MediaQueryListEvent): void => {
    this.prefersReducedMotion.set(event.matches);
    this.refreshAnimation();
  };

  ngAfterViewInit(): void {
    const canvas = this.canvasRef?.nativeElement;
    if (!canvas) return;
    this.canvas = canvas;

    try {
      this.scene = this.sceneFactory(canvas);
      this.setupMotionPreference();
      this.setupObservers(canvas);
      this.attachPointerListeners(canvas);
      this.document.addEventListener('visibilitychange', this.onVisibilityChange);
      this.resizeScene();
      this.scene.render();
      this.refreshAnimation();
    } catch {
      this.scene?.dispose();
      this.scene = null;
      this.webglUnavailable.set(true);
    }
  }

  ngOnDestroy(): void {
    if (this.animationFrame !== null) window.cancelAnimationFrame(this.animationFrame);
    this.animationFrame = null;
    this.resizeObserver?.disconnect();
    this.intersectionObserver?.disconnect();
    this.document.removeEventListener('visibilitychange', this.onVisibilityChange);
    this.document.defaultView?.removeEventListener('resize', this.onResize);
    if (this.motionQuery) {
      if (typeof this.motionQuery.removeEventListener === 'function')
        this.motionQuery.removeEventListener('change', this.onMotionPreferenceChange);
      else this.motionQuery.removeListener(this.onMotionPreferenceChange);
    }
    this.detachPointerListeners();
    this.scene?.dispose();
    this.scene = null;
  }

  rotateBy(x: number, y: number): void {
    this.targetRotation.x = Math.max(-1.05, Math.min(1.05, this.targetRotation.x + x));
    this.targetRotation.y = this.wrapAngle(this.targetRotation.y + y);
    this.queueFrame();
  }

  resetOrientation(): void {
    this.targetRotation.x = 0;
    this.targetRotation.y = 0;
    this.queueFrame();
  }

  private setupMotionPreference(): void {
    const view = this.document.defaultView;
    if (!view?.matchMedia) return;
    this.motionQuery = view.matchMedia('(prefers-reduced-motion: reduce)');
    this.prefersReducedMotion.set(this.motionQuery.matches);
    if (typeof this.motionQuery.addEventListener === 'function')
      this.motionQuery.addEventListener('change', this.onMotionPreferenceChange);
    else this.motionQuery.addListener(this.onMotionPreferenceChange);
  }

  private setupObservers(canvas: HTMLCanvasElement): void {
    const view = this.document.defaultView;
    const resizeTarget = canvas.parentElement ?? canvas;
    const ResizeObserverConstructor = view
      ? (Reflect.get(view, 'ResizeObserver') as typeof ResizeObserver | undefined)
      : undefined;
    if (ResizeObserverConstructor) {
      this.resizeObserver = new ResizeObserverConstructor(this.onResize);
      this.resizeObserver.observe(resizeTarget);
    } else {
      view?.addEventListener('resize', this.onResize);
    }

    if (view && 'IntersectionObserver' in view) {
      this.intersectionObserver = new IntersectionObserver(([entry]) => {
        this.isInViewport = entry.isIntersecting;
        this.refreshAnimation();
      });
      this.intersectionObserver.observe(resizeTarget);
    }
  }

  private attachPointerListeners(canvas: HTMLCanvasElement): void {
    canvas.addEventListener('pointerdown', this.onPointerDown);
    canvas.addEventListener('pointermove', this.onPointerMove);
    canvas.addEventListener('pointerup', this.onPointerEnd);
    canvas.addEventListener('pointercancel', this.onPointerEnd);
    canvas.addEventListener('lostpointercapture', this.onPointerEnd);
  }

  private detachPointerListeners(): void {
    if (!this.canvas) return;
    this.canvas.removeEventListener('pointerdown', this.onPointerDown);
    this.canvas.removeEventListener('pointermove', this.onPointerMove);
    this.canvas.removeEventListener('pointerup', this.onPointerEnd);
    this.canvas.removeEventListener('pointercancel', this.onPointerEnd);
    this.canvas.removeEventListener('lostpointercapture', this.onPointerEnd);
    this.canvas.classList.remove('is-dragging');
  }

  private resizeScene(): void {
    if (!this.scene || !this.canvas) return;
    const bounds = (this.canvas.parentElement ?? this.canvas).getBoundingClientRect();
    const width = Math.max(1, bounds.width || this.canvas.clientWidth);
    const height = Math.max(1, bounds.height || this.canvas.clientHeight);
    const pixelRatio = Math.min(this.document.defaultView?.devicePixelRatio || 1, 1.5);
    this.scene.resize(width, height, pixelRatio);
    this.queueFrame();
  }

  private refreshAnimation(): void {
    if (this.isRenderable() && !this.prefersReducedMotion()) this.queueFrame();
    else if (this.animationFrame !== null) {
      window.cancelAnimationFrame(this.animationFrame);
      this.animationFrame = null;
      this.previousFrameTime = null;
      if (this.isRenderable()) this.queueFrame();
    }
  }

  private isRenderable(): boolean {
    return Boolean(this.scene && this.isInViewport && this.document.visibilityState !== 'hidden');
  }

  private queueFrame(): void {
    if (!this.scene || !this.isRenderable() || this.animationFrame !== null) return;
    this.ngZone.runOutsideAngular(() => {
      this.animationFrame = window.requestAnimationFrame(this.renderFrame);
    });
  }

  private readonly renderFrame = (time: number): void => {
    this.animationFrame = null;
    if (!this.scene || !this.isRenderable()) return;

    const deltaTime =
      this.previousFrameTime === null ? 16.67 : Math.min(32, Math.max(0, time - this.previousFrameTime));
    this.previousFrameTime = time;
    if (!this.prefersReducedMotion() && !this.drag)
      this.targetRotation.y = this.wrapAngle(this.targetRotation.y + 0.000025 * deltaTime);
    this.currentRotation.x += (this.targetRotation.x - this.currentRotation.x) * 0.16;
    const angleDifference = this.wrapAngle(this.targetRotation.y - this.currentRotation.y);
    this.currentRotation.y = this.wrapAngle(this.currentRotation.y + angleDifference * 0.16);
    this.scene.setRotation(this.currentRotation.x, this.currentRotation.y);
    this.scene.render();

    const easing =
      Math.abs(this.targetRotation.x - this.currentRotation.x) > 0.001 ||
      Math.abs(this.wrapAngle(this.targetRotation.y - this.currentRotation.y)) > 0.001;
    if ((!this.prefersReducedMotion() && !this.drag) || easing) this.queueFrame();
  };

  private wrapAngle(angle: number): number {
    return ((((angle + Math.PI) % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2)) - Math.PI;
  }
}
