import type { PartHandle, PartKind, PartId, ToolId, ModelModule, PartDef } from '../core/types';

export type Zone = 'body' | 'cabin' | 'wheels' | 'engine' | 'timing' | 'bottom' | 'workshop';

/** Extra interactive hardware, in its mounted pose. Side names are in driving direction. */
export interface FreeInfo {
  label: string;
  zone: Zone;
  kind?: PartKind;
  tool?: ToolId;
  /** Remove these ids before this part. The reverse order applies to refitting. */
  needs?: PartId[];
  /** A hinge/slider is opened instead of taken away. */
  hinge?: boolean;
  /** Optional short German detail for the part card. */
  detail?: string;
}
export interface FreePart extends PartHandle { free: FreeInfo }

/** Keep new meshes and their metadata together. Existing jobs can restore them like any other part. */
export function freeDefinitions(modules: ModelModule[]): PartDef[] {
  return modules.flatMap(module => module.parts.filter((handle): handle is FreePart => 'free' in handle)
    .map(({id, free}) => ({
      id, module: module.id, label: free.label, kind: free.kind ?? 'component', initial: 'mounted' as const,
    })));
}
