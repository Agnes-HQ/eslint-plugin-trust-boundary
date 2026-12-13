import type { Rule } from "eslint";
import type * as ESTree from "estree";
import { calleeName, docsUrl, looksSecret, propertyName, staticValue, unwrap, type WithParent } from "../utils";

/** Build configs whose `define` goes into the build: Vite and the frameworks on it, esbuild wrappers, Rsbuild. Not Vitest. */
const BUNDLER_CONFIG = /(?:^|[/\\])(?:vite|astro|nuxt|svelte|tsup|vike|electron\.vite|rsbuild|quasar|remix|react-router|app)\.config\.[cm]?[jt]s$/;
const NEXT_CONFIG = /(?:^|[/\\])next\.config\.[cm]?[jt]s$/;
/** esbuild's API: `build({ define })`, `context({ define })`, `transform(code, { define })`. */
const ESBUILD_CALL = new Set(["build", "buildSync", "context", "transform", "transformSync"]);
/** Webpack, Rspack and their compatible plugins. */
const DEFINE_PLUGIN = new Set(["DefinePlugin", "EnvironmentPlugin"]);

/** `process.env.X`, `env.X`, `env["X"]` and every other plainly written property name inside an expression. */
function namesIn(node: ESTree.Node | null | undefined, out: string[] = []): string[] {
  if (!node || typeof node !== "object") return out;
  if (node.type === "MemberExpression") {
    const name = propertyName(node);
    if (name) out.push(name);
  }
  for (const [key, value] of Object.entries(node)) {
    if (key === "parent" || !value || typeof value !== "object") continue;
    for (const child of Array.isArray(value) ? value : [value]) if (child && typeof child.type === "string") namesIn(child as ESTree.Node, out);
  }
  return out;
}

/** The secret-looking name a replacement mentions: the last part of its key (`process.env.OPENAI_API_KEY`), or a variable it reads. */
function secretName(prop: ESTree.Property): string | undefined {
  const key = propertyName(prop);
  const keyName = key?.split(".").at(-1);
  if (keyName && looksSecret(keyName)) return keyName;
  return namesIn(prop.value).find(looksSecret);
}

/** `'process.env': env` or `'process.env': process.env`: every variable at once, not a list of chosen ones. */
function copiesWholeEnv(prop: ESTree.Property): boolean {
  const key = propertyName(prop);
  if (key !== "process.env" && key !== "import.meta.env") return false;
  const value = unwrap(prop.value);
  return value.type === "Identifier" || value.type === "MemberExpression";
}

/** The call an object is passed to, directly: `build({ ... })` gives `build`. */
function enclosingCall(node: WithParent): string | undefined {
  const parent = node.parent;
  return parent && (parent.type === "CallExpression" || parent.type === "NewExpression") ? calleeName(parent) : undefined;
}

const rule: Rule.RuleModule = {
  meta: {
    type: "problem",
    docs: {
      description: "Disallow secret-looking environment variables in build-time replacements (`define`, `DefinePlugin`, Next.js `env`) that copy them into the bundle",
      url: docsUrl("no-secret-in-define"),
    },
    schema: [],
    messages: {
      all: "{{where}} replaces `{{name}}` with a whole environment object, so every variable in it, secrets included, can end up in the built JavaScript. List the public values one by one instead.",
      secret:
        "`{{name}}` looks like a secret, and {{where}} writes its value into the built JavaScript, where anyone who loads the page can read it. Keep it on the server and call the API from there.",
    },
  },
  create(context) {
    const filename = context.filename;
    const reportEntries = (obj: ESTree.ObjectExpression, where: string) => {
      for (const p of obj.properties) {
        if (p.type !== "Property") continue;
        if (copiesWholeEnv(p)) {
          context.report({ node: p, messageId: "all", data: { name: propertyName(p) ?? "", where } });
          continue;
        }
        const name = secretName(p);
        if (name) context.report({ node: p, messageId: "secret", data: { name, where } });
      }
    };
    return {
      // define: { ... } in a Vite-style config, or in an esbuild call; env: { ... } in next.config
      Property(node: ESTree.Property & WithParent) {
        const value = unwrap(node.value);
        if (value.type !== "ObjectExpression") return;
        const name = propertyName(node);
        if (name === "define" && (BUNDLER_CONFIG.test(filename) || ESBUILD_CALL.has(enclosingCall(node.parent as WithParent) ?? ""))) reportEntries(value, "`define`");
        else if (name === "env" && NEXT_CONFIG.test(filename)) reportEntries(value, "Next.js's `env` option");
      },
      // new webpack.DefinePlugin({ ... }), new EnvironmentPlugin(["X"]) or ({ X: default })
      NewExpression(node) {
        const plugin = calleeName(node);
        if (!plugin || !DEFINE_PLUGIN.has(plugin)) return;
        const arg = node.arguments[0] && unwrap(node.arguments[0]);
        if (arg?.type === "ObjectExpression") reportEntries(arg, `\`${plugin}\``);
        if (arg?.type !== "ArrayExpression") return;
        for (const element of arg.elements) {
          const value = element && element.type !== "SpreadElement" ? staticValue(element) : undefined;
          if (typeof value === "string" && looksSecret(value)) context.report({ node: element as ESTree.Node, messageId: "secret", data: { name: value, where: `\`${plugin}\`` } });
        }
      },
    };
  },
};

export default rule;
