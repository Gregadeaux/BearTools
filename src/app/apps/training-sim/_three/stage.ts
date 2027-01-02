// Draws one run of the simulator from the driver's eyes.
import {
  Color, DirectionalLight, Fog, Group, HemisphereLight, LinearSRGBColorSpace, PCFShadowMap, PerspectiveCamera, Scene,
  WebGLRenderer,
} from "three";
import { FIELD } from "../_lib/field";
import type { View } from "../_lib/head";
import type { Sim } from "../_lib/sim";
import { makeField } from "./field-model";
import { GoalModel } from "./goal-model";
import { COLORS, dispose, place } from "./kit";
import { ConeModel, RobotModel } from "./robot-model";

export class Stage {
  private readonly renderer: WebGLRenderer;
  private readonly scene = new Scene();
  private readonly camera = new PerspectiveCamera(50, 1, 0.05, 60);
  private shown: Group | null = null;
  private sim: Sim | null = null;
  private robots: RobotModel[] = [];
  private cones: ConeModel[] = [];
  private goals: GoalModel | null = null;
  /** Share of the screen's pixels that are drawn. Goes down on a slow computer. */
  private detail = 1;
  private size = { width: 1, height: 1 };

  /** Throws when the browser can't show 3D. */
  constructor(private readonly canvas: HTMLCanvasElement) {
    this.renderer = new WebGLRenderer({ canvas, antialias: true });
    this.renderer.outputColorSpace = LinearSRGBColorSpace;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = PCFShadowMap;

    const { scene } = this;
    scene.background = new Color(COLORS.sky);
    scene.fog = new Fog(COLORS.sky, 20, 45);
    scene.add(new HemisphereLight("#ffffff", "#c2c7cd", 0.72 * Math.PI));
    const lamp = place(new DirectionalLight("#fff8ec", 0.42 * Math.PI), FIELD.length / 2 - 3, FIELD.width / 2 + 4, 14);
    place(lamp.target, FIELD.length / 2, FIELD.width / 2);
    lamp.castShadow = true;
    lamp.shadow.mapSize.set(2048, 2048);
    Object.assign(lamp.shadow.camera, { left: -9.5, right: 9.5, top: 9.5, bottom: -9.5, near: 2, far: 26 });
    lamp.shadow.bias = -0.001;
    lamp.shadow.normalBias = 0.02;
    scene.add(lamp, lamp.target, makeField());
    this.camera.rotation.order = "YXZ";
  }

  get aspect() {
    return this.camera.aspect;
  }

  resize(width: number, height: number) {
    this.size = { width, height };
    this.renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1) * this.detail);
    this.renderer.setSize(width, height, false);
    this.camera.aspect = width / height;
  }

  /** Draws less, so that a slow computer keeps up. */
  simplify() {
    if (this.detail < 0.5) return;
    this.detail *= 0.75;
    this.resize(this.size.width, this.size.height);
  }

  private load(sim: Sim) {
    if (this.shown) {
      this.scene.remove(this.shown);
      dispose(this.shown);
    }
    const group = new Group();
    this.robots = [new RobotModel("blue", "930"), ...sim.defenders.map((_, i) => new RobotModel("red", `RED ${i + 1}`))];
    this.cones = sim.cones.map(() => new ConeModel());
    this.goals = new GoalModel(sim.scenario.goals);
    for (const model of [...this.robots, ...this.cones, this.goals]) group.add(model.group);
    this.scene.add(group);
    this.shown = group;
    this.sim = sim;
  }

  draw(sim: Sim, { eye, yaw, pitch, roll, fov }: View) {
    if (sim !== this.sim) this.load(sim);
    [sim.player, ...sim.defenders.map(({ robot }) => robot)].forEach((robot, i) => this.robots[i].update(robot));
    sim.cones.forEach((cone, i) => this.cones[i].update(cone));
    const around = sim.scenario.score === "trips";
    this.goals?.update(sim.goalNumber, !around, sim.onTarget);

    const { camera } = this;
    place(camera, eye.x, eye.y, eye.z);
    camera.rotation.set(pitch, yaw - Math.PI / 2, roll);
    camera.fov = (fov * 180) / Math.PI;
    camera.updateProjectionMatrix();
    this.renderer.render(this.scene, camera);
  }

  dispose() {
    dispose(this.scene);
    this.renderer.dispose();
  }
}
