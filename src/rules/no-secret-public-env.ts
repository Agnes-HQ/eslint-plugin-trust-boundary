import type { Rule } from "eslint";
import type * as ESTree from "estree";
import { docsUrl, looksSecret, memberPath, propertyName } from "../utils";

/** Prefixes that frameworks inline into the browser bundle. */
const PUBLIC = /^(?:NEXT_PUBLIC_|NUXT_PUBLIC_|VITE_|PUBLIC_|EXPO_PUBLIC_|REACT_APP_|GATSBY_|VUE_APP_|STORYBOOK_)/;
/** Modules whose exports are public variables. */
const PUBLIC_ENV_MODULE = /^(?:\$env\/(?:static|dynamic)\/public|astro:env\/client)$/;

const looksSecretAndPublic = (name: string) => PUBLIC.test(name) && looksSecret(name);

const isEnvObject = (node: ESTree.Node) => {
  const path = memberPath(node);
  return !!path && /(?:^|\.)env$/.test(path);
};

const rule: Rule.RuleModule = {
  meta: {
    type: "problem",
    docs: { description: "Disallow secret-looking names on environment variables that frameworks expose to the browser", url: docsUrl("no-secret-public-env") },
    schema: [],
    messages: {
      secret:
        "`{{name}}` has a public prefix, so the framework copies its value into browser code wherever it's used, but its name says it's a secret. Drop the prefix and read it on the server only.",
    },
  },
  create(context) {
    const report = (node: ESTree.Node, name: string | undefined) => {
      if (name && looksSecretAndPublic(name)) context.report({ node, messageId: "secret", data: { name } });
    };
    return {
      // process.env.X, import.meta.env.X, env.X from $env/dynamic/public
      MemberExpression(node) {
        if (isEnvObject(node.object)) report(node.property, propertyName(node));
      },
      // const { X } = process.env
      VariableDeclarator(node) {
        if (node.id.type !== "ObjectPattern" || !node.init || !isEnvObject(node.init)) return;
        for (const p of node.id.properties) if (p.type === "Property") report(p.key, propertyName(p));
      },
      // import { PUBLIC_X } from "$env/static/public"
      ImportDeclaration(node) {
        if (typeof node.source.value !== "string" || !PUBLIC_ENV_MODULE.test(node.source.value)) return;
        for (const spec of node.specifiers) {
          if (spec.type === "ImportSpecifier") report(spec, spec.imported.type === "Identifier" ? spec.imported.name : String(spec.imported.value));
        }
      },
    };
  },
};

export default rule;
