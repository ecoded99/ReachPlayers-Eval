const assert = require("node:assert/strict");
const { spawn } = require("node:child_process");
const net = require("node:net");
const path = require("node:path");
const { after, before, test } = require("node:test");

const rootDir = path.join(__dirname, "..");
const TEST_API_KEY = "test-game-api-key";
const TEST_ADMIN_USERNAME = "test-admin";
const TEST_ADMIN_PASSWORD = "test-password";

let serverProcess;
let baseUrl;

function getFreePort() {
	return new Promise((resolve, reject) => {
		const server = net.createServer();

		server.once("error", reject);
		server.listen(0, () => {
			const { port } = server.address();
			server.close(() => resolve(port));
		});
	});
}

async function waitForServer(url, logs) {
	const deadline = Date.now() + 5000;

	while (Date.now() < deadline) {
		if (serverProcess.exitCode !== null) {
			throw new Error(`Server exited early:\n${logs.join("")}`);
		}

		try {
			const response = await fetch(url);

			if (response.ok) {
				return;
			}
		} catch {
			// The process may still be starting.
		}

		await new Promise((resolve) => setTimeout(resolve, 100));
	}

	throw new Error(`Server did not become ready:\n${logs.join("")}`);
}

before(async () => {
	const port = await getFreePort();
	const logs = [];

	baseUrl = `http://127.0.0.1:${port}`;
	serverProcess = spawn(process.execPath, ["index.js"], {
		cwd: rootDir,
		env: {
			...process.env,
			PORT: String(port),
			GAME_API_KEY: TEST_API_KEY,
			ADMIN_USERNAME: TEST_ADMIN_USERNAME,
			ADMIN_PASSWORD: TEST_ADMIN_PASSWORD,
			TOKEN_SECRET: "test-token-secret",
		},
		stdio: ["ignore", "pipe", "pipe"],
	});

	serverProcess.stdout.on("data", (chunk) => logs.push(chunk.toString()));
	serverProcess.stderr.on("data", (chunk) => logs.push(chunk.toString()));

	await waitForServer(`${baseUrl}/`, logs);
});

after(() => {
	if (serverProcess && serverProcess.exitCode === null) {
		serverProcess.kill();
	}
});

test("health check returns API status", async () => {
	const response = await fetch(`${baseUrl}/`);
	const body = await response.text();

	assert.equal(response.status, 200);
	assert.equal(body, "API is running");
});

test("auth rejects invalid API keys", async () => {
	const response = await fetch(`${baseUrl}/api/auth`, {
		method: "POST",
		headers: {
			"Content-Type": "application/json",
			"x-api-key": "wrong-key",
		},
		body: JSON.stringify({ gameId: "gameA" }),
	});
	const body = await response.json();

	assert.equal(response.status, 401);
	assert.equal(body.error, "Invalid API key");
});

test("auth exchanges a valid API key for a bearer token", async () => {
	const response = await fetch(`${baseUrl}/api/auth`, {
		method: "POST",
		headers: {
			"Content-Type": "application/json",
			"x-api-key": TEST_API_KEY,
		},
		body: JSON.stringify({ gameId: "gameA" }),
	});
	const body = await response.json();

	assert.equal(response.status, 200);
	assert.equal(body.tokenType, "Bearer");
	assert.equal(body.expiresIn, 1800);
	assert.match(body.token, /^[^.]+\.[^.]+$/);
});

test("impression endpoints require bearer auth", async () => {
	const response = await fetch(`${baseUrl}/api/impressions`, {
		method: "POST",
		headers: {
			"Content-Type": "application/json",
		},
		body: JSON.stringify({
			impressionName: "main_menu_start_button",
			userId: "player-123",
		}),
	});
	const body = await response.json();

	assert.equal(response.status, 401);
	assert.equal(body.error, "Missing token");
});

test("admin report endpoint requires basic auth", async () => {
	const response = await fetch(`${baseUrl}/api/impressions/report`);
	const body = await response.json();

	assert.equal(response.status, 401);
	assert.equal(body.error, "Admin login required");
	assert.match(response.headers.get("www-authenticate"), /^Basic /);
});
