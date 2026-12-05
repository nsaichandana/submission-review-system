(async () => {
  const API = "http://localhost:5000/api";
  const req = async (path, method = "GET", token = null, body = null) => {
    const headers = { "Content-Type": "application/json" };
    if (token) headers.Authorization = `Bearer ${token}`;
    const res = await fetch(API + path, { method, headers, body: body ? JSON.stringify(body) : null });
    return { status: res.status, data: await res.json() };
  };

  const ts = Date.now();
  console.log("1. Reg Contributor (Expect 201):", (await req("/auth/register", "POST", null, { name: "Writer", email: `w${ts}@test.com`, password: "123", role: "CONTRIBUTOR" })).status);
  console.log("2. Reg Reviewer (Expect 201):", (await req("/auth/register", "POST", null, { name: "Editor", email: `e${ts}@test.com`, password: "123", role: "REVIEWER" })).status);

  const wToken = (await req("/auth/login", "POST", null, { email: `w${ts}@test.com`, password: "123" })).data.token;
  const eToken = (await req("/auth/login", "POST", null, { email: `e${ts}@test.com`, password: "123" })).data.token;

  console.log("4. No Token (Expect 401):", (await req("/submissions/my")).status);
  console.log("5. Reviewer creating post (Expect 403):", (await req("/submissions", "POST", eToken, { title: "X", category: "AI", content: "Y" })).status);
  console.log("6. Contributor viewing all (Expect 403):", (await req("/submissions", "GET", wToken)).status);

  const sub = await req("/submissions", "POST", wToken, { title: "JWT Guide", category: "Web Dev", content: "Draft 0" });
  const id = sub.data._id;
  console.log("8. Create Draft (Expect 201):", sub.status, "Count:", sub.data.resubmissionCount);

  console.log("9. Resubmit while PENDING (Expect 400):", (await req(`/submissions/${id}/resubmit`, "PUT", wToken, { content: "Edit" })).status);

  await req(`/submissions/${id}/review`, "PATCH", eToken, { status: "REJECTED" });
  const r1 = await req(`/submissions/${id}/resubmit`, "PUT", wToken, { content: "Draft 1" });
  console.log("10a. Resubmit #1 (Expect 200, Count 1):", r1.status, r1.data.resubmissionCount);

  await req(`/submissions/${id}/review`, "PATCH", eToken, { status: "REJECTED" });
  const r2 = await req(`/submissions/${id}/resubmit`, "PUT", wToken, { content: "Draft 2" });
  console.log("10b. Resubmit #2 (Expect 200, Count 2):", r2.status, r2.data.resubmissionCount);

  await req(`/submissions/${id}/review`, "PATCH", eToken, { status: "REJECTED" });
  const r3 = await req(`/submissions/${id}/resubmit`, "PUT", wToken, { content: "Draft 3" });
  console.log("11. Resubmit #3 BLOCKED (Expect 400):", r3.status, r3.data.message);
})();
