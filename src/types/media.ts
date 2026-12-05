export type MediaKind = "video" | "audio" | "image";

/** Result of checking whether a referenced source can still be opened. */
export type MediaAvailability = "available" | "missing" | "unverified";

/**
 * How a media reference resolves to bytes.
 *
 * - managed-copy: the browser copied the file into the workspace Imports folder.
 * - external-reference: the desktop app references the original file in place.
 */
export type MediaSourceKind = "managed-copy" | "external-reference";

export interface MediaMetadata {
  width: number | null;
  height: number | null;
  aspectRatio: number | null;
  durationMs: number | null;
  frameRate: number | null;
  videoCodec: string | null;
  audioCodec: string | null;
  sampleRate: number | null;
  channels: number | null;
}

/**
 * Persistent project media reference. Only references and metadata are stored
 * in project JSON — never binary media content.
 */
export interface MediaReference {
  id: string;
  projectId: string;
  name: string;
  kind: MediaKind;
  extension: string;
  mimeType: string;
  sizeBytes: number;
  fingerprint: string;
  sourceKind: MediaSourceKind;
  /** Workspace root that owns the managed copy; null for external references. */
  workspaceRoot: string | null;
  /** Workspace-relative path for managed copies; null for external references. */
  relativePath: string | null;
  /** Display-safe source location. Desktop uses the absolute path. */
  sourcePath: string;
  importedAt: string;
  lastModifiedMs: number;
  metadata: MediaMetadata;
  thumbnailPath: string | null;
  availability: MediaAvailability;
}

/** Opaque adapter handle for a file selected during an import session. */
export interface MediaSource {
  token: string;
  name: string;
  mimeType: string;
  sizeBytes: number;
  lastModifiedMs: number;
}

export interface MediaPickerOptions {
  multiple: boolean;
  kinds?: MediaKind[];
  title?: string;
}

export interface MediaProbeOptions {
  signal?: AbortSignal;
  timeoutMs?: number;
}

export interface ThumbnailOptions {
  signal?: AbortSignal;
  maxWidth?: number;
  maxHeight?: number;
}

export interface MediaCopyOptions {
  signal?: AbortSignal;
  onProgress?: (percent: number) => void;
}

export interface MediaProbeResult {
  metadata: MediaMetadata;
  /** Honest notes about fields the active engine cannot extract. */
  warnings: string[];
}

export interface MediaCapabilities {
  preview: boolean;
  trim: boolean;
  overlay: boolean;
  watermark: boolean;
  audio: boolean;
  export: boolean;
  metadata: boolean;
  thumbnails: boolean;
  nativePicker: boolean;
  revealInFolder: boolean;
}

export interface JobHandle {
  jobId: string;
}

export interface JobProgress {
  jobId: string;
  phase: string;
  percent: number;
  message?: string;
}

export type MediaValidationCode =
  | "unsupported-extension"
  | "mime-mismatch"
  | "signature-mismatch"
  | "empty-file"
  | "too-large"
  | "invalid-name";

export interface MediaValidationIssue {
  code: MediaValidationCode;
  message: string;
}

export interface MediaValidationCandidate {
  name: string;
  sizeBytes: number;
  mimeType: string;
  lastModifiedMs: number;
  /** First bytes of the file, used for signature checks. */
  header: Uint8Array;
}

export interface MediaValidationResult {
  valid: boolean;
  kind: MediaKind | null;
  extension: string | null;
  mimeType: string;
  issues: MediaValidationIssue[];
}

export interface MediaImportSuccess {
  sourceName: string;
  reference: MediaReference;
  warnings: string[];
}

export interface MediaImportFailure {
  sourceName: string;
  message: string;
  issues: MediaValidationIssue[];
}

export interface MediaImportSkip {
  sourceName: string;
  reason: string;
  duplicateOf: string | null;
}

export interface MediaImportOutcome {
  imported: MediaImportSuccess[];
  skipped: MediaImportSkip[];
  failed: MediaImportFailure[];
}

/**
 * Platform media engine boundary. Desktop implementations delegate to Tauri
 * commands; the browser implementation uses Web APIs and the browser workspace.
 * UI code never calls Tauri or browser media APIs directly.
 */
export interface MediaService {
  getCapabilities(): MediaCapabilities;
  isAvailable(): boolean;
  pickSources(options: MediaPickerOptions): Promise<MediaSource[]>;
  registerFiles(files: File[]): Promise<MediaSource[]>;
  /** Read up to `length` leading bytes for validation/fingerprinting. */
  readHeader(source: MediaSource, length: number): Promise<Uint8Array>;
  probe(source: MediaSource, options?: MediaProbeOptions): Promise<MediaProbeResult>;
  generateThumbnail(
    source: MediaSource,
    options?: ThumbnailOptions,
  ): Promise<Uint8Array | null>;
  copyToWorkspace(
    source: MediaSource,
    targetPath: string,
    options?: MediaCopyOptions,
  ): Promise<void>;
  createPreviewUrl(reference: MediaReference): Promise<string | null>;
  releasePreviewUrl(url: string): void;
  checkAvailability(reference: MediaReference): Promise<MediaAvailability>;
  revealInFolder(reference: MediaReference): Promise<boolean>;
}
