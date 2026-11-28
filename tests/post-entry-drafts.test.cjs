const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");
const ts = require("typescript");
const plain = (value) => JSON.parse(JSON.stringify(value));
const person = { _id: "111111111111111111111111", firstName: "QA", lastName: "Person", profileImage: "" };
function nodes(tree) {
  if (!tree || typeof tree !== "object") return [];
  if (Array.isArray(tree)) return tree.flatMap(nodes);
  return [tree, ...nodes(tree.props?.children)];
}
function load(file, mocks) {
  const module = { exports: {} };
  vm.runInNewContext(ts.transpileModule(fs.readFileSync(file, "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, jsx: ts.JsxEmit.ReactJSX },
  }).outputText, {
    module, exports: module.exports, require: (name) => mocks[name] || {}, File, URL,
  });
  return module.exports;
}
function harness(formType, editing) {
  const cells = [], errors = [], writes = [];
  let cursor = 0, formValues, validations = 0, uploads = 0;
  const savedCredits = [{ creditTitle: "Director", peopleTag: [person] }];
  const savedTools = [{ toolName: "Camera", level: "advanced" }];
  const saved = { media: [{ originalAsset: { mediaType: "image", url: "https://test.invalid/photo.jpg" } }],
    website: "https://test.invalid", shareLinkThumbnail: "https://test.invalid/thumb.jpg", isCreditWork: "true",
    credit: savedCredits, toolsUsed: savedTools };
  const jsx = (type, props) => ({ type, props });
  const form = {
    getValues: (key) => formValues[key], formState: {}, setError() {},
    handleSubmit: (submit) => () => { validations++; return submit(formValues); },
  };
  const Component = load("components/multiStepForms/ParentCreatePostShareForm.tsx", {
    react: {
      useState(initial) { const i = cursor++; if (!(i in cells)) cells[i] = typeof initial === "function" ? initial() : initial;
        return [cells[i], (value) => { cells[i] = typeof value === "function" ? value(cells[i]) : value; }]; },
      useRef(initial) { const i = cursor++; return cells[i] ||= { current: initial }; },
      useEffect() {},
    },
    "react/jsx-runtime": { jsx, jsxs: jsx, Fragment: "Fragment" },
    "react-hook-form": { useForm: ({ defaultValues }) => { formValues ||= { ...defaultValues, ...saved }; return form; } },
    "@hookform/resolvers/zod": { zodResolver: () => () => {} },
    "@/components/forms": { CreatePostAboutForm: "About", CreatePostCreditForm: "Credit" },
    "@/components/ui/button": { Button: "button" },
    "@/components/ui/form": { Form: "Form", FormField: "FormField" },
    "@/lib/utils/towns": { townOptions: () => [] },
    "@/lib/utils/postEditing": { getPostEditValues: () => saved },
    "@/context/AuthProvider": { useUserContext: () => ({ user: { currentUserId: person._id } }) },
    "next/navigation": { useRouter: () => ({ push() {}, refresh() {} }) },
    "@/lib/utils/uploadFile": { uploadFileToStorage: () => { uploads++; throw Error("Unexpected upload"); } },
    "@/actions/post.action": {
      createPostShareAction: async (_id, data) => { writes.push(data); return { status: "7400" }; },
      updatePostAction: async (_id, data) => { writes.push(data); return { status: "7400" }; },
    },
    sonner: { toast: { error: (message) => errors.push(message), success() {} } },
  }).default;
  function render() { cursor = 0; return Component({ formType, initialPost: editing ? { _id: person._id } : undefined }); }
  const find = (predicate) => nodes(render()).find(predicate);
  const button = (label) => find((node) => node.type === "button" && node.props.children === label);
  const creditProps = () => find((node) => node.type === "Credit").props;
  return {
    errors, writes, find, button, creditProps, savedCredits, savedTools,
    validations: () => validations, uploads: () => uploads,
    ownership: (value) => { formValues.isCreditWork = value; },
    submit: () => find((node) => node.type === "button" && node.props.type === "submit").props.onClick(),
  };
}

for (const formType of ["POST", "SHARELINK"]) {
  for (const editing of [false, true]) {
    test(`${editing ? "edit" : "create"} ${formType}: draft credit/tool block publishing, survive step changes, and clear safely`, async () => {
      const h = harness(formType, editing);
      h.button("Next").props.onClick();
      h.creditProps().onCreditDraftChange({ creditTitle: "Sound", peopleTag: [person] });
      h.creditProps().onToolDraftChange({ toolName: "Microphone", level: "advanced" });
      await h.submit();
      assert.equal(h.validations(), 0, "Draft guard runs before validation can move away from this step");
      assert.equal(h.writes.length, 0); assert.equal(h.uploads(), 0);
      assert.match(h.errors.at(-1), /credit and tool entries/);
      assert.ok(h.find((node) => node.props?.role === "alert"));
      h.button("Back").props.onClick(); h.button("Next").props.onClick();
      assert.equal(h.creditProps().creditDraft.creditTitle, "Sound");
      assert.equal(h.creditProps().creditDraft.peopleTag[0]._id, person._id);
      assert.equal(h.creditProps().toolDraft.toolName, "Microphone");
      h.creditProps().onCreditDraftChange({ creditTitle: "", peopleTag: [] });
      await h.submit();
      assert.match(h.errors.at(-1), /unfinished tool entry/);
      assert.equal(h.writes.length, 0);
      h.creditProps().onToolDraftChange({ toolName: "", level: "" });
      assert.equal(h.find((node) => node.props?.role === "alert"), undefined);
      await h.submit();
      assert.equal(h.writes.length, 1);
      assert.deepEqual(plain(h.writes[0].credit), [{ creditTitle: "Director", peopleTag: [person._id] }]);
      assert.deepEqual(plain(h.writes[0].toolsUsed), h.savedTools);
    });
  }
}

test("added credits are never silently omitted when Full Ownership or no ownership option is selected", async () => {
  for (const ownership of ["", "false"]) {
    const h = harness("POST", false);
    h.button("Next").props.onClick();
    h.ownership(ownership);
    await h.submit();
    assert.equal(h.writes.length, 0); assert.equal(h.uploads(), 0);
    assert.match(h.errors.at(-1), /Choose Credit Work/);
    h.ownership("true");
    await h.submit();
    assert.equal(h.writes.length, 1);
    assert.equal(h.writes[0].credit[0].creditTitle, "Director");
  }
});

test("credit step passes controlled drafts through both fields and prevents Enter from reloading the page", () => {
  const jsx = (type, props) => ({ type, props });
  const creditDraft = { creditTitle: "Sound", peopleTag: [person] };
  const toolDraft = { toolName: "Microphone", level: "advanced" };
  const onCreditDraftChange = () => {}, onToolDraftChange = () => {};
  const Component = load("components/forms/CreatePostCreditForm.tsx", {
    "react/jsx-runtime": { jsx, jsxs: jsx },
    "../ui/form": { FormField: "FormField" },
    "../inputs": { CreditTagInput: "CreditInput", UsedToolsInput: "ToolsInput" },
  }).default;
  const tree = Component({ form: { getValues: () => [] }, creditDraft, toolDraft, onCreditDraftChange, onToolDraftChange });
  let prevented = false; tree.props.onSubmit({ preventDefault() { prevented = true; } });
  assert.equal(prevented, true);
  for (const [name, type, draft, change] of [["credit", "CreditInput", creditDraft, onCreditDraftChange], ["toolsUsed", "ToolsInput", toolDraft, onToolDraftChange]]) {
    const field = nodes(tree).find((node) => node.props?.name === name);
    const input = field.props.render({ field: { onChange() {} } });
    assert.equal(input.type, type); assert.equal(input.props.draft, draft); assert.equal(input.props.onDraftChange, change);
  }
});
