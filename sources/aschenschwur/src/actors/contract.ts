/** Draw at origin (feet centered at 0,0), head roughly y=-100; faces right.
 * Caller saves/restores, scales, horizontally mirrors and draws shadow.
 * +Y down. Art also displayed large in the illuminated bestiary.
 */
export interface Pose {
  t: number // animation clock in seconds
  stride: number // locomotion cycle, radians, advances with travel
  walk: number // 0..1, idle vs walking
  cast: number // 0..1, normalized telegraph intensity, 0 when inactive
  phase: number // 1 or 2, bosses transform at 50%
  hurt: number // 0..1, hit flash
  seed: number // 0..1, stable
  health: number // 0..1
  detail: boolean // true in bestiary
}
export type Painter = (ctx: CanvasRenderingContext2D, p: Pose) => void
