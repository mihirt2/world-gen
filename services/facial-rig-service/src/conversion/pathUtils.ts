function normalizeExtension(path: string): string {
  const trimmed = path.trim();
  const dotIndex = trimmed.lastIndexOf('.');
  return dotIndex >= 0 ? trimmed.slice(dotIndex).toLowerCase() : '';
}

export function assertFileExtension(path: string, expectedExtension: '.glb' | '.fbx'): void {
  if (!path.trim()) {
    throw new Error(`Expected a ${expectedExtension} path, got an empty value.`);
  }

  const actualExtension = normalizeExtension(path);
  if (actualExtension !== expectedExtension) {
    throw new Error(`Expected ${expectedExtension} file but received "${path}".`);
  }
}
