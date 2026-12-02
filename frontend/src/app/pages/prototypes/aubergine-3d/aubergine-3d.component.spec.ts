import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AUBERGINE_SCENE_FACTORY, AubergineSceneFactory, AubergineSceneHandle } from './aubergine-scene';
import { Aubergine3dComponent } from './aubergine-3d.component';

function createSceneHandle(): AubergineSceneHandle {
  return {
    resize: vi.fn(),
    setRotation: vi.fn(),
    render: vi.fn(),
    dispose: vi.fn(),
  };
}

function pointerEvent(type: string, pointerId: number, clientX: number, clientY: number): PointerEvent {
  const event = new MouseEvent(type, { bubbles: true, button: 0, clientX, clientY });
  Object.defineProperty(event, 'pointerId', { value: pointerId });
  return event as PointerEvent;
}

describe('Aubergine3dComponent', () => {
  let fixture: ComponentFixture<Aubergine3dComponent>;
  let component: Aubergine3dComponent;
  let sceneHandle: AubergineSceneHandle;
  let sceneFactory: ReturnType<typeof vi.fn<AubergineSceneFactory>>;
  let frameCallbacks: Map<number, FrameRequestCallback>;
  let nextFrameId: number;
  let reducedMotionPreference: boolean;
  let cancelFrame: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    frameCallbacks = new Map();
    nextFrameId = 1;
    reducedMotionPreference = false;
    sceneHandle = createSceneHandle();
    sceneFactory = vi.fn(() => sceneHandle);
    vi.spyOn(window, 'requestAnimationFrame').mockImplementation((callback) => {
      const id = nextFrameId++;
      frameCallbacks.set(id, callback);
      return id;
    });
    cancelFrame = vi.spyOn(window, 'cancelAnimationFrame').mockImplementation((id) => {
      frameCallbacks.delete(id);
    });
    vi.spyOn(window, 'matchMedia').mockImplementation(
      (query) =>
        ({
          matches: query.includes('prefers-reduced-motion') && reducedMotionPreference,
          media: query,
          onchange: null,
          addListener: vi.fn(),
          removeListener: vi.fn(),
          addEventListener: vi.fn(),
          removeEventListener: vi.fn(),
          dispatchEvent: vi.fn(),
        }) as unknown as MediaQueryList,
    );

    TestBed.configureTestingModule({
      imports: [Aubergine3dComponent],
      providers: [provideRouter([]), { provide: AUBERGINE_SCENE_FACTORY, useValue: sceneFactory }],
    });
    fixture = TestBed.createComponent(Aubergine3dComponent);
    component = fixture.componentInstance;
  });

  afterEach(() => {
    if (fixture && !fixture.componentRef.hostView.destroyed) fixture.destroy();
    vi.restoreAllMocks();
  });

  function flushFrames(limit = 40): void {
    let time = 0;
    for (let count = 0; count < limit && frameCallbacks.size; count++) {
      const [id, callback] = frameCallbacks.entries().next().value as [number, FrameRequestCallback];
      frameCallbacks.delete(id);
      callback((time += 16.67));
    }
  }

  it('creates the scene with the canvas and performs an initial render', () => {
    fixture.detectChanges();
    const canvas = fixture.nativeElement.querySelector('canvas') as HTMLCanvasElement;
    expect(sceneFactory).toHaveBeenCalledWith(canvas);
    expect(sceneHandle.resize).toHaveBeenCalled();
    expect(sceneHandle.render).toHaveBeenCalledTimes(1);
  });

  it('rotates from mouse or touch pointer drags', () => {
    fixture.detectChanges();
    const canvas = fixture.nativeElement.querySelector('canvas') as HTMLCanvasElement;
    canvas.dispatchEvent(pointerEvent('pointerdown', 7, 40, 50));
    canvas.dispatchEvent(pointerEvent('pointermove', 7, 100, 85));
    flushFrames(1);

    expect(sceneHandle.setRotation).toHaveBeenLastCalledWith(expect.any(Number), expect.any(Number));
    const [x, y] = vi.mocked(sceneHandle.setRotation).mock.lastCall ?? [0, 0];
    expect(x).toBeGreaterThan(0);
    expect(y).toBeGreaterThan(0);
  });

  it('rotates with accessible buttons and eases back to the reset orientation', () => {
    reducedMotionPreference = true;
    fixture.detectChanges();
    fixture.nativeElement.querySelector('[aria-label="Rotate right"]').click();
    flushFrames();
    const rotatedY = vi.mocked(sceneHandle.setRotation).mock.lastCall?.[1] ?? 0;
    expect(rotatedY).toBeGreaterThan(0);

    fixture.nativeElement.querySelector('.reset-button').click();
    flushFrames();
    const [x, y] = vi.mocked(sceneHandle.setRotation).mock.lastCall ?? [1, 1];
    expect(x).toBeCloseTo(0, 2);
    expect(y).toBeCloseTo(0, 2);
  });

  it('resizes the renderer when the viewport changes', () => {
    fixture.detectChanges();
    const canvas = fixture.nativeElement.querySelector('canvas') as HTMLCanvasElement;
    vi.spyOn(canvas.parentElement!, 'getBoundingClientRect').mockReturnValue({
      x: 0,
      y: 0,
      left: 0,
      right: 420,
      top: 0,
      bottom: 300,
      width: 420,
      height: 300,
      toJSON: () => ({}),
    });
    window.dispatchEvent(new Event('resize'));
    expect(sceneHandle.resize).toHaveBeenLastCalledWith(420, 300, Math.min(window.devicePixelRatio || 1, 1.5));
  });

  it('honors reduced motion by disabling idle rotation', () => {
    reducedMotionPreference = true;
    fixture.detectChanges();
    expect(component.prefersReducedMotion()).toBe(true);
    flushFrames();
    expect(frameCallbacks.size).toBe(0);
    expect(sceneHandle.setRotation).toHaveBeenLastCalledWith(0, 0);
  });

  it('disposes the scene and cancels its animation frame on destroy', () => {
    fixture.detectChanges();
    expect(frameCallbacks.size).toBeGreaterThan(0);
    fixture.destroy();
    expect(sceneHandle.dispose).toHaveBeenCalledTimes(1);
    expect(cancelFrame).toHaveBeenCalled();
    expect(frameCallbacks.size).toBe(0);
  });

  it('shows an accessible fallback when WebGL scene creation fails', () => {
    sceneFactory.mockImplementationOnce(() => {
      throw new Error('WebGL unavailable');
    });
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('canvas')).toBeNull();
    expect(fixture.nativeElement.querySelector('[role="alert"]').textContent).toContain('This study needs WebGL');
  });
});
