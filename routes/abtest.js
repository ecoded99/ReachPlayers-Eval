const express = require("express");
const database = require("@seald-io/nedb");
const path = require("path");
const createRequireAdminLogin = require("../middleware/requireAdminLogin");

const router = express.Router();
const requireAdminLogin = createRequireAdminLogin("Admin AB Config");

// A/B config records are keyed by game id and keep each test under tests.<key>.
const abconfigDb = new database({
	filename: path.join(__dirname, "../data/abconfig.db"),
	autoload: true,
});

function findGameConfig(gameId, callback) {
	abconfigDb.findOne({ id: gameId }, callback);
}

// Return the active test id and all available test ids for a game.
router.get("/:gameId", requireAdminLogin, (req, res) => {
	findGameConfig(req.params.gameId, (err, game) => {
		if (err) {
			return res.status(500).json({
				error: "Failed to retrieve game config",
			});
		}

		if (!game) {
			return res.status(404).json({
				error: "Game not found",
			});
		}

		res.json({
			// Keep the payload compact: clients can fetch a full test by key when needed.
			activeTest: game.activeTest,
			tests: Object.keys(game.tests || {}),
		});
	});
});

// Return a specific test config for a game.
router.get("/:gameId/:key", requireAdminLogin, (req, res) => {
	findGameConfig(req.params.gameId, (err, game) => {
		if (err) {
			return res.status(500).json({
				error: "Failed to retrieve game config",
			});
		}

		if (!game) {
			return res.status(404).json({
				error: "Game not found",
			});
		}

		// Test keys map directly to entries inside the stored tests object.
		const test = game.tests && game.tests[req.params.key];

		if (!test) {
			return res.status(404).json({
				error: "Test not found",
			});
		}

		res.json(test);
	});
});

module.exports = router;
