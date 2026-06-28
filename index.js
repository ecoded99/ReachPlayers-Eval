require("./utils/loadEnv")();

const express = require("express");

// Route modules keep each API area isolated from the server bootstrap.
const impressionsRoutes = require("./routes/impressions");
const abtestRoutes = require("./routes/abtest");
const authRoutes = require("./routes/auth");

const app = express();

const PORT = process.env.PORT || 3000;

// Parse JSON bodies before requests reach any route handlers.
app.use(express.json());

// Lightweight health check for confirming the API process is up.
app.get("/", (req, res) => {
	res.send("API is running");
});

// Public API namespaces.
app.use("/api/impressions", impressionsRoutes);
app.use("/api/abtest", abtestRoutes);
app.use("/api/auth", authRoutes);

// Anything not handled above should return a consistent JSON error.
app.use((req, res) => {
	res.status(404).json({
		error: "Route not found",
	});
});

// Last-resort error handler for unexpected exceptions in middleware/routes.
app.use((err, req, res, next) => {
	console.error(err);

	res.status(500).json({
		error: "Internal server error",
	});
});

app.listen(PORT, () => {
	console.log(`Server running on http://localhost:${PORT}`);
});
