// ─── Animation Controller ─────────────────────────────────────────────────────
// Wraps a THREE.AnimationMixer and maps the controlled ActionTag vocabulary to
// actual clip names found in a loaded GLTF, with priority-ordered fallbacks.
// The Actor LLM emits semantic ActionTags; this class translates them to clips.

import * as THREE from 'three';
import type { ActionTag } from './types';

// ─── Clip Map ─────────────────────────────────────────────────────────────────
// For each ActionTag, lists clip name candidates in priority order.
// The controller picks the first name that exists in the loaded clip list.
const CLIP_MAP: Record<ActionTag, string[]> = {
  idle:                    ['Idle', 'idle', 'TPose'],
  face_player:             ['TurnLeft', 'Idle'],
  take_small_step_closer:  ['WalkForward', 'Walk', 'walk'],
  hold_position:           ['Idle', 'idle'],
  walk_to_anchor:          ['Walk', 'walk', 'WalkForward'],
  look_at_object:          ['LookAround', 'Idle'],
  look_around:             ['LookAround', 'Idle'],
  listen_neutral:          ['Idle', 'idle'],
  talk_calm:               ['Talk', 'Talking', 'talk', 'Idle'],
  talk_excited:            ['TalkExcited', 'Talk', 'Talking'],
  gesture_reassure:        ['Gesture_Wave', 'Gesture', 'Idle'],
  gesture_point:           ['Gesture_Point', 'Gesture', 'Idle'],
  gesture_shrug:           ['Gesture_Shrug', 'Gesture', 'Idle'],
  turn_to_target:          ['TurnLeft', 'Idle'],
  small_step_back:         ['WalkBackward', 'Walk', 'Idle'],
};

// ─── AnimationController class ────────────────────────────────────────────────
export class AnimationController {
  private mixer: THREE.AnimationMixer;
  private clips: THREE.AnimationClip[];
  private clipsByName: Map<string, THREE.AnimationClip>;
  private currentAction: ActionTag | null = null;
  private activeAction: THREE.AnimationAction | null = null;

  constructor(mixer: THREE.AnimationMixer, clips: THREE.AnimationClip[]) {
    this.mixer = mixer;
    this.clips = clips;

    // Build a name → clip lookup for O(1) resolution.
    this.clipsByName = new Map(clips.map((c) => [c.name, c]));
  }

  // ─── Resolve clip for an ActionTag ───────────────────────────────────────
  private resolveClip(action: ActionTag): THREE.AnimationClip | null {
    const candidates = CLIP_MAP[action];
    for (const name of candidates) {
      const clip = this.clipsByName.get(name);
      if (clip) return clip;
    }
    return null;
  }

  // ─── play ─────────────────────────────────────────────────────────────────
  // Crossfades to the animation mapped to `action`.
  // No-ops if the same action is already playing.
  play(action: ActionTag, fadeInDuration = 0.3): void {
    if (action === this.currentAction) return;

    const clip = this.resolveClip(action);
    if (!clip) {
      // No matching clip found; stay on whatever is currently running.
      return;
    }

    const nextAction = this.mixer.clipAction(clip);
    nextAction.reset();
    nextAction.setEffectiveTimeScale(1);
    nextAction.setEffectiveWeight(1);

    if (this.activeAction) {
      nextAction.crossFadeFrom(this.activeAction, fadeInDuration, true);
    }

    nextAction.play();
    this.activeAction = nextAction;
    this.currentAction = action;
  }

  // ─── update ───────────────────────────────────────────────────────────────
  // Must be called every frame with the elapsed delta (in seconds).
  update(delta: number): void {
    this.mixer.update(delta);
  }

  // ─── getCurrentAction ─────────────────────────────────────────────────────
  getCurrentAction(): ActionTag | null {
    return this.currentAction;
  }

  // ─── dispose ──────────────────────────────────────────────────────────────
  // Stops all actions and frees mixer resources. Call on component unmount.
  dispose(): void {
    this.mixer.stopAllAction();
    // uncacheRoot releases clip actions cached against the root object.
    const root = (this.mixer as unknown as { _root: THREE.Object3D })._root;
    if (root) {
      this.mixer.uncacheRoot(root);
    }
    this.activeAction = null;
    this.currentAction = null;
  }
}
