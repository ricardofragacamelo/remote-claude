/** A node of the JSON Schema of the format, as read. */
export type SchemaNode = Readonly<Record<string, unknown>>;

/** The definitions of the schema (`$defs`). */
export function defsOf(schema: SchemaNode): SchemaNode {
  return schema['$defs'] as SchemaNode;
}

/** The definition a `$ref` of the schema names (`#/$defs/step`). */
export function derefOf(schema: SchemaNode, ref: unknown): SchemaNode {
  return defsOf(schema)[String(ref).replace('#/$defs/', '')] as SchemaNode;
}
