import { INVERSE_SQUARE } from "../../mathematics/functions";
import { Point2D } from "../../mathematics/point";
import { RadialField, VectorField2D } from "../../mathematics/vector-field";

export interface ILightSource {
    lightField: VectorField2D;
}

export class StaticLightSource implements ILightSource {
    constructor(public lightField: VectorField2D) {}
}

export class RadialLightSource extends StaticLightSource implements ILightSource {
    constructor(private center: Point2D, magnitude: number = 1) {
        super(new RadialField(center, (distance) => magnitude * INVERSE_SQUARE(distance)));
    }

    /** Center of the radial field; used for shadow casting. */
    get position(): Point2D {
        return this.center;
    }
}
