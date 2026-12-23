import { AfterViewInit, Component, ElementRef, OnInit, ViewChild } from '@angular/core';
import { FormControl } from '@angular/forms';
import { CannonBallWorldConfig, EARTH_GRAVITY, generateCannonBallWorld } from '@epidemics/engine';
import { CanvasDrawingService } from '../../../services/drawing/canvas-drawing.service';
import { LiveRunnerService } from '../../../services/runner/live-runner.service';
import { SyncReplayRunnerService } from '../../../services/runner/sync-replay-runner.service';
import { ICanvasRunner } from '../../../services/runner/runner.interface';

@Component({
  standalone: false,
  selector: 'app-cannon-ball',
  templateUrl: './cannon-ball.component.html',
  styleUrls: ['./cannon-ball.component.scss'],
  providers: [CanvasDrawingService]
})
export class CannonBallComponent implements OnInit, AfterViewInit {
  @ViewChild("canvasParent", { read: ElementRef }) canvasParentRef: ElementRef | null = null;

  @ViewChild("canvas2D", { read: ElementRef }) canvas2DRef: ElementRef | null = null;

  context: CanvasRenderingContext2D | null = null;

  runner: ICanvasRunner;

  // Runner config
  runnerType = new FormControl('live');

  // World config — params apply on Restart (the world is regenerated then)
  numberOfBalls = 50;
  ballRadiusPx = 10;
  initialSpeed = 12;
  spawnPattern: 'point' | 'spread' = 'point';
  gravity = EARTH_GRAVITY;
  elasticityX = 0.75;
  elasticityY = 0.75;
  numberOfObstacles = 3;
  numberOfLights = 1;
  lightRadiusPx = 5;
  lightIntensityMin = 0.5;
  lightIntensityMax = 1.5;
  lightShadows = true;

  constructor(private drawing: CanvasDrawingService,
    private replayRunner: SyncReplayRunnerService,
    private liveRunner: LiveRunnerService) { }

  get canvas2D(): HTMLCanvasElement {
    return this.canvas2DRef?.nativeElement;
  }

  ngOnInit() {
    this.runner = this.liveRunner;
  }

  ngAfterViewInit(): void {
    if (!this.canvasParentRef || !this.canvas2DRef) {
      return;
    }

    this.initialize();
    this.startAnimation();
  }

  ngOnDestroy(): void {
    this.runner.release();
  }

  startAnimation() {
    this.runner.release();
    this.runner = this.runnerType.value === "live" ? this.liveRunner : this.replayRunner;
    this.runner.worldConfig = this.getWorldConfig();

    if(this.runner instanceof SyncReplayRunnerService) {
      this.runner.world = generateCannonBallWorld(this.runner.worldConfig);
    }

    this.runner.startAnimation();
  }

  toggleAnimation() {
    this.runner.toggleAnimation();
  }

  initialize(): void {
    this.drawing.context = this.canvas2D.getContext("2d");

    const worldConfig = this.getWorldConfig();

    // init replay runner
    this.replayRunner.drawing = this.drawing;
    this.replayRunner.initialize(worldConfig);

    // init live runner
    this.liveRunner.drawing = this.drawing;
    this.liveRunner.initialize(worldConfig);
  }

  getWorldConfig(): CannonBallWorldConfig {
    return {
      width: this.drawing.canvas.width,
      height: this.drawing.canvas.height,
      numberOfPersons: this.numberOfBalls,
      gravity: this.gravity,
      elasticity: [this.elasticityX, this.elasticityY] as [number, number],
      ballRadiusPx: this.ballRadiusPx,
      initialSpeed: this.initialSpeed,
      spawnPattern: this.spawnPattern,
      numberOfObstacles: this.numberOfObstacles,
      numberOfLights: this.numberOfLights,
      lightRadiusPx: this.lightRadiusPx,
      // Sorted so the range stays valid whatever order the sliders were moved
      lightIntensityRange: [
        Math.min(this.lightIntensityMin, this.lightIntensityMax),
        Math.max(this.lightIntensityMin, this.lightIntensityMax),
      ] as [number, number],
      lightShadows: this.lightShadows,
    };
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
