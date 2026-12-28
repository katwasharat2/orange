import { createHash, generateKeyPairSync, randomUUID, sign } from "node:crypto";

const { publicKey, privateKey } = generateKeyPairSync("rsa", {
  modulusLength: 2048,
});
const jwk = {
  ...publicKey.export({ format: "jwk" }),
  kid: "rowready-test",
  use: "sig",
  alg: "RS256",
};
const googleIssuer = "https://accounts.google.com";
const syntheticAccountId = randomUUID();
const originalFetch = globalThis.fetch;

function encode(value) {
  return Buffer.from(JSON.stringify(value)).toString("base64url");
}

function issueIdToken() {
  const issuedAt = Math.floor(Date.now() / 1000);
  const header = encode({ alg: jwk.alg, kid: jwk.kid, typ: "JWT" });
  const claims = encode({
    iss: googleIssuer,
    aud: process.env.GOOGLE_CLIENT_ID,
    sub: syntheticAccountId,
    name: "Synthetic Recruiter",
    email: `recruiter+${syntheticAccountId}@example.test`,
    email_verified: true,
    iat: issuedAt,
    exp: issuedAt + 300,
  });
  const unsignedToken = `${header}.${claims}`;
  const signature = sign("RSA-SHA256", Buffer.from(unsignedToken), privateKey);
  return `${unsignedToken}.${signature.toString("base64url")}`;
}

globalThis.fetch = async (input, init) => {
  const url = input instanceof Request ? input.url : String(input);

  if (url === "https://www.googleapis.com/oauth2/v3/certs") {
    return Response.json({ keys: [jwk] });
  }

  if (url === "https://oauth2.googleapis.com/token") {
    const request = new Request(input, init);
    const form = new URLSearchParams(await request.text());
    // The browser fixture carries the challenge in the synthetic authorization code.
    const verifier = form.get("code_verifier");
    const challenge =
      verifier && createHash("sha256").update(verifier).digest("base64url");
    if (
      request.method !== "POST" ||
      !challenge ||
      form.get("code") !== challenge
    ) {
      return Response.json({ error: "invalid_grant" }, { status: 400 });
    }
    return Response.json({
      access_token: "synthetic-access-token",
      token_type: "Bearer",
      expires_in: 300,
      id_token: issueIdToken(),
    });
  }

  return originalFetch(input, init);
};
