/* eslint-disable */
/**
 * Generated data model types — STUB.
 *
 * THIS FILE IS A STUB generated at scaffolding time.
 * Run `npx convex dev` to replace it with the real generated types derived
 * from your schema. We use a branded string approach here so callers can
 * import `Id<TableName>` without requiring `convex/server` to be resolvable
 * from the web app's tsconfig.
 */

/**
 * Branded Convex document ID. The real generated version is derived from
 * `GenericId<TableName>` in `convex/values`.
 */
export type Id<TableName extends string> = string & { __tableName: TableName };
