import { getBlock, type BlockId } from "../../_lib/blocks";
import { findMoving, fuse } from "../fuse";
import * as all from "./all";
import type { BlockModel, BuildModel } from "./types";

const MODELS = all satisfies Record<BlockId, BuildModel>;

/** A new copy of a block's model, or null for a block that no longer exists. Free it with disposeTree(model.group). */
export function buildBlock(id: string | null): BlockModel | null {
  const block = getBlock(id);
  if (!block) return null;
  const model = MODELS[block.id]();
  // Joined up, a block of a hundred small shapes costs the graphics card a handful of draw calls.
  fuse(model.group, findMoving(model.group, model.move));
  model.move(0, block.start);
  return model;
}
