import { INVERSE_SQUARE } from "./functions";
import { Point2D } from "./point";
import { NumberVector2D } from "./vector";

export class VectorField2D {
    constructor(private compute: (x: number, y: number) => NumberVector2D) {}

    getAt(point: Point2D): NumberVector2D {
        return this.compute(point.value[0], point.value[1]);
    }
}

export class RadialField extends VectorField2D {
    constructor(private center: Point2D, intensity: (distance: number) => number = INVERSE_SQUARE) {
        super(
            (x, y) => {
                const point = new Point2D([x, y]);
                const distance = this.center.distanceFrom(point);
                // At the center the direction is undefined and intensity(0)
                // may be infinite (INVERSE_SQUARE); return a zero vector
                // rather than NaN.
                if (distance === 0) {
                    return new NumberVector2D([0, 0]);
                }
                // Normalize the displacement so the field vector's norm equals
                // intensity(distance): scaling the raw displacement would make
                // the norm distance * intensity(distance) (e.g. 1/d instead of
                // the intended 1/d^2 for INVERSE_SQUARE).
                return NumberVector2D.fromPoints(this.center, point)
                    .normalize()
                    .scale(intensity(distance))
            }
        );
    }
}

export class ConstantField extends VectorField2D {
    constructor(private direction: NumberVector2D) {
        super(() => direction);
    }
}