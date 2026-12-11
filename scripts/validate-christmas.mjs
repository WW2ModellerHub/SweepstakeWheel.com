import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import vm from "node:vm";
import { webcrypto } from "node:crypto";
import { featuredEvent } from "./render-seasonal-home.mjs";

const events = JSON.parse(await readFile("data/events.json", "utf8"));
for (const date of ["2026-10-01", "2026-12-11", "2026-12-25"]) {
  assert.equal(featuredEvent(events, new Date(`${date}T12:00:00Z`))?.slug, "secret-santa-wheel");
}
assert.notEqual(featuredEvent(events, new Date("2026-12-26T12:00:00Z"))?.slug, "secret-santa-wheel");
const rollover = [{slug:"winter",promotion:{priority:1,windows:[{start:"12-15",end:"01-10",years:[2027]}]}}];
assert.equal(featuredEvent(rollover, new Date("2027-01-05T12:00:00Z"))?.slug, "winter");
assert.equal(featuredEvent(rollover, new Date("2026-12-20T12:00:00Z")), undefined);

const source = await readFile("assets/secret-santa.js", "utf8");
for (const mode of ["private", "organiser"]) {
  const nodes = new Map(), calls = [];
  const element = id => {
    if (!nodes.has(id)) nodes.set(id, {
      value:"", textContent:"", hidden:false, open:false, handlers:{}, dataset:{},
      classList:{add(){},remove(){}},
      addEventListener(type, fn){this.handlers[type]=fn;},
      focus(){}, select(){}, append(){}, appendChild(){}, replaceChildren(){},
      setAttribute(){}, remove(){}, querySelector(){return null;},
      showModal(){this.open=true;}, close(){this.open=false;}
    });
    return nodes.get(id);
  };
  const modes = [{value:"private",checked:mode==="private",addEventListener(){}},{value:"organiser",checked:mode==="organiser",addEventListener(){}}];
  const root = {crypto:webcrypto,gtag:(...args)=>calls.push(args),navigator:{}};
  const document = {querySelector:element,querySelectorAll:()=>modes,createElement:()=>element(`node-${nodes.size}`),addEventListener(){},body:element("body")};
  vm.runInNewContext(source, {window:root,document,Uint32Array,URLSearchParams,setTimeout,clearTimeout,requestAnimationFrame:fn=>fn()});
  element("#ssNamesInput").value = "Private Person A\nPrivate Person B\nPrivate Person C";
  element("#ssCreateBtn").handlers.click();
  assert.equal(element("#ssDialog").open, true);
  if (mode === "private") {
    assert.equal(calls.filter(c=>c[1]==="secret_santa_complete").length,0);
    for(let i=0;i<3;i++) {
      element("#ssRevealBtn").handlers.click();
      assert.ok(element("#ssRecipientName").textContent);
      element("#ssHideNextBtn").handlers.click();
      assert.equal(element("#ssRecipientName").textContent, "");
    }
    assert.equal(element("#ssCompleteView").hidden, false);
    element("#ssHideNextBtn").handlers.click();
  } else {
    assert.equal(element("#ssOrganiserView").hidden,false);
  }
  assert.equal(calls.filter(c=>c[1]==="secret_santa_start").length,1);
  assert.equal(calls.filter(c=>c[1]==="secret_santa_complete").length,1);
  assert.ok(!JSON.stringify(calls).includes("Private Person"));
  for(const [, ,payload] of calls) assert.deepEqual(Object.keys(payload).sort(),["draw_mode","event_slug"]);
}
const page = await readFile("secret-santa-wheel/index.html","utf8");
assert.ok(page.indexOf('id="builder"') < page.indexOf('id="recommended"'));
assert.equal((page.match(/<details\b/g)||[]).length,(page.match(/<\/details>/g)||[]).length);
console.log("Christmas checks passed: seasonal boundaries, both draw modes, completion counts and analytics privacy.");
