const express = require("express");
const { createToken, safeEqual } = require("../utils/authCrypto");

const router = express.Router();

const GAME_API_KEY = process.env.GAME_API_KEY;

// Exchange the shared API key for a short-lived game-scoped bearer token.
router.post("/", (req, res) => {
	const apiKey = req.headers["x-api-key"];
	// jobId is accepted as an alias for clients that identify game sessions as jobs.
	const gameId = req.body && (req.body.gameId || req.body.jobId);

	if (!safeEqual(apiKey, GAME_API_KEY)) {
		return res.status(401).json({
			error: "Invalid API key",
		});
	}

	if (!gameId) {
		return res.status(400).json({
			error: "Missing gameId in request body",
		});
	}

	const token = createToken(
		{
			gameId: String(gameId),
		},
		30 * 60
	);

	// Clients should send this token as: Authorization: Bearer <token>.
	res.json({
		token,
		tokenType: "Bearer",
		expiresIn: 30 * 60,
	});
});

module.exports = router;
