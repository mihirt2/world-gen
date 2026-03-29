function escapePythonString(value: string): string {
  return value.replace(/\\/g, '\\\\').replace(/"/g, '\\"');
}

export function buildBlenderGlbToFbxScript(inputPath: string, outputPath: string): string {
  return `
import bpy

bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath="${escapePythonString(inputPath)}")
bpy.ops.export_scene.fbx(
    filepath="${escapePythonString(outputPath)}",
    path_mode='COPY',
    embed_textures=True,
    add_leaf_bones=False,
)
`.trim();
}

export function buildBlenderFbxToGlbScript(inputPath: string, outputPath: string): string {
  return `
import bpy

bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.fbx(filepath="${escapePythonString(inputPath)}")
bpy.ops.export_scene.gltf(
    filepath="${escapePythonString(outputPath)}",
    export_format='GLB',
)
`.trim();
}
