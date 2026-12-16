export interface ParsedGpu {
  name: string;
  rawHeaders: string[];
  cells: Record<string, string>;
}
