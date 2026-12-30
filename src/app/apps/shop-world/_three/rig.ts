// Where the camera is: it looks at the place, goes along with your bear, and can be turned and zoomed.
import { PerspectiveCamera, Vector3 } from "three";
import type { View } from "./level";

const ANGLE = 32;
/** On a phone the camera goes along with your bear all the way. Anything bigger shows the whole place. */
const PHONE = { width: 600, aspect: 1.1 };
/** The shape (width / height) the distances of a view are made for. Narrower screens need more. */
const USUAL = 1.55;
/** How much of the width can be used, and how many pixels the page's buttons take at the top. */
const EDGE = 0.985;
const TOP = 50;
/** How much the camera goes along with your bear when the whole place is on screen anyway. */
const STILL = 0.1;
const clamp = (value: number, low: number, high: number) => Math.max(low, Math.min(high, value));

export class Rig {
  readonly camera = new PerspectiveCamera(ANGLE, 1, 0.5, 400);
  readonly look = new Vector3();
  yaw = 0;
  private pitch = 0.4;
  private zoom = 1;
  private far = 40;
  private snap = true;
  private view: View | null = null;
  private slim = false;
  private height = 1;
  /** How many pixels the page's bar takes at the bottom. */
  private bar = 0;
  private fitted: { view: View; far: number; follow: number } | null = null;

  /** Goes to a new place at once. */
  reset(view: View) {
    this.view = view;
    this.yaw = view.yaw;
    this.pitch = view.pitch;
    this.zoom = 1;
    this.snap = true;
    this.camera.clearViewOffset();
    this.camera.fov = ANGLE;
    this.camera.updateProjectionMatrix();
  }

  /** The place changed a little: glides there, and keeps how you turned and zoomed. */
  adjust(view: View) {
    this.view = view;
  }

  turn(dx: number, dy: number) {
    this.yaw = clamp(this.yaw - dx * 0.004, -0.8, 0.8);
    this.pitch = clamp(this.pitch + dy * 0.004, 0.1, 1.2);
  }

  zoomBy(times: number) {
    this.zoom = clamp(this.zoom * times, 0.35, 1.7);
  }

  resize(width: number, height: number, bar: number) {
    this.camera.aspect = width / height;
    this.slim = width < PHONE.width && this.camera.aspect < PHONE.aspect;
    this.height = height;
    this.bar = bar;
    this.fitted = null;
    this.camera.updateProjectionMatrix();
  }

  /** Returns whether it is still gliding. */
  update(seconds: number, bearX: number, calm: boolean): boolean {
    const { view, slim, look } = this;
    if (!view) return false;
    const { far: wide, follow } = this.fit(view);
    const far = slim ? view.slimFar : wide;
    const x = bearX * (slim ? 1 : follow);
    const z = view.z + (slim ? 1 : 0);
    const part = this.snap || calm ? 1 : 1 - Math.exp(-seconds * 4);
    this.snap = false;
    const left = Math.abs(x - look.x) + Math.abs(view.y - look.y) + Math.abs(z - look.z) + Math.abs(far - this.far);
    look.x += (x - look.x) * part;
    look.y += (view.y - look.y) * part;
    look.z += (z - look.z) * part;
    this.far += (far - this.far) * part;
    this.aim(look.x, look.y, look.z, this.yaw, this.pitch, this.far * this.zoom);
    return left > 0.01;
  }

  private aim(x: number, y: number, z: number, yaw: number, pitch: number, far: number) {
    this.camera.position.set(
      x + Math.sin(yaw) * Math.cos(pitch) * far,
      y + Math.sin(pitch) * far,
      z + Math.cos(yaw) * Math.cos(pitch) * far,
    );
    this.camera.lookAt(x, y, z);
    this.camera.updateMatrixWorld();
  }

  /** How far to step back so everything in `view.keep` is on screen. When that is too far, the camera follows your bear more. */
  private fit(view: View) {
    const { fitted, camera, slim, height } = this;
    if (fitted?.view === view) return fitted;
    const { aspect } = camera;
    const narrow = Math.max(1, USUAL / aspect);
    let far = view.far * narrow;
    let { follow } = view;
    if (view.keep && !slim) {
      const { points, nearest, farthest } = view.keep;
      const top = 1 - (2 * TOP) / height;
      const bottom = (2 * this.bar) / height - 1;
      const point = new Vector3();
      // Wherever your bear is, the camera goes along a little.
      const halfPlace = Math.max(...points.map(({ x }) => Math.abs(x)));
      const sees = (distance: number, across: boolean) =>
        [-follow * halfPlace, follow * halfPlace].every((lookX) => {
          this.aim(lookX, view.y, view.z, view.yaw, view.pitch, distance);
          return points.every((one) => {
            const { x, y } = point.copy(one).project(camera);
            return (!across || Math.abs(x) < EDGE) && y < top && y > bottom;
          });
        });
      const closest = (across: boolean) => {
        let [low, high] = [nearest, farthest * narrow];
        if (sees(low, across)) return low;
        for (let i = 0; i < 12; i++) {
          const middle = (low + high) / 2;
          if (sees(middle, across)) high = middle;
          else low = middle;
        }
        return high;
      };
      let all = sees(farthest * narrow, true);
      if (!all && follow > STILL) {
        // Everything may still fit when the camera hardly goes along.
        follow = STILL;
        all = sees(farthest * narrow, true);
      }
      if (all) far = closest(true);
      else {
        follow = view.follow;
        far = Math.max(view.far, closest(false));
        const halfScreen = far * Math.tan((camera.fov * Math.PI) / 360) * aspect;
        follow = clamp(1 - (halfScreen * 0.88) / halfPlace, follow, 1);
      }
    }
    return (this.fitted = { view, far, follow });
  }
}
