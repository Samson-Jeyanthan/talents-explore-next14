const { test } = require("node:test"), assert = require("node:assert/strict"), fs = require("node:fs"), vm = require("node:vm"), ts = require("typescript");
const React = require("react"), { renderToStaticMarkup } = require("react-dom/server");
function load(file, mocks = {}) {
  const module = { exports: {} };
  vm.runInNewContext(ts.transpileModule(fs.readFileSync(file, "utf8"), { compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true } }).outputText, {
    module, exports: module.exports, require: name => mocks[name] || {},
  });
  return module.exports;
}
const Sidebar = load("components/widgets/postMoreDetails/TagsAndOtherInfo.tsx", {
  "react/jsx-runtime": require("react/jsx-runtime"),
  "next/link": ({ children, ...props }) => React.createElement("a", props, children),
  "react-icons/gi": { GiFilmStrip: () => null }, "react-icons/io5": { IoCalendar: () => null },
  "@/lib/utils": { getFormattedDate: value => value },
  "@/lib/utils/post-hashtags": load("lib/utils/post-hashtags.ts"),
}).default;
const render = data => renderToStaticMarkup(React.createElement(Sidebar, { postData: data }));

test("post metadata organizes hashtags beside tagged people and renders both language labels", () => {
  const html = render({ about: { primaryLanguage: "Tamil", secondaryLanguage: "English", keywords: ["#Film", "editing", "#film"], peopleTag: [{ _id: "person", userName: "qa_user" }] } });
  for (const label of ["Post information", "Languages", "Primary Language", "Secondary Language", "Tamil", "English", "Tagged People", "Hashtags", "#Film", "#editing", "@qa_user"]) assert.ok(html.includes(label), label);
  assert.ok(html.includes('href="/explore?q=%23Film"'));
  assert.ok(html.indexOf("Tagged People") < html.indexOf("Hashtags"));
  assert.equal((html.match(/>#Film</g) || []).length, 1);
});
test("language object responses and secondary-only metadata display safely without blank rows", () => {
  const both = render({ about: { primaryLanguage: { language: "Tamil" }, secondaryLanguage: { name: "English" } } });
  assert.ok(both.includes("Tamil")); assert.ok(both.includes("English"));
  assert.ok(!both.includes("[object Object]"));
  const secondary = render({ about: { primaryLanguage: null, secondaryLanguage: "English" } });
  assert.ok(!secondary.includes("Primary Language")); assert.ok(secondary.includes("Secondary Language"));
});
test("missing metadata does not crash or render empty hashtag and language sections", () => {
  for (const data of [{}, { about: {} }, { about: { keywords: null, peopleTag: null, primaryLanguage: {}, secondaryLanguage: " " }, credit: null, toolsUsed: null }]) {
    const html = render(data);
    assert.ok(!html.includes("Hashtags")); assert.ok(!html.includes("Languages"));
  }
});
test("adding metadata preserves production details, tagged credits and tools", () => {
  const html = render({ about: { productionName: "QA production", productionDate: "2026-01-01" }, credit: [{ creditTitle: "Editor", peopleTag: [{ _id: "person", userName: "qa_user" }] }], toolsUsed: [{ toolName: "Camera", level: "Advanced" }] });
  for (const label of ["Production Details", "QA production", "2026-01-01", "Credits", "Editor", "@qa_user", "Used Tools", "Camera", "Advanced"]) assert.ok(html.includes(label));
});
test("detail description delegates expansion to the tested shared component and excludes sidebar hashtags", () => {
  const captured = [];
  const Description = load("components/widgets/postMoreDetails/PostInfo.tsx", {
    "react/jsx-runtime": require("react/jsx-runtime"),
    "@/components/others/ExpandableDescription": props => { captured.push(props); return React.createElement("p", {}, props.text); },
  }).default;
  const description = "Long text\nhttps://example.com/project";
  const html = renderToStaticMarkup(React.createElement(Description, { postData: { about: { description, keywords: ["#SidebarOnly"] } } }));
  assert.equal(captured[0].text, description);
  assert.ok(!html.includes("#SidebarOnly"));
  assert.ok(!html.includes("height:"));
});
