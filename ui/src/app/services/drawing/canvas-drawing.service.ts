import { Injectable } from '@angular/core';
import { Line2D, Point2D, ImmovableBall, ImmovableLine, ImmovableSegment, numberToPixels, pointToPixels, vectorToPixels, NumberVector2D, PhysicalObjectType, Ball, ISpaceTimeSnapshot, numberArrayToPixels, ISnapshotObject, IEnlightedPointSnapshot } from '@epidemics/engine';
import { mirrorX } from '../../utils/graphics';

interface StyleConstants {
  bgColor: string;
}

interface EpidemicsColors {
  normal: string;
  infected: string;
  contagious: string;
  dead: string;
  immunized: string;
}

interface StrokeElementOptions {
  strokeStyle: string;
  strokeWidth: number;
}

interface FillElementOptions {
  fillStyle: string;
}

interface DrawingOptions {
  fill: boolean;
  options: FillElementOptions | StrokeElementOptions;
}

@Injectable()
export class CanvasDrawingService {
  private readonly STYLE_CONSTANTS: StyleConstants = {
    bgColor: "rgba(16, 25, 43, 1)"
  }

  private readonly DEFAULT_STROKE_ELEMENT_OPTIONS: StrokeElementOptions = {
    strokeStyle: "#aaaaaa",
    strokeWidth: 1
  };

  private readonly DEFAULT_FILL_ELEMENT_OPTIONS: FillElementOptions = {
    fillStyle: "#525252"
  };

  /**
   * Tone-mapping gain from engine light intensity (inverse-square falloff
   * over meter-scale distances yields small raw values) to peak drawing
   * alpha: peak = 1 - exp(-gain * totalIntensity). Each light contributes a
   * share of the peak proportional to its intensity, so the summed alpha
   * never exceeds the peak and many lights cannot clip the ball to white.
   */
  private readonly LIGHT_INTENSITY_GAIN = 8;

  private readonly DEFAULT_DRAWING_OPTIONS: DrawingOptions = {
    fill: true,
    options: this.DEFAULT_FILL_ELEMENT_OPTIONS
  };

  // Matches the chart legend and statistics table colors exactly
  private readonly DEFAULT_EPIDEMICS_COLORS: EpidemicsColors = {
    normal: "#4a9e4a",
    infected: "#e8d030",
    contagious: "#e8a030",
    dead: "#e83030",
    immunized: "#30a0e8",
  };

  private _context: CanvasRenderingContext2D;

  /** Interaction radius in meters, shown as a reference circle in the scale overlay. */
  interactionRadiusMeters: number | null = null;

  /** Metapopulation grid; boundaries are drawn when cols * rows > 1. */
  zoneCols: number = 1;
  zoneRows: number = 1;

  constructor() { }

  get canvas(): HTMLCanvasElement {
    return this._context.canvas;
  }

  get context(): CanvasRenderingContext2D {
    return this._context;
  }

  set context(context: CanvasRenderingContext2D) {
    this._context = context;
  }

  draw(snapshot: ISpaceTimeSnapshot, done: () => void) {
    this.context.clearRect(0, 0, this.canvas.width, this.canvas.height);

    this.context.beginPath();
    this.context.fillStyle = this.STYLE_CONSTANTS.bgColor;
    this.context.fillRect(0, 0, this.canvas.width, this.canvas.height);

    this.drawZoneBoundaries();
    this.drawObjects(snapshot);
    this.drawScaleOverlay();

    done();
  }

  /** Paints background + scale overlay; used before the first replay frame. */
  drawInitialFrame(): void {
    if (!this._context) {
      return;
    }
    this.context.fillStyle = this.STYLE_CONSTANTS.bgColor;
    this.context.fillRect(0, 0, this.canvas.width, this.canvas.height);
    this.drawZoneBoundaries();
    this.drawScaleOverlay();
  }

  /** Dashed lines splitting the canvas into the metapopulation zone grid.
   *  Drawn in screen space: the grid is symmetric, so the Y-mirror used for
   *  object positions maps the line set onto itself. */
  private drawZoneBoundaries(): void {
    if (this.zoneCols * this.zoneRows <= 1) {
      return;
    }

    const ctx = this.context;
    const w = this.canvas.width;
    const h = this.canvas.height;

    ctx.save();
    ctx.strokeStyle = "rgba(122, 162, 247, 0.25)";
    ctx.lineWidth = 1;
    ctx.setLineDash([6, 4]);
    ctx.beginPath();

    for (let i = 1; i < this.zoneCols; i++) {
      const x = (w / this.zoneCols) * i;
      ctx.moveTo(x, 0);
      ctx.lineTo(x, h);
    }

    for (let j = 1; j < this.zoneRows; j++) {
      const y = (h / this.zoneRows) * j;
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
    }

    ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();
  }

  /** Scale bar + interaction radius reference, drawn in screen space. */
  private drawScaleOverlay(): void {
    const ctx = this.context;
    const w = this.canvas.width;
    const h = this.canvas.height;

    ctx.save();
    ctx.font = "10px sans-serif";
    ctx.lineWidth = 1;

    // Scale bar (bottom-left): largest "nice" length fitting 25% of canvas width
    const niceLengths = [1, 2, 5, 10, 20, 50];
    const maxBarPx = w * 0.25;
    let barMeters = niceLengths[0];
    for (const length of niceLengths) {
      if (numberToPixels(length) <= maxBarPx) {
        barMeters = length;
      }
    }
    const barPx = numberToPixels(barMeters);
    const barX = 16;
    const barY = h - 18;

    ctx.strokeStyle = "#8888a0";
    ctx.beginPath();
    ctx.moveTo(barX, barY);
    ctx.lineTo(barX + barPx, barY);
    ctx.moveTo(barX, barY - 4);
    ctx.lineTo(barX, barY + 4);
    ctx.moveTo(barX + barPx, barY - 4);
    ctx.lineTo(barX + barPx, barY + 4);
    ctx.stroke();

    ctx.fillStyle = "#8888a0";
    ctx.textAlign = "left";
    ctx.fillText(`${barMeters} m`, barX, barY - 8);

    // Interaction radius reference (bottom-right): dashed circle + person-sized dot
    if (this.interactionRadiusMeters) {
      const rPx = numberToPixels(this.interactionRadiusMeters);
      const cx = w - 24 - rPx;
      const cy = h - 24 - rPx;

      ctx.strokeStyle = "#7aa2f7";
      ctx.setLineDash([4, 3]);
      ctx.beginPath();
      ctx.arc(cx, cy, rPx, 0, 2 * Math.PI);
      ctx.stroke();
      ctx.setLineDash([]);

      ctx.fillStyle = "#4a9e4a";
      ctx.beginPath();
      ctx.arc(cx, cy, numberToPixels(0.05), 0, 2 * Math.PI);
      ctx.fill();

      ctx.fillStyle = "#8888a0";
      ctx.textAlign = "right";
      ctx.fillText(`r = ${this.interactionRadiusMeters.toFixed(1)} m`, cx - rPx - 8, cy + 3);
    }

    ctx.restore();
  }

  drawObjects(snapshot: ISpaceTimeSnapshot) {
    // TODO: optimize
    snapshot.objects.sort((a, b) => {
      if (b.type === "ImmovableBall") {
        return 1;
      }

      return -1;
    })
      .filter(obj => obj.type === PhysicalObjectType.Ball ||
        obj.type === PhysicalObjectType.ImmovableBall ||
        obj.type === PhysicalObjectType.Person)
      .forEach(obj => {
        if(obj.type === PhysicalObjectType.Person) {
          this.drawPerson(obj);
          return;
        }

        this.drawBall(obj);
      });

    snapshot.objects
      .filter(obj => obj.type === PhysicalObjectType.ImmovableLine)
      .forEach(line => this.drawLine(line));

    snapshot.objects
      .filter(obj => obj.type === PhysicalObjectType.ImmovableSegment)
      .forEach(segment => this.drawSegment(segment));
  }

  drawBall(ball: ISnapshotObject) {
    const origin = mirrorX(numberArrayToPixels(ball.position), this.canvas) as [number, number];
    const radius = numberToPixels(ball.radius);

    // If ball is a light source
    if (ball.isLightSource) {
      // Draw light source glow
      this.drawEnlightingBall(ball);
      return;
    }

    // If ball is enlighted
    if (ball.enlightedPoints?.length) {
      this.drawEnlightedBall(ball);
      return;
    }

    // Normal ball
    this.drawCircle(origin, radius);
  }

  drawPerson(person: ISnapshotObject) {
    const origin = mirrorX(numberArrayToPixels(person.position), this.canvas) as [number, number];
    const radius = numberToPixels(person.radius);

    let personColor = this.DEFAULT_EPIDEMICS_COLORS.normal;
    switch(person.epidemics.state) {
      case "D":
        personColor = this.DEFAULT_EPIDEMICS_COLORS.dead
        break;
      case "In":
        personColor = this.DEFAULT_EPIDEMICS_COLORS.infected
        break;
      case "Im":
        personColor = this.DEFAULT_EPIDEMICS_COLORS.immunized
        break;
      case "C":
        personColor = this.DEFAULT_EPIDEMICS_COLORS.contagious
        break;
      default:
        personColor = this.DEFAULT_EPIDEMICS_COLORS.normal;
        break;
    }

    // Draw a circle whose color corresponds to person state
    this.drawCircle(origin, radius, {
      fill: true,
      options: {
        fillStyle: personColor
      }
    });
  }

  drawEnlightingBall(ball: ISnapshotObject): void {
    const origin = mirrorX(numberArrayToPixels(ball.position), this.canvas);
    const radius = numberToPixels(ball.radius);

    // Glow brightness follows the source magnitude so dim lights look dim;
    // the dot keeps a minimum alpha so the source stays locatable.
    const glowScale = Math.min(1, ball.lightMagnitude ?? 1);

    this.context.beginPath();

    const lightSource = mirrorX(vectorToPixels(new NumberVector2D(ball.position)), this.canvas) as NumberVector2D;
    const gradient = this.context.createRadialGradient(lightSource.x, lightSource.y, 0, lightSource.x, lightSource.y, 50);
    gradient.addColorStop(0, `rgba(255, 249, 232, ${0.2 * glowScale})`);
    gradient.addColorStop(1, `rgba(16, 25, 43, ${0.2 * glowScale})`);
    this.context.fillStyle = gradient;
    this.context.arc(lightSource.x, lightSource.y, 50, 0, 2 * Math.PI);
    this.context.fill();

    // Draw light source object
    this.context.beginPath();
    this.drawCircle(origin as [number, number], radius, {
      fill: true,
      options: {
        fillStyle: `rgba(255, 249, 232, ${Math.max(0.35, glowScale)})`
      }
    });
    this.context.fill();
  }

  drawEnlightedBall(ball: ISnapshotObject): void {
    const origin = mirrorX(numberArrayToPixels(ball.position), this.canvas) as [number, number];
    const radius = numberToPixels(ball.radius);

    // Base coat so the unlit side of the ball keeps the default color
    // instead of showing the background through transparent gradient stops.
    this.drawCircle(origin, radius);

    // Total light energy reaching this ball. Each source contributes a share
    // of one tone-mapped peak, so any number of lights accumulates smoothly
    // instead of stacking opaque fills that clip to white.
    const total = ball.enlightedPoints.reduce((sum, p) => sum + p.intensity, 0);
    if (total <= 0) {
      return;
    }
    const peak = 1 - Math.exp(-this.LIGHT_INTENSITY_GAIN * total);

    ball.enlightedPoints.forEach((enlightedPoint) => {
      this.context.save();
      this.context.globalCompositeOperation = "lighter";
      this.drawEnlightedPoint(origin, radius, enlightedPoint, peak * enlightedPoint.intensity / total);
      this.context.restore();
    });
  }

  private drawEnlightedPoint(origin: [number, number], radius: number, enlightedPoint: IEnlightedPointSnapshot, alpha: number): void {
    // Highlight centered on the incidence point (the ball surface facing
    // the light), converted to screen space like every other position.
    const incidence = mirrorX(vectorToPixels(new NumberVector2D(enlightedPoint.point)), this.canvas) as NumberVector2D;

    const gradient = this.context.createRadialGradient(
      incidence.x, incidence.y, 0,
      incidence.x, incidence.y, 2 * radius
    );
    gradient.addColorStop(0, `rgba(255, 249, 232, ${alpha})`);
    gradient.addColorStop(1, "rgba(255, 249, 232, 0)");
    this.context.beginPath();
    this.context.fillStyle = gradient;
    this.context.arc(origin[0], origin[1], radius, 0, 2 * Math.PI);
    this.context.fill();
  }

  drawLine(imvLine: ISnapshotObject) {
    this.drawStroke(() => {
      const line: Line2D = imvLine.line;

      let startPoint = line.point;
      let intersect1 = line.intersect(
        new Line2D(
          new Point2D([0, 0]),
          new NumberVector2D([0, 1])
        )
      );
      let intersect2 = line.intersect(
        new Line2D(
          new Point2D([this.canvas.width, 0]),
          new NumberVector2D([0, 1])
        )
      );

      startPoint = mirrorX(startPoint, this.canvas) as Point2D;
      intersect1 = mirrorX(intersect1, this.canvas) as Point2D;
      intersect2 = mirrorX(intersect2, this.canvas) as Point2D;

      this.context.beginPath();
      this.context.moveTo(startPoint.x, startPoint.y);
      this.context.lineTo(intersect1.x, intersect1.y);
      this.context.stroke();

      this.context.beginPath();
      this.context.moveTo(startPoint.x, startPoint.y);
      this.context.lineTo(intersect2.x, intersect2.y);
      this.context.stroke();
    });
  }

  drawSegment(imvSegment: ISnapshotObject) {
    this.drawStroke(() => {
      const [point1, point2] = imvSegment.bounds;
      const boundPoint1 = mirrorX(pointToPixels(point1), this.canvas) as Point2D;
      const boundPoint2 = mirrorX(pointToPixels(point2), this.canvas) as Point2D;

      this.context.beginPath();
      this.context.moveTo(boundPoint1.x, boundPoint1.y);
      this.context.lineTo(boundPoint2.x, boundPoint2.y);
      this.context.stroke();
    });
  }

  private drawStroke(drawStrokeElementCb: () => any, options?: StrokeElementOptions): void {
    if (!this.context) {
      return;
    }

    if (!options) {
      options = this.DEFAULT_STROKE_ELEMENT_OPTIONS;
    }

    this.context.beginPath();
    this.context.lineWidth = options.strokeWidth;
    this.context.strokeStyle = options.strokeStyle;
    drawStrokeElementCb();
    this.context.stroke();
  }

  private drawFill(drawStrokeElementCb: () => any, options?: FillElementOptions): void {
    if (!this.context) {
      return;
    }

    if (!options) {
      options = this.DEFAULT_FILL_ELEMENT_OPTIONS;
    }

    this.context.beginPath();
    this.context.fillStyle = options.fillStyle;
    drawStrokeElementCb();
    this.context.fill();
  }

  private drawVector(origin: NumberVector2D, vector: NumberVector2D, options: DrawingOptions = this.DEFAULT_DRAWING_OPTIONS): void {
    const drawCb = () => {
      this.context?.moveTo(origin.value[0], origin.value[1]);
      const destination = origin.add(vector).value;
      this.context?.lineTo(destination[0], destination[1]);
    };
    if (options.fill) {
      this.drawFill(drawCb, options.options as FillElementOptions);
    } else {
      this.drawStroke(drawCb, options.options as StrokeElementOptions);
    }
  }

  private drawCircle(origin: [number, number], radius: number, options: DrawingOptions = this.DEFAULT_DRAWING_OPTIONS): void {
    const drawCb = () => {
      this.context?.arc(origin[0], origin[1], radius, 0, 2 * Math.PI);
    };
    if (options.fill) {
      this.drawFill(drawCb, options.options as FillElementOptions);
    } else {
      this.drawStroke(drawCb, options.options as StrokeElementOptions);
    }
  }
}
