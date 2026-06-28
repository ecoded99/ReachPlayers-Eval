const fs = require("fs");
const path = require("path");

// Tiny .env loader so the app can run without adding a dotenv dependency.
function loadEnv(envPath = path.join(__dirname, "../.env")) {
	if (!fs.existsSync(envPath)) {
		return;
	}

	const lines = fs.readFileSync(envPath, "utf8").split(/\r?\n/);

	for (const line of lines) {
		if (!line || line.trim().startsWith("#") || !line.includes("=")) {
			continue;
		}

		const separatorIndex = line.indexOf("=");
		const key = line.slice(0, separatorIndex).trim();
		let value = line.slice(separatorIndex + 1).trim();

		// Preserve real environment variables over values from the local .env file.
		if (!key || process.env[key] !== undefined) {
			continue;
		}

		// Support simple quoted values like API_KEY="secret".
		if (
			(value.startsWith('"') && value.endsWith('"')) ||
			(value.startsWith("'") && value.endsWith("'"))
		) {
			value = value.slice(1, -1);
		}

		process.env[key] = value;
	}
}

module.exports = loadEnv;
