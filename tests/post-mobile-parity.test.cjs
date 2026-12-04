const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs"),
  vm = require("node:vm"),
  ts = require("typescript");
const instant = new Date(2026, 11, 4, 12).getTime();
class FixedDate extends Date {
  constructor(...args) {
    super(...(args.length ? args : [instant]));
  }
  static now() {
    return instant;
  }
}
function load(file, mocks = {}) {
  const module = { exports: {} };
  vm.runInNewContext(
    ts.transpileModule(fs.readFileSync(file, "utf8"), {
      compilerOptions: {
        module: ts.ModuleKind.CommonJS,
        target: ts.ScriptTarget.ES2020,
      },
    }).outputText,
    {
      module,
      exports: module.exports,
      require: (name) => mocks[name] || require(name),
      Date: FixedDate,
      File: globalThis.File,
      URL,
    },
  );
  return module.exports;
}
const forms = load("lib/validations/post.validation.ts");
const api = load("lib/validations/postUpdate.validation.ts", {
  "./post.validation": forms,
});
const id = "111111111111111111111111";
const person = {
  _id: id,
  firstName: "QA",
  lastName: "Person",
  profileImage: null,
};
const base = () => ({
  media: [],
  title: "A",
  description: "",
  ownRating: 0,
  mainCategory: id,
  subCategory: id,
  skill: null,
  skillLevel: null,
  primaryLanguage: id,
  secondaryLanguage: "",
  country: "Sri Lanka",
  state: "Colombo",
  peopleTag: [],
  keywords: "",
  isCreditWork: "false",
  productionName: "",
  productionDate: "",
  credit: [],
  toolsUsed: [],
});

for (const [name, schema] of [
  ["create", forms.createPostShareValidation],
  ["edit", forms.editPostShareValidation],
]) {
  test(`${name}: one-character titles and empty descriptions match mobile; blank titles still fail`, () => {
    assert.equal(schema.safeParse(base()).success, true);
    assert.equal(schema.safeParse({ ...base(), title: " " }).success, false);
  });
  test(`${name}: people without photos are valid and duplicate people never reach submission`, () => {
    const input = {
      ...base(),
      isCreditWork: "true",
      peopleTag: [person, person],
      credit: [
        {
          creditTitle: "Editor",
          peopleTag: [person, { ...person, profileImage: undefined }],
        },
      ],
    };
    const result = schema.parse(input);
    assert.equal(result.peopleTag.length, 1);
    assert.equal(result.peopleTag[0].profileImage, "");
    assert.equal(result.credit[0].peopleTag.length, 1);
    assert.equal(result.credit[0].peopleTag[0].profileImage, "");
    assert.equal(
      input.credit[0].peopleTag.length,
      2,
      "Normalization must not mutate existing form data",
    );
  });
  test(`${name}: credit work requires at least one complete credit, and nested errors identify the correct row`, () => {
    const empty = schema.safeParse({ ...base(), isCreditWork: "true" });
    assert.equal(empty.success, false);
    assert.ok(empty.error.issues.some((i) => i.path.join(".") === "credit"));
    const partial = schema.safeParse({
      ...base(),
      isCreditWork: "true",
      credit: [{ creditTitle: " ", peopleTag: [] }],
    });
    assert.equal(partial.success, false);
    assert.ok(
      partial.error.issues.some(
        (i) => i.path.join(".") === "credit.0.creditTitle",
      ),
    );
    assert.ok(
      partial.error.issues.some(
        (i) => i.path.join(".") === "credit.0.peopleTag",
      ),
    );
  });
  test(`${name}: country and town are required and editing a tool cannot leave an empty saved name`, () => {
    for (const patch of [
      { country: "" },
      { state: " " },
      { toolsUsed: [{ toolName: " ", level: "" }] },
    ])
      assert.equal(schema.safeParse({ ...base(), ...patch }).success, false);
    assert.equal(
      schema.safeParse({
        ...base(),
        toolsUsed: [{ toolName: "Camera", level: "" }],
      }).success,
      true,
    );
  });
  test(`${name}: production dates accept today/past/empty, reject future and impossible calendar days`, () => {
    for (const productionDate of [
      "",
      "2026-12-04",
      "2026-12-04T00:00:00.000Z",
      "2024-02-29",
    ])
      assert.equal(
        schema.safeParse({ ...base(), productionDate }).success,
        true,
        productionDate,
      );
    for (const productionDate of [
      "2026-12-05",
      "2027-01-01",
      "2026-02-30",
      "not a date",
    ])
      assert.equal(
        schema.safeParse({ ...base(), productionDate }).success,
        false,
        productionDate,
      );
  });
}

test("server-side edit validation also rejects missing credits, missing locations and future production dates", () => {
  const payload = {
    type: "POST",
    media: [{ mediaType: "image", url: "https://example.test/qa.jpg" }],
    about: {
      title: "A",
      description: "",
      mainCategoryId: id,
      subCategoryId: id,
      skillId: null,
      level: null,
      primaryLanguage: id,
      secondaryLanguage: null,
      ownRating: 0,
      keywords: "",
      country: "Sri Lanka",
      state: "Colombo",
      peopleTag: [],
      productionDate: "",
    },
    isCreditWork: false,
    credit: [],
    toolsUsed: [],
  };
  assert.equal(api.postUpdateValidation.safeParse(payload).success, true);
  for (const patch of [
    { isCreditWork: true },
    { about: { ...payload.about, country: "" } },
    { about: { ...payload.about, state: "" } },
    { about: { ...payload.about, productionDate: "2026-12-05" } },
  ])
    assert.equal(
      api.postUpdateValidation.safeParse({ ...payload, ...patch }).success,
      false,
    );
});
