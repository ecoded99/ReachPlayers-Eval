const { safeEqual } = require("../utils/authCrypto");

const ADMIN_USERNAME = process.env.ADMIN_USERNAME;
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD;

function requestAdminLogin(res, realm) {
	// WWW-Authenticate tells browsers/tools to show a Basic Auth prompt.
	res.set("WWW-Authenticate", `Basic realm="${realm}"`);

	return res.status(401).json({
		error: "Admin login required",
	});
}

function parseBasicCredentials(authHeader) {
	if (!authHeader || !authHeader.startsWith("Basic ")) {
		return null;
	}

	try {
		const credentials = Buffer.from(
			authHeader.slice("Basic ".length),
			"base64"
		).toString("utf8");
		const separatorIndex = credentials.indexOf(":");

		if (separatorIndex === -1) {
			return null;
		}

		return {
			username: credentials.slice(0, separatorIndex),
			password: credentials.slice(separatorIndex + 1),
		};
	} catch {
		return null;
	}
}

function createRequireAdminLogin(realm) {
	return function requireAdminLogin(req, res, next) {
		const credentials = parseBasicCredentials(req.headers.authorization);

		if (!credentials) {
			return requestAdminLogin(res, realm);
		}

		// Use timing-safe comparison for secrets instead of plain string equality.
		const validUsername = Boolean(
			ADMIN_USERNAME && safeEqual(credentials.username, ADMIN_USERNAME)
		);
		const validPassword = Boolean(
			ADMIN_PASSWORD && safeEqual(credentials.password, ADMIN_PASSWORD)
		);

		if (!validUsername || !validPassword) {
			return requestAdminLogin(res, realm);
		}

		next();
	};
}

module.exports = createRequireAdminLogin;
