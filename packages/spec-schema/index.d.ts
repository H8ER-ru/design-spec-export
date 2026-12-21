/**
 * Shared contract between the Figma plugin (writer) and the CLI (reader).
 * JSON Schemas with the same shape: spec.schema.json, check.schema.json.
 */

export interface Spec {
    meta: SpecMeta;
    root: SpecNode;
}

export interface SpecMeta {
    /** Frame name in Figma */
    name: string;
    /** Figma node id, e.g. "12:345" */
    nodeId: string;
    /** Figma file key (missing in files the plugin cannot read it from) */
    fileKey?: string;
    /** Link the frame was exported by, if any */
    link?: string;
    /** Page the frame lives on */
    page: string;
    /** Canonical link to the frame */
    url?: string;
    /** ISO date */
    exportedAt: string;
    /** Scale of reference@<scale>x.png */
    scale: number;
}

export interface SpecNode {
    id: string;
    name: string;
    /** Figma node type: FRAME, TEXT, INSTANCE, RECTANGLE, … */
    type: string;
    /** Position relative to the exported frame, px */
    x?: number;
    y?: number;
    w?: number;
    h?: number;
    opacity?: number;
    layout?: AutoLayout;
    /** [horizontal, vertical]: FIXED | HUG | FILL */
    sizing?: [string, string];
    /** Single radius or [topLeft, topRight, bottomRight, bottomLeft] */
    radius?: number | [number, number, number, number];
    fills?: Paint[];
    stroke?: Stroke;
    effects?: Effect[];
    /** Main component name for instances, "Set / Variant" for variants */
    component?: string;
    children?: SpecNode[];

    // TEXT only
    text?: string;
    align?: 'LEFT' | 'CENTER' | 'RIGHT' | 'JUSTIFIED';
    autoResize?: 'NONE' | 'WIDTH_AND_HEIGHT' | 'HEIGHT' | 'TRUNCATE';
    /** Dominant style (the segment with the most characters) */
    style?: TextStyle;
    /** All style segments, present only when there is more than one */
    styles?: TextStyle[];
}

export interface AutoLayout {
    mode: 'HORIZONTAL' | 'VERTICAL' | 'GRID';
    /** [top, right, bottom, left] */
    padding: [number, number, number, number];
    gap: number;
    primaryAlign: string;
    counterAlign: string;
    wrap?: boolean;
    counterGap?: number;
}

export interface Paint {
    type: string;
    opacity?: number;
    /** #rrggbb, SOLID only */
    color?: string;
    /** Bound variable name, e.g. "color/text/primary" */
    token?: string;
    /** Gradient stops */
    stops?: { color: string; a: number; pos: number }[];
}

export interface Stroke {
    paints: Paint[];
    /** Single weight or [top, right, bottom, left] */
    weight: number | [number, number, number, number];
    align: 'INSIDE' | 'OUTSIDE' | 'CENTER';
}

export type Effect =
    | {
          type: 'DROP_SHADOW' | 'INNER_SHADOW';
          color: string;
          a: number;
          x: number;
          y: number;
          blur: number;
          spread: number;
      }
    | { type: 'LAYER_BLUR' | 'BACKGROUND_BLUR' | string; radius?: number };

export interface TextStyle {
    /** Number of characters in the segment */
    chars: number;
    fontFamily: string;
    fontStyle: string;
    fontWeight: number;
    fontSize: number;
    /** px or "auto" */
    lineHeight: number | 'auto';
    /** px */
    letterSpacing: number;
    color?: string;
    colorOpacity?: number;
    colorToken?: string;
    textCase?: 'UPPER' | 'LOWER' | 'TITLE' | 'SMALL_CAPS' | 'SMALL_CAPS_FORCED';
    decoration?: 'UNDERLINE' | 'STRIKETHROUGH';
}

/** check.json next to spec.json */
export interface CheckConfig {
    $schema?: string;
    /** Path relative to the base URL, or a full URL */
    url: string | null;
    /** CSS selector of the element that matches the frame; null means the page from the top */
    selector?: string | null;
    device?: 'mobile' | 'desktop';
    viewport?: { width?: number; height?: number };
    /** Wait for this selector before taking the screenshot */
    waitFor?: string;
    /** Selectors to hide (visibility: hidden) */
    hide?: string[];
    /** Layer names or ids to skip */
    ignore?: string[];
    /** Cut from the reference, px */
    crop?: { top?: number; bottom?: number };
    /** Layer name or id → CSS selector inside `selector` */
    map?: Record<string, string>;
    /** Allowed share of differing pixels, 0..1 */
    threshold?: number;
    tolerance?: { px?: number; pos?: number; color?: number };
    /** Playwright storage state for pages behind auth, relative to the working directory */
    storageState?: string;
}
