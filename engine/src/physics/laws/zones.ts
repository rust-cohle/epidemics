/**
 * Metapopulation zone geometry. The world is split into a cols x rows grid of
 * zones ("islands"); persons are confined to their current zone unless traveling.
 * All bounds are in meters, matching engine positions.
 */
export interface ZoneGrid {
    cols: number;
    rows: number;
    widthMeters: number;
    heightMeters: number;
}

export interface ZoneBounds {
    minX: number;
    maxX: number;
    minY: number;
    maxY: number;
}

export function zoneCount(grid: ZoneGrid): number {
    return grid.cols * grid.rows;
}

export function zoneBounds(grid: ZoneGrid, zoneIndex: number): ZoneBounds {
    const zoneWidth = grid.widthMeters / grid.cols;
    const zoneHeight = grid.heightMeters / grid.rows;
    const col = zoneIndex % grid.cols;
    const row = Math.floor(zoneIndex / grid.cols);

    return {
        minX: col * zoneWidth,
        maxX: (col + 1) * zoneWidth,
        minY: row * zoneHeight,
        maxY: (row + 1) * zoneHeight
    };
}

/** Random point inside a zone, keeping `margin` meters away from its walls. */
export function randomPointInZone(grid: ZoneGrid, zoneIndex: number, margin: number): [number, number] {
    const bounds = zoneBounds(grid, zoneIndex);
    const spanX = Math.max(0.001, (bounds.maxX - bounds.minX) - 2 * margin);
    const spanY = Math.max(0.001, (bounds.maxY - bounds.minY) - 2 * margin);

    return [
        bounds.minX + margin + Math.random() * spanX,
        bounds.minY + margin + Math.random() * spanY
    ];
}

/** Random zone index different from `excluded` (or -1 when only one zone exists). */
export function randomOtherZone(grid: ZoneGrid, excluded: number): number {
    const count = zoneCount(grid);
    if (count < 2) {
        return -1;
    }

    let candidate = excluded;
    while (candidate === excluded) {
        candidate = Math.floor(Math.random() * count);
    }

    return candidate;
}
