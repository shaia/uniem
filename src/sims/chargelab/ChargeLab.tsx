/**
 * The charge lab (lesson 0.1), ported from emlab with two of its five scenes: the pair, materials and polarise
 * scenes belong to chapters 1, 5 and 7. A scene is a small apparatus that a text step drives through
 * `set={{ … }}` (src/ui/steps.ts):
 *   rub          `pair` ('glass-silk' | 'pvc-wool'), `rubs` (0–8)
 *   electroscope `stage` (a name in STAGES), `rod` (excess electrons on the rod, default 8)
 * The physics is src/physics/charging.ts.
 */

import ElectroscopeScene from './ElectroscopeScene';
import RubScene from './RubScene';

export type ChargeLabScene = 'rub' | 'electroscope';

export interface ChargeLabProps {
  /** figure id: the step bus key and the prefix of task ids */
  id: string;
  scene: ChargeLabScene;
  tasks?: string[];
  /** electroscope only: show the "touch the knob" button */
  touch?: boolean;
}

export default function ChargeLab({ scene, id, tasks, touch }: ChargeLabProps) {
  switch (scene) {
    case 'rub':
      return <RubScene id={id} tasks={tasks} />;
    case 'electroscope':
      return <ElectroscopeScene id={id} tasks={tasks} touch={touch} />;
  }
}
