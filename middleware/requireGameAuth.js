const { verifyToken } = require("../utils/authCrypto");

// Validates Bearer tokens created by /api/auth and exposes the game id to routes.
function requireGameAuth(req, res, next) {
	const authHeader = req.headers.authorization;

	if (!authHeader || !authHeader.startsWith("Bearer ")) {
		return res.status(401).json({
			error: "Missing token",
		});
	}

	const token = authHeader.slice("Bearer ".length);
	const payload = verifyToken(token);

	if (!payload) {
		return res.status(401).json({
			error: "Invalid or expired token",
		});
	}

	if (!payload.gameId) {
		return res.status(401).json({
			error: "Token is missing gameId",
		});
	}

	// Downstream route handlers use req.game.id instead of reading token payloads directly.
	req.game = {
		id: payload.gameId,
	};

	next();
}

module.exports = requireGameAuth;
