(async () => {
  const API = "https://submission-review-system-4lh1.onrender.com/api";

  const req = async (path, method = "GET", token = null, body = null) => {
    const headers = { "Content-Type": "application/json" };
    if (token) headers.Authorization = "Bearer " + token;
    const res = await fetch(API + path, {
      method,
      headers,
      body: body ? JSON.stringify(body) : null
    });
    return { status: res.status, data: await res.json() };
  };

  const ts = Date.now();
  const wEmail = "writer" + ts + "@test.com";
  const w2Email = "writer2_" + ts + "@test.com";
  const eEmail = "editor" + ts + "@test.com";

  console.log("1. Reg Contributor 1 (Expect 201):", (await req("/auth/register", "POST", null, { name: "Writer One", email: wEmail, password: "123", role: "CONTRIBUTOR" })).status);
  console.log("2. Reg Contributor 2 (Expect 201):", (await req("/auth/register", "POST", null, { name: "Writer Two", email: w2Email, password: "123", role: "CONTRIBUTOR" })).status);
  console.log("3. Reg Reviewer      (Expect 201):", (await req("/auth/register", "POST", null, { name: "Editor One", email: eEmail, password: "123", role: "REVIEWER" })).status);

  console.log("4. Duplicate Email   (Expect 400):", (await req("/auth/register", "POST", null, { name: "Dup", email: wEmail, password: "123", role: "CONTRIBUTOR" })).status);
  console.log("5. Wrong Password    (Expect 400):", (await req("/auth/login", "POST", null, { email: wEmail, password: "wrong" })).status);

  const wLogin = await req("/auth/login", "POST", null, { email: wEmail, password: "123" });
  const w2Login = await req("/auth/login", "POST", null, { email: w2Email, password: "123" });
  const eLogin = await req("/auth/login", "POST", null, { email: eEmail, password: "123" });
  const wToken = wLogin.data.token;
  const w2Token = w2Login.data.token;
  const eToken = eLogin.data.token;
  console.log("6. Valid Logins      (Expect 200 200 200):", wLogin.status, w2Login.status, eLogin.status);

  console.log("7. No JWT Token      (Expect 401):", (await req("/submissions/my")).status);
  console.log("8. Invalid JWT Token (Expect 401):", (await req("/submissions/my", "GET", "fake.invalid.token")).status);

  console.log("9.  Reviewer -> POST /submissions   (Expect 403):", (await req("/submissions", "POST", eToken, { title: "X", category: "AI", content: "Y" })).status);
  console.log("10. Contributor -> GET /submissions (Expect 403):", (await req("/submissions", "GET", wToken)).status);

  const sub = await req("/submissions", "POST", wToken, { title: "Full Test Article", category: "Web Dev", content: "Draft 0" });
  const id = sub.data._id;
  console.log("11. Create Article   (Expect 201, count 0):", sub.status, sub.data.resubmissionCount);

  console.log("12. Other Writer Resubmit (Expect 403):", (await req("/submissions/" + id + "/resubmit", "PUT", w2Token, { content: "Hack" })).status);
  console.log("13. Resubmit PENDING      (Expect 400):", (await req("/submissions/" + id + "/resubmit", "PUT", wToken, { content: "Early" })).status);
  console.log("14. Non-Existent ID       (Expect 404):", (await req("/submissions/65f000000000000000000000/review", "PATCH", eToken, { status: "REJECTED" })).status);

  await req("/submissions/" + id + "/review", "PATCH", eToken, { status: "REJECTED" });
  const r1 = await req("/submissions/" + id + "/resubmit", "PUT", wToken, { content: "Draft 1" });

  await req("/submissions/" + id + "/review", "PATCH", eToken, { status: "REJECTED" });
  const r2 = await req("/submissions/" + id + "/resubmit", "PUT", wToken, { content: "Draft 2" });

  await req("/submissions/" + id + "/review", "PATCH", eToken, { status: "REJECTED" });
  const r3 = await req("/submissions/" + id + "/resubmit", "PUT", wToken, { content: "Draft 3" });

  console.log("15. Resubmit #1, #2, #3 (Expect 200 200 400):", r1.status, r2.status, r3.status, "->", r3.data.message);
})();
