# world-gen

Reusable 3D scene engine for prompt-driven world composition.

## Current milestone

The repo now has two active tracks:

- deterministic scene planning:
  - `Scene DSL -> Validator -> Compiler -> Preview Runtime`
- character runtime and generated-avatar work:
  - `character setup -> prompt generation -> image generation -> 3D conversion -> facial rigging -> runtime spawn`

Useful entry points:

- [apps/GUIDE.md](./apps/GUIDE.md)
- [apps/CHARACTER_INTERACTION.md](./apps/CHARACTER_INTERACTION.md)
- [services/facial-rig-service/README.md](./services/facial-rig-service/README.md)
- [docs/architecture/gx10-background-generation.md](./docs/architecture/gx10-background-generation.md)

## GX10 integration

The recommended role for an ASUS Ascent GX10 in this repo is a **remote ARM64 GPU service host** for background generation, not the machine that runs the browser runtime.

See:

- [docs/architecture/gx10-background-generation.md](./docs/architecture/gx10-background-generation.md)
