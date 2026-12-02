import { DOCUMENT } from '@angular/common';
import { AfterViewInit, Component, ElementRef, NgZone, OnDestroy, ViewChild, inject, Input, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import * as THREE from 'three';
import { ModelAssetInstance, ModelAssetsService } from '../../../core/services/model-assets.service';
import { FloatingMotionSystem } from './floating-motion';

export const SHOWCASE_ASSETS = [
  {
    id: 'croissant',
    name: 'Butter croissant',
    category: 'Viennoiserie',
    url: '/assets/models/viennoiserie/butter-croissant.glb',
    phase: 0.1,
    speed: 0.62,
    rotationSpeed: 0.055,
  },
  {
    id: 'broccoli',
    name: 'Green broccoli',
    category: 'Vegetables',
    url: '/assets/models/vegetables/green-broccoli-head.glb',
    phase: 2.1,
    speed: 0.48,
    rotationSpeed: -0.045,
  },
  {
    id: 'grocery-bag',
    name: 'Grocery bag',
    category: 'Shopping',
    url: '/assets/models/shopping/grocery-bag.glb',
    phase: 4.1,
    speed: 0.55,
    rotationSpeed: 0.035,
  },
] as const;

export const HOME_HERO_ASSETS = [
  {
    id: 'red-bell-pepper', name: 'Red bell pepper', category: 'Vegetables',
    url: '/assets/models/red_bell_pepper_uhriag3va_high.glb', phase: 0.6, speed: 0.12, rotationSpeed: (2 * Math.PI) / 5,
    idleTiltAmplitude: { x: 0.011, y: 0, z: 0.014 },
    position: { x: 0, y: -0.05, z: 0 }, scale: 1.45,
    rotation: { x: -0.08, y: 0.15, z: -0.1 },
    scroll: { x: 0.08, y: 0.1, z: 0.06 }, scrollRotation: { x: 0.05, y: 0.52, z: 0.03 },
  },
] as const;

export const HOME_BAKERY_ASSETS = [
  {
    id: 'baguette', name: 'Baguette bread', category: 'Bakery',
    url: '/assets/models/optimized/baguette-bread.glb', phase: 1.4, speed: 0.1, rotationSpeed: (2 * Math.PI) / 7,
    idleTiltAmplitude: { x: 0.006, y: 0, z: 0.008 },
    position: { x: 0, y: 0.05, z: 0 }, scale: 1.55,
    rotation: { x: 0.02, y: -0.2, z: 0.03 },
    scroll: { x: 0.03, y: 0.1, z: 0.02 }, scrollRotation: { x: 0.04, y: 0.32, z: 0.02 },
  },
] as const;

export const EXPLORE_ASSETS = [
  {
    id: 'lamb-ribs', name: 'Lamb ribs', category: 'Prepared food',
    url: '/assets/models/optimized/banquet-lamb-ribs-2k.glb', phase: 2.35, speed: 0.08, rotationSpeed: (2 * Math.PI) / 7,
    idleTiltAmplitude: { x: 0.008, y: 0, z: 0.012 },
    position: { x: 0, y: -0.04, z: 0 }, scale: 0.95,
  },
] as const;

type EmbeddedPresentation = 'home-hero' | 'home-bakery' | 'explore-feature';
type SceneAsset = (typeof SHOWCASE_ASSETS)[number] | (typeof HOME_HERO_ASSETS)[number] | (typeof HOME_BAKERY_ASSETS)[number] | (typeof EXPLORE_ASSETS)[number];

type AssetStatus = 'loading' | 'loaded' | 'error';

interface ShowcaseAssetState {
  id: string;
  name: string;
  category: string;
  status: AssetStatus;
  error?: string;
}

interface DragState {
  pointerId: number;
  assetId: string;
  x: number;
  y: number;
}

@Component({
  selector: 'app-three-asset-showcase',
  standalone: true,
  host: {
    '[class.home-scene-mode]': "presentation !== 'showcase'",
    '[class.home-hero-mode]': "presentation === 'home-hero'",
  },
  imports: [RouterLink],
  templateUrl: './three-asset-showcase.component.html',
  styleUrl: './three-asset-showcase.component.scss',
})
export class ThreeAssetShowcaseComponent implements AfterViewInit, OnDestroy {
  private activePresentation: 'showcase' | EmbeddedPresentation = 'showcase';
  @Input() set presentation(value: 'showcase' | EmbeddedPresentation | undefined) {
    this.activePresentation = value === 'home-hero' || value === 'home-bakery' || value === 'explore-feature' ? value : 'showcase';
  }
  get presentation(): 'showcase' | EmbeddedPresentation {
    return this.activePresentation;
  }
  @ViewChild('sceneCanvas') private canvasRef?: ElementRef<HTMLCanvasElement>;

  private readonly document = inject(DOCUMENT);
  private readonly ngZone = inject(NgZone);
  private readonly assetsService = inject(ModelAssetsService);
  private readonly instances = new Map<string, ModelAssetInstance>();
  private readonly roots = new Map<string, THREE.Object3D>();
  private readonly meshes = new Map<string, THREE.Object3D[]>();
  private readonly generations = new Map<string, number>();
  private readonly motion = new FloatingMotionSystem();
  private canvas: HTMLCanvasElement | null = null;
  private scene: THREE.Scene | null = null;
  private camera: THREE.PerspectiveCamera | null = null;
  private renderer: THREE.WebGLRenderer | null = null;
  private raycaster: THREE.Raycaster | null = null;
  private resizeObserver: ResizeObserver | null = null;
  private intersectionObserver: IntersectionObserver | null = null;
  private scrollTarget: HTMLElement | null = null;
  private motionQuery: MediaQueryList | null = null;
  private frameId: number | null = null;
  private drag: DragState | null = null;
  private isInViewport = true;
  private destroyed = false;

  readonly assetStates = signal<ShowcaseAssetState[]>(
    SHOWCASE_ASSETS.map(({ id, name, category }) => ({
      id,
      name,
      category,
      status: 'loading',
    })),
  );
  private get configuredAssets(): readonly SceneAsset[] {
    if (this.presentation === 'home-hero') return HOME_HERO_ASSETS;
    if (this.presentation === 'home-bakery') return HOME_BAKERY_ASSETS;
    if (this.presentation === 'explore-feature') return EXPLORE_ASSETS;
    return SHOWCASE_ASSETS;
  }
  get allAssetsFailed(): boolean {
    return this.assetStates().length > 0 && this.assetStates().every(({ status }) => status === 'error');
  }
  get anyAssetLoading(): boolean {
    return this.assetStates().some(({ status }) => status === 'loading');
  }
  readonly webglUnavailable = signal(false);
  readonly prefersReducedMotion = signal(false);

  private readonly onVisibilityChange = (): void => {
    this.motion.resetClock();
    this.queueFrame();
  };
  private readonly onResize = (): void => this.resizeScene();
  private readonly onMotionPreferenceChange = (event: MediaQueryListEvent): void => {
    this.prefersReducedMotion.set(event.matches);
    this.motion.resetClock();
    this.queueFrame();
  };
  private readonly onPointerDown = (event: PointerEvent): void => {
    if (!this.canvas || !this.raycaster || !this.camera || event.button !== 0) return;
    const bounds = this.canvas.getBoundingClientRect();
    const pointer = new THREE.Vector2(
      ((event.clientX - bounds.left) / bounds.width) * 2 - 1,
      -((event.clientY - bounds.top) / bounds.height) * 2 + 1,
    );
    this.raycaster.setFromCamera(pointer, this.camera);
    const interactiveMeshes = [...this.meshes.values()].flat();
    const hit = this.raycaster.intersectObjects(interactiveMeshes, false)[0];
    const assetId = hit?.object.userData['assetId'] as string | undefined;
    if (!assetId) return;

    this.drag = { pointerId: event.pointerId, assetId, x: event.clientX, y: event.clientY };
    this.canvas.classList.add('is-dragging');
    try {
      this.canvas.setPointerCapture(event.pointerId);
    } catch {
      // Pointer capture is not supported in every browser.
    }
  };
  private readonly onPointerMove = (event: PointerEvent): void => {
    if (!this.drag || this.drag.pointerId !== event.pointerId) return;
    const deltaX = event.clientX - this.drag.x;
    const deltaY = event.clientY - this.drag.y;
    this.motion.rotateBy(this.drag.assetId, deltaY * 0.006, deltaX * 0.009);
    this.drag.x = event.clientX;
    this.drag.y = event.clientY;
    this.queueFrame();
  };
  private readonly onPointerEnd = (event: PointerEvent): void => {
    if (!this.drag || this.drag.pointerId !== event.pointerId) return;
    this.drag = null;
    this.canvas?.classList.remove('is-dragging');
    if (this.canvas?.hasPointerCapture?.(event.pointerId)) this.canvas.releasePointerCapture(event.pointerId);
    this.queueFrame();
  };
  private readonly onKeyDown = (event: KeyboardEvent): void => {
    if (this.presentation === 'showcase') return;
    const id = this.configuredAssets[0]?.id;
    if (!id) return;
    const amount = 0.18;
    if (event.key === 'ArrowLeft') this.motion.rotateBy(id, 0, -amount);
    else if (event.key === 'ArrowRight') this.motion.rotateBy(id, 0, amount);
    else if (event.key === 'ArrowUp') this.motion.rotateBy(id, -amount, 0);
    else if (event.key === 'ArrowDown') this.motion.rotateBy(id, amount, 0);
    else return;
    event.preventDefault();
    this.queueFrame();
  };

  ngAfterViewInit(): void {
    const canvas = this.canvasRef?.nativeElement;
    if (!canvas) return;
    this.canvas = canvas;

    try {
      this.createScene(canvas);
      this.setupMotionPreference();
      this.setupObservers(canvas);
      this.attachPointerListeners(canvas);
      this.document.addEventListener('visibilitychange', this.onVisibilityChange);
      this.resizeScene();
      this.queueFrame();
      if (this.presentation !== 'showcase') {
        this.assetStates.set(this.configuredAssets.map(({ id, name, category }) => ({ id, name, category, status: 'loading' })));
        this.updateScrollProgress();
      }
      void Promise.all(this.configuredAssets.map((asset) => this.loadAsset(asset)));
    } catch {
      this.renderer?.dispose();
      this.renderer?.forceContextLoss();
      this.renderer = null;
      this.webglUnavailable.set(true);
    }
  }

  ngOnDestroy(): void {
    this.destroyed = true;
    if (this.frameId !== null) this.document.defaultView?.cancelAnimationFrame(this.frameId);
    this.frameId = null;
    this.resizeObserver?.disconnect();
    this.intersectionObserver?.disconnect();
    this.document.removeEventListener('visibilitychange', this.onVisibilityChange);
    this.scrollTarget?.removeEventListener('scroll', this.onScroll);
    if (!this.scrollTarget) this.document.defaultView?.removeEventListener('scroll', this.onScroll);
    this.scrollTarget = null;
    this.document.defaultView?.removeEventListener('resize', this.onResize);
    if (this.motionQuery) {
      if (typeof this.motionQuery.removeEventListener === 'function')
        this.motionQuery.removeEventListener('change', this.onMotionPreferenceChange);
      else this.motionQuery.removeListener(this.onMotionPreferenceChange);
    }
    this.detachPointerListeners();
    this.canvas?.removeEventListener('keydown', this.onKeyDown);
    this.instances.forEach((instance) => instance.dispose());
    this.instances.clear();
    this.roots.clear();
    this.meshes.clear();
    this.motion.dispose();
    this.renderer?.dispose();
    this.renderer?.forceContextLoss();
    this.renderer = null;
    this.scene = null;
  }

  rotate(id: string, amount: number): void {
    this.motion.rotateBy(id, 0, amount);
    this.queueFrame();
  }

  reset(id: string): void {
    this.motion.resetRotation(id);
    this.queueFrame();
  }

  retry(id: string): void {
    const asset = this.configuredAssets.find((candidate) => candidate.id === id);
    if (!asset || this.destroyed) return;
    const oldInstance = this.instances.get(id);
    if (oldInstance) {
      this.scene?.remove(this.roots.get(id) ?? oldInstance.object);
      oldInstance.dispose();
      this.instances.delete(id);
      this.roots.delete(id);
      this.meshes.delete(id);
      this.motion.unregister(id);
    }
    this.setState(id, { status: 'loading', error: undefined });
    void this.loadAsset(asset);
  }

  private createScene(canvas: HTMLCanvasElement): void {
    const homeScene = this.presentation !== 'showcase';
    this.scene = new THREE.Scene();
    if (!homeScene) this.scene.background = new THREE.Color('#f5f0e6');
    this.camera = new THREE.PerspectiveCamera(38, 1, 0.1, 60);
    this.camera.position.set(0, 0, 7.6);
    this.camera.lookAt(0, 0.1, 0);

    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: homeScene, powerPreference: 'low-power' });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = this.presentation === 'home-hero' ? 1.03 : 1.05;
    this.renderer.setClearColor(this.presentation === 'home-hero' ? '#183d2e' : '#f5f0e6', homeScene ? 0 : 1);
    this.raycaster = new THREE.Raycaster();

    this.scene.add(new THREE.HemisphereLight('#fff7eb', '#415146', homeScene ? 1.45 : 2.05));
    const key = new THREE.DirectionalLight('#fff0dc', homeScene ? 2.55 : 3.2);
    key.position.set(-3, 4.5, 4.5);
    this.scene.add(key);
    const fill = new THREE.DirectionalLight('#d9e5d1', homeScene ? 0.78 : 1.35);
    fill.position.set(3.5, 1.2, 3.2);
    this.scene.add(fill);
    const rim = new THREE.DirectionalLight('#f6d7bf', homeScene ? 1.65 : 1.4);
    rim.position.set(0.5, 3.5, -4.5);
    this.scene.add(rim);
  }

  private async loadAsset(asset: SceneAsset): Promise<void> {
    const generation = (this.generations.get(asset.id) ?? 0) + 1;
    this.generations.set(asset.id, generation);
    try {
      const instance = await this.assetsService.load(asset.url, { maxDimension: 1.38 });
      if (this.destroyed || this.generations.get(asset.id) !== generation || !this.scene) {
        instance.dispose();
        return;
      }

      const object = instance.object;
      if ('rotation' in asset) object.rotation.set(asset.rotation.x, asset.rotation.y, asset.rotation.z);
      if (this.presentation === 'home-hero') {
        object.traverse((child) => {
          const mesh = child as THREE.Mesh;
          if (!mesh.isMesh) return;
          for (const material of Array.isArray(mesh.material) ? mesh.material : [mesh.material]) {
            const pbrMaterial = material as THREE.MeshStandardMaterial;
            pbrMaterial.metalness = 0;
            pbrMaterial.roughness = Math.min(pbrMaterial.roughness, 0.48);
            pbrMaterial.needsUpdate = true;
          }
        });
      }
      this.scene.add(object);
      this.instances.set(asset.id, instance);
      const meshes: THREE.Object3D[] = [];
      object.traverse((child) => {
        const mesh = child as THREE.Mesh;
        if (!mesh.isMesh) return;
        mesh.userData['assetId'] = asset.id;
        meshes.push(mesh);
      });
      this.meshes.set(asset.id, meshes);
      const motionRoot = this.motion.register({
        id: asset.id,
        object,
        position: 'position' in asset ? asset.position : { x: 0, y: -0.72, z: 0 },
        scale: 'scale' in asset ? asset.scale : 1,
        floatAmplitude: this.presentation === 'home-hero' ? 0.018 : 0.045,
        floatSpeed: asset.speed,
        floatPhase: asset.phase,
        rotationSpeed: asset.rotationSpeed,
        idleTiltAmplitude: 'idleTiltAmplitude' in asset ? asset.idleTiltAmplitude : { x: 0, y: 0, z: 0 },
        scrollOffset: 'scroll' in asset ? asset.scroll : { x: 0, y: 0, z: 0 },
        scrollRotation: 'scrollRotation' in asset ? asset.scrollRotation : { x: 0, y: 0, z: 0 },
      });
      this.roots.set(asset.id, motionRoot);
      this.layoutModels();
      this.setState(asset.id, { status: 'loaded', error: undefined });
      this.queueFrame();
    } catch {
      if (this.destroyed || this.generations.get(asset.id) !== generation) return;
      this.setState(asset.id, { status: 'error', error: 'This model could not be loaded.' });
    }
  }

  private setState(id: string, changes: Pick<ShowcaseAssetState, 'status' | 'error'>): void {
    this.assetStates.update((states) => states.map((state) => (state.id === id ? { ...state, ...changes } : state)));
  }

  private layoutModels(): void {
    if (!this.canvas || !this.camera) return;
    const bounds = (this.canvas.parentElement ?? this.canvas).getBoundingClientRect();
    const aspect = Math.max(0.55, bounds.width / Math.max(bounds.height, 1));
    const cameraDistance = this.presentation === 'home-hero'
      ? Math.max(4.8, 5.8 / Math.max(aspect, 1))
      : this.presentation === 'home-bakery'
        ? Math.max(3.7, 4.4 / Math.max(aspect, 1))
        : this.presentation === 'explore-feature'
          ? Math.max(3.2, 4.1 / Math.max(aspect, 1))
          : Math.max(5.5, 7.7 / Math.max(aspect, 1));
    this.camera.position.z = cameraDistance;
    this.camera.aspect = bounds.width > 0 && bounds.height > 0 ? bounds.width / bounds.height : 1;
    this.camera.updateProjectionMatrix();
    if (this.presentation !== 'showcase') return;
    const spacing = THREE.MathUtils.clamp(aspect * 1.05, 1.3, 2.2);
    SHOWCASE_ASSETS.forEach((asset, index) => {
      if (!this.roots.has(asset.id)) return;
      this.motion.setPosition(asset.id, { x: (index - 1) * spacing, y: -0.72, z: 0 });
    });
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
    const target = canvas.parentElement ?? canvas;
    const ResizeObserverConstructor = view
      ? (Reflect.get(view, 'ResizeObserver') as typeof ResizeObserver | undefined)
      : undefined;
    if (ResizeObserverConstructor) {
      this.resizeObserver = new ResizeObserverConstructor(this.onResize);
      this.resizeObserver.observe(target);
    } else view?.addEventListener('resize', this.onResize);

    if (view && 'IntersectionObserver' in view) {
      this.intersectionObserver = new IntersectionObserver(([entry]) => {
        this.isInViewport = entry.isIntersecting;
        this.motion.resetClock();
        this.queueFrame();
      });
      this.intersectionObserver.observe(target);
    }
    if (this.presentation !== 'showcase' && view) {
      this.scrollTarget = canvas.closest<HTMLElement>('.web-layout');
      if (this.scrollTarget) this.scrollTarget.addEventListener('scroll', this.onScroll, { passive: true });
      else view.addEventListener('scroll', this.onScroll, { passive: true });
    }
  }

  private readonly onScroll = (): void => this.updateScrollProgress();

  private updateScrollProgress(): void {
    const view = this.document.defaultView;
    if (!view || this.presentation === 'showcase') return;
    const anchor = this.presentation === 'home-hero'
      ? this.canvas?.closest('.cover')
      : this.presentation === 'home-bakery'
        ? this.canvas?.closest('.intro-image')
        : this.canvas?.closest('.explore-model');
    const scrollTop = this.scrollTarget?.scrollTop ?? view.scrollY;
    const start = anchor ? anchor.getBoundingClientRect().top + scrollTop : 0;
    const span = anchor ? anchor.getBoundingClientRect().height : view.innerHeight;
    this.motion.setScrollProgress(THREE.MathUtils.clamp((scrollTop - start) / Math.max(span, 1), 0, 1));
    this.queueFrame();
  }

  private resizeScene(): void {
    if (!this.canvas || !this.renderer || !this.camera) return;
    const target = this.canvas.parentElement ?? this.canvas;
    const bounds = target.getBoundingClientRect();
    const width = Math.max(1, bounds.width || this.canvas.clientWidth);
    const height = Math.max(1, bounds.height || this.canvas.clientHeight);
    const pixelRatioLimit = this.presentation === 'showcase' ? 1.5 : 1.25;
    this.renderer.setPixelRatio(Math.min(this.document.defaultView?.devicePixelRatio || 1, pixelRatioLimit));
    this.renderer.setSize(width, height, false);
    this.layoutModels();
    this.queueFrame();
  }

  private attachPointerListeners(canvas: HTMLCanvasElement): void {
    canvas.addEventListener('pointerdown', this.onPointerDown);
    canvas.addEventListener('pointermove', this.onPointerMove);
    canvas.addEventListener('pointerup', this.onPointerEnd);
    canvas.addEventListener('pointercancel', this.onPointerEnd);
    canvas.addEventListener('lostpointercapture', this.onPointerEnd);
    canvas.addEventListener('keydown', this.onKeyDown);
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
