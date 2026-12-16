// Ambient declarations for Antithesis Bombadil v0.8.1 (MIT, antithesishq/bombadil).
// Kept local so Bombadil specs typecheck offline under TypeScript without pulling
// the multi-platform npm binary tarball into node_modules.

declare module '@antithesishq/bombadil' {
  export type JSON = string | number | boolean | null | JSON[] | { [key: string]: JSON };
  export type TimeUnit = 'milliseconds' | 'seconds' | 'minutes' | 'hours';

  export interface Cell<T> {
    readonly current: T;
  }

  export type Tree<A> = A | readonly Tree<A>[];
  export interface ActionGenerator<A> {
    readonly __bombadilActionGenerator?: A;
  }

  export type CustomAction<Args> = {
    Custom: {
      name: string;
      args: Args;
    };
  };

  export class Formula {
    not(): Formula;
    and(that: IntoFormula): Formula;
    or(that: IntoFormula): Formula;
    implies(that: IntoFormula): Formula;
  }

  export class Always extends Formula {
    within(n: number, unit: TimeUnit): Formula;
  }

  export class Eventually extends Formula {
    within(n: number, unit: TimeUnit): Formula;
  }

  type IntoFormula = (() => Formula | boolean) | Formula;

  export function not(value: IntoFormula): Formula;
  export function now(value: IntoFormula): Formula;
  export function next(value: IntoFormula): Formula;
  export function always(value: IntoFormula): Always;
  export function eventually(value: IntoFormula): Eventually;
}

declare module '@antithesishq/bombadil/browser' {
  import type { ActionGenerator, Cell, CustomAction, JSON, Tree } from '@antithesishq/bombadil';

  export type Point = {
    x: number;
    y: number;
  };

  export type Fingerprint = {
    testId: string | null;
    id: string | null;
    role: string | null;
    accessibleName: string | null;
    tag: string;
    href: string | null;
    nameAttr: string | null;
    placeholder: string | null;
    inputType: string | null;
    textContent: string | null;
    structuralPath: string | null;
  };

  export type TextTemplate =
    | { Text: [number, number] }
    | 'Email'
    | { Regexp: string };

  export type Action =
    | CustomAction<JSON[]>
    | 'Back'
    | 'Forward'
    | 'Reload'
    | 'Wait'
    | { Click: { fingerprint: Fingerprint; point: Point } }
    | { DoubleClick: { fingerprint: Fingerprint; point: Point } }
    | { TypeText: { text: string | TextTemplate; delayMillis?: [number, number] } }
    | { PressKey: { code: number } }
    | { ScrollUp: { origin: Point; distance: number } }
    | { ScrollDown: { origin: Point; distance: number } };

  export type ActionTemplate = Action;

  export interface Resources {
    js_heap_used: number;
    js_heap_total: number;
    dom_nodes: number;
    documents: number;
    js_event_listeners: number;
    layout_objects: number;
    timestamp: number;
    thread_time: number;
    task_duration: number;
    script_duration: number;
  }

  export interface State {
    document: Document;
    window: Window;
    lastAction: Action | null;
    resources: Resources;
  }

  export function extract<T extends JSON>(query: (state: State) => T): Cell<T>;
  export function actions(generate: () => Tree<ActionTemplate> | ActionTemplate[]): ActionGenerator<ActionTemplate>;
  export function weighted(
    value: [number, ActionTemplate | ActionGenerator<ActionTemplate>][],
  ): ActionGenerator<ActionTemplate>;
  export function getFingerprint(element: Element): Fingerprint;
}

declare module '@antithesishq/bombadil/browser/defaults' {
  import type { ActionGenerator, Formula } from '@antithesishq/bombadil';
  import type { ActionTemplate } from '@antithesishq/bombadil/browser';

  export const noHttpErrorCodes: Formula;
  export const noUncaughtExceptions: Formula;
  export const noUnhandledPromiseRejections: Formula;
  export const noConsoleErrors: Formula;
  export const defaultActions: ActionGenerator<ActionTemplate>;
}

declare module '@antithesishq/bombadil/browser/defaults/actions' {
  import type { ActionGenerator, Cell } from '@antithesishq/bombadil';
  import type { Action, ActionTemplate } from '@antithesishq/bombadil/browser';

  export const lastAction: Cell<Action | null>;
  export const waitOnce: ActionGenerator<ActionTemplate>;
  export const scroll: ActionGenerator<ActionTemplate>;
  export const clicks: ActionGenerator<ActionTemplate>;
  export const inputs: ActionGenerator<ActionTemplate>;
  export const back: ActionGenerator<ActionTemplate>;
  export const forward: ActionGenerator<ActionTemplate>;
  export const reload: ActionGenerator<ActionTemplate>;
  export const navigation: ActionGenerator<ActionTemplate>;
}

declare module '@antithesishq/bombadil/browser/defaults/properties' {
  import type { Formula } from '@antithesishq/bombadil';

  export const noHttpErrorCodes: Formula;
  export const noUncaughtExceptions: Formula;
  export const noUnhandledPromiseRejections: Formula;
  export const noConsoleErrors: Formula;
}
