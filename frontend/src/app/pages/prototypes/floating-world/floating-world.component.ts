import { DOCUMENT } from '@angular/common';
import {
  AfterViewInit,
  Component,
  ElementRef,
  NgZone,
  OnDestroy,
  ViewChild,
  computed,
  inject,
  signal,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import * as THREE from 'three';
import { ModelAssetInstance, ModelAssetsService } from '../../../core/services/model-assets.service';
import { FloatingWorldMotion, WorldKeyframe } from './floating-world-motion';
import { FLOATING_WORLD_ASSETS, WorldAssetDefinition } from './floating-world-assets';

type AssetStatus = 'loading' | 'loaded' | 'error';

interface WorldAssetState {
  id: string;
  name: string;
  status: AssetStatus;
  error?: string;
}

@Component({
  selector: 'app-floating-world',
  standalone: true,
  imports: [RouterLink],
  templateUrl: './floating-world.component.html',
  styleUrl: './floating-world.component.scss',
})
export class FloatingWorldComponent implements AfterViewInit, OnDestroy {
  @ViewChild('worldCanvas') private canvasRef?: ElementRef<HTMLCanvasElement>;
  @ViewChild('worldPage') private pageRef?: ElementRef<HTMLElement>;

  private readonly document = inject(DOCUMENT);
  private readonly ngZone = inject(NgZone);
  private readonly assetsService = inject(ModelAssetsService);
  private readonly motion = new FloatingWorldMotion();
  private readonly instances = new Map<string, ModelAssetInstance>();
  private readonly generations = new Map<string, number>();
  private readonly requested = new Set<string>();
  private canvas: HTMLCanvasElement | null = null;
  private scene: THREE.Scene | null = null;
  private camera: THREE.OrthographicCamera | null = null;
  private renderer: THREE.WebGLRenderer | null = null;
  private resizeObserver: ResizeObserver | null = null;
  private intersectionObserver: IntersectionObserver | null = null;
  private motionQuery: MediaQueryList | null = null;
  private frameId: number | null = null;
  private isInViewport = true;
  private destroyed = false;
  private progress = 0;

  readonly assetStates = signal<WorldAssetState[]>(
    FLOATING_WORLD_ASSETS.map(({ id, name }) => ({ id, name, status: 'loading' })),
  );
  readonly loadedCount = computed(() => this.assetStates().filter((state) => state.status === 'loaded').length);
  readonly webglUnavailable = signal(false);
  readonly prefersReducedMotion = signal(false);

  private readonly onScroll = (): void => {
    this.updateScrollProgress();
    this.queueFrame();
  };
  private readonly onResize = (): void => this.resizeScene();
  private readonly onVisibilityChange = (): void => this.queueFrame();
  private readonly onMotionPreferenceChange = (event: MediaQueryListEvent): void => {
    this.prefersReducedMotion.set(event.matches);
    this.queueFrame();
  };
  private readonly onPointerMove = (event: PointerEvent): void => {
    if (event.pointerType !== 'mouse') return;
    const view = this.document.defaultView;
    if (!view) return;
    this.motion.setPointerInfluence(
      (event.clientX / Math.max(1, view.innerWidth)) * 2 - 1,
      1 - (event.clientY / Math.max(1, view.innerHeight)) * 2,
    );
    this.queueFrame();
  };

  ngAfterViewInit(): void {
    const canvas = this.canvasRef?.nativeElement;
    const page = this.pageRef?.nativeElement;
    if (!canvas || !page) return;
    this.canvas = canvas;

    try {
      this.createScene(canvas);
      this.setupMotionPreference();
      this.setupObservers(page);
      this.updateScrollProgress();
      this.ngZone.runOutsideAngular(() => {
        page.addEventListener('scroll', this.onScroll, { passive: true });
        this.document.defaultView?.addEventListener('pointermove', this.onPointerMove, { passive: true });
        this.document.defaultView?.addEventListener('resize', this.onResize, { passive: true });
        this.document.addEventListener('visibilitychange', this.onVisibilityChange);
      });
      this.resizeScene();
      this.queueFrame();
      this.loadModelsForProgress();
    } catch {
      this.renderer?.dispose();
      this.renderer?.forceContextLoss();
      this.renderer = null;
      this.webglUnavailable.set(true);
    }
  }

  ngOnDestroy(): void {
    this.destroyed = true;
    const view = this.document.defaultView;
    if (this.frameId !== null) view?.cancelAnimationFrame(this.frameId);
    this.frameId = null;
    this.resizeObserver?.disconnect();
    this.intersectionObserver?.disconnect();
    this.pageRef?.nativeElement.removeEventListener('scroll', this.onScroll);
    view?.removeEventListener('pointermove', this.onPointerMove);
    view?.removeEventListener('resize', this.onResize);
    this.document.removeEventListener('visibilitychange', this.onVisibilityChange);
    if (this.motionQuery) {
      if (typeof this.motionQuery.removeEventListener === 'function')
        this.motionQuery.removeEventListener('change', this.onMotionPreferenceChange);
      else this.motionQuery.removeListener(this.onMotionPreferenceChange);
    }
    this.instances.forEach((instance) => instance.dispose());
    this.instances.clear();
    this.requested.clear();
    this.motion.dispose();
    this.renderer?.dispose();
    this.renderer?.forceContextLoss();
    this.renderer = null;
    this.scene = null;
  }

  retry(id: string): void {
    const asset = FLOATING_WORLD_ASSETS.find((candidate) => candidate.id === id);
    if (!asset || this.destroyed) return;
    const instance = this.instances.get(id);
    if (instance) {
      this.scene?.remove(instance.object);
      instance.dispose();
      this.instances.delete(id);
      this.motion.unregister(id);
    }
    this.setAssetState(id, { status: 'loading', error: undefined });
    this.requested.add(id);
    void this.loadAsset(asset);
  }

  private createScene(canvas: HTMLCanvasElement): void {
    this.scene = new THREE.Scene();
    this.scene.background = null;
    this.camera = new THREE.OrthographicCamera(-4, 4, 4, -4, 0.1, 50);
    this.camera.position.set(0, 0, 12);
    this.camera.lookAt(0, 0, 0);
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'low-power' });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.renderer.setClearColor('#f5f0e6', 0);

    this.scene.add(new THREE.HemisphereLight('#fffaf0', '#596657', 2.1));
    const key = new THREE.DirectionalLight('#fff0d8', 3.2);
    key.position.set(-3.8, 5.5, 6.5);
    this.scene.add(key);
    const fill = new THREE.DirectionalLight('#e3e9d9', 1.55);
    fill.position.set(4.5, 0.5, 4);
    this.scene.add(fill);
    const rim = new THREE.DirectionalLight('#fff3d3', 1.7);
    rim.position.set(1.5, 4, -5);
    this.scene.add(rim);
  }

  private async loadAsset(asset: WorldAssetDefinition): Promise<void> {
    const generation = (this.generations.get(asset.id) ?? 0) + 1;
    this.generations.set(asset.id, generation);
    try {
      const instance = await this.assetsService.load(asset.url, { maxDimension: asset.maxDimension });
      if (this.destroyed || this.generations.get(asset.id) !== generation || !this.scene) {
        instance.dispose();
        return;
      }
      this.scene.add(instance.object);
      this.instances.set(asset.id, instance);
      this.motion.register({
        id: asset.id,
        object: instance.object,
        keyframes: this.toWorldKeyframes(asset),
        floatAmplitude: asset.floatAmplitude,
        floatSpeed: asset.floatSpeed,
        floatPhase: asset.floatPhase,
        rotationSpeed: asset.rotationSpeed,
        scrollResponse: asset.scrollResponse,
        pointerResponse: asset.pointerResponse,
      });
      this.setAssetState(asset.id, { status: 'loaded', error: undefined });
      this.queueFrame();
    } catch {
      if (this.destroyed || this.generations.get(asset.id) !== generation) return;
      this.setAssetState(asset.id, {
        status: 'error',
        error: 'The model could not be loaded. Check your connection and retry.',
      });
    }
  }

  private loadModelsForProgress(): void {
    if (this.webglUnavailable() || this.destroyed) return;
    for (const asset of FLOATING_WORLD_ASSETS) {
      if (asset.loadAtProgress > this.progress + 0.015 || this.requested.has(asset.id)) continue;
      this.requested.add(asset.id);
      void this.loadAsset(asset);
    }
  }

  private toWorldKeyframes(asset: WorldAssetDefinition): WorldKeyframe[] {
    const halfWidth = this.camera ? (this.camera.right - this.camera.left) / 2 : 4;
    const halfHeight = this.camera ? (this.camera.top - this.camera.bottom) / 2 : 4;
    return asset.track.map((point, index) => ({
      progress: index / (asset.track.length - 1),
      position: { x: point.x * halfWidth, y: point.y * halfHeight, z: point.z },
      rotation: { x: point.rotateX, y: point.rotateY, z: point.rotateZ },
      scale: point.scale,
    }));
  }

  private setAssetState(id: string, changes: Pick<WorldAssetState, 'status' | 'error'>): void {
    this.assetStates.update((states) => states.map((state) => (state.id === id ? { ...state, ...changes } : state)));
  }

  private updateScrollProgress(): void {
    const view = this.document.defaultView;
    const page = this.pageRef?.nativeElement;
    if (!view || !page) return;
    const anchors = Array.from(page.querySelectorAll<HTMLElement>('[data-world-section]')).map(
      (section) => section.offsetTop + section.offsetHeight / 2 - page.clientHeight / 2,
    );
    if (anchors.length < 2) {
      const totalScroll = Math.max(1, page.scrollHeight - page.clientHeight);
      this.progress = THREE.MathUtils.clamp(page.scrollTop / totalScroll, 0, 1);
      this.motion.setScrollProgress(this.progress);
      return;
    }
    const scrollY = page.scrollTop;
    if (scrollY <= anchors[0]) this.progress = 0;
    else if (scrollY >= anchors[anchors.length - 1]) this.progress = 1;
    else {
      for (let index = 0; index < anchors.length - 1; index++) {
        if (scrollY > anchors[index + 1]) continue;
        const distance = Math.max(1, anchors[index + 1] - anchors[index]);
        const segment = THREE.MathUtils.clamp((scrollY - anchors[index]) / distance, 0, 1);
        this.progress = (index + segment) / (anchors.length - 1);
        break;
      }
    }
    this.motion.setScrollProgress(this.progress);
    this.loadModelsForProgress();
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

  private setupObservers(page: HTMLElement): void {
    const view = this.document.defaultView;
    const ResizeObserverConstructor = view
      ? (Reflect.get(view, 'ResizeObserver') as typeof ResizeObserver | undefined)
      : undefined;
    if (ResizeObserverConstructor) {
      this.resizeObserver = new ResizeObserverConstructor(this.onResize);
      this.resizeObserver.observe(page);
    }
    if (view && 'IntersectionObserver' in view) {
      this.intersectionObserver = new IntersectionObserver(([entry]) => {
        this.isInViewport = entry.isIntersecting;
        this.queueFrame();
      });
      this.intersectionObserver.observe(page);
    }
  }

  private resizeScene(): void {
    if (!this.canvas || !this.renderer || !this.camera) return;
    const view = this.document.defaultView;
    const width = Math.max(1, view?.innerWidth ?? this.canvas.clientWidth);
    const height = Math.max(1, view?.innerHeight ?? this.canvas.clientHeight);
    const halfHeight = 4.2;
    const halfWidth = (width / height) * halfHeight;
    this.camera.left = -halfWidth;
    this.camera.right = halfWidth;
    this.camera.top = halfHeight;
    this.camera.bottom = -halfHeight;
    this.camera.updateProjectionMatrix();
    this.motion.setViewportHalfExtents(halfWidth, halfHeight);
    this.renderer.setPixelRatio(Math.min(view?.devicePixelRatio || 1, 1.5));
    this.renderer.setSize(width, height, false);
    for (const asset of FLOATING_WORLD_ASSETS) {
      if (this.instances.has(asset.id)) this.motion.setKeyframes(asset.id, this.toWorldKeyframes(asset));
    }
    this.updateScrollProgress();
    this.queueFrame();
  }

  private canRender(): boolean {
    return Boolean(
      this.renderer && this.scene && this.camera && this.isInViewport && this.document.visibilityState !== 'hidden',
    );
  }

  private queueFrame(): void {
    const view = this.document.defaultView;
    if (!view || !this.canRender() || this.frameId !== null) return;
    this.ngZone.runOutsideAngular(() => {
      this.frameId = view.requestAnimationFrame(this.renderFrame);
    });
  }

  private readonly renderFrame = (time: number): void => {
    this.frameId = null;
    if (!this.canRender() || !this.renderer || !this.scene || !this.camera) return;
    this.motion.update(time / 1000, this.prefersReducedMotion());
    this.renderer.render(this.scene, this.camera);
    if (!this.prefersReducedMotion()) this.queueFrame();
  };
}
