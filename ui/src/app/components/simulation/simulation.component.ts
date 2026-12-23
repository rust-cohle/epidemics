import { AfterViewInit, Component, ElementRef, OnDestroy, OnInit, ViewChild, signal } from '@angular/core';
import { EARTH_GRAVITY, EpidemicsWorldConfig, IEpidemicsSnapshot, ISpaceTimeEpidemicsRecord, ISpaceTimeRecord } from '@epidemics/engine';
import { Subscription } from 'rxjs';
import { ComputationEvent, IComputationProgressEvent, IComputationProgress, SocketService } from '../../services/io/socket/socket.service';
import { ResourceCreated } from '../../services/io/rest/rest.service';
import { RemoteReplayRunnerService } from '../../services/runner/remote-replay-runner.service';
import { CanvasDrawingService } from '../../services/drawing/canvas-drawing.service';
import { HttpEvent, HttpEventType, HttpProgressEvent } from '@angular/common/http';

interface EpidemicsCounts {
  normal: number;
  contagious: number;
  infected: number;
  immunized: number;
  dead: number;
  total: number;
}

interface VirusPreset {
  name: string;
  transmissionPercent: number;
  interactionRadiusMeters: number;
  incubationDays: number;
  recoveryDays: number;
  mortalityPercent: number;
  initialContagiousRatio: number;
  durationDays: number;
}

@Component({
  standalone: false,
  selector: 'app-simulation',
  templateUrl: './simulation.component.html',
  styleUrls: ['./simulation.component.scss'],
  providers: [CanvasDrawingService]
})
export class SimulationComponent implements OnInit, AfterViewInit, OnDestroy {
  @ViewChild("canvasParent", { read: ElementRef }) canvasParentRef: ElementRef | null = null;
  @ViewChild("canvas2D", { read: ElementRef }) canvas2DRef: ElementRef | null = null;
  @ViewChild("chartCanvas", { read: ElementRef }) chartCanvasRef: ElementRef | null = null;
  @ViewChild("seekBar", { read: ElementRef }) seekBarRef: ElementRef<HTMLInputElement> | null = null;

  context: CanvasRenderingContext2D | null = null;
  animationPlaying = signal(false);
  hasRecord = false;

  // --- Replay player state ---
  currentDay = signal(1);
  totalFrames: number = 0;
  recordFps: number = 20;
  recordDurationDays: number = 120;
  seeking: boolean = false;

  // --- Simulation parameters (human units, converted to engine units at send time) ---
  // Time unit is the simulated day; fps means frames per simulated day.
  numberOfPersons: number = 100;
  initialContagiousCount: number = 5;
  transmissionPercent: number = 20; // % per simulated day of contact
  interactionRadiusMeters: number = 0.6;
  incubationDays: number = 5;
  recoveryDays: number = 14;
  mortalityPercent: number = 2;
  durationDays: number = 120; // simulated world time, in days
  fps: number = 20; // frames per simulated day
  playbackSpeed: number = 10; // simulated days per real second

  // --- Metapopulation zones ("islands") ---
  zoneCols: number = 2;
  zoneRows: number = 2;
  travelPercentPerDay: number = 1; // % chance per simulated day that a person travels
  travelStayDays: number = 3; // average visit duration abroad, in days

  // --- Virus presets: approximate real-world values in days, with transmission
  // (% per simulated day of contact) tuned headlessly so each epidemic unfolds
  // across its duration. This toy world mixes fast, so %/day runs high.
  readonly presets: VirusPreset[] = [
    { name: 'Cold', transmissionPercent: 35, interactionRadiusMeters: 0.6, incubationDays: 2, recoveryDays: 7, mortalityPercent: 0, initialContagiousRatio: 0.10, durationDays: 60 },
    { name: 'Flu', transmissionPercent: 25, interactionRadiusMeters: 0.8, incubationDays: 3, recoveryDays: 7, mortalityPercent: 1, initialContagiousRatio: 0.10, durationDays: 60 },
    { name: 'COVID', transmissionPercent: 20, interactionRadiusMeters: 0.6, incubationDays: 5, recoveryDays: 14, mortalityPercent: 2, initialContagiousRatio: 0.05, durationDays: 120 },
    { name: 'Measles', transmissionPercent: 90, interactionRadiusMeters: 1.5, incubationDays: 12, recoveryDays: 8, mortalityPercent: 5, initialContagiousRatio: 0.05, durationDays: 60 },
    { name: 'Ebola', transmissionPercent: 45, interactionRadiusMeters: 0.3, incubationDays: 10, recoveryDays: 21, mortalityPercent: 50, initialContagiousRatio: 0.10, durationDays: 150 },
  ];

  // --- World config (shared with canvas) ---
  gravity = EARTH_GRAVITY;
  elasticityX = 0.75;
  elasticityY = 0.75;

  // --- Computation state ---
  isComputing: boolean = false;
  isDownloading: boolean = false;
  computationProgress: IComputationProgress | null = null;
  downloadProgress: number = 0;
  errorMessage: string | null = null;

  // --- Statistics ---
  currentCounts = signal<EpidemicsCounts>({ normal: 0, contagious: 0, infected: 0, immunized: 0, dead: 0, total: 0 });
  epidemicsHistory: IEpidemicsSnapshot[] = [];
  peakContagious = signal(0);
  peakContagiousFrame = signal(0);

  // --- Replay-following state (chart + table track the timeline playhead) ---
  private recordEpidemics: IEpidemicsSnapshot[] = [];
  private currentFrame: number = 0;
  private lastChartDrawMs: number = 0;

  private subscriptions: Subscription[] = [];

  constructor(
    private drawing: CanvasDrawingService,
    private socketService: SocketService,
    private remoteRunner: RemoteReplayRunnerService
  ) {
    this.remoteRunner.onAnimationEnd = () => this.animationPlaying.set(false);
    this.remoteRunner.onFrameChange = (frame) => this.onReplayFrame(frame);
  }

  get canvas2D(): HTMLCanvasElement {
    return this.canvas2DRef?.nativeElement;
  }

  get chartCanvas(): HTMLCanvasElement {
    return this.chartCanvasRef?.nativeElement;
  }

  ngOnInit() {
    const latestComputationSub = this.socketService.computationProgress$()
      .subscribe(this.updateComputationState.bind(this));

    const downloadSub = this.remoteRunner.downloadProgress$()
      .subscribe(event => this.updateDownloadState(event));

    this.subscriptions.push(latestComputationSub, downloadSub);
  }

  ngAfterViewInit(): void {
    if (!this.canvasParentRef || !this.canvas2DRef) {
      console.error("Canvas ViewChilds not resolved!", {
        canvasParent: !!this.canvasParentRef,
        canvas2D: !!this.canvas2DRef,
      });
      return;
    }
    this.initialize();
    this.drawing.interactionRadiusMeters = this.interactionRadiusMeters;
    this.drawing.zoneCols = this.zoneCols;
    this.drawing.zoneRows = this.zoneRows;
    this.drawing.drawInitialFrame();
    this.clearChart();
  }

  ngOnDestroy(): void {
    this.remoteRunner.release();
    this.remoteRunner.onAnimationEnd = null;
    this.remoteRunner.onFrameChange = null;
    this.subscriptions.forEach(subscription => subscription.unsubscribe());
  }

  simulate(): void {
    if (!this.canvas2D) return;

    this.remoteRunner.release();
    this.hasRecord = false;
    this.resetStatistics();
    this.errorMessage = null;

    this.remoteRunner.initialize({
      width: this.canvas2D.width,
      height: this.canvas2D.height,
      numberOfPersons: this.numberOfPersons,
      // Transmission is a per-simulated-day rate; the engine rolls per frame, so
      // convert with fps (frames per sim-day): p_tick = 1 - (1 - p_day) ^ (1 / fps)
      transmissionProbability: 1 - Math.pow(1 - this.transmissionPercent / 100, 1 / this.fps),
      interactionRadius: this.interactionRadiusMeters,
      initialContagiousRatio: Math.min(1, this.initialContagiousCount / Math.max(1, this.numberOfPersons)),
      incubationIterations: Math.max(1, Math.round(this.incubationDays * this.fps)),
      recoveryIterations: Math.max(1, Math.round(this.recoveryDays * this.fps)),
      mortalityProbability: this.mortalityPercent / 100,
      zoneCols: this.zoneCols,
      zoneRows: this.zoneRows,
      // Travel is a per-simulated-day rate; the engine rolls per frame (same
      // conversion as transmission). No travel when the grid is a single zone.
      travelProbability: this.hasMultipleZones
        ? 1 - Math.pow(1 - this.travelPercentPerDay / 100, 1 / this.fps)
        : 0,
      travelStayIterations: Math.max(1, Math.round(this.travelStayDays * this.fps)),
    } as EpidemicsWorldConfig);

    this.animationPlaying.set(false);
    this.drawing.interactionRadiusMeters = this.interactionRadiusMeters;
    this.drawing.zoneCols = this.zoneCols;
    this.drawing.zoneRows = this.zoneRows;
    this.remoteRunner.playbackSpeed = this.playbackSpeed;
    this.remoteRunner.startAnimation({
      fps: this.fps,
      duration: this.durationDays,
      unitInMs: 1000,
    }).then(() => {
      const record = this.remoteRunner.spacetimeRecord as ISpaceTimeEpidemicsRecord;
      this.totalFrames = record?.snapshots?.length ?? 0;
      this.recordFps = record?.metadata?.fps ?? this.fps;
      this.recordDurationDays = record?.metadata?.duration ?? this.durationDays;
      this.recordEpidemics = record?.epidemics ?? [];
      this.currentDay.set(1);
      this.hasRecord = true;
      this.animationPlaying.set(true);
    }).catch((err) => {
      console.error("Simulation failed:", err);
      this.errorMessage = err?.message || "Simulation failed. Check console for details.";
      this.isComputing = false;
      this.isDownloading = false;
    });
  }

  toggleAnimation(): void {
    this.remoteRunner.toggleAnimation();
    this.animationPlaying.set(this.remoteRunner.animationPlaying);
  }

  applyPreset(preset: VirusPreset): void {
    this.transmissionPercent = preset.transmissionPercent;
    this.interactionRadiusMeters = preset.interactionRadiusMeters;
    this.incubationDays = preset.incubationDays;
    this.recoveryDays = preset.recoveryDays;
    this.mortalityPercent = preset.mortalityPercent;
    this.initialContagiousCount = Math.max(1, Math.round(preset.initialContagiousRatio * this.numberOfPersons));
    this.durationDays = preset.durationDays;
    this.drawing.interactionRadiusMeters = this.interactionRadiusMeters;
    if (!this.hasRecord) {
      this.drawing.drawInitialFrame();
    }
  }

  onInteractionRadiusChange(value: number): void {
    this.interactionRadiusMeters = value;
    this.drawing.interactionRadiusMeters = value;
    if (!this.hasRecord) {
      this.drawing.drawInitialFrame();
    }
  }

  onPersonsChange(value: number): void {
    this.numberOfPersons = value;
    this.initialContagiousCount = Math.min(Math.max(1, this.initialContagiousCount), value);
  }

  get hasMultipleZones(): boolean {
    return this.zoneCols * this.zoneRows > 1;
  }

  onZonesChange(): void {
    // Zone boundaries reflect the sliders only until a record exists; during
    // replay they stay as simulated (same pattern as the interaction radius).
    if (!this.hasRecord) {
      this.drawing.zoneCols = this.zoneCols;
      this.drawing.zoneRows = this.zoneRows;
      this.drawing.drawInitialFrame();
    }
  }

  setPlaybackSpeed(value: number): void {
    this.playbackSpeed = value;
    this.remoteRunner.playbackSpeed = value;
  }

  onSeek(event: Event): void {
    const frame = Number((event.target as HTMLInputElement).value);
    this.remoteRunner.seekToFrame(frame);
  }

  /** Called by the runner on every drawn frame; updates the seek bar, day counter,
   *  statistics table and chart so they all follow the timeline playhead. */
  private onReplayFrame(frame: number): void {
    if (!this.seeking && this.seekBarRef?.nativeElement) {
      this.seekBarRef.nativeElement.value = String(frame);
    }
    const day = Math.min(Math.floor(frame / this.recordFps) + 1, this.recordDurationDays);
    if (day !== this.currentDay()) {
      this.currentDay.set(day);
    }
    this.currentFrame = frame;
    this.updateCountsAtFrame(frame);
    // Throttle chart redraws to ~20fps
    const now = performance.now();
    if (now - this.lastChartDrawMs > 50) {
      this.lastChartDrawMs = now;
      this.drawChart();
    }
  }

  /** Statistics table counts at a replay frame. The record stores one initial
   *  counts entry before the per-frame entries, so snapshot frame f maps to
   *  epidemics[f + 1]. */
  private updateCountsAtFrame(frame: number): void {
    if (this.recordEpidemics.length === 0) return;
    const index = Math.min(frame + 1, this.recordEpidemics.length - 1);
    const c = this.recordEpidemics[index].counts;
    const next: EpidemicsCounts = {
      normal: c["N"] ?? 0,
      contagious: c["C"] ?? 0,
      infected: c["In"] ?? 0,
      immunized: c["Im"] ?? 0,
      dead: c["D"] ?? 0,
      total: (c["N"] ?? 0) + (c["C"] ?? 0) + (c["In"] ?? 0) + (c["Im"] ?? 0) + (c["D"] ?? 0),
    };
    const cur = this.currentCounts();
    if (next.normal !== cur.normal || next.contagious !== cur.contagious
      || next.infected !== cur.infected || next.immunized !== cur.immunized
      || next.dead !== cur.dead) {
      this.currentCounts.set(next);
    }
  }

  /** Real-world seconds the replay will take at the current speed. */
  get runtimeSeconds(): number {
    return this.durationDays / this.playbackSpeed;
  }

  get maxFrame(): number {
    return Math.max(0, this.totalFrames - 1);
  }

  initialize(): void {
    this.drawing.context = this.canvas2D.getContext("2d");
    this.remoteRunner.drawing = this.drawing;
  }

  updateComputationState(event: IComputationProgressEvent<ISpaceTimeRecord | ResourceCreated>): void {
    if (!event) return;

    this.isComputing = event.type === ComputationEvent.Progressing;

    if (this.isComputing && event.progress) {
      this.computationProgress = event.progress;

      // Update statistics from the new epidemics snapshots (delta since last event)
      if (event.progress.epidemics && event.progress.epidemics.length > 0) {
        this.epidemicsHistory = [...this.epidemicsHistory, ...event.progress.epidemics];
        this.updateStatisticsFromHistory();
        this.drawChart();
      }
    }

    if (event.type === ComputationEvent.Complete) {
      this.isComputing = false;
      this.computationProgress = null;
    }

    if (event.type === ComputationEvent.Failed) {
      this.isComputing = false;
      this.computationProgress = null;
    }
  }

  updateDownloadState(event: HttpEvent<any>): void {
    if (!event) return;

    this.isDownloading = event.type === HttpEventType.DownloadProgress;
    if (this.isDownloading) {
      const progressEvent = event as HttpProgressEvent;
      if (progressEvent.total) {
        this.downloadProgress = (progressEvent.loaded / progressEvent.total) * 100;
      }
    }
  }

  private resetStatistics(): void {
    this.currentCounts.set({ normal: 0, contagious: 0, infected: 0, immunized: 0, dead: 0, total: 0 });
    this.epidemicsHistory = [];
    this.peakContagious.set(0);
    this.peakContagiousFrame.set(0);
    this.recordEpidemics = [];
    this.currentFrame = 0;
    this.clearChart();
  }

  private updateStatisticsFromHistory(): void {
    if (this.epidemicsHistory.length === 0) return;

    const latest = this.epidemicsHistory[this.epidemicsHistory.length - 1];
    const c = latest.counts;

    this.currentCounts.set({
      normal: c["N"] ?? 0,
      contagious: c["C"] ?? 0,
      infected: c["In"] ?? 0,
      immunized: c["Im"] ?? 0,
      dead: c["D"] ?? 0,
      total: (c["N"] ?? 0) + (c["C"] ?? 0) + (c["In"] ?? 0) + (c["Im"] ?? 0) + (c["D"] ?? 0),
    });

    // Track peak contagious
    this.epidemicsHistory.forEach((snapshot, index) => {
      const contagious = snapshot.counts["C"] ?? 0;
      if (contagious > this.peakContagious()) {
        this.peakContagious.set(contagious);
        this.peakContagiousFrame.set(index);
      }
    });
  }

  private clearChart(): void {
    if (!this.chartCanvas) return;
    const ctx = this.chartCanvas.getContext("2d");
    if (!ctx) return;
    ctx.clearRect(0, 0, this.chartCanvas.width, this.chartCanvas.height);
    this.drawEmptyChart(ctx);
  }

  private drawEmptyChart(ctx: CanvasRenderingContext2D): void {
    const width = this.chartCanvas.width;
    const height = this.chartCanvas.height;

    ctx.fillStyle = "#1a1a2e";
    ctx.fillRect(0, 0, width, height);

    ctx.fillStyle = "#555";
    ctx.font = "14px sans-serif";
    ctx.textAlign = "center";
    ctx.fillText("Run a simulation to see the epidemics curve", width / 2, height / 2);
    ctx.textAlign = "left";
  }

  private drawChart(): void {
    if (!this.chartCanvas) return;

    const ctx = this.chartCanvas.getContext("2d");
    if (!ctx) return;

    const width = this.chartCanvas.width;
    const height = this.chartCanvas.height;

    // During replay, follow the playhead: draw the record's counts up to the
    // current frame. During computation, draw the accumulated progress history.
    const replaying = this.hasRecord && this.recordEpidemics.length > 0;
    const data = replaying ? this.recordEpidemics : this.epidemicsHistory;
    if (data.length === 0) {
      this.drawEmptyChart(ctx);
      return;
    }
    const visiblePoints = replaying
      ? Math.min(this.currentFrame + 2, data.length)
      : data.length;

    const padding = 30;
    const chartWidth = width - padding * 2;
    const chartHeight = height - padding * 2;

    // Background
    ctx.fillStyle = "#1a1a2e";
    ctx.fillRect(0, 0, width, height);

    // Find max value for scaling (full dataset, so the y-axis stays stable
    // while the curve grows with the playhead)
    const maxCount = Math.max(
      ...data.map(s =>
        Math.max(s.counts["N"] ?? 0, s.counts["C"] ?? 0, s.counts["In"] ?? 0, s.counts["Im"] ?? 0, s.counts["D"] ?? 0)
      ),
      1
    );

    const dataLength = data.length;
    const xStep = dataLength > 1 ? chartWidth / (dataLength - 1) : 0;

    // Draw grid lines
    ctx.strokeStyle = "#2a2a3e";
    ctx.lineWidth = 1;
    for (let i = 0; i <= 4; i++) {
      const y = padding + (chartHeight / 4) * i;
      ctx.beginPath();
      ctx.moveTo(padding, y);
      ctx.lineTo(width - padding, y);
      ctx.stroke();
    }

    // Draw lines for each state
    const states: { key: string; color: string; label: string }[] = [
      { key: "N", color: "#4a9e4a", label: "Normal" },
      { key: "C", color: "#e8a030", label: "Contagious" },
      { key: "In", color: "#e8d030", label: "Infected" },
      { key: "Im", color: "#30a0e8", label: "Immunized" },
      { key: "D", color: "#e83030", label: "Dead" },
    ];

    states.forEach(state => {
      ctx.strokeStyle = state.color;
      ctx.lineWidth = 2;
      ctx.beginPath();

      for (let index = 0; index < visiblePoints; index++) {
        const value = data[index].counts[state.key] ?? 0;
        const x = padding + index * xStep;
        const y = padding + chartHeight - (value / maxCount) * chartHeight;

        if (index === 0) {
          ctx.moveTo(x, y);
        } else {
          ctx.lineTo(x, y);
        }
      }

      ctx.stroke();
    });

    // Playhead marker at the current timeline position
    if (replaying && visiblePoints > 0) {
      const playheadX = padding + (visiblePoints - 1) * xStep;
      ctx.strokeStyle = "rgba(122, 162, 247, 0.6)";
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(playheadX, padding);
      ctx.lineTo(playheadX, height - padding);
      ctx.stroke();
    }

    // Draw axis labels
    ctx.fillStyle = "#888";
    ctx.font = "10px sans-serif";
    ctx.fillText("0", padding - 15, height - padding + 5);
    ctx.fillText(String(maxCount), padding - 25, padding + 5);
    ctx.fillText(String(dataLength), width - padding - 10, height - padding + 15);

    // Draw legend
    let legendX = padding;
    const legendY = 12;
    states.forEach(state => {
      ctx.fillStyle = state.color;
      ctx.fillRect(legendX, legendY - 8, 10, 10);
      ctx.fillStyle = "#ccc";
      ctx.fillText(state.label, legendX + 14, legendY);
      legendX += 80;
    });
  }

  onGravityChange(value: number): void {
    this.gravity = value;
  }

  onElasticityXChange(value: number): void {
    this.elasticityX = value;
  }

  onElasticityYChange(value: number): void {
    this.elasticityY = value;
  }
}
