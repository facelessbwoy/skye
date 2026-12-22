// Minimal zod → JSON Schema converter (no extra deps; covers Skye's schema subset).
import { z } from "zod";

export function zodToJsonSchema(schema: z.ZodTypeAny): Record<string, unknown> {
  const def = schema._def as { typeName?: string; [k: string]: unknown };
  switch (def.typeName) {
    case "ZodString": {
      const out: Record<string, unknown> = { type: "string" };
      if (def.minLength != null) out.minLength = (def.minLength as { value: number }).value;
      if (def.maxLength != null) out.maxLength = (def.maxLength as { value: number }).value;
      return out;
    }
    case "ZodNumber": return { type: "number" };
    case "ZodBoolean": return { type: "boolean" };
    case "ZodLiteral": return { const: def.value };
    case "ZodEnum": return { type: "string", enum: def.values };
    case "ZodArray": return { type: "array", items: zodToJsonSchema(def.type as z.ZodTypeAny) };
    case "ZodRecord": return { type: "object", additionalProperties: zodToJsonSchema(def.valueType as z.ZodTypeAny) };
    case "ZodObject": {
      const shape = (def.shape as () => Record<string, z.ZodTypeAny>)();
      const properties: Record<string, unknown> = {};
      const required: string[] = [];
      for (const [k, v] of Object.entries(shape)) {
        properties[k] = zodToJsonSchema(v);
        if (!isOptionalLike(v)) required.push(k);
      }
      const out: Record<string, unknown> = { type: "object", properties };
      if (required.length) out.required = required;
      if (def.unknownKeys === "passthrough") out.additionalProperties = true;
      return out;
    }
    case "ZodOptional": return zodToJsonSchema(def.innerType as z.ZodTypeAny);
    case "ZodDefault": return zodToJsonSchema(def.innerType as z.ZodTypeAny);
    case "ZodNullable": return zodToJsonSchema(def.innerType as z.ZodTypeAny);
    case "ZodUnion": return { anyOf: (def.options as z.ZodTypeAny[]).map(zodToJsonSchema) };
    case "ZodEffects": return zodToJsonSchema(def.schema as z.ZodTypeAny);
    default: return {};
  }
}
function isOptionalLike(schema: z.ZodTypeAny): boolean {
  const t = (schema._def as { typeName?: string }).typeName;
  return t === "ZodOptional" || t === "ZodDefault";
}
