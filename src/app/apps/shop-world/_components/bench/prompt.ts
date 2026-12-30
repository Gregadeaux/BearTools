/** The card someone wants a block for. */
export type Wish = { title: string; body: string };

/** What a student pastes into Claude. BLOCKS.md explains how the answer goes into the code; keep the two in step. */
export const blockPrompt = (wish?: Wish) =>
  BLOCK_PROMPT + (wish ? [wish.title, wish.body].filter(Boolean).join("\n\n") : "");

const BLOCK_PROMPT = `Make a 3D block for our robotics team's Snap bench: a toy-like model of a robot mechanism that snaps onto a robot base.

Make it an artifact: one web page that shows the block on a plain light blue background. I want to turn it around with a finger or the mouse, move its slider, and see the moving parts run. Load three.js for the page.

Keep the block itself in one object in the page, between the two marked lines, exactly in this shape:

// BLOCK START
const block = {
  name: 'Disc indexer',
  slot: 'middle',             // front, middle, rear or sides
  knob: 'Disc speed',         // the one thing people can change
  ends: ['Slow', 'Fast'],     // what 0 and 1 on that slider mean
  build(THREE) {              // make the model from simple shapes
    const group = new THREE.Group();
    return {
      group,
      move(time, knob) {},    // pose the moving parts; time is in seconds, knob goes 0 to 1
      path(knob) { return []; }, // points [x, y, z] a ball follows, front to back
                                 // or, when balls can't get through at this setting, a short sentence that says why
      // shooters only: shot(knob) { return { angle: 60, turn: 0 }; }  degrees up, radians to the left
    };
  },
};
// BLOCK END

Size and place
- 1 unit is 4 inches. x is left and right, y is up and y = 0 is the deck. z points to the front of the robot.
- The middle of the block is at 0, 0, 0. Everything stands on or above the deck, except an intake that reaches down over the bumper.
- front: 5.6 wide, 1.2 deep, and it may reach 4 out over the bumper. Balls start at the floor, y = -0.5.
- middle: 5.6 wide, 4 deep, 2 tall.
- rear: 5.6 wide, 1.9 deep, 4 tall. Balls leave at the top.
- sides: a part at x = -3.2 and one at x = 3.2, each 0.5 wide and 1 deep. No path.
- A ball is 1 unit across. Balls go from one block to the next at about y = 1.

Look
- Chunky toy shapes: boxes, cylinders and flat plates. At most 60 shapes.
- MeshLambertMaterial with plain colors. No textures, images, text, lights, shadows or transparent parts in the block.
- Blue #5b9bf0 #2459aa #cee5ff, gold #ffc548, green #14a07c #c7e9d9, orange #e4572e #ffd4c4, purple #a488f5 #ddd5ff, dark #3a4a61 #14253b, light #d5dbe0 #ffffff.

Rules for the block
- Use only the THREE that build gets. No imports, network, page code or timers.
- move sets positions and rotations from time and knob. It makes nothing new and remembers nothing.
- Make it yourself from simple shapes. Don't copy another team's CAD or a model from the internet.

What I want to build: `;
