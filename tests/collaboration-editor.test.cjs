const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");
const ts = require("typescript");
class TestDate extends Date {
  constructor(...args) {
    if (args.length) super(...args);
    else super(2026, 11, 1, 12, 0);
  }
}
function load(file, mocks = {}, globals = {}) {
  const module = { exports: {} };
  vm.runInNewContext(
    ts.transpileModule(fs.readFileSync(file, "utf8"), {
      compilerOptions: {
        module: ts.ModuleKind.CommonJS,
        jsx: ts.JsxEmit.ReactJSX,
        esModuleInterop: true,
      },
    }).outputText,
    {
      module,
      exports: module.exports,
      require: (name) =>
        mocks[name] ||
        (name === "@/components/others/LinkedText"
          ? "linked-text"
          : require(name)),
      URL,
      Date: TestDate,
      ...globals,
    },
  );
  return module.exports;
}
const utils = load("lib/utils/collaboration-editor.ts");
const id = "6aff08a32e63b493d0e6e337";
const roleId = "6aff08a32e63b493d0e6e339";
const timeline = () => ({
  startDate: "2026-12-01T09:00",
  endDate: "2026-12-02T17:00",
  mode: "ONLINE",
  location: "Colombo",
  longitude: 0,
  latitude: 0,
});
const role = () => ({
  roleId,
  name: "Actor",
  description: "Acting role",
  skills: [
    { mainCategoryId: id, subCategoryId: roleId, skillId: "", level: "" },
  ],
  paymentDetails: { payment: "PAID", amount: "", currency: "", type: "" },
  timeLineType: "BY_DATE",
  timeLine: [timeline()],
});
const form = () => ({
  title: "Project",
  description: "A creative project",
  location: "Colombo",
  longitude: 0,
  latitude: 0,
  deadlineToApply: "2026-12-31T20:00",
  expectedStartDate: "2026-12-01T09:00",
  expectedEndDate: "2026-12-31T17:00",
  expectedDays: "",
  productionInfo: { title: "Example studio", type: "Film" },
  contactInfo: { email: "test@example.com", phone: "" },
  links: "https://example.com",
  targetedAudience: { ageMin: 13, ageMax: 60, publicRating: 0 },
  roles: [role()],
});
test("mobile collaboration fields, optional paid amount and zero coordinates are accepted", () => {
  for (let step = 0; step < 3; step++)
    assert.equal(utils.collaborationStepError(form(), step), "");
});
test("populated lookups, mobile dropdowns, ids and absent selections normalize", () => {
  for (const value of [id, { _id: id }, { id }, { value: id }])
    assert.equal(utils.collaborationSelection(value), id);
  for (const value of [null, undefined, {}])
    assert.equal(utils.collaborationSelection(value), "");
});
test("basic validation rejects whitespace, invalid deadlines and reversed or partial dates", () => {
  for (const patch of [
    { title: " " },
    { deadlineToApply: "invalid" },
    { expectedEndDate: "2026-11-01T12:00" },
    { expectedEndDate: "" },
    { longitude: 181 },
    { latitude: "oops" },
  ]) {
    assert.ok(utils.collaborationStepError({ ...form(), ...patch }, 0));
  }
  assert.equal(
    utils.collaborationStepError(
      {
        ...form(),
        expectedStartDate: "",
        expectedEndDate: "",
        expectedDays: "2 weeks",
      },
      0,
    ),
    "",
  );
});
test("incomplete skills, roles, payments and timeline details cannot be saved", () => {
  for (const patch of [
    { name: " " },
    { skills: [] },
    { skills: [{ mainCategoryId: id }] },
    { paymentDetails: {} },
    { paymentDetails: { payment: "PAID", amount: "-2" } },
    { timeLine: [] },
    { timeLine: [{ ...timeline(), location: "" }] },
    { timeLine: [{ ...timeline(), endDate: timeline().startDate }] },
  ]) {
    assert.ok(utils.collaborationRoleError({ ...role(), ...patch }));
  }
  assert.ok(utils.collaborationStepError({ ...form(), roles: [] }, 1));
});
test("all three mobile timeline types validate their own dates and duration", () => {
  assert.equal(
    utils.collaborationRoleError({
      ...role(),
      timeLineType: "BY_DAYS",
      timeLine: [{ ...timeline(), expectedDays: "3 months" }],
    }),
    "",
  );
  assert.ok(
    utils.collaborationRoleError({ ...role(), timeLineType: "BY_DAYS" }),
  );
  const schedule = {
    ...timeline(),
    date: "2026-12-01",
    title: "Rehearsal",
    startTime: "09:00",
    endTime: "17:00",
  };
  assert.equal(
    utils.collaborationRoleError({
      ...role(),
      timeLineType: "DATE_SETS",
      timeLine: [schedule],
    }),
    "",
  );
  for (const patch of [
    { title: "" },
    { date: "" },
    { endTime: "08:00" },
    { startTime: "" },
  ])
    assert.ok(
      utils.collaborationRoleError({
        ...role(),
        timeLineType: "DATE_SETS",
        timeLine: [{ ...schedule, ...patch }],
      }),
    );
});
test("production, contact, audience and links are checked without requiring optional phone or links", () => {
  for (const patch of [
    { productionInfo: { title: "Studio", type: "" } },
    { contactInfo: { email: "bad" } },
    { targetedAudience: { ageMin: 61, ageMax: 60, publicRating: 0 } },
    { targetedAudience: { ageMin: 13, ageMax: 60, publicRating: 6 } },
    { links: "javascript:alert(1)" },
  ])
    assert.ok(utils.collaborationStepError({ ...form(), ...patch }, 2));
  assert.equal(utils.collaborationStepError({ ...form(), links: "" }, 2), "");
});

test("deadlines reject past days and impossible dates while accepting today and leap years", () => {
  for (const deadlineToApply of [
    "2026-11-30T20:00",
    "2026-02-30T12:00",
    "2027-02-29T12:00",
    "2026-13-01T12:00",
    "2026-12-01T24:00",
    "2026-12-01T12:60",
    "2026-12-01T12:00:60",
    "12/01/2026",
  ]) {
    assert.ok(
      utils.collaborationStepError(
        {
          ...form(),
          deadlineToApply,
          expectedStartDate: "",
          expectedEndDate: "",
          expectedDays: "3 days",
        },
        0,
      ),
      deadlineToApply,
    );
  }
  for (const deadlineToApply of [
    "2026-12-01T23:59",
    "2028-02-29T12:00",
    "2026-12-31T20:00:00.000Z",
  ]) {
    assert.equal(
      utils.collaborationStepError(
        {
          ...form(),
          deadlineToApply,
          expectedStartDate: "",
          expectedEndDate: "",
          expectedDays: "3 days",
        },
        0,
      ),
      "",
      deadlineToApply,
    );
  }
});

test("expected project dates follow mobile's today/start/deadline bounds", () => {
  for (const patch of [
    { expectedStartDate: "2026-11-30T09:00" },
    { expectedEndDate: "2027-01-01T09:00" },
    {
      expectedStartDate: "2026-12-31T21:00",
      expectedEndDate: "2026-12-31T22:00",
    },
    { deadlineToApply: "2026-12-20T09:00" },
    { expectedEndDate: "2026-12-01T09:00" },
    { expectedEndDate: "2026-12-01T08:59" },
    { expectedEndDate: "2026-12-32T09:00" },
  ])
    assert.ok(utils.collaborationStepError({ ...form(), ...patch }, 0));
  assert.equal(
    utils.collaborationStepError(
      { ...form(), expectedEndDate: form().deadlineToApply },
      0,
    ),
    "",
  );
  assert.equal(
    utils.collaborationStepError(
      {
        ...form(),
        expectedStartDate: "",
        expectedEndDate: "",
        expectedDays: "3 weeks",
      },
      0,
    ),
    "",
  );
});

test("role schedules reject past calendar days, invalid clocks and impossible leap dates", () => {
  assert.ok(
    utils.collaborationRoleError({
      ...role(),
      timeLine: [{ ...timeline(), startDate: "2026-11-30T09:00" }],
    }),
  );
  const schedule = {
    ...timeline(),
    date: "2026-12-01",
    title: "Rehearsal",
    startTime: "09:00",
    endTime: "17:00",
  };
  const scheduledRole = {
    ...role(),
    timeLineType: "DATE_SETS",
    timeLine: [schedule],
  };
  for (const patch of [
    { date: "2026-11-30" },
    { date: "2027-02-29" },
    { date: "2026-12-01T09:00" },
    { startTime: "24:00", endTime: "25:00" },
    { startTime: "09:60" },
    { endTime: "17:99" },
    { endTime: "09:00" },
    { endTime: "08:59" },
    { startTime: "9:00" },
  ])
    assert.ok(
      utils.collaborationRoleError({
        ...scheduledRole,
        timeLine: [{ ...schedule, ...patch }],
      }),
    );
  assert.equal(utils.collaborationRoleError(scheduledRole), "");
  assert.equal(
    utils.collaborationRoleError({
      ...scheduledRole,
      timeLine: [
        {
          ...schedule,
          date: "2028-02-29",
          startTime: "23:00",
          endTime: "23:59",
        },
      ],
    }),
    "",
  );
});

test("unchanged historical dates remain editable but new past selections and shortened deadlines fail", () => {
  const original = {
    ...form(),
    deadlineToApply: "2025-12-31T20:00",
    expectedStartDate: "2025-12-01T09:00",
    expectedEndDate: "2025-12-31T17:00",
    roles: [
      {
        ...role(),
        timeLine: [
          {
            ...timeline(),
            startDate: "2025-12-01T09:00",
            endDate: "2025-12-02T17:00",
          },
        ],
      },
    ],
  };
  const context = { original };
  assert.equal(
    utils.collaborationStepError(
      { ...original, title: "Updated title" },
      0,
      context,
    ),
    "",
  );
  assert.equal(utils.collaborationStepError(original, 1, context), "");
  assert.ok(
    utils.collaborationStepError(
      { ...original, deadlineToApply: "2025-12-30T20:00" },
      0,
      context,
    ),
  );
  assert.ok(
    utils.collaborationStepError(
      {
        ...original,
        roles: [
          {
            ...original.roles[0],
            timeLine: [
              {
                ...original.roles[0].timeLine[0],
                startDate: "2025-11-30T09:00",
              },
            ],
          },
        ],
      },
      1,
      context,
    ),
  );
  const legacy = { ...form(), deadlineToApply: "2026-12-10T20:00" };
  assert.equal(
    utils.collaborationStepError(legacy, 0, { original: legacy }),
    "",
  );
  assert.ok(
    utils.collaborationStepError(
      { ...legacy, deadlineToApply: "2026-12-09T20:00" },
      0,
      { original: legacy },
    ),
  );
});

test("picker bounds use the viewer's local calendar day and defer until hydration", () => {
  assert.deepEqual(plain(utils.collaborationDateBounds(null)), {});
  assert.deepEqual(
    plain(utils.collaborationDateBounds(new Date(2026, 11, 1, 0, 5))),
    { minDate: "2026-12-01", minDateTime: "2026-12-01T00:00" },
  );
});

test("removing an earlier schedule preserves unchanged historical dates on the remaining schedule", () => {
  const first = {
    ...timeline(),
    startDate: "2025-12-01T09:00",
    endDate: "2025-12-02T17:00",
  };
  const second = {
    ...timeline(),
    startDate: "2025-12-03T09:00",
    endDate: "2025-12-04T17:00",
  };
  const original = { ...role(), timeLine: [first, second] };
  assert.equal(
    utils.collaborationRoleError(
      { ...original, timeLine: [second] },
      { original },
    ),
    "",
  );
});
function hooks() {
  const cells = [];
  let cursor = 0,
    effects = [];
  const changed = (a, b) =>
    !a ||
    a.length !== b.length ||
    a.some((value, index) => !Object.is(value, b[index]));
  return {
    react: {
      useState(initial) {
        const index = cursor++;
        if (!(index in cells))
          cells[index] = typeof initial === "function" ? initial() : initial;
        return [
          cells[index],
          (value) => {
            cells[index] =
              typeof value === "function" ? value(cells[index]) : value;
          },
        ];
      },
      useRef(initial) {
        const index = cursor++;
        return (cells[index] ||= { current: initial });
      },
      useMemo(fn, deps) {
        const index = cursor++;
        if (changed(cells[index]?.deps, deps))
          cells[index] = { deps, value: fn() };
        return cells[index].value;
      },
      useEffect(fn, deps) {
        const index = cursor++;
        if (changed(cells[index]?.deps, deps)) {
          const previous = cells[index];
          cells[index] = { deps };
          effects.push(() => {
            previous?.cleanup?.();
            cells[index].cleanup = fn();
          });
        }
      },
    },
    render(fn) {
      cursor = 0;
      const result = fn();
      const pending = effects;
      effects = [];
      pending.forEach((fn) => fn());
      return result;
    },
    unmount() {
      cells.forEach((cell) => cell?.cleanup?.());
    },
  };
}
function find(tree, predicate) {
  if (!tree || typeof tree !== "object") return;
  if (Array.isArray(tree)) {
    for (const child of tree) {
      const result = find(child, predicate);
      if (result) return result;
    }
    return;
  }
  return predicate(tree) ? tree : find(tree.props?.children, predicate);
}
const plain = (value) => JSON.parse(JSON.stringify(value));
function editor(options = {}) {
  const state = hooks(),
    calls = [],
    messages = [],
    uploads = [],
    revoked = [],
    navigation = [];
  const initial = form();
  const details = {
    collaboration: {
      ...initial,
      gpsLocation: { coordinates: [0, 0] },
      longitude: 80,
      latitude: 7,
      poster: {
        url: "https://example.com/original.jpg",
        urlKey: "original",
        thumbnailUrl: "https://example.com/thumb.jpg",
        thumbnailUrlKey: "thumb",
      },
      targetedAudience: { ageRange: "13-60", professional: { _id: id } },
    },
    roles: [
      {
        ...role(),
        _id: roleId,
        skills: [
          {
            mainCategoryId: { _id: id },
            subCategoryId: { _id: roleId },
            skillId: null,
          },
        ],
        timeLine: [
          {
            ...timeline(),
            gpsLocation: { coordinates: [0, 0] },
            longitude: 80,
          },
        ],
      },
    ],
  };
  const action = async (...args) => {
    calls.push(plain(args));
    return options.save
      ? options.save(...args)
      : { status: "400", message: "Please retry" };
  };
  const jsx = {
    jsx: (type, props) => ({ type, props }),
    jsxs: (type, props) => ({ type, props }),
  };
  const component = load(
    "components/widgets/collaboration/CollaborationEditor.tsx",
    {
      react: state.react,
      "react/jsx-runtime": jsx,
      "@/actions/collaboration.action": {
        createCollaborationAction: action,
        updateCollaborationAction: action,
      },
      "@/lib/utils/collaboration-editor": utils,
      "@/lib/utils/uploadFile": {
        uploadFileToStorage: async (file) => {
          uploads.push(file);
          return { key: "new-poster", url: "https://example.com/new.jpg" };
        },
      },
      "@/components/inputs/SearchLookupSelect": () => null,
      "@/components/ui/button": { Button: "button" },
      "@/components/ui/input": { Input: "input" },
      "@/components/ui/textarea": { Textarea: "textarea" },
      "@/components/ui/dialog": Object.fromEntries(
        [
          "Dialog",
          "DialogContent",
          "DialogDescription",
          "DialogFooter",
          "DialogHeader",
          "DialogTitle",
        ].map((name) => [name, name]),
      ),
      "@/components/widgets/collaboration/CollaborationFieldPickers": {
        NativePickerField: "picker",
        LocationPickerDialog: "location",
      },
      "@/constants": { GENDER_VALUES: [], LEVEL_VALUES: [] },
      "lucide-react": {
        ArrowLeft: "icon",
        ArrowRight: "icon",
        Plus: "icon",
        Trash2: "icon",
      },
      "next/image": "img",
      "next/link": "a",
      sonner: { toast: { error: (message) => messages.push(message) } },
    },
    {
      URL: {
        createObjectURL: () => "blob:poster",
        revokeObjectURL: (value) => revoked.push(value),
      },
      window: { location: { assign: (value) => navigation.push(value) } },
    },
  ).default;
  const render = () =>
    state.render(() =>
      component({
        mode: options.mode || "edit",
        collaborationId: options.mode === "create" ? undefined : id,
        currentUser: { _id: id, userName: "test" },
        initialDetails: options.empty ? undefined : details,
        lockedRoleIds: options.lockedRoleIds || [],
        lookupData: {
          mainCategories: [],
          languages: [],
          countries: [],
          ethnicities: [],
          professions: [],
        },
      }),
    );
  const button = (label) =>
    find(
      render(),
      (node) => node.type === "button" && node.props.children === label,
    );
  const next = () =>
    find(
      render(),
      (node) =>
        node.type === "button" &&
        Array.isArray(node.props.children) &&
        node.props.children[0] === "Next",
    ).props.onClick();
  const save = () =>
    button(
      options.mode === "create" ? "Post Request" : "Update Post Request",
    ).props.onClick();
  return {
    state,
    render,
    button,
    next,
    save,
    calls,
    messages,
    uploads,
    revoked,
    navigation,
  };
}
test("editing round-trips populated references, role identity, poster keys and zero coordinates", async () => {
  const h = editor();
  h.next();
  h.button("Edit").props.onClick();
  find(
    h.render(),
    (node) => node.props?.placeholder === "Role Name",
  ).props.onChange({ target: { value: "Updated actor" } });
  h.button("Update Role").props.onClick();
  h.next();
  await h.save();
  const [idArgument, payload] = h.calls[0];
  assert.equal(idArgument, id);
  assert.equal(payload.collaboration.longitude, 0);
  assert.equal(payload.collaboration.latitude, 0);
  assert.equal(payload.collaboration.poster.thumbnailUrlKey, "thumb");
  assert.equal(payload.collaboration.targetedAudience.professional, id);
  assert.equal(payload.collaboratorRolesUpdate[0].roleId, roleId);
  assert.equal(
    payload.collaboratorRolesUpdate[0].data.skills[0].mainCategoryId,
    id,
  );
  assert.equal(
    payload.collaboratorRolesUpdate[0].data.timeLine[0].longitude,
    0,
  );
  assert.equal(payload.collaboratorRolesCreate.length, 0);
});
test("a pending save blocks duplicate clicks synchronously and unlocks after failure", async () => {
  let finish;
  const h = editor({
    save: () =>
      new Promise((resolve) => {
        finish = resolve;
      }),
  });
  h.next();
  h.next();
  const submit = h.button("Update Post Request").props.onClick;
  const first = submit();
  await submit();
  assert.equal(h.calls.length, 1);
  assert.equal(
    find(h.render(), (node) => node.type === "fieldset").props.disabled,
    true,
  );
  finish({ status: "400", message: "Offline" });
  await first;
  assert.equal(h.button("Update Post Request").props.disabled, false);
  const second = h.save();
  assert.equal(h.calls.length, 2);
  finish({ status: "400" });
  await second;
  assert.deepEqual(h.calls[0], h.calls[1]);
});

test("existing roles with applicants are visibly locked while project updates omit unchanged roles", async () => {
  const h = editor({ lockedRoleIds: [roleId] });
  h.next();
  assert.equal(h.button("Edit").props.disabled, true);
  assert.equal(
    find(
      h.render(),
      (node) =>
        node.type === "button" &&
        Array.isArray(node.props.children) &&
        node.props.children.includes("Delete"),
    ).props.disabled,
    true,
  );
  h.next();
  await h.save();
  assert.equal(h.calls[0][1].collaboratorRolesUpdate.length, 0);
});

test("scheduled dates expose the required title and preserve the chosen calendar day", async () => {
  const h = editor();
  h.next();
  h.button("Edit").props.onClick();
  find(
    h.render(),
    (node) =>
      node.type === "select" && node.props["aria-label"] === "Timeline Type",
  ).props.onChange({ target: { value: "DATE_SETS" } });
  const title = find(
    h.render(),
    (node) => node.props?.placeholder === "Schedule title",
  );
  assert.ok(title);
  title.props.onChange({ target: { value: "QA rehearsal" } });
  for (const [placeholder, value] of [
    ["Select date", "2026-12-18"],
    ["Select start time", "09:00"],
    ["Select end time", "10:00"],
  ])
    find(
      h.render(),
      (node) =>
        node.type === "picker" && node.props.placeholder === placeholder,
    ).props.onChange(value);
  h.button("Update Role").props.onClick();
  h.next();
  await h.save();
  const schedule = h.calls[0][1].collaboratorRolesUpdate[0].data.timeLine[0];
  assert.equal(schedule.title, "QA rehearsal");
  assert.equal(schedule.date, "2026-12-18T00:00:00.000Z");
  assert.ok(schedule.startTime && schedule.endTime);
});
test("a successfully uploaded poster is reused after a failed API save; previews are revoked", async () => {
  const h = editor();
  const file = { name: "poster.png", type: "image/png", size: 100 };
  find(
    h.render(),
    (node) => node.type === "input" && node.props.type === "file",
  ).props.onChange({ target: { files: [file], value: "file" } });
  h.render();
  h.next();
  h.next();
  await h.save();
  await h.save();
  assert.equal(h.uploads.length, 1);
  assert.equal(h.calls.length, 2);
  assert.equal(h.calls[0][1].collaboration.poster.urlKey, "new-poster");
  assert.equal(h.calls[0][1].collaboration.poster.thumbnailUrlKey, "");
  h.state.unmount();
  assert.deepEqual(h.revoked, ["blob:poster"]);
});
test("rejecting an unsupported poster preserves the previous valid poster", async () => {
  const h = editor();
  find(
    h.render(),
    (node) => node.type === "input" && node.props.type === "file",
  ).props.onChange({
    target: {
      files: [{ name: "bad.svg", type: "image/svg+xml", size: 100 }],
      value: "file",
    },
  });
  assert.match(h.messages[0], /JPG/);
  h.next();
  h.next();
  await h.save();
  assert.equal(h.uploads.length, 0);
  assert.equal(h.calls[0][1].collaboration.poster.urlKey, "original");
});
test("closing a role preserves unfinished edits without changing the saved role or silently submitting", async () => {
  const h = editor();
  h.next();
  h.button("Edit").props.onClick();
  const input = find(
    h.render(),
    (node) => node.props?.placeholder === "Role Name",
  );
  input.props.onChange({ target: { value: "Changed" } });
  find(h.render(), (node) => node.type === "Dialog").props.onOpenChange(false);
  h.next();
  assert.equal(
    find(h.render(), (node) => node.type === "Dialog").props.open,
    true,
  );
  assert.equal(
    find(h.render(), (node) => node.props?.placeholder === "Role Name").props
      .value,
    "Changed",
  );
  assert.equal(h.calls.length, 0);
  h.button("Clear").props.onClick();
  assert.equal(
    find(h.render(), (node) => node.props?.placeholder === "Role Name").props
      .value,
    "Actor",
  );
  h.button("Close").props.onClick();
  h.next();
  await h.save();
  assert.equal(h.calls[0][1].collaboratorRolesUpdate.length, 0);
});

test("clicking outside or closing a new role keeps all entered fields until Clear is selected", () => {
  const h = editor();
  h.next();
  const openNew = () =>
    find(
      h.render(),
      (node) =>
        node.type === "button" &&
        Array.isArray(node.props.children) &&
        node.props.children.includes("Add Role"),
    ).props.onClick();
  const field = (placeholder) =>
    find(h.render(), (node) => node.props?.placeholder === placeholder);
  openNew();
  for (const [label, value] of [
    ["Role Name", "Unfinished role"],
    ["Sub-title", "Keep this subtitle"],
    ["Description", "Keep this description"],
    ["Amount", "60"],
  ])
    field(label).props.onChange({ target: { value } });
  find(
    h.render(),
    (node) => node.props?.label === "Main Category",
  ).props.onChange(id);
  find(
    h.render(),
    (node) => node.props?.label === "Sub Category",
  ).props.onChange(roleId);
  find(
    h.render(),
    (node) =>
      node.type === "picker" && node.props.placeholder === "Select start date",
  ).props.onChange("2026-12-15T09:00");
  find(h.render(), (node) => node.type === "Dialog").props.onOpenChange(false);
  assert.ok(find(h.render(), (node) => node.props?.role === "status"));
  openNew();
  assert.equal(field("Role Name").props.value, "Unfinished role");
  assert.equal(field("Sub-title").props.value, "Keep this subtitle");
  assert.equal(field("Description").props.value, "Keep this description");
  assert.equal(field("Amount").props.value, "60");
  assert.equal(
    find(h.render(), (node) => node.props?.label === "Sub Category").props
      .value,
    roleId,
  );
  assert.equal(
    find(
      h.render(),
      (node) =>
        node.type === "picker" &&
        node.props.placeholder === "Select start date",
    ).props.value,
    "2026-12-15T09:00",
  );
  h.button("Close").props.onClick();
  openNew();
  assert.equal(field("Role Name").props.value, "Unfinished role");
  h.button("Clear").props.onClick();
  h.button("Close").props.onClick();
  openNew();
  assert.equal(field("Role Name").props.value, "");
  assert.equal(field("Amount").props.value, "");
  assert.equal(h.calls.length, 0);
});

test("new-role and existing-role drafts are separate and saving consumes the appropriate draft", async () => {
  const h = editor();
  h.next();
  const field = () =>
    find(h.render(), (node) => node.props?.placeholder === "Role Name");
  const openNew = () =>
    find(
      h.render(),
      (node) =>
        node.type === "button" &&
        Array.isArray(node.props.children) &&
        node.props.children.includes("Add Role"),
    ).props.onClick();
  openNew();
  field().props.onChange({ target: { value: "New draft" } });
  h.button("Close").props.onClick();
  h.button("Edit").props.onClick();
  assert.equal(field().props.value, "Actor");
  field().props.onChange({ target: { value: "Changed actor" } });
  h.button("Close").props.onClick();
  openNew();
  assert.equal(field().props.value, "New draft");
  h.button("Clear").props.onClick();
  h.button("Close").props.onClick();
  h.button("Edit").props.onClick();
  assert.equal(field().props.value, "Changed actor");
  h.button("Update Role").props.onClick();
  h.next();
  await h.save();
  assert.equal(
    h.calls[0][1].collaboratorRolesUpdate[0].data.name,
    "Changed actor",
  );
});
test("new collaboration uses the create contract and success keeps submission locked", async () => {
  const h = editor({
    mode: "create",
    save: async () => ({
      status: "7400",
      response: { collaboration: { _id: id } },
    }),
  });
  h.next();
  h.next();
  await h.save();
  assert.equal(h.calls[0].length, 1);
  assert.equal(h.calls[0][0].collaboratorRoles.length, 1);
  assert.deepEqual(h.navigation, [`/collaboration/success/${id}`]);
  assert.equal(
    find(h.render(), (node) => node.type === "fieldset").props.disabled,
    true,
  );
});

test("adding a replacement role sends its create payload and deletes only the removed persisted role", async () => {
  const h = editor();
  h.next();
  find(
    h.render(),
    (node) =>
      node.type === "button" &&
      Array.isArray(node.props.children) &&
      node.props.children.includes("Add Role"),
  ).props.onClick();
  for (const [placeholder, value] of [
    ["Role Name", "Director"],
    ["Description", "Direct the production"],
  ])
    find(
      h.render(),
      (node) => node.props?.placeholder === placeholder,
    ).props.onChange({ target: { value } });
  for (const [label, value] of [
    ["Main Category", id],
    ["Sub Category", roleId],
  ])
    find(h.render(), (node) => node.props?.label === label).props.onChange(
      value,
    );
  find(
    h.render(),
    (node) => node.type === "select" && node.props["aria-label"] === "Payment",
  ).props.onChange({ target: { value: "VOLUNTEER" } });
  for (const [placeholder, value] of [
    ["Select start date", "2026-12-01T09:00"],
    ["Select end date", "2026-12-02T17:00"],
  ])
    find(
      h.render(),
      (node) =>
        node.type === "picker" && node.props.placeholder === placeholder,
    ).props.onChange(value);
  find(
    h.render(),
    (node) => node.type === "select" && node.props["aria-label"] === "Mode",
  ).props.onChange({ target: { value: "ONLINE" } });
  h.button("Select location").props.onClick();
  find(h.render(), (node) => node.type === "location").props.onApply({
    address: "Colombo",
    longitude: 0,
    latitude: 0,
  });
  h.button("Add Role").props.onClick();
  find(
    h.render(),
    (node) =>
      node.type === "button" &&
      Array.isArray(node.props.children) &&
      node.props.children.includes("Delete"),
  ).props.onClick();
  h.next();
  await h.save();
  const payload = h.calls[0][1];
  assert.deepEqual(payload.deleteRoleIds, [roleId]);
  assert.equal(payload.collaboratorRolesUpdate.length, 0);
  assert.equal(payload.collaboratorRolesCreate.length, 1);
  assert.equal(payload.collaboratorRolesCreate[0].name, "Director");
});

test("closing a location picker invalidates a late geolocation callback", async () => {
  const state = hooks();
  let position,
    applied = 0,
    closed = 0;
  const picker = load(
    "components/widgets/collaboration/CollaborationFieldPickers.tsx",
    {
      react: state.react,
      "react/jsx-runtime": {
        jsx: (type, props) => ({ type, props }),
        jsxs: (type, props) => ({ type, props }),
      },
      "@/components/ui/button": { Button: "button" },
      "@/components/ui/input": { Input: "input" },
      "@/components/ui/dialog": {
        Dialog: "dialog",
        DialogContent: "content",
        DialogHeader: "header",
        DialogTitle: "title",
        DialogDescription: "description",
      },
      "lucide-react": { Search: "icon" },
      sonner: { toast: { error: () => {} } },
    },
    {
      navigator: {
        geolocation: {
          getCurrentPosition: (callback) => {
            position = callback;
          },
        },
      },
      AbortSignal,
      fetch: async () => ({
        ok: true,
        json: async () => ({ display_name: "Colombo" }),
      }),
    },
  ).LocationPickerDialog;
  const render = () =>
    state.render(() =>
      picker({
        open: true,
        title: "Select location",
        onClose: () => closed++,
        onApply: () => applied++,
      }),
    );
  find(
    render(),
    (node) =>
      node.type === "button" &&
      node.props.children === "Click here to select your current location",
  ).props.onClick();
  find(
    render(),
    (node) => node.type === "button" && node.props.children === "Close",
  ).props.onClick();
  await position({ coords: { latitude: 0, longitude: 0 } });
  assert.equal(applied, 0);
  assert.equal(closed, 1);
});
test("an incomplete create form cannot advance to roles or save", () => {
  const h = editor({ mode: "create", empty: true });
  h.next();
  assert.ok(h.messages.length);
  assert.ok(
    find(
      h.render(),
      (node) => node.type === "input" && node.props.type === "file",
    ),
  );
  assert.equal(h.calls.length, 0);
});

test("project pickers expose mobile bounds and final submission rechecks dates before uploads", async () => {
  const h = editor({ mode: "create" });
  h.render();
  const deadline = find(
    h.render(),
    (node) =>
      node.type === "picker" && node.props.placeholder === "Select deadline",
  );
  const start = find(
    h.render(),
    (node) =>
      node.type === "picker" &&
      node.props.placeholder === "Select expected start date",
  );
  const end = find(
    h.render(),
    (node) =>
      node.type === "picker" &&
      node.props.placeholder === "Select expected end date",
  );
  assert.equal(deadline.props.min, "2026-12-01T00:00");
  assert.equal(start.props.max, form().deadlineToApply);
  assert.equal(end.props.min, form().expectedStartDate);
  assert.equal(end.props.max, form().deadlineToApply);
  h.next();
  h.next();
  deadline.props.onChange("2026-11-30T12:00");
  await h.save();
  assert.equal(h.calls.length, 0);
  assert.equal(h.uploads.length, 0);
  assert.match(h.messages.at(-1), /today or later/);
});

test("native pickers forward date and time bounds to the browser input", () => {
  const picker = load(
    "components/widgets/collaboration/CollaborationFieldPickers.tsx",
    {
      "react/jsx-runtime": {
        jsx: (type, props) => ({ type, props }),
        jsxs: (type, props) => ({ type, props }),
      },
      react: {},
      "@/components/ui/button": {},
      "@/components/ui/dialog": {},
      "@/components/ui/input": {},
      "lucide-react": {},
      sonner: {},
    },
  ).NativePickerField;
  const tree = picker({
    type: "datetime-local",
    value: "2026-12-01T09:00",
    placeholder: "Date",
    min: "2026-12-01T00:00",
    max: "2026-12-31T20:00",
    onChange() {},
  });
  const input = find(tree, (node) => node.type === "input");
  assert.equal(input.props.min, "2026-12-01T00:00");
  assert.equal(input.props.max, "2026-12-31T20:00");
});

test("date limits use local midnight across zones and scheduled times reject daylight-saving gaps", () => {
  const { execFileSync } = require("node:child_process");
  const script = `
    const fs = require('node:fs'), ts = require('typescript');
    const api = { exports: {} };
    new Function('module', 'exports', ts.transpileModule(fs.readFileSync('lib/utils/collaboration-editor.ts', 'utf8'), {compilerOptions: {module: ts.ModuleKind.CommonJS}}).outputText)(api, api.exports);
    const utils = api.exports;
    const role = { name: 'Role', description: 'Description', skills: [{mainCategoryId:'a',subCategoryId:'b'}],paymentDetails:{payment:'VOLUNTEER'},timeLineType:'DATE_SETS', timeLine:[{date:'2027-03-14',title:'Schedule',startTime:'02:30',endTime:'03:30',mode:'ONLINE',location:'Test',longitude:0,latitude:0}]};
    console.log(JSON.stringify({bounds:utils.collaborationDateBounds(new Date('2026-12-01T20:00:00Z')),gap:utils.collaborationRoleError(role,{now:new Date('2027-03-01T12:00:00Z')})}));
  `;
  for (const [zone, day, gap] of [
    ["Asia/Colombo", "2026-12-02", false],
    ["America/New_York", "2026-12-01", true],
    ["UTC", "2026-12-01", false],
  ]) {
    const result = JSON.parse(
      execFileSync(process.execPath, ["-e", script], {
        cwd: process.cwd(),
        env: { ...process.env, TZ: zone },
        encoding: "utf8",
      }),
    );
    assert.equal(result.bounds.minDate, day, zone);
    assert.equal(Boolean(result.gap), gap, zone);
  }
});

test("edit route rejects invalid ids, failed detail reads and another user's project", async () => {
  let reads = 0;
  let details = null;
  const page = load("app/(root)/collaboration/edit/[id]/page.tsx", {
    "react/jsx-runtime": { jsx: (type, props, key) => ({ type, props, key }) },
    "@/components/widgets/collaboration/CollaborationEditor": () => null,
    "@/lib/utils/collaboration-editor": utils,
    "@/actions/collaboration.action": {
      getCurrentCollaborationUserAction: async () => ({ _id: id }),
      getCollaborationDetailsAction: async () => {
        reads++;
        return details;
      },
    },
    "next/navigation": {
      notFound: () => {
        throw new Error("not-found");
      },
      redirect: (path) => {
        throw new Error(`redirect:${path}`);
      },
    },
  }).default;
  await assert.rejects(page({ params: { id: "bad" } }), /not-found/);
  assert.equal(reads, 0);
  await assert.rejects(
    page({ params: { id } }),
    /Unable to load collaboration/,
  );
  details = { collaboration: { title: "Project" }, owner: { _id: roleId } };
  await assert.rejects(page({ params: { id } }), /redirect:/);
  details.owner._id = id;
  const result = await page({ params: { id } });
  assert.equal(result.key, id);
  assert.equal(result.props.initialDetails, details);
});
