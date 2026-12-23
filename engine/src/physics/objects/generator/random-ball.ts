import { getRandomNumber } from "../../../mathematics/random";
import { NumberVector2D } from "../../../mathematics/vector";
import { EARTH_GRAVITY } from "../../laws/constants";
import { Ball } from "../ball";

export interface CannonBallSpawnOptions {
    /** Spawn position in meters; defaults to the classic single cannon spot. */
    position?: NumberVector2D;
    /** Launch velocity in meters per second; defaults to the legacy random range. */
    velocity?: NumberVector2D;
}

export function generateRandomCannonBall(id: string, radius = 0.05, spawn?: CannonBallSpawnOptions): Ball {
    return new Ball(id, {
        mass: 1,
        radius: radius
    }, {
        clock: null,
        position: spawn?.position ?? new NumberVector2D([2, 2]),
        velocity: spawn?.velocity ?? new NumberVector2D([getRandomNumber(3, 8), getRandomNumber(10, 15)]),
        acceleration: new NumberVector2D([0, -EARTH_GRAVITY]),
    });
}
