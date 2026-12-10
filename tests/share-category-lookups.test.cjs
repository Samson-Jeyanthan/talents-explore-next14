const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");
const ts = require("typescript");

test("share lookups use the mobile app's separate category endpoints", async () => {
  const urls = [];
  const module = { exports: {} };
  const source = ts.transpileModule(
    fs.readFileSync("actions/utils.action.tsx", "utf8"),
    { compilerOptions: { module: ts.ModuleKind.CommonJS } },
  ).outputText;

  vm.runInNewContext(source, {
    module,
    exports: module.exports,
    require: (name) => {
      if (name === "@/lib/session")
        return { getAuthHeaders: async () => ({ Authorization: "Bearer test" }) };
      if (name === "next/dist/client/components/redirect")
        return { isRedirectError: () => false };
      throw new Error(`Unexpected module: ${name}`);
    },
    process: { env: { NEXT_PUBLIC_BACKEND_URL: "https://api.test" } },
    AbortSignal,
    fetch: async (url) => {
      urls.push(url);
      return { ok: true, json: async () => ({ status: "7400", response: [] }) };
    },
  });

  const { getMainCategoriesAction, getSubCategoriesAction, getSkillsAction } =
    module.exports;
  await getMainCategoriesAction(true);
  await getSubCategoriesAction("main-id", true);
  await getSkillsAction("sub-id", true);
  await getMainCategoriesAction();
  await getSubCategoriesAction("main-id");
  await getSkillsAction("sub-id");

  assert.deepEqual(urls, [
    "https://api.test/category/mainCategory/shared",
    "https://api.test/category/subCategory/shared/main-id",
    "https://api.test/category/skill/shared/sub-id",
    "https://api.test/category/mainCategory",
    "https://api.test/category/subCategory/main-id",
    "https://api.test/category/skill/sub-id",
  ]);
});
