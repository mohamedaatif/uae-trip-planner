// Run against the Firebase Realtime Database emulator only.
import { readFileSync } from "node:fs";
import { initializeTestEnvironment, assertFails, assertSucceeds } from "@firebase/rules-unit-testing";
const env = await initializeTestEnvironment({
  projectId: "demo-uae-trip",
  database: {
    host: "127.0.0.1", port: 9104,
    rules: readFileSync("database.private.rules.json", "utf8")
  }
});
try {
  await env.clearDatabase();
  await env.withSecurityRulesDisabled(async ctx => {
    await ctx.database().ref("members/test").set({alice:"owner", bob:"editor", charlie:"viewer", helper:"agent"});
  });
  const db = uid => uid ? env.authenticatedContext(uid).database() : env.unauthenticatedContext().database();
  const plan = uid => db(uid).ref("plans/test");
  for (const uid of [null,"outsider"]) {
    await assertFails(plan(uid).once("value"));
    await assertFails(plan(uid).child("days").set({x:1}));
  }
  await assertSucceeds(db("alice").ref("members/test/new").set("viewer"));
  await assertFails(db("alice").ref("members/test/alice").remove());
  await assertFails(db("bob").ref("members/test/bob").set("owner"));
  await assertSucceeds(plan("bob").child("days/d/note").set("Test"));
  await assertSucceeds(plan("charlie").once("value"));
  await assertFails(plan("charlie").child("days/d").remove());
  await assertFails(db("alice").ref("plans/other").once("value"));
  const agent = plan("helper");
  await assertSucceeds(agent.update({"days/d/note":"Test","meta/updatedBy":"helper"}));
  await assertSucceeds(agent.child("log/test").set({text:"test"}));
  await assertFails(agent.child("log/test").remove());
  await assertSucceeds(agent.child("comments/venue/test").set({kind:"agent",text:"test"}));
  await assertFails(agent.child("comments/venue/test").set({kind:"human"}));
  await assertFails(agent.child("bookings").once("value"));
  for (const k of ["bookings","presence","votes"]) await assertFails(agent.child(k).set({x:1}));
  console.log("Access rules passed");
} finally {
  await env.cleanup();
}
