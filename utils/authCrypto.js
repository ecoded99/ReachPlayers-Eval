// Authentication helpers for secrets, constant-time comparisons, and signed tokens.

const crypto = require("crypto");

function createRandomSecret(bytes = 32) {
	return crypto.randomBytes(bytes).toString("hex");
}

function hashSecret(secret) {
	return crypto.createHash("sha256").update(secret).digest("hex");
}

function createGameToken() {
	return createRandomSecret(32);
}

function addMinutes(date, minutes) {
	return new Date(date.getTime() + minutes * 60 * 1000);
}

function isExpired(dateString) {
	return new Date(dateString).getTime() <= Date.now();
}

function safeEqual(a, b) {
	const aBuffer = Buffer.from(a || "");
	const bBuffer = Buffer.from(b || "");

	if (aBuffer.length !== bBuffer.length) {
		return false;
	}

	return crypto.timingSafeEqual(aBuffer, bBuffer);
}

// Sign only the encoded payload; callers combine payload and signature into a token.
function signPayload(payload) {
	return crypto
		.createHmac("sha256", process.env.TOKEN_SECRET)
		.update(payload)
		.digest("base64url");
}

function createToken(data, expiresInSeconds) {
	// Tokens are compact "payload.signature" strings signed with TOKEN_SECRET.
	const payload = {
		...data,
		exp: Math.floor(Date.now() / 1000) + expiresInSeconds,
	};

	const payloadString = Buffer.from(JSON.stringify(payload)).toString("base64url");
	const signature = signPayload(payloadString);

	return `${payloadString}.${signature}`;
}

function verifyToken(token) {
	if (!token) {
		return null;
	}

	const [payloadString, signature] = token.split(".");

	if (!payloadString || !signature) {
		return null;
	}

	const expectedSignature = signPayload(payloadString);

	if (!safeEqual(signature, expectedSignature)) {
		return null;
	}

	try {
		// Decode only after the signature check so tampered payloads are rejected first.
		const payload = JSON.parse(
			Buffer.from(payloadString, "base64url").toString("utf8")
		);

		if (!payload.exp || payload.exp < Math.floor(Date.now() / 1000)) {
			return null;
		}

		return payload;
	} catch {
		return null;
	}
}

module.exports = {
	createRandomSecret,
	hashSecret,
	createGameToken,
	addMinutes,
	isExpired,
	safeEqual,
	createToken,
	verifyToken,
};
