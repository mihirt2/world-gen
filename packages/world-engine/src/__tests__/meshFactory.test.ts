import { describe, expect, it } from "vitest";

import { moduleCatalog, propCatalog } from "@world-gen/asset-registry";
import type { ModuleTemplateId, PropTemplateId } from "@world-gen/scene-schema";

import { buildModuleTemplateGroup, buildPropTemplateGroup } from "../meshFactory";

describe("mesh factory", () => {
  it("supports every module template currently used by the registry", () => {
    for (const module of moduleCatalog) {
      const group = buildModuleTemplateGroup(
        module.render_recipe.template_id,
        module.size,
        module.render_recipe.params,
        module.color,
      );

      expect(group.children.length).toBeGreaterThan(0);
    }
  });

  it("supports every prop template currently used by the registry", () => {
    for (const prop of propCatalog) {
      const group = buildPropTemplateGroup(
        prop.render_recipe.template_id,
        prop.size,
        prop.render_recipe.params,
        prop.color,
      );

      expect(group.children.length).toBeGreaterThan(0);
    }
  });

  it("supports foundational module templates not yet referenced by the catalog", () => {
    const extras: ModuleTemplateId[] = [
      "stairs",
      "archway",
      "bridge",
      "platform_round",
      "room",
      "chamber",
    ];

    for (const templateId of extras) {
      const group = buildModuleTemplateGroup(templateId, [10, 4, 10], {}, "#888888");
      expect(group.children.length).toBeGreaterThan(0);
    }
  });

  it("supports foundational prop templates not yet referenced by the catalog", () => {
    const extras: PropTemplateId[] = [
      "booth",
      "bar_counter",
      "kiosk",
      "shelf",
      "root_cluster",
      "vine",
      "antenna",
      "vent",
    ];

    for (const templateId of extras) {
      const group = buildPropTemplateGroup(templateId, [2, 2, 2], {}, "#888888");
      expect(group.children.length).toBeGreaterThan(0);
    }
  });
});
