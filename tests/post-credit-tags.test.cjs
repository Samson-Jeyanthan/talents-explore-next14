const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");
const ts = require("typescript");

const person = (name) => ({
  _id: name,
  firstName: name,
  lastName: "QA",
  profileImage: "",
});
const plain = (value) => JSON.parse(JSON.stringify(value));

function nodes(tree) {
  if (!tree || typeof tree !== "object") return [];
  if (Array.isArray(tree)) return tree.flatMap(nodes);
  return [tree, ...nodes(tree.props?.children)];
}
function harness(initialCredits = [], kind = "credit") {
  let values = initialCredits;
  let cursor = 0;
  const cells = [],
    writes = [];
  const module = { exports: {} };
  const jsx = (type, props) => ({ type, props });
  const mocks = {
    react: {
      useState(initial) {
        const index = cursor++;
        if (!(index in cells)) cells[index] = initial;
        return [
          cells[index],
          (next) => {
            cells[index] =
              typeof next === "function" ? next(cells[index]) : next;
          },
        ];
      },
    },
    "react/jsx-runtime": { jsx, jsxs: jsx },
    "../others": { ToolTip: "tooltip" },
    "../ui/input": { Input: "input" },
    "../ui/select": Object.fromEntries(
      [
        "Select",
        "SelectContent",
        "SelectItem",
        "SelectTrigger",
        "SelectValue",
      ].map((key) => [key, key]),
    ),
    "@/constants": { LEVEL_VALUES: [{ _id: "advanced", name: "Advanced" }] },
    "./UserTagAndSearch": { default: "people-search" },
    "../others/UserProfileImg": { default: "avatar" },
    "react-icons/md": { MdClose: "close-icon" },
  };
  vm.runInNewContext(
    ts.transpileModule(
      fs.readFileSync(
        `components/inputs/${kind === "credit" ? "CreditTagInput" : "UsedToolsInput"}.tsx`,
        "utf8",
      ),
      {
        compilerOptions: {
          module: ts.ModuleKind.CommonJS,
          target: ts.ScriptTarget.ES2020,
          jsx: ts.JsxEmit.ReactJSX,
        },
      },
    ).outputText,
    { module, exports: module.exports, require: (name) => mocks[name] },
  );
  function render() {
    cursor = 0;
    return module.exports.default({
      values,
      fieldChange: (value) => {
        values = value;
        writes.push(plain(value));
      },
    });
  }
  const find = (predicate) => nodes(render()).find(predicate);
  return {
    writes,
    render,
    reset: (next) => {
      values = next;
    },
    find,
    title(value) {
      find(
        (node) =>
          node.type === "input" &&
          node.props["aria-label"] ===
            (kind === "credit" ? "Credit title" : "Tool name"),
      ).props.onChange({ target: { value } });
    },
    tag(value) {
      nodes(render())
        .filter((node) => node.type === "people-search")
        .at(-1)
        .props.fieldChange(value);
    },
    add() {
      find((node) => node.props?.children === `Add ${kind}`).props.onClick();
    },
    clear() {
      find(
        (node) => node.props?.children === `Clear ${kind} entry`,
      ).props.onClick();
    },
    level(value) {
      find(
        (node) =>
          node.type === "Select" && node.props.name === "draft-tool-level",
      ).props.onValueChange(value);
    },
    removeDraft(name) {
      const pill = find(
        (node) =>
          node.type === "div" &&
          node.props?.className?.includes("rounded-full") &&
          nodes(node).some(
            (child) => child.type === "avatar" && child.props.userName === name,
          ),
      );
      const control = nodes(pill).find(
        (node) => typeof node.props?.onClick === "function",
      );
      assert.ok(control, "Draft person has a removal control");
      control.props.onClick();
      return control;
    },
  };
}

test("removing a draft person preserves saved credits, title, and the other draft people", () => {
  const saved = [
    { creditTitle: "Director", peopleTag: [person("Original")] },
    { creditTitle: "Editor", peopleTag: [person("Editor")] },
  ];
  const h = harness(saved);
  h.title("Sound");
  h.tag(person("First"));
  h.tag(person("Middle"));
  h.tag(person("Last"));
  const remove = h.removeDraft("Middle");
  assert.equal(
    h.writes.length,
    0,
    "Draft removal must never delete or update saved credits",
  );
  assert.equal(remove.type, "button");
  assert.equal(remove.props.type, "button", "Removal must not submit the form");
  assert.match(remove.props["aria-label"], /Middle/);
  h.add();
  assert.deepEqual(h.writes[0], [
    ...saved,
    { creditTitle: "Sound", peopleTag: [person("First"), person("Last")] },
  ]);
  assert.deepEqual(saved[0].peopleTag, [person("Original")]);
});

test("added credits can be edited and one person removed from a later credit without deleting either credit", () => {
  const saved = [
    { creditTitle: "Director", peopleTag: [person("Original")] },
    { creditTitle: "Editor", peopleTag: [person("First"), person("Second")] },
  ];
  const h = harness(saved);
  h.find((n) => n.props?.["aria-label"] === "Credit 2 title").props.onChange({
    target: { value: "Sound Editor" },
  });
  h.find(
    (n) => n.props?.["aria-label"] === "Remove First QA from credit 2",
  ).props.onClick();
  assert.deepEqual(h.writes.at(-1), [
    saved[0],
    { creditTitle: "Sound Editor", peopleTag: [person("Second")] },
  ]);
  const pickers = nodes(h.render()).filter((n) => n.type === "people-search");
  pickers[1].props.fieldChange(person("Third"));
  nodes(h.render())
    .filter((n) => n.type === "people-search")[1]
    .props.fieldChange(person("Third"));
  assert.equal(h.writes.at(-1)[1].peopleTag.length, 2);
  assert.deepEqual(
    saved[1].peopleTag,
    [person("First"), person("Second")],
    "Editing must not mutate the original data",
  );
});

test("duplicate draft selections are ignored and edited credit rows follow form resets", () => {
  const h = harness();
  h.title("Editor");
  h.tag(person("Same"));
  h.tag(person("Same"));
  h.add();
  assert.equal(h.writes.at(-1)[0].peopleTag.length, 1);
  h.reset([{ creditTitle: "Loaded credit", peopleTag: [] }]);
  assert.equal(
    h.find((n) => n.props?.["aria-label"] === "Credit 1 title").props.value,
    "Loaded credit",
  );
});

test("added tool names and levels edit directly, optional levels clear, and removal never submits", () => {
  const saved = [
    { toolName: "Camera", level: "advanced" },
    { toolName: "Microphone", level: "" },
  ];
  const h = harness(saved, "tool");
  h.find((n) => n.props?.["aria-label"] === "Tool 2 name").props.onChange({
    target: { value: "Mixer" },
  });
  h.find(
    (n) => n.type === "Select" && n.props.name === "tool-1-level",
  ).props.onValueChange("advanced");
  h.find(
    (n) => n.type === "Select" && n.props.name === "tool-0-level",
  ).props.onValueChange("none");
  assert.deepEqual(h.writes.at(-1), [
    { toolName: "Camera", level: "" },
    { toolName: "Mixer", level: "advanced" },
  ]);
  const remove = h.find((n) => n.props?.["aria-label"] === "Remove tool 2");
  assert.equal(remove.props.type, "button");
  remove.props.onClick();
  assert.deepEqual(h.writes.at(-1), [{ toolName: "Camera", level: "" }]);
  assert.equal(saved[1].toolName, "Microphone");
});

test("removing the only draft person leaves an empty draft without a form write", () => {
  const h = harness();
  h.tag(person("Only"));
  h.removeDraft("Only");
  assert.equal(h.writes.length, 0);
  assert.equal(
    nodes(h.render()).filter((node) => node.type === "avatar").length,
    0,
  );
});

test("explicitly removing a saved credit deletes only that credit and retains the draft", () => {
  const saved = [
    { creditTitle: "Director", peopleTag: [person("Original")] },
    { creditTitle: "Editor", peopleTag: [person("Editor")] },
  ];
  const h = harness(saved);
  h.title("Sound");
  h.tag(person("Draft"));
  const remove = nodes(h.render()).find(
    (node) =>
      node.type === "button" &&
      node.props["aria-label"] === "Remove credit: Director",
  );
  assert.ok(remove);
  assert.equal(remove.props.type, "button");
  remove.props.onClick();
  assert.deepEqual(h.writes[0], [saved[1]]);
  h.add();
  assert.deepEqual(h.writes[1], [
    saved[1],
    { creditTitle: "Sound", peopleTag: [person("Draft")] },
  ]);
});

test("credit Add validates incomplete entries and Clear never changes saved credits", () => {
  const saved = [{ creditTitle: "Director", peopleTag: [person("Original")] }];
  const h = harness(saved);
  h.add();
  assert.equal(h.writes.length, 0);
  assert.match(
    h.find((node) => node.props?.role === "alert").props.children,
    /credit title/,
  );
  h.title("Sound");
  h.add();
  assert.equal(h.writes.length, 0);
  assert.match(
    h.find((node) => node.props?.role === "alert").props.children,
    /Tag at least one/,
  );
  h.tag(person("Draft"));
  h.clear();
  assert.equal(h.writes.length, 0);
  assert.equal(
    h.find(
      (node) =>
        node.type === "input" && node.props["aria-label"] === "Credit title",
    ).props.value,
    "",
  );
  assert.equal(
    h.find((node) => node.props?.role === "alert"),
    undefined,
  );
  assert.equal(
    nodes(h.render()).filter((node) => node.type === "avatar").length,
    1,
  );
});

test("tool Add rejects a level without a name, Clear preserves saved tools, and a named tool is added once", () => {
  const saved = [{ toolName: "Camera", level: "advanced" }];
  const h = harness(saved, "tool");
  h.level("advanced");
  h.add();
  assert.equal(h.writes.length, 0);
  assert.match(
    h.find((node) => node.props?.role === "alert").props.children,
    /tool name/,
  );
  h.clear();
  assert.equal(h.writes.length, 0);
  assert.equal(
    h.find(
      (node) =>
        node.type === "Select" && node.props.name === "draft-tool-level",
    ).props.value,
    "none",
  );
  h.title("  Microphone  ");
  h.add();
  assert.deepEqual(h.writes[0], [
    ...saved,
    { toolName: "Microphone", level: "" },
  ]);
  assert.equal(
    h.find(
      (node) =>
        node.type === "input" && node.props["aria-label"] === "Tool name",
    ).props.value,
    "",
  );
  h.add();
  assert.equal(
    h.writes.length,
    1,
    "An empty cleared draft must not add another row",
  );
});
