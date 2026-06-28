const express = require("express");
const database = require("@seald-io/nedb");
const fs = require("fs");
const path = require("path");
const requireGameAuth = require("../middleware/requireGameAuth");
const createRequireAdminLogin = require("../middleware/requireAdminLogin");

const router = express.Router();
const requireAdminLogin = createRequireAdminLogin("Admin Reports");

const impressionsDbDir = path.join(__dirname, "../data/impressions");
const impressionsDbs = new Map();

// Shared game summary database used by the admin report endpoints.
const gamesDb = new database({
	filename: path.join(__dirname, "../data/games.db"),
	autoload: true,
});

// Each game's raw impression stream is stored in its own NeDB file.
fs.mkdirSync(impressionsDbDir, { recursive: true });

function getImpressionsDb(gameId) {
	const gameIdString = String(gameId);

	if (impressionsDbs.has(gameIdString)) {
		return impressionsDbs.get(gameIdString);
	}

	// Keep filenames filesystem-safe even if a game id contains special characters.
	const safeGameId = gameIdString.replace(/[^a-z0-9_-]/gi, "_").slice(0, 64);
	const filename = `${safeGameId || "game"}.db`;
	const db = new database({
		filename: path.join(impressionsDbDir, filename),
		autoload: true,
	});

	impressionsDbs.set(gameIdString, db);

	return db;
}

// Maintain the aggregate report data every time an impression is recorded.
function updateGameStats(gameId, userId, callback) {
	gamesDb.findOne({ id: gameId }, (err, game) => {
		if (err) {
			return callback(err);
		}

		if (!game) {
			return gamesDb.insert(
				{
					id: gameId,
					uniquePlayers: 1,
					totalImpressions: 1,
					averageImpressionsPerPlayer: 1,
					userIds: [userId],
				},
				callback
			);
		}

		// userIds is stored so uniquePlayers can be recalculated without scanning raw events.
		const userIds = Array.isArray(game.userIds) ? game.userIds : [];
		const isNewUser = !userIds.includes(userId);
		const nextUserIds = isNewUser ? [...userIds, userId] : userIds;
		const totalImpressions = (game.totalImpressions || 0) + 1;
		const uniquePlayers = nextUserIds.length;
		const averageImpressionsPerPlayer = totalImpressions / uniquePlayers;

		gamesDb.update(
			{ id: gameId },
			{
				$set: {
					uniquePlayers,
					totalImpressions,
					averageImpressionsPerPlayer,
					userIds: nextUserIds,
				},
			},
			{},
			callback
		);
	});
}

// Record one impression for the authenticated game.
router.post("/", requireGameAuth, (req, res) => {
	if (!req.body || Object.keys(req.body).length === 0) {
		return res.status(400).json({
			error: "Request body is required",
		});
	}

	if (!req.body.impressionName) {
		return res.status(400).json({
			error: "impressionName is required",
		});
	}

	if (!req.body.userId) {
		return res.status(400).json({
			error: "userId is required",
		});
	}

	const impression = {
		gameId: req.game.id,
		impressionName: req.body.impressionName,
		userId: req.body.userId,
		createdAt: new Date().toISOString(),
	};

	const impressionsDb = getImpressionsDb(req.game.id);

	impressionsDb.insert(impression, (err, savedImpression) => {
		if (err) {
			return res.status(500).json({
				error: "Failed to save impression",
			});
		}

		updateGameStats(req.game.id, req.body.userId, (err) => {
			if (err) {
				return res.status(500).json({
					error: "Failed to update game record",
				});
			}

			res.status(201).json(savedImpression);
		});
	});
});

// Get impressions for a game within a date range, optionally filtered by userId.
router.get("/", requireGameAuth, (req, res) => {
	if (!req.body || Object.keys(req.body).length === 0) {
		return res.status(400).json({
			error: "Request body is required",
		});
	}

	const impressionsDb = getImpressionsDb(req.game.id);
	const query = {
		gameId: req.game.id,
		createdAt: {
			$gte: new Date(req.body.from).toISOString(),
			$lte: new Date(req.body.to).toISOString(),
		},
	};

	if (req.body.userId) {
		query.userId = req.body.userId;
	}

	impressionsDb.find(query, (err, impressions) => {
		if (err) {
			return res.status(500).json({
				error: "Failed to retrieve impressions",
			});
		}

		res.json(impressions);
	});
});

// Return aggregate stats for every game. Requires admin Basic Auth.
router.get("/report", requireAdminLogin, (req, res) => {
	gamesDb.find({}, (err, games) => {
		if (err) {
			return res.status(500).json({
				error: "Failed to retrieve game reports",
			});
		}

		res.json(games);
	});
});

// Return aggregate stats for one game. Requires admin Basic Auth.
router.get("/report/:gameId", requireAdminLogin, (req, res) => {
	gamesDb.findOne({ id: req.params.gameId }, (err, game) => {
		if (err) {
			return res.status(500).json({
				error: "Failed to retrieve game report",
			});
		}

		if (!game) {
			return res.status(404).json({
				error: "Game not found",
			});
		}

		res.json(game);
	});
});

module.exports = router;
